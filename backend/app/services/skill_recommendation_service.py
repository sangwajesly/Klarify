import json
import math
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Set
from app.db.cache import get_supabase_client, ttl_cache_get, ttl_cache_set
from app.models.request_models import SkillGapRequest, DeepenTrackRequest
from app.data_loader.loader import data_store

CATALOG_PATH = Path(__file__).resolve().parent.parent / "data" / "skill_catalog.json"


def _load_local_catalog() -> Dict[str, Any]:
    with open(CATALOG_PATH, "r", encoding="utf-8") as f:
        return json.load(f)


def _fetch_live_creator_resources() -> List[Dict[str, Any]]:
    """Fetch approved, active learning_resources from Supabase with a 5-min TTL cache."""
    hit, cached = ttl_cache_get("learning_resources:live")
    if hit:
        return cached

    sb = get_supabase_client()
    if sb is None:
        return []
    try:
        resp = (
            sb.table("learning_resources")
            .select("*")
            .eq("is_approved", True)
            .eq("is_active", True)
            .execute()
        )
        rows = resp.data or []
        ttl_cache_set("learning_resources:live", rows, ttl_seconds=300)
        return rows
    except Exception:
        # Table may not yet be migrated in Supabase; seamlessly fall back to local catalog
        return []


def get_full_catalog() -> Dict[str, Any]:
    catalog = _load_local_catalog()
    live_resources = _fetch_live_creator_resources()
    if live_resources:
        seen = set()
        merged = []
        # Prefer live Supabase rows (which may include updated affiliate URLs & creator trainings)
        for lr in live_resources + catalog["learning_resources"]:
            key = lr.get("slug") or lr.get("id") or f"{lr.get('track_id')}-{lr.get('title')}"
            if key in seen:
                continue
            seen.add(key)
            merged.append(lr)
        catalog["learning_resources"] = merged
    return catalog


def _match_degree_programs(track: Dict[str, Any]) -> List[Dict[str, Any]]:
    keywords = [k.lower() for k in track.get("degree_keywords", [])]
    if not keywords:
        return []
    matches = []
    for p in getattr(data_store, "programs", []) or []:
        name = (p.get("name") or "").lower()
        tags = " ".join(p.get("tags") or []).lower() if isinstance(p.get("tags"), list) else str(p.get("tags") or "").lower()
        if any(k in name or k in tags for k in keywords):
            req_raw = p.get("requires_concour", p.get("requiresConcour", False))
            req_bool = req_raw is True or str(req_raw).strip().lower() == "true"
            matches.append({
                "id": p.get("id"),
                "title": p.get("name"),
                "university": p.get("university"),
                "faculty": p.get("faculty"),
                "duration": f"{p.get('durations')} Years" if p.get("durations") else "3 Years",
                "requiresConcours": req_bool,
                "url": f"/programs/{p.get('id')}",
                "description": p.get("descriptions") or f"Accredited degree program at {p.get('university')}.",
            })
        if len(matches) >= 4:
            break
    return matches


def _build_roadmap(
    track: Dict[str, Any],
    acquired_ids: Set[str],
    weekly_hours: int = 8,
    domain_pack: Optional[Dict[str, str]] = None,
) -> Dict[str, Any]:
    hours_per_week = max(2, min(40, int(weekly_hours or 8)))
    competencies = track.get("core_competencies", [])
    phases_out = []
    cumulative_week = 1
    total_hours = 0

    for phase in track.get("roadmap_phases", []):
        p_num = phase["phase"]
        phase_comps = [c for c in competencies if c.get("phase") == p_num]
        acquired_in_phase = [c for c in phase_comps if c["id"] in acquired_ids]
        fast_track = len(phase_comps) > 0 and len(acquired_in_phase) == len(phase_comps)

        est_hours = int(phase.get("estimated_hours", 24))
        effective_hours = max(4, round(est_hours * 0.25)) if fast_track else est_hours
        weeks = max(1, math.ceil(effective_hours / hours_per_week))

        start_week = cumulative_week
        end_week = cumulative_week + weeks - 1
        cumulative_week = end_week + 1
        total_hours += effective_hours

        milestone = phase.get("milestone_project", "")
        description = phase.get("description", "")
        if p_num == 3 and domain_pack:
            milestone = domain_pack.get("capstone") or milestone
            description = f"{description} Domain Focus: {domain_pack.get('focus', '')}".strip()

        phases_out.append({
            "phase": p_num,
            "title": phase["title"],
            "description": description,
            "estimated_hours": effective_hours,
            "original_hours": est_hours,
            "weeks": weeks,
            "week_range": f"Week {start_week}" if start_week == end_week else f"Weeks {start_week}-{end_week}",
            "fast_track": fast_track,
            "key_topics": phase.get("key_topics", []),
            "milestone_project": milestone,
        })

    return {
        "weekly_hours": hours_per_week,
        "total_hours": total_hours,
        "total_weeks": max(1, cumulative_week - 1),
        "phases": phases_out,
    }


def _group_resources(resources: List[Dict[str, Any]], degree_programs: List[Dict[str, Any]]) -> Dict[str, Any]:
    grouped = {
        "course": [],
        "video": [],
        "book": [],
        "bootcamp": [],
        "vocational_training": [],
        "internship": [],
        "fellowship": [],
        "degree": degree_programs,
    }
    for r in resources:
        r_type = r.get("type", "course")
        if r_type in grouped:
            grouped[r_type].append(r)
        else:
            grouped["course"].append(r)
    return grouped


def evaluate_track_recommendations(request: SkillGapRequest) -> Dict[str, Any]:
    catalog = get_full_catalog()
    paths_by_id = {p["id"]: p for p in catalog["career_paths"]}
    tracks = catalog["career_tracks"]
    all_resources = catalog["learning_resources"]

    user_skill_ids = {s.id for s in (request.skills or [])}
    is_zero_skill = len(user_skill_ids) == 0 or request.starting_level == "beginner"
    starting_level = request.starting_level or ("beginner" if len(user_skill_ids) == 0 else "practicing")
    goal = request.goal or (request.preferences.goal if request.preferences else "job_ready") or "job_ready"

    # Expand selected paths from explicit path picks OR interest keywords (for undecided users)
    target_path_ids: Set[str] = set(request.selected_paths or [])
    if request.preferences and request.preferences.targetDirection and request.preferences.targetDirection != "all":
        # Legacy compatibility with display names like "Data & AI"
        for p in catalog["career_paths"]:
            if p["name"].lower() == request.preferences.targetDirection.lower() or p["id"] == request.preferences.targetDirection:
                target_path_ids.add(p["id"])

    kw_map = {k["id"]: k["paths"] for k in catalog.get("interest_keywords", [])}
    for kw in (request.interest_keywords or []):
        for pid in kw_map.get(kw, []):
            target_path_ids.add(pid)

    scored = []
    for track in tracks:
        competencies = track.get("core_competencies", [])
        acquired = [c for c in competencies if c["id"] in user_skill_ids]
        missing = [c for c in competencies if c["id"] not in user_skill_ids]

        # 1. Path & Keyword Alignment (0 - 45 pts)
        path_score = 0.0
        if not target_path_ids:
            path_score = 28.0
        elif track["path_id"] in target_path_ids:
            path_score = 45.0
        else:
            path_score = 8.0

        # 2. Goal & Entry-Friendliness Fit (0 - 25 pts)
        goal_score = 15.0
        if starting_level == "beginner":
            goal_score = 25.0 if track.get("entry_friendly", True) else 12.0
        if goal == "remote_income" and "remote" in track.get("work_modes", []):
            goal_score = min(25.0, goal_score + 8.0)
        elif goal == "practical_trade" and track["path_id"] in ("technical_trades", "culinary_crafts"):
            goal_score = 25.0
        elif goal == "internship":
            goal_score = min(25.0, goal_score + 5.0)

        # 3. Competency / Readiness Score (0 - 30 pts)
        if len(user_skill_ids) == 0:
            # Never penalize zero-skill users!
            comp_score = 24.0 if track.get("entry_friendly", True) else 16.0
            readiness_label = "Foundation Ready" if track.get("entry_friendly", True) else "Guided Growth Track"
            readiness_note = "No prior skills required. Start cleanly from Phase 1 Foundations."
        else:
            ratio = (len(acquired) / len(competencies)) if competencies else 0.0
            comp_score = round(ratio * 30.0, 1)
            if ratio >= 0.6:
                readiness_label = "Strong Match"
                readiness_note = f"You already cover {len(acquired)} of {len(competencies)} core competencies. Fast-track to advanced milestones."
            elif ratio > 0:
                readiness_label = "Building Momentum"
                readiness_note = f"You bring {len(acquired)} relevant foundation skill(s) into this track."
            else:
                readiness_label = "Career Switch Track"
                readiness_note = "Your existing background is transferable; start with core track fundamentals and use Deeper Personalization to connect your domain."

        total_score = min(99, round(path_score + goal_score + comp_score))

        # Attach ALL resources for this track (recommend first, filter/sort on UI after!)
        track_resources = [r for r in all_resources if r.get("track_id") == track["id"]]
        degree_programs = _match_degree_programs(track)
        grouped = _group_resources(track_resources, degree_programs)
        roadmap = _build_roadmap(track, user_skill_ids, request.weekly_hours or 8)

        parent_path = paths_by_id.get(track["path_id"], {})

        scored.append({
            "track": {
                "id": track["id"],
                "slug": track["slug"],
                "name": track["name"],
                "path_id": track["path_id"],
                "path_name": parent_path.get("name", ""),
                "summary": track["summary"],
                "entry_friendly": track.get("entry_friendly", True),
                "work_modes": track.get("work_modes", []),
                "cameroon_demand": track.get("cameroon_demand", ""),
                "remote_demand": track.get("remote_demand", ""),
                "salary_range": track.get("salary_range", ""),
                "domain_specializations": track.get("domain_specializations", {}),
            },
            "fit_score": total_score,
            "is_zero_skill": is_zero_skill,
            "readiness_label": readiness_label,
            "readiness_note": readiness_note,
            "acquired_competencies": acquired,
            "missing_competencies": missing,
            "resources": track_resources,
            "grouped_resources": grouped,
            "degree_programs": degree_programs,
            "total_resources": len(track_resources) + len(degree_programs),
            "roadmap": roadmap,
        })

    scored.sort(key=lambda x: x["fit_score"], reverse=True)

    # Return top 6 most relevant tracks (if paths selected, prioritize those paths first)
    top_tracks = scored[:6]

    return {
        "status": "success",
        "tier": 1,
        "starting_level": starting_level,
        "goal": goal,
        "is_zero_skill": is_zero_skill,
        "tracks": top_tracks,
        "available_industry_domains": catalog.get("industry_domains", []),
    }


def deepen_track_recommendation(request: DeepenTrackRequest) -> Dict[str, Any]:
    """Tier 2: Personalize a chosen track with Industry Domain Knowledge, background bridge, city, budget, and device."""
    catalog = get_full_catalog()
    track = next((t for t in catalog["career_tracks"] if t["id"] == request.track_id), None)
    if not track:
        return {"status": "error", "message": "Track not found"}

    user_skill_ids = {s.id for s in (request.skills or [])}
    domain_key = (request.industry_domain or "general").lower()
    specializations = track.get("domain_specializations") or {}
    domain_pack = specializations.get(domain_key) or specializations.get("general") or {
        "title": f"{track['name']} ({domain_key.title()} Focus)",
        "focus": f"Apply {track['name']} directly to real-world {domain_key} problems in Cameroon and remote markets.",
        "capstone": f"Build a portfolio project solving a real {domain_key} challenge using {track['name']} skills.",
    }

    # Background bridge message
    bg = (request.background or "").strip()
    background_insight = ""
    if bg:
        background_insight = (
            f"Your background in {bg} is a competitive advantage here. "
            f"Combining {bg} context with {track['name']} positions you for specialized roles that pure generalists miss."
        )

    # Re-rank track resources based on city, budget, device, and industry domain
    city_lower = (request.city or "").strip().lower()
    track_resources = [r for r in catalog["learning_resources"] if r.get("track_id") == track["id"]]

    def resource_rank(res: Dict[str, Any]) -> int:
        score = 0
        tags = [t.lower() for t in (res.get("domain_tags") or [])]
        if domain_key in tags:
            score += 30
        if request.budget == "free_only" and res.get("cost_type") in ("free", "scholarship", "stipend"):
            score += 25
        if city_lower and city_lower in (res.get("city") or "").lower():
            score += 20
        if request.device == "smartphone" and res.get("mobile_friendly", True):
            score += 15
            if res.get("type") in ("video", "book", "vocational_training"):
                score += 10
        return score

    ranked_resources = sorted(track_resources, key=resource_rank, reverse=True)
    if request.budget == "free_only":
        free_subset = [r for r in ranked_resources if r.get("cost_type") in ("free", "scholarship", "stipend")]
        if free_subset:
            ranked_resources = free_subset

    degree_programs = _match_degree_programs(track)
    roadmap = _build_roadmap(
        track,
        user_skill_ids,
        weekly_hours=request.weekly_hours or 8,
        domain_pack=domain_pack,
    )

    return {
        "status": "success",
        "tier": 2,
        "track_id": track["id"],
        "industry_domain": domain_key,
        "domain_pack": domain_pack,
        "background_insight": background_insight,
        "constraints_applied": {
            "city": request.city,
            "budget": request.budget,
            "device": request.device,
            "weekly_hours": request.weekly_hours,
        },
        "resources": ranked_resources,
        "grouped_resources": _group_resources(ranked_resources, degree_programs),
        "roadmap": roadmap,
    }

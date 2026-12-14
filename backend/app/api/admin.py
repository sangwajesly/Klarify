import os
from collections import Counter
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from supabase import Client
from dotenv import load_dotenv
from app.core.auth import get_current_user
from app.db.cache import (
    get_supabase_client,
    ttl_cache_get,
    ttl_cache_set,
    ttl_cache_invalidate,
)

load_dotenv()

router = APIRouter(prefix="/admin", tags=["admin"])


def _get_supabase() -> Client:
    sb = get_supabase_client()
    if sb is None:
        raise HTTPException(status_code=500, detail="Supabase credentials not configured.")
    return sb


async def require_platform_admin(current_user: dict = Depends(get_current_user)) -> dict:
    email = (current_user.get("email") or "").strip().lower()
    if not email:
        raise HTTPException(status_code=403, detail="Admin access required.")

    if email == "adminklarify@gmail.com":
        return current_user

    try:
        sb = _get_supabase()
        resp = (
            sb.table("platform_admins")
            .select("email, role")
            .ilike("email", email)
            .execute()
        )
        if resp.data and len(resp.data) > 0:
            return current_user
    except Exception:
        pass

    raise HTTPException(status_code=403, detail="Platform Admin privileges required.")


class InstitutionStatusUpdate(BaseModel):
    verification_status: str  # VERIFIED | PENDING | REJECTED


class ResourceStatusUpdate(BaseModel):
    is_approved: Optional[bool] = None
    is_active: Optional[bool] = None


def _safe_count(sb: Client, table: str, filters: dict | None = None) -> int:
    try:
        q = sb.table(table).select("id", count="exact").limit(1)
        if filters:
            for col, val in filters.items():
                q = q.eq(col, val)
        res = q.execute()
        return int(res.count or 0)
    except Exception:
        return 0


@router.get("/overview")
async def get_admin_overview(
    refresh: Optional[str] = Query(default=None),
    admin_user: dict = Depends(require_platform_admin),
):
    """Aggregate live platform metrics, demand signals, and moderation queues (cached 60s)."""
    if not refresh:
        hit, cached_payload = ttl_cache_get("admin:overview")
        if hit:
            return cached_payload
    sb = _get_supabase()

    # 1. Core counts
    total_programs = _safe_count(sb, "programs")
    total_gce = _safe_count(sb, "gce_results")
    total_tracks = _safe_count(sb, "career_tracks")
    total_resources = _safe_count(sb, "learning_resources")
    total_saved_programs = _safe_count(sb, "saved_programs")
    total_roadmaps = _safe_count(sb, "user_roadmaps")

    # 2. Institutions list & breakdown
    institutions = []
    try:
        inst_resp = sb.table("institutions").select("*").order("created_at", desc=True).execute()
        institutions = inst_resp.data or []
    except Exception:
        institutions = []

    verified_inst = sum(1 for i in institutions if i.get("verification_status") == "VERIFIED")
    pending_inst = sum(1 for i in institutions if i.get("verification_status") != "VERIFIED")

    tier_counts = Counter(
        (i.get("subscription_tier") or "STARTER").upper() for i in institutions
    )

    # Sort institutions so PENDING appears first
    institutions.sort(key=lambda i: 0 if i.get("verification_status") != "VERIFIED" else 1)

    # 3. Guides counts
    guides = []
    try:
        g_resp = sb.table("guides").select("id, title, slug, status, published, author, category, created_at").order("created_at", desc=True).execute()
        guides = g_resp.data or []
    except Exception:
        guides = []

    guides_published = sum(1 for g in guides if g.get("published") or g.get("status") == "published")
    guides_pending = sum(1 for g in guides if g.get("status") == "pending_review")

    # 4. Creator-submitted learning resources queue
    creator_resources = []
    try:
        res_resp = (
            sb.table("learning_resources")
            .select("*")
            .order("created_at", desc=True)
            .execute()
        )
        all_lr = res_resp.data or []
        # Include any creator-submitted or unapproved resources
        creator_resources = [
            r for r in all_lr if r.get("creator_user_id") is not None or not r.get("is_approved", True)
        ]
        creator_resources.sort(key=lambda r: 0 if not r.get("is_approved", True) else 1)
    except Exception:
        creator_resources = []

    pending_resources = sum(1 for r in creator_resources if not r.get("is_approved", True))

    # 5. Top Bookmarked Programs (Demand Signal for Partner Pitches)
    top_bookmarked = []
    try:
        sp_resp = sb.table("saved_programs").select("program_id, programs(id, name, university, faculty)").limit(500).execute()
        sp_rows = sp_resp.data or []
        prog_counter = Counter()
        prog_meta = {}
        for row in sp_rows:
            pid = row.get("program_id")
            if not pid:
                continue
            prog_counter[pid] += 1
            if row.get("programs"):
                prog_meta[pid] = row["programs"]
        for pid, cnt in prog_counter.most_common(6):
            meta = prog_meta.get(pid, {})
            top_bookmarked.append({
                "program_id": pid,
                "name": meta.get("name") or pid,
                "university": meta.get("university") or "Cameroon University",
                "faculty": meta.get("faculty") or "",
                "saves": cnt,
            })
    except Exception:
        top_bookmarked = []

    # 6. Most Popular Career Tracks (from user_roadmaps)
    top_tracks = []
    try:
        rm_resp = sb.table("user_roadmaps").select("track_id").limit(500).execute()
        rm_rows = rm_resp.data or []
        tr_counter = Counter(r.get("track_id") for r in rm_rows if r.get("track_id"))
        for tid, cnt in tr_counter.most_common(6):
            top_tracks.append({"track_id": tid, "roadmaps": cnt})
    except Exception:
        top_tracks = []

    payload = {
        "status": "success",
        "metrics": {
            "total_programs": total_programs,
            "total_gce_records": total_gce,
            "total_career_tracks": total_tracks,
            "total_learning_resources": total_resources,
            "total_institutions": len(institutions),
            "verified_institutions": verified_inst,
            "pending_institutions": pending_inst,
            "total_saved_programs": total_saved_programs,
            "total_saved_roadmaps": total_roadmaps,
            "guides_published": guides_published,
            "guides_pending": guides_pending,
            "pending_creator_resources": pending_resources,
        },
        "tier_breakdown": {
            "STARTER": tier_counts.get("STARTER", 0),
            "PRO": tier_counts.get("PRO", 0),
            "FEATURED": tier_counts.get("FEATURED", 0),
        },
        "top_bookmarked_programs": top_bookmarked,
        "top_career_tracks": top_tracks,
        "institutions": institutions,
        "creator_resources": creator_resources,
        "recent_guides": guides[:8],
    }
    ttl_cache_set("admin:overview", payload, ttl_seconds=60)
    return payload


@router.patch("/institutions/{institution_id}/status")
async def update_institution_status(
    institution_id: str,
    payload: InstitutionStatusUpdate,
    admin_user: dict = Depends(require_platform_admin),
):
    status_val = payload.verification_status.upper()
    if status_val not in ("VERIFIED", "PENDING", "REJECTED"):
        raise HTTPException(status_code=400, detail="Invalid verification_status.")

    sb = _get_supabase()
    resp = (
        sb.table("institutions")
        .update({"verification_status": status_val})
        .eq("id", institution_id)
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Institution not found.")
    ttl_cache_invalidate("admin:overview")
    ttl_cache_invalidate("programs:live")
    return {"status": "success", "institution": resp.data[0]}


@router.patch("/resources/{resource_id}/status")
async def update_creator_resource_status(
    resource_id: str,
    payload: ResourceStatusUpdate,
    admin_user: dict = Depends(require_platform_admin),
):
    updates = {}
    if payload.is_approved is not None:
        updates["is_approved"] = payload.is_approved
    if payload.is_active is not None:
        updates["is_active"] = payload.is_active
    if not updates:
        raise HTTPException(status_code=400, detail="No fields to update.")

    sb = _get_supabase()
    resp = (
        sb.table("learning_resources")
        .update(updates)
        .eq("id", resource_id)
        .execute()
    )
    if not resp.data:
        raise HTTPException(status_code=404, detail="Resource not found.")
    ttl_cache_invalidate("admin:overview")
    ttl_cache_invalidate("learning_resources:live")
    return {"status": "success", "resource": resp.data[0]}


@router.delete("/resources/{resource_id}")
async def delete_creator_resource(
    resource_id: str,
    admin_user: dict = Depends(require_platform_admin),
):
    sb = _get_supabase()
    sb.table("learning_resources").delete().eq("id", resource_id).execute()
    ttl_cache_invalidate("admin:overview")
    ttl_cache_invalidate("learning_resources:live")
    return {"status": "success", "deleted_id": resource_id}

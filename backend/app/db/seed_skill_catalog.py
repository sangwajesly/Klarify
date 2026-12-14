"""
Idempotent seeder for Klarify Track-First Skill Recommender tables in Supabase:
- career_paths
- career_tracks
- learning_resources

Run from project root: python backend/app/db/seed_skill_catalog.py
"""
import json
import os
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client

ROOT = Path(__file__).resolve().parent.parent.parent
load_dotenv(ROOT / ".env")

CATALOG_FILE = Path(__file__).resolve().parent.parent / "data" / "skill_catalog.json"


def main():
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_KEY")
    if not url or not key:
        raise RuntimeError("Missing SUPABASE_URL or SUPABASE_KEY in backend/.env")

    sb = create_client(url, key)
    with open(CATALOG_FILE, "r", encoding="utf-8") as f:
        catalog = json.load(f)

    # 1. Upsert career_paths
    paths = catalog.get("career_paths", [])
    if paths:
        sb.table("career_paths").upsert(paths, on_conflict="id").execute()
        print(f"Upserted {len(paths)} career_paths.")

    # 2. Upsert career_tracks
    tracks = catalog.get("career_tracks", [])
    if tracks:
        sb.table("career_tracks").upsert(tracks, on_conflict="id").execute()
        print(f"Upserted {len(tracks)} career_tracks.")

    # 3. Upsert learning_resources (keyed by slug so re-runs are idempotent)
    resources = catalog.get("learning_resources", [])
    rows = []
    for r in resources:
        rows.append({
            "slug": r["id"],
            "track_id": r["track_id"],
            "path_id": r.get("path_id"),
            "phase_number": r.get("phase_number", 1),
            "type": r.get("type", "course"),
            "title": r["title"],
            "provider": r["provider"],
            "description": r.get("description"),
            "delivery_mode": r.get("delivery_mode", "remote"),
            "city": r.get("city"),
            "cost_type": r.get("cost_type", "free"),
            "cost_label": r.get("cost_label"),
            "duration_hours": r.get("duration_hours"),
            "duration_label": r.get("duration_label"),
            "certificate_offered": bool(r.get("certificate_offered", False)),
            "url": r.get("url"),
            "domain_tags": r.get("domain_tags", ["general"]),
            "mobile_friendly": bool(r.get("mobile_friendly", True)),
            "is_affiliate": bool(r.get("is_affiliate", False)),
            "affiliate_network": r.get("affiliate_network"),
            "affiliate_url": r.get("affiliate_url"),
            "is_approved": True,
            "is_active": True,
        })

    if rows:
        sb.table("learning_resources").upsert(rows, on_conflict="slug").execute()
        print(f"Upserted {len(rows)} learning_resources.")

    print("Supabase skill catalog seeding complete!")


if __name__ == "__main__":
    main()

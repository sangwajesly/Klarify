-- ============================================================================
-- Klarify Track-Based Skill Recommender, Roadmaps & Creator Listings Schema
-- Run in Supabase SQL Editor to enable live DB-backed skill recommendations,
-- user roadmaps, affiliate link tracking, and independent trainer listings.
-- ============================================================================

-- 1. Career Paths (Top-level domains, e.g. Data & AI, Culinary & Crafts)
CREATE TABLE IF NOT EXISTS public.career_paths (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  tagline TEXT,
  description TEXT,
  icon TEXT,
  keywords TEXT[] DEFAULT '{}',
  display_order INT DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Career Tracks (Specific tracks under each path, e.g. Data Analytics, Soap Making)
CREATE TABLE IF NOT EXISTS public.career_tracks (
  id TEXT PRIMARY KEY,
  path_id TEXT NOT NULL REFERENCES public.career_paths(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  summary TEXT NOT NULL,
  entry_friendly BOOLEAN DEFAULT TRUE,
  work_modes TEXT[] DEFAULT ARRAY['remote', 'onsite'],
  cameroon_demand TEXT,
  remote_demand TEXT,
  salary_range TEXT,
  keywords TEXT[] DEFAULT '{}',
  degree_keywords TEXT[] DEFAULT '{}',
  core_competencies JSONB DEFAULT '[]'::jsonb,
  roadmap_phases JSONB DEFAULT '[]'::jsonb,
  domain_specializations JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Unified Learning & Opportunity Resources
-- Supports: course, video, book, bootcamp, vocational_training, internship, fellowship
-- Also hosts listings created by Independent Trainers, Vocational Centers, Academies & Companies
CREATE TABLE IF NOT EXISTS public.learning_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE,
  track_id TEXT NOT NULL REFERENCES public.career_tracks(id) ON DELETE CASCADE,
  path_id TEXT REFERENCES public.career_paths(id) ON DELETE SET NULL,
  phase_number INT DEFAULT 1 CHECK (phase_number BETWEEN 1 AND 4),
  type TEXT NOT NULL CHECK (type IN (
    'course',
    'video',
    'book',
    'bootcamp',
    'vocational_training',
    'internship',
    'fellowship'
  )),
  title TEXT NOT NULL,
  provider TEXT NOT NULL,
  description TEXT,
  delivery_mode TEXT NOT NULL DEFAULT 'remote' CHECK (delivery_mode IN ('remote', 'onsite', 'hybrid')),
  city TEXT,
  neighborhood TEXT,
  cost_type TEXT DEFAULT 'free' CHECK (cost_type IN ('free', 'paid', 'stipend', 'scholarship')),
  cost_label TEXT,
  price_xaf INT,
  duration_hours INT,
  duration_label TEXT,
  cohort_schedule TEXT,
  certificate_offered BOOLEAN DEFAULT FALSE,
  url TEXT,
  video_embed_url TEXT,
  whatsapp_number TEXT,
  domain_tags TEXT[] DEFAULT ARRAY['general'],
  mobile_friendly BOOLEAN DEFAULT TRUE,
  -- Affiliate monetization groundwork
  is_affiliate BOOLEAN DEFAULT FALSE,
  affiliate_network TEXT,
  affiliate_url TEXT,
  -- Creator / Partner ownership & moderation
  institution_id UUID REFERENCES public.institutions(id) ON DELETE CASCADE,
  creator_user_id UUID,
  is_approved BOOLEAN DEFAULT TRUE,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Saved User Roadmaps & Milestone Progress
CREATE TABLE IF NOT EXISTS public.user_roadmaps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  track_id TEXT NOT NULL REFERENCES public.career_tracks(id) ON DELETE CASCADE,
  tier1_profile JSONB DEFAULT '{}'::jsonb,
  tier2_profile JSONB DEFAULT '{}'::jsonb,
  weekly_hours INT DEFAULT 8,
  completed_phases INT[] DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, track_id)
);

-- Indexes for fast filtering & recommendations
CREATE INDEX IF NOT EXISTS idx_career_tracks_path_id ON public.career_tracks(path_id);
CREATE INDEX IF NOT EXISTS idx_learning_resources_track_id ON public.learning_resources(track_id);
CREATE INDEX IF NOT EXISTS idx_learning_resources_type ON public.learning_resources(type);
CREATE INDEX IF NOT EXISTS idx_learning_resources_approved ON public.learning_resources(is_approved, is_active);
CREATE INDEX IF NOT EXISTS idx_learning_resources_institution ON public.learning_resources(institution_id);
CREATE INDEX IF NOT EXISTS idx_user_roadmaps_user_id ON public.user_roadmaps(user_id);

-- Row Level Security (RLS)
ALTER TABLE public.career_paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.career_tracks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.learning_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roadmaps ENABLE ROW LEVEL SECURITY;

-- Public read access to paths, tracks, and approved active resources
DROP POLICY IF EXISTS "Public can view career paths" ON public.career_paths;
CREATE POLICY "Public can view career paths" ON public.career_paths
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public can view career tracks" ON public.career_tracks;
CREATE POLICY "Public can view career tracks" ON public.career_tracks
  FOR SELECT USING (TRUE);

DROP POLICY IF EXISTS "Public can view approved learning resources" ON public.learning_resources;
CREATE POLICY "Public can view approved learning resources" ON public.learning_resources
  FOR SELECT USING (
    (is_approved = TRUE AND is_active = TRUE)
    OR auth.uid() = creator_user_id
  );

-- Creators / Partners can manage their own learning resources
DROP POLICY IF EXISTS "Creators can insert own learning resources" ON public.learning_resources;
CREATE POLICY "Creators can insert own learning resources" ON public.learning_resources
  FOR INSERT WITH CHECK (auth.uid() = creator_user_id);

DROP POLICY IF EXISTS "Creators can update own learning resources" ON public.learning_resources;
CREATE POLICY "Creators can update own learning resources" ON public.learning_resources
  FOR UPDATE USING (auth.uid() = creator_user_id);

DROP POLICY IF EXISTS "Creators can delete own learning resources" ON public.learning_resources;
CREATE POLICY "Creators can delete own learning resources" ON public.learning_resources
  FOR DELETE USING (auth.uid() = creator_user_id);

-- Users can manage their own saved roadmaps
DROP POLICY IF EXISTS "Users can view own roadmaps" ON public.user_roadmaps;
CREATE POLICY "Users can view own roadmaps" ON public.user_roadmaps
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own roadmaps" ON public.user_roadmaps;
CREATE POLICY "Users can insert own roadmaps" ON public.user_roadmaps
  FOR INSERT WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own roadmaps" ON public.user_roadmaps;
CREATE POLICY "Users can update own roadmaps" ON public.user_roadmaps
  FOR UPDATE USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own roadmaps" ON public.user_roadmaps;
CREATE POLICY "Users can delete own roadmaps" ON public.user_roadmaps
  FOR DELETE USING (auth.uid() = user_id);

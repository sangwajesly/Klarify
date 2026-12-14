-- ============================================================================
-- Klarify Educational Guides CMS & Admin Moderation Schema
-- Safe & idempotent: works whether public.guides already exists or not.
-- ============================================================================

-- 1. Platform Admins table (enforced via RLS at database level)
CREATE TABLE IF NOT EXISTS public.platform_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  role TEXT DEFAULT 'SUPER_ADMIN',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed primary Klarify admin email
INSERT INTO public.platform_admins (email, role)
VALUES ('adminklarify@gmail.com', 'SUPER_ADMIN')
ON CONFLICT (email) DO NOTHING;

-- Helper function: checks if current authenticated JWT email is a platform admin
CREATE OR REPLACE FUNCTION public.is_platform_admin()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.platform_admins
    WHERE LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', ''))
  );
$$;

-- 2. Ensure public.guides table exists and has full CMS & moderation columns
CREATE TABLE IF NOT EXISTS public.guides (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  slug TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  category TEXT DEFAULT 'Orientation',
  author TEXT DEFAULT 'Klarify Team',
  author_id UUID,
  author_role TEXT DEFAULT 'Contributor',
  date TEXT,
  read_time TEXT DEFAULT '5 min read',
  image TEXT,
  takeaways TEXT[] DEFAULT '{}',
  content JSONB DEFAULT '[]'::jsonb,
  status TEXT DEFAULT 'pending_review' CHECK (status IN ('draft', 'pending_review', 'published', 'rejected')),
  rejection_reason TEXT,
  published BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Add columns safely if guides table already existed from an earlier migration
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS author_id UUID;
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS author_role TEXT DEFAULT 'Contributor';
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS takeaways TEXT[] DEFAULT '{}';
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'published';
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE public.guides ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Sync status for any existing published rows
UPDATE public.guides
SET status = 'published'
WHERE published = TRUE AND (status IS NULL OR status = 'pending_review');

CREATE INDEX IF NOT EXISTS idx_guides_status ON public.guides(status);
CREATE INDEX IF NOT EXISTS idx_guides_author_id ON public.guides(author_id);
CREATE INDEX IF NOT EXISTS idx_guides_slug ON public.guides(slug);

-- 3. Row Level Security (RLS)
ALTER TABLE public.platform_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guides ENABLE ROW LEVEL SECURITY;

-- Users can only check if their own email is in platform_admins
DROP POLICY IF EXISTS "Users can check own admin status" ON public.platform_admins;
CREATE POLICY "Users can check own admin status" ON public.platform_admins
  FOR SELECT USING (LOWER(email) = LOWER(COALESCE(auth.jwt() ->> 'email', '')));

-- Public can view published guides; authors can view their own; admins can view ALL
DROP POLICY IF EXISTS "Public can view published guides" ON public.guides;
CREATE POLICY "Public can view published guides" ON public.guides
  FOR SELECT USING (
    published = TRUE
    OR status = 'published'
    OR auth.uid() = author_id
    OR public.is_platform_admin()
  );

-- Authenticated users can submit guides (non-admins forced to draft/pending_review)
DROP POLICY IF EXISTS "Contributors can insert guides" ON public.guides;
CREATE POLICY "Contributors can insert guides" ON public.guides
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND (
      public.is_platform_admin()
      OR (
        auth.uid() = author_id
        AND status IN ('draft', 'pending_review')
        AND published = FALSE
      )
    )
  );

-- Authors can edit their own unpublished drafts; Admins can edit/approve/unpublish ANY guide
DROP POLICY IF EXISTS "Authors and admins can update guides" ON public.guides;
CREATE POLICY "Authors and admins can update guides" ON public.guides
  FOR UPDATE USING (
    public.is_platform_admin()
    OR (auth.uid() = author_id AND status IN ('draft', 'pending_review', 'rejected'))
  )
  WITH CHECK (
    public.is_platform_admin()
    OR (
      auth.uid() = author_id
      AND status IN ('draft', 'pending_review')
      AND published = FALSE
    )
  );

-- Authors can delete their own unpublished drafts; Admins can delete ANY guide permanently
DROP POLICY IF EXISTS "Authors and admins can delete guides" ON public.guides;
CREATE POLICY "Authors and admins can delete guides" ON public.guides
  FOR DELETE USING (
    public.is_platform_admin()
    OR (auth.uid() = author_id AND status IN ('draft', 'pending_review', 'rejected'))
  );

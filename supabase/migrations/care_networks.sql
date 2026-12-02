-- ==============================================================================
-- AniMeal Production Database Schema for Supabase (PostgreSQL)
-- Non-destructive & 100% idempotent — safe to run on a fresh database OR re-run
-- on an existing database without losing users, pets, or logs.
--
-- Instructions:
-- Supabase Dashboard -> SQL Editor -> New Query -> Paste -> Run
-- ==============================================================================

-- ──────────────────────────────────────────────────────────────────────────────
-- 1. EXTENSIONS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- ──────────────────────────────────────────────────────────────────────────────
-- 2. SHARED TRIGGER FUNCTION (updated_at)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ──────────────────────────────────────────────────────────────────────────────
-- 3. PROFILES (Extends Supabase auth.users)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, ''),
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(COALESCE(NEW.email, ''), '@', 1), 'Pet Parent'),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url),
    updated_at = NOW();
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

DROP TRIGGER IF EXISTS update_profiles_updated_at ON public.profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Backfill profiles for any existing auth.users rows
INSERT INTO public.profiles (id, email, full_name, avatar_url)
SELECT
  u.id,
  COALESCE(u.email, ''),
  COALESCE(u.raw_user_meta_data->>'full_name', split_part(COALESCE(u.email, ''), '@', 1), 'Pet Parent'),
  COALESCE(u.raw_user_meta_data->>'avatar_url', '')
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- ──────────────────────────────────────────────────────────────────────────────
-- 4. PETS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.pets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  species TEXT NOT NULL CHECK (species IN ('dog', 'cat')),
  breed TEXT NOT NULL DEFAULT 'Aspin',
  weight_kg NUMERIC(5, 2) NOT NULL CHECK (weight_kg > 0),
  age_years NUMERIC(4, 1) NOT NULL CHECK (age_years >= 0),
  neutered BOOLEAN NOT NULL DEFAULT false,
  sex TEXT NOT NULL DEFAULT 'unknown' CHECK (sex IN ('male', 'female', 'unknown')),
  dietary_preference TEXT NOT NULL DEFAULT 'any' CHECK (dietary_preference IN ('any', 'dry_only', 'wet_only', 'home_cooked', 'picky')),
  preferred_foods TEXT[] NOT NULL DEFAULT '{}',
  avoided_foods TEXT[] NOT NULL DEFAULT '{}',
  life_stage TEXT NOT NULL CHECK (life_stage IN ('puppy', 'kitten', 'adult', 'senior')),
  avatar_emoji TEXT DEFAULT '🐾',
  avatar_url TEXT,
  daily_rer_target NUMERIC(7, 2) NOT NULL CHECK (daily_rer_target >= 0),
  water_goal_ml NUMERIC(7, 2) NOT NULL DEFAULT 500 CHECK (water_goal_ml >= 0),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.pets
  ADD COLUMN IF NOT EXISTS sex TEXT NOT NULL DEFAULT 'unknown',
  ADD COLUMN IF NOT EXISTS dietary_preference TEXT NOT NULL DEFAULT 'any',
  ADD COLUMN IF NOT EXISTS preferred_foods TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS avoided_foods TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS avatar_url TEXT;

DROP TRIGGER IF EXISTS update_pets_updated_at ON public.pets;
CREATE TRIGGER update_pets_updated_at
  BEFORE UPDATE ON public.pets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 5. FEEDING LOGS ("Napakain ako" & Calorie Tracking)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.feeding_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  food_id TEXT,
  food_name TEXT NOT NULL,
  brand TEXT,
  portion_g NUMERIC(6, 2) NOT NULL CHECK (portion_g >= 0),
  portion_amount NUMERIC(6, 2) CHECK (portion_amount IS NULL OR portion_amount >= 0),
  portion_unit TEXT DEFAULT 'g' CHECK (portion_unit IN ('g', 'scoop', 'can', 'piece', 'cup', 'tbsp')),
  calories_consumed NUMERIC(6, 2) NOT NULL CHECK (calories_consumed >= 0),
  protein_g NUMERIC(6, 2) DEFAULT 0 CHECK (protein_g >= 0),
  fat_g NUMERIC(6, 2) DEFAULT 0 CHECK (fat_g >= 0),
  fiber_g NUMERIC(6, 2) DEFAULT 0 CHECK (fiber_g >= 0),
  fed_by_name TEXT DEFAULT 'Owner',
  undone BOOLEAN NOT NULL DEFAULT false,
  fed_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.feeding_logs
  ADD COLUMN IF NOT EXISTS portion_amount NUMERIC(6, 2) CHECK (portion_amount IS NULL OR portion_amount >= 0);

-- ──────────────────────────────────────────────────────────────────────────────
-- 6. FOODS (Verified Public Catalog + User Custom Foods)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.foods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  brand TEXT NOT NULL,
  species TEXT[] NOT NULL DEFAULT '{"dog"}',
  category TEXT NOT NULL CHECK (category IN ('dry', 'wet', 'treat', 'raw', 'homemade')),
  life_stage_suitability TEXT[] DEFAULT '{"adult"}',
  calories_per_100g NUMERIC(6, 2) NOT NULL CHECK (calories_per_100g >= 0),
  protein_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (protein_pct >= 0),
  fat_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (fat_pct >= 0),
  fiber_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (fiber_pct >= 0),
  moisture_pct NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (moisture_pct >= 0),
  serving_size_g NUMERIC(6, 2) DEFAULT 100 CHECK (serving_size_g >= 0),
  serving_unit TEXT DEFAULT 'g',
  price_php NUMERIC(7, 2) CHECK (price_php IS NULL OR price_php >= 0),
  package_size_g NUMERIC(7, 2) CHECK (package_size_g IS NULL OR package_size_g >= 0),
  price_per_calorie NUMERIC(7, 4) CHECK (price_per_calorie IS NULL OR price_per_calorie >= 0),
  verified BOOLEAN DEFAULT false,
  is_custom BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_foods_updated_at ON public.foods;
CREATE TRIGGER update_foods_updated_at
  BEFORE UPDATE ON public.foods
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 7. CARE TASKS & SCHEDULES
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.care_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  task_type TEXT NOT NULL CHECK (task_type IN (
    'feeding', 'water', 'medication', 'grooming', 'exercise',
    'weight-check', 'vaccination', 'vet-appointment', 'deworming'
  )),
  notes TEXT,
  frequency TEXT DEFAULT 'once' CHECK (frequency IN ('once', 'daily', 'weekly', 'monthly')),
  time TEXT DEFAULT '09:00',
  due_date TEXT NOT NULL,
  completed BOOLEAN DEFAULT false,
  completed_by TEXT,
  completed_at TIMESTAMPTZ,
  snoozed_until TEXT,
  assigned_to TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_care_tasks_updated_at ON public.care_tasks;
CREATE TRIGGER update_care_tasks_updated_at
  BEFORE UPDATE ON public.care_tasks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 8. HYDRATION LOGS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.hydration_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount_ml NUMERIC(6, 2) NOT NULL CHECK (amount_ml >= 0),
  logged_by_name TEXT DEFAULT 'Owner',
  logged_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.hydration_logs
  ADD COLUMN IF NOT EXISTS logged_by_name TEXT DEFAULT 'Owner';

-- ──────────────────────────────────────────────────────────────────────────────
-- 9. WEIGHT LOGS
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.weight_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  weight_kg NUMERIC(5, 2) NOT NULL CHECK (weight_kg > 0),
  notes TEXT,
  logged_at TIMESTAMPTZ DEFAULT NOW()
);

-- ──────────────────────────────────────────────────────────────────────────────
-- 10. CARE NETWORKS, MEMBERS, CONNECTED PETS & LEGACY HOUSEHOLD COMPATIBILITY
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.care_networks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(btrim(name)) > 0),
  description TEXT,
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  owner_name TEXT NOT NULL DEFAULT 'Pet Parent',
  invite_code TEXT UNIQUE,
  invite_code_status TEXT NOT NULL DEFAULT 'active' CHECK (invite_code_status IN ('active', 'revoked')),
  invite_code_expires_at TIMESTAMPTZ,
  avatar_color TEXT NOT NULL DEFAULT '#164040',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_care_networks_updated_at ON public.care_networks;
CREATE TRIGGER update_care_networks_updated_at
  BEFORE UPDATE ON public.care_networks
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.care_network_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id UUID NOT NULL REFERENCES public.care_networks(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  email TEXT,
  avatar_url TEXT,
  color TEXT NOT NULL DEFAULT '#44632f',
  role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member', 'viewer')),
  member_type TEXT NOT NULL DEFAULT 'family_member' CHECK (
    member_type IN (
      'family_member',
      'pet_sitter',
      'veterinarian',
      'vet_clinic',
      'groomer',
      'other_provider'
    )
  ),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'revoked')),
  invited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  invited_by_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_care_network_members_updated_at ON public.care_network_members;
CREATE TRIGGER update_care_network_members_updated_at
  BEFORE UPDATE ON public.care_network_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.care_network_pets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  network_id UUID NOT NULL REFERENCES public.care_networks(id) ON DELETE CASCADE,
  pet_id UUID NOT NULL REFERENCES public.pets(id) ON DELETE CASCADE,
  shared_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_care_network_pet UNIQUE (network_id, pet_id)
);

-- Legacy household_members table preserved so existing records remain intact
CREATE TABLE IF NOT EXISTS public.household_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  member_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  color TEXT DEFAULT '#44632f',
  is_owner BOOLEAN DEFAULT false,
  role TEXT DEFAULT 'caregiver' CHECK (role IN ('owner', 'admin', 'caregiver', 'sitter')),
  email TEXT,
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'invited')),
  avatar_url TEXT,
  invite_token TEXT UNIQUE,
  invited_by_name TEXT,
  is_offline_helper BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.household_members
  ADD COLUMN IF NOT EXISTS member_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS invite_token TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS invited_by_name TEXT,
  ADD COLUMN IF NOT EXISTS is_offline_helper BOOLEAN NOT NULL DEFAULT false;

DROP TRIGGER IF EXISTS update_household_updated_at ON public.household_members;
CREATE TRIGGER update_household_updated_at
  BEFORE UPDATE ON public.household_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 11. ASK MEALIE AI CHAT CONVERSATIONS (One per user + pet)
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  pet_id UUID REFERENCES public.pets(id) ON DELETE SET NULL,
  title TEXT NOT NULL DEFAULT 'Chat with Mealie',
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CONSTRAINT unique_user_pet_chat UNIQUE NULLS NOT DISTINCT (user_id, pet_id)
);

-- Upgrade legacy unique_user_chat constraint if present
ALTER TABLE public.chat_conversations
  DROP CONSTRAINT IF EXISTS unique_user_chat;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'unique_user_pet_chat'
      AND conrelid = 'public.chat_conversations'::regclass
  ) THEN
    ALTER TABLE public.chat_conversations
      ADD CONSTRAINT unique_user_pet_chat UNIQUE NULLS NOT DISTINCT (user_id, pet_id);
  END IF;
END $$;

DROP TRIGGER IF EXISTS update_chat_conversations_updated_at ON public.chat_conversations;
CREATE TRIGGER update_chat_conversations_updated_at
  BEFORE UPDATE ON public.chat_conversations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ──────────────────────────────────────────────────────────────────────────────
-- 12. VETERINARY CLINICS DIRECTORY
-- ──────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.vets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  city TEXT NOT NULL,
  phone TEXT NOT NULL,
  distance TEXT DEFAULT '2.0 km',
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  emergency BOOLEAN DEFAULT false,
  open_now BOOLEAN DEFAULT true,
  hours TEXT DEFAULT '8:00 AM – 8:00 PM',
  services TEXT[] DEFAULT '{"General Checkup", "Vaccination"}',
  rating NUMERIC(3, 1) DEFAULT 4.8 CHECK (rating >= 1.0 AND rating <= 5.0),
  verified BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_vets_updated_at ON public.vets;
CREATE TRIGGER update_vets_updated_at
  BEFORE UPDATE ON public.vets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==============================================================================
-- INDEXES
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

CREATE INDEX IF NOT EXISTS idx_pets_user_id ON public.pets(user_id);
CREATE INDEX IF NOT EXISTS idx_pets_user_created ON public.pets(user_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_feeding_logs_user_pet_fed ON public.feeding_logs(user_id, pet_id, fed_at DESC);
CREATE INDEX IF NOT EXISTS idx_feeding_logs_active ON public.feeding_logs(user_id, pet_id, fed_at DESC) WHERE undone = false;

CREATE INDEX IF NOT EXISTS idx_foods_brand_name_trgm ON public.foods USING GIN (name gin_trgm_ops, brand gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_foods_species_gin ON public.foods USING GIN(species);
CREATE INDEX IF NOT EXISTS idx_foods_lifestage_gin ON public.foods USING GIN(life_stage_suitability);
CREATE INDEX IF NOT EXISTS idx_foods_verified ON public.foods(verified, category);
CREATE INDEX IF NOT EXISTS idx_foods_user_id ON public.foods(user_id) WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_care_tasks_user_due ON public.care_tasks(user_id, due_date ASC);
CREATE INDEX IF NOT EXISTS idx_care_tasks_pet_completed ON public.care_tasks(pet_id, completed);

CREATE INDEX IF NOT EXISTS idx_hydration_logs_pet_time ON public.hydration_logs(pet_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_hydration_logs_user_pet_time ON public.hydration_logs(user_id, pet_id, logged_at DESC);
CREATE INDEX IF NOT EXISTS idx_weight_logs_pet_time ON public.weight_logs(pet_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_care_networks_owner ON public.care_networks(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_care_networks_invite_code ON public.care_networks(upper(invite_code)) WHERE invite_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_care_network_members_network ON public.care_network_members(network_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_care_network_members_user ON public.care_network_members(user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_care_network_members_email ON public.care_network_members(lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_care_network_active_user
  ON public.care_network_members(network_id, user_id)
  WHERE user_id IS NOT NULL AND status = 'active';
CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_care_network_pending_email
  ON public.care_network_members(network_id, lower(email))
  WHERE email IS NOT NULL AND status = 'invited';
CREATE INDEX IF NOT EXISTS idx_care_network_pets_network ON public.care_network_pets(network_id);
CREATE INDEX IF NOT EXISTS idx_care_network_pets_pet ON public.care_network_pets(pet_id);

CREATE INDEX IF NOT EXISTS idx_household_user_id ON public.household_members(user_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_household_member_user_id ON public.household_members(member_user_id) WHERE member_user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_household_email_lower ON public.household_members(lower(email)) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_household_invite_token ON public.household_members(invite_token) WHERE invite_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_chat_conversations_user ON public.chat_conversations(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_chat_conversations_user_pet ON public.chat_conversations(user_id, pet_id);

CREATE INDEX IF NOT EXISTS idx_vets_city ON public.vets(city);
CREATE INDEX IF NOT EXISTS idx_vets_emergency ON public.vets(emergency) WHERE emergency = true;
CREATE INDEX IF NOT EXISTS idx_vets_name_trgm ON public.vets USING GIN (name gin_trgm_ops);

-- ==============================================================================
-- CARE NETWORK AUTHORIZATION HELPERS & SECURE INVITATION CODE RPCs
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.current_user_email()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT lower(COALESCE(auth.jwt() ->> 'email', ''));
$$;

CREATE OR REPLACE FUNCTION public.generate_care_network_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_alphabet CONSTANT TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes BYTEA;
  v_code TEXT;
  v_idx INT;
  i INT;
BEGIN
  LOOP
    v_bytes := gen_random_bytes(8);
    v_code := 'ANM-';
    FOR i IN 0..7 LOOP
      IF i = 4 THEN
        v_code := v_code || '-';
      END IF;
      v_idx := (get_byte(v_bytes, i) % 32) + 1;
      v_code := v_code || substr(v_alphabet, v_idx, 1);
    END LOOP;

    EXIT WHEN NOT EXISTS (
      SELECT 1 FROM public.care_networks cn WHERE upper(cn.invite_code) = v_code
    );
  END LOOP;
  RETURN v_code;
END;
$$;

CREATE OR REPLACE FUNCTION public.normalize_care_network_code(p_raw TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  v_clean := upper(regexp_replace(COALESCE(p_raw, ''), '[^A-Za-z0-9]', '', 'g'));
  IF char_length(v_clean) = 11 AND left(v_clean, 3) = 'ANM' THEN
    RETURN 'ANM-' || substr(v_clean, 4, 4) || '-' || substr(v_clean, 8, 4);
  ELSIF char_length(v_clean) = 8 THEN
    RETURN 'ANM-' || substr(v_clean, 1, 4) || '-' || substr(v_clean, 5, 4);
  END IF;
  RETURN upper(btrim(COALESCE(p_raw, '')));
END;
$$;

CREATE OR REPLACE FUNCTION public.get_network_role(p_network_id UUID)
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT 'owner'::TEXT
      FROM public.care_networks cn
      WHERE cn.id = p_network_id AND cn.owner_id = auth.uid()
      LIMIT 1
    ),
    (
      SELECT cnm.role
      FROM public.care_network_members cnm
      WHERE cnm.network_id = p_network_id
        AND cnm.user_id = auth.uid()
        AND cnm.status = 'active'
      LIMIT 1
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_network_member(p_network_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_network_role(p_network_id) IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_network_admin(p_network_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.get_network_role(p_network_id) IN ('owner', 'admin'), false);
$$;

CREATE OR REPLACE FUNCTION public.is_care_network_member(owner_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL AND (
      auth.uid() = owner_uid
      OR EXISTS (
        SELECT 1
        FROM public.care_networks cn
        JOIN public.care_network_members cnm ON cnm.network_id = cn.id
        WHERE cn.owner_id = owner_uid
          AND cnm.user_id = auth.uid()
          AND cnm.status = 'active'
      )
      OR EXISTS (
        SELECT 1
        FROM public.household_members hm
        WHERE hm.user_id = owner_uid
          AND hm.member_user_id = auth.uid()
          AND hm.status = 'active'
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.is_care_network_admin(owner_uid UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL AND (
      auth.uid() = owner_uid
      OR EXISTS (
        SELECT 1
        FROM public.care_networks cn
        JOIN public.care_network_members cnm ON cnm.network_id = cn.id
        WHERE cn.owner_id = owner_uid
          AND cnm.user_id = auth.uid()
          AND cnm.status = 'active'
          AND cnm.role IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1
        FROM public.household_members hm
        WHERE hm.user_id = owner_uid
          AND hm.member_user_id = auth.uid()
          AND hm.status = 'active'
          AND hm.role IN ('owner', 'admin')
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_pet(p_pet_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = p_pet_id AND p.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.care_network_pets cnp
        JOIN public.care_network_members cnm ON cnm.network_id = cnp.network_id
        WHERE cnp.pet_id = p_pet_id
          AND cnm.user_id = auth.uid()
          AND cnm.status = 'active'
      )
      OR EXISTS (
        SELECT 1
        FROM public.pets p
        JOIN public.household_members hm ON hm.user_id = p.user_id
        WHERE p.id = p_pet_id
          AND hm.member_user_id = auth.uid()
          AND hm.status = 'active'
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_write_pet_care(p_pet_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = p_pet_id AND p.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.care_network_pets cnp
        JOIN public.care_network_members cnm ON cnm.network_id = cnp.network_id
        WHERE cnp.pet_id = p_pet_id
          AND cnm.user_id = auth.uid()
          AND cnm.status = 'active'
          AND cnm.role IN ('owner', 'admin', 'member')
      )
      OR EXISTS (
        SELECT 1
        FROM public.pets p
        JOIN public.household_members hm ON hm.user_id = p.user_id
        WHERE p.id = p_pet_id
          AND hm.member_user_id = auth.uid()
          AND hm.status = 'active'
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_admin_pet(p_pet_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (
    auth.uid() IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.pets p
        WHERE p.id = p_pet_id AND p.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1
        FROM public.care_network_pets cnp
        JOIN public.care_network_members cnm ON cnm.network_id = cnp.network_id
        WHERE cnp.pet_id = p_pet_id
          AND cnm.user_id = auth.uid()
          AND cnm.status = 'active'
          AND cnm.role IN ('owner', 'admin')
      )
      OR EXISTS (
        SELECT 1
        FROM public.pets p
        JOIN public.household_members hm ON hm.user_id = p.user_id
        WHERE p.id = p_pet_id
          AND hm.member_user_id = auth.uid()
          AND hm.status = 'active'
          AND hm.role IN ('owner', 'admin')
      )
    )
  );
$$;

-- Create a new Care Network with a unique backend-generated invitation code
CREATE OR REPLACE FUNCTION public.create_care_network(
  p_name TEXT,
  p_description TEXT DEFAULT NULL,
  p_connect_existing_pets BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := public.current_user_email();
  v_profile public.profiles%ROWTYPE;
  v_owner_name TEXT;
  v_avatar TEXT;
  v_clean_name TEXT := btrim(COALESCE(p_name, ''));
  v_code TEXT;
  v_network public.care_networks%ROWTYPE;
  v_colors CONSTANT TEXT[] := ARRAY['#164040', '#44632f', '#0e5273', '#7c4a15', '#4a154b'];
  v_color TEXT;
  v_count INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated', 'message', 'Please sign in to create a Care Network.');
  END IF;

  IF char_length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_name', 'message', 'Please enter a Care Network name (at least 2 characters).');
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  v_owner_name := COALESCE(
    NULLIF(btrim(v_profile.full_name), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'Pet Parent'
  );
  v_avatar := NULLIF(btrim(COALESCE(v_profile.avatar_url, '')), '');

  SELECT count(*)::INT INTO v_count FROM public.care_networks WHERE owner_id = v_uid;
  v_color := v_colors[(v_count % array_length(v_colors, 1)) + 1];
  v_code := public.generate_care_network_code();

  INSERT INTO public.care_networks (
    name,
    description,
    owner_id,
    owner_name,
    invite_code,
    invite_code_status,
    avatar_color
  )
  VALUES (
    v_clean_name,
    NULLIF(btrim(COALESCE(p_description, '')), ''),
    v_uid,
    v_owner_name,
    v_code,
    'active',
    v_color
  )
  RETURNING * INTO v_network;

  INSERT INTO public.care_network_members (
    network_id,
    user_id,
    name,
    email,
    avatar_url,
    color,
    role,
    member_type,
    status
  )
  VALUES (
    v_network.id,
    v_uid,
    v_owner_name,
    NULLIF(v_email, ''),
    v_avatar,
    '#44632f',
    'owner',
    'family_member',
    'active'
  );

  IF COALESCE(p_connect_existing_pets, true) THEN
    INSERT INTO public.care_network_pets (network_id, pet_id, shared_by)
    SELECT v_network.id, p.id, v_uid
    FROM public.pets p
    WHERE p.user_id = v_uid
    ON CONFLICT (network_id, pet_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'network_id', v_network.id,
    'name', v_network.name,
    'invite_code', v_network.invite_code,
    'invite_code_status', v_network.invite_code_status,
    'owner_id', v_network.owner_id,
    'owner_name', v_network.owner_name
  );
END;
$$;

-- Join an existing Care Network using its invitation code
CREATE OR REPLACE FUNCTION public.join_care_network_by_code(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := public.current_user_email();
  v_normalized TEXT := public.normalize_care_network_code(p_code);
  v_network public.care_networks%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_pending public.care_network_members%ROWTYPE;
  v_name TEXT;
  v_avatar TEXT;
  v_role TEXT := 'member';
  v_member_type TEXT := 'family_member';
  v_member_count INT := 0;
  v_colors CONSTANT TEXT[] := ARRAY['#44632f', '#164040', '#b5432f', '#8b6914', '#6b21a8', '#0e7490'];
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated', 'message', 'Please sign in before joining a Care Network.');
  END IF;

  IF char_length(v_normalized) < 6 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_code', 'message', 'Please enter a valid Care Network invitation code.');
  END IF;

  SELECT *
  INTO v_network
  FROM public.care_networks cn
  WHERE cn.invite_code IS NOT NULL
    AND upper(cn.invite_code) = v_normalized
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'invalid_code',
      'message', 'Invitation code not found. It may be invalid, regenerated, or revoked.'
    );
  END IF;

  IF v_network.invite_code_status <> 'active' THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'revoked_code',
      'message', 'This invitation code has been revoked by the network owner.'
    );
  END IF;

  IF v_network.invite_code_expires_at IS NOT NULL AND v_network.invite_code_expires_at < NOW() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'expired_code',
      'message', 'This invitation code has expired. Request a fresh code from the network owner.'
    );
  END IF;

  IF v_network.owner_id = v_uid OR EXISTS (
    SELECT 1
    FROM public.care_network_members existing
    WHERE existing.network_id = v_network.id
      AND existing.user_id = v_uid
      AND existing.status = 'active'
  ) THEN
    RETURN jsonb_build_object(
      'ok', false,
      'reason', 'already_member',
      'network_id', v_network.id,
      'network_name', v_network.name,
      'message', format('You are already a member of "%s".', v_network.name)
    );
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  v_name := COALESCE(
    NULLIF(btrim(v_profile.full_name), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    'Member'
  );
  v_avatar := NULLIF(btrim(COALESCE(v_profile.avatar_url, '')), '');

  -- Check if there was a pending email invitation for this user in the same network
  SELECT *
  INTO v_pending
  FROM public.care_network_members pm
  WHERE pm.network_id = v_network.id
    AND pm.status = 'invited'
    AND pm.email IS NOT NULL
    AND lower(pm.email) = v_email
  ORDER BY pm.created_at DESC
  LIMIT 1;

  IF FOUND THEN
    v_role := v_pending.role;
    v_member_type := v_pending.member_type;
    UPDATE public.care_network_members
    SET
      user_id = v_uid,
      name = v_name,
      email = COALESCE(NULLIF(v_email, ''), email),
      avatar_url = COALESCE(v_avatar, avatar_url),
      status = 'active',
      updated_at = NOW()
    WHERE id = v_pending.id;
  ELSE
    SELECT count(*)::INT INTO v_member_count
    FROM public.care_network_members
    WHERE network_id = v_network.id;

    INSERT INTO public.care_network_members (
      network_id,
      user_id,
      name,
      email,
      avatar_url,
      color,
      role,
      member_type,
      status
    )
    VALUES (
      v_network.id,
      v_uid,
      v_name,
      NULLIF(v_email, ''),
      v_avatar,
      v_colors[(v_member_count % array_length(v_colors, 1)) + 1],
      'member',
      'family_member',
      'active'
    );
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'network_id', v_network.id,
    'network_name', v_network.name,
    'role', v_role,
    'member_type', v_member_type
  );
END;
$$;

-- Regenerate invitation code (invalidates previous code immediately)
CREATE OR REPLACE FUNCTION public.regenerate_care_network_code(p_network_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_new_code TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_network_admin(p_network_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthorized', 'message', 'Only the Network Owner or Admin can regenerate invitation codes.');
  END IF;

  v_new_code := public.generate_care_network_code();

  UPDATE public.care_networks
  SET
    invite_code = v_new_code,
    invite_code_status = 'active',
    invite_code_expires_at = NULL,
    updated_at = NOW()
  WHERE id = p_network_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found', 'message', 'Care Network not found.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'invite_code', v_new_code,
    'invite_code_status', 'active'
  );
END;
$$;

-- Revoke active invitation code
CREATE OR REPLACE FUNCTION public.revoke_care_network_code(p_network_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_network_admin(p_network_id) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthorized', 'message', 'Only the Network Owner or Admin can revoke invitation codes.');
  END IF;

  UPDATE public.care_networks
  SET
    invite_code = NULL,
    invite_code_status = 'revoked',
    updated_at = NOW()
  WHERE id = p_network_id;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found', 'message', 'Care Network not found.');
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'invite_code', NULL,
    'invite_code_status', 'revoked'
  );
END;
$$;

-- Accept a direct email Member Invitation
CREATE OR REPLACE FUNCTION public.accept_care_network_invite(p_member_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := public.current_user_email();
  v_inv public.care_network_members%ROWTYPE;
  v_net public.care_networks%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_name TEXT;
  v_avatar TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unauthenticated', 'message', 'Please sign in first.');
  END IF;

  SELECT *
  INTO v_inv
  FROM public.care_network_members m
  WHERE m.id = p_member_id
    AND m.status = 'invited'
    AND m.email IS NOT NULL
    AND lower(m.email) = v_email
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found', 'message', 'Member invitation not found or already resolved.');
  END IF;

  SELECT * INTO v_net FROM public.care_networks WHERE id = v_inv.network_id;

  IF EXISTS (
    SELECT 1
    FROM public.care_network_members existing
    WHERE existing.network_id = v_inv.network_id
      AND existing.user_id = v_uid
      AND existing.status = 'active'
  ) THEN
    DELETE FROM public.care_network_members WHERE id = v_inv.id;
    RETURN jsonb_build_object(
      'ok', true,
      'network_id', v_inv.network_id,
      'network_name', COALESCE(v_net.name, 'Care Network'),
      'already_member', true
    );
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  v_name := COALESCE(
    NULLIF(btrim(v_profile.full_name), ''),
    NULLIF(split_part(v_email, '@', 1), ''),
    v_inv.name,
    'Member'
  );
  v_avatar := NULLIF(btrim(COALESCE(v_profile.avatar_url, '')), '');

  UPDATE public.care_network_members
  SET
    user_id = v_uid,
    name = v_name,
    email = COALESCE(NULLIF(v_email, ''), email),
    avatar_url = COALESCE(v_avatar, avatar_url),
    status = 'active',
    updated_at = NOW()
  WHERE id = v_inv.id;

  RETURN jsonb_build_object(
    'ok', true,
    'network_id', v_inv.network_id,
    'network_name', COALESCE(v_net.name, 'Care Network'),
    'role', v_inv.role
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_care_network_invite(p_member_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := public.current_user_email();
  v_deleted INT := 0;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;

  DELETE FROM public.care_network_members m
  WHERE m.id = p_member_id
    AND m.status = 'invited'
    AND m.email IS NOT NULL
    AND lower(m.email) = v_email;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted > 0;
END;
$$;

GRANT EXECUTE ON FUNCTION public.current_user_email() TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_care_network_code() TO authenticated;
GRANT EXECUTE ON FUNCTION public.normalize_care_network_code(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_network_role(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_network_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_network_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_care_network_member(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_care_network_admin(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_pet(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_write_pet_care(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.can_admin_pet(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_care_network(TEXT, TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.join_care_network_by_code(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.regenerate_care_network_code(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_care_network_code(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.accept_care_network_invite(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.decline_care_network_invite(UUID) TO authenticated;

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES (Idempotent Drop + Create, Role-Scoped)
-- ==============================================================================

-- 1. Profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
DROP POLICY IF EXISTS "Care network members can view profiles" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;

CREATE POLICY "Care network members can view profiles" ON public.profiles
  FOR SELECT USING (
    auth.uid() = id
    OR public.is_care_network_member(id)
    OR EXISTS (
      SELECT 1
      FROM public.care_network_members cnm1
      JOIN public.care_network_members cnm2 ON cnm2.network_id = cnm1.network_id
      WHERE cnm1.user_id = auth.uid()
        AND cnm1.status = 'active'
        AND cnm2.user_id = public.profiles.id
        AND cnm2.status = 'active'
    )
  );
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);

-- 2. Pets (Owner: full CRUD | Admin: view + edit | Member/Viewer: view)
ALTER TABLE public.pets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own pets" ON public.pets;
DROP POLICY IF EXISTS "Care network members can view pets" ON public.pets;
DROP POLICY IF EXISTS "Users can insert own pets" ON public.pets;
DROP POLICY IF EXISTS "Care network admins can update pets" ON public.pets;
DROP POLICY IF EXISTS "Owners can delete own pets" ON public.pets;

CREATE POLICY "Care network members can view pets" ON public.pets
  FOR SELECT USING (public.can_access_pet(id));
CREATE POLICY "Users can insert own pets" ON public.pets
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Care network admins can update pets" ON public.pets
  FOR UPDATE USING (public.can_admin_pet(id))
  WITH CHECK (public.can_admin_pet(id));
CREATE POLICY "Owners can delete own pets" ON public.pets
  FOR DELETE USING (auth.uid() = user_id);

-- 3. Feeding Logs (Owner/Admin/Member can log; Viewer is read-only)
ALTER TABLE public.feeding_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own feeding logs" ON public.feeding_logs;
DROP POLICY IF EXISTS "Care network can view feeding logs" ON public.feeding_logs;
DROP POLICY IF EXISTS "Care network can insert feeding logs" ON public.feeding_logs;
DROP POLICY IF EXISTS "Care network can update feeding logs" ON public.feeding_logs;
DROP POLICY IF EXISTS "Care network can delete feeding logs" ON public.feeding_logs;

CREATE POLICY "Care network can view feeding logs" ON public.feeding_logs
  FOR SELECT USING (auth.uid() = user_id OR public.can_access_pet(pet_id));
CREATE POLICY "Care network can insert feeding logs" ON public.feeding_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.can_write_pet_care(pet_id));
CREATE POLICY "Care network can update feeding logs" ON public.feeding_logs
  FOR UPDATE USING (auth.uid() = user_id OR public.can_admin_pet(pet_id));
CREATE POLICY "Care network can delete feeding logs" ON public.feeding_logs
  FOR DELETE USING (auth.uid() = user_id OR public.can_admin_pet(pet_id));

-- 4. Foods
ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow read access to public verified foods" ON public.foods;
DROP POLICY IF EXISTS "Users can manage custom foods" ON public.foods;

CREATE POLICY "Allow read access to public verified foods" ON public.foods
  FOR SELECT USING (verified = true OR auth.uid() = user_id);
CREATE POLICY "Users can manage custom foods" ON public.foods
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 5. Care Tasks (Owner/Admin create & delete; Member can complete/snooze; Viewer read-only)
ALTER TABLE public.care_tasks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own care tasks" ON public.care_tasks;
DROP POLICY IF EXISTS "Care network can view care tasks" ON public.care_tasks;
DROP POLICY IF EXISTS "Care network admins can insert care tasks" ON public.care_tasks;
DROP POLICY IF EXISTS "Care network can update care tasks" ON public.care_tasks;
DROP POLICY IF EXISTS "Care network admins can delete care tasks" ON public.care_tasks;

CREATE POLICY "Care network can view care tasks" ON public.care_tasks
  FOR SELECT USING (auth.uid() = user_id OR public.can_access_pet(pet_id));
CREATE POLICY "Care network admins can insert care tasks" ON public.care_tasks
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.can_admin_pet(pet_id));
CREATE POLICY "Care network can update care tasks" ON public.care_tasks
  FOR UPDATE USING (auth.uid() = user_id OR public.can_write_pet_care(pet_id));
CREATE POLICY "Care network admins can delete care tasks" ON public.care_tasks
  FOR DELETE USING (auth.uid() = user_id OR public.can_admin_pet(pet_id));

-- 6. Hydration Logs (Owner/Admin/Member can log; Viewer read-only)
ALTER TABLE public.hydration_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own hydration logs" ON public.hydration_logs;
DROP POLICY IF EXISTS "Care network can view hydration logs" ON public.hydration_logs;
DROP POLICY IF EXISTS "Care network can insert hydration logs" ON public.hydration_logs;
DROP POLICY IF EXISTS "Care network can delete hydration logs" ON public.hydration_logs;

CREATE POLICY "Care network can view hydration logs" ON public.hydration_logs
  FOR SELECT USING (auth.uid() = user_id OR public.can_access_pet(pet_id));
CREATE POLICY "Care network can insert hydration logs" ON public.hydration_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.can_write_pet_care(pet_id));
CREATE POLICY "Care network can delete hydration logs" ON public.hydration_logs
  FOR DELETE USING (auth.uid() = user_id OR public.can_admin_pet(pet_id));

-- 7. Weight Logs (Owner/Admin/Member can log; Viewer read-only)
ALTER TABLE public.weight_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own weight logs" ON public.weight_logs;
DROP POLICY IF EXISTS "Care network can view weight logs" ON public.weight_logs;
DROP POLICY IF EXISTS "Care network can insert weight logs" ON public.weight_logs;
DROP POLICY IF EXISTS "Care network can delete weight logs" ON public.weight_logs;

CREATE POLICY "Care network can view weight logs" ON public.weight_logs
  FOR SELECT USING (auth.uid() = user_id OR public.can_access_pet(pet_id));
CREATE POLICY "Care network can insert weight logs" ON public.weight_logs
  FOR INSERT WITH CHECK (auth.uid() = user_id AND public.can_write_pet_care(pet_id));
CREATE POLICY "Care network can delete weight logs" ON public.weight_logs
  FOR DELETE USING (auth.uid() = user_id OR public.can_admin_pet(pet_id));

-- 8. Care Networks, Care Network Members & Connected Pets
ALTER TABLE public.care_networks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members and invitees can view care networks" ON public.care_networks;
DROP POLICY IF EXISTS "Authenticated users can create care networks" ON public.care_networks;
DROP POLICY IF EXISTS "Network owners and admins can update care networks" ON public.care_networks;
DROP POLICY IF EXISTS "Network owners can delete care networks" ON public.care_networks;

CREATE POLICY "Members and invitees can view care networks" ON public.care_networks
  FOR SELECT USING (
    owner_id = auth.uid()
    OR public.is_network_member(id)
    OR EXISTS (
      SELECT 1 FROM public.care_network_members cnm
      WHERE cnm.network_id = public.care_networks.id
        AND cnm.status = 'invited'
        AND cnm.email IS NOT NULL
        AND lower(cnm.email) = public.current_user_email()
    )
  );
CREATE POLICY "Authenticated users can create care networks" ON public.care_networks
  FOR INSERT WITH CHECK (auth.uid() = owner_id);
CREATE POLICY "Network owners and admins can update care networks" ON public.care_networks
  FOR UPDATE USING (public.is_network_admin(id))
  WITH CHECK (public.is_network_admin(id));
CREATE POLICY "Network owners can delete care networks" ON public.care_networks
  FOR DELETE USING (auth.uid() = owner_id);

ALTER TABLE public.care_network_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members can view network roster and own invites" ON public.care_network_members;
DROP POLICY IF EXISTS "Network admins can invite members" ON public.care_network_members;
DROP POLICY IF EXISTS "Network admins can update member roles" ON public.care_network_members;
DROP POLICY IF EXISTS "Authorized members can remove or leave network" ON public.care_network_members;

CREATE POLICY "Members can view network roster and own invites" ON public.care_network_members
  FOR SELECT USING (
    public.is_network_member(network_id)
    OR user_id = auth.uid()
    OR (status = 'invited' AND email IS NOT NULL AND lower(email) = public.current_user_email())
  );
CREATE POLICY "Network admins can invite members" ON public.care_network_members
  FOR INSERT WITH CHECK (public.is_network_admin(network_id));
CREATE POLICY "Network admins can update member roles" ON public.care_network_members
  FOR UPDATE USING (
    public.get_network_role(network_id) = 'owner'
    OR (public.get_network_role(network_id) = 'admin' AND role NOT IN ('owner', 'admin'))
  );
CREATE POLICY "Authorized members can remove or leave network" ON public.care_network_members
  FOR DELETE USING (
    (public.get_network_role(network_id) = 'owner' AND role <> 'owner')
    OR (public.get_network_role(network_id) = 'admin' AND role NOT IN ('owner', 'admin'))
    OR (user_id = auth.uid() AND role <> 'owner')
    OR (status = 'invited' AND email IS NOT NULL AND lower(email) = public.current_user_email())
  );

ALTER TABLE public.care_network_pets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members can view network pets" ON public.care_network_pets;
DROP POLICY IF EXISTS "Network admins can connect pets" ON public.care_network_pets;
DROP POLICY IF EXISTS "Network admins can disconnect pets" ON public.care_network_pets;

CREATE POLICY "Members can view network pets" ON public.care_network_pets
  FOR SELECT USING (public.is_network_member(network_id));
CREATE POLICY "Network admins can connect pets" ON public.care_network_pets
  FOR INSERT WITH CHECK (
    public.is_network_admin(network_id) AND public.can_admin_pet(pet_id)
  );
CREATE POLICY "Network admins can disconnect pets" ON public.care_network_pets
  FOR DELETE USING (
    public.is_network_admin(network_id) OR EXISTS (
      SELECT 1 FROM public.pets p WHERE p.id = pet_id AND p.user_id = auth.uid()
    )
  );

-- Legacy Household Members policies preserved
ALTER TABLE public.household_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own household members" ON public.household_members;
DROP POLICY IF EXISTS "Care network can view members and own invites" ON public.household_members;
DROP POLICY IF EXISTS "Care network admins can invite members" ON public.household_members;
DROP POLICY IF EXISTS "Care network admins can update members" ON public.household_members;
DROP POLICY IF EXISTS "Care network members can remove or leave" ON public.household_members;

CREATE POLICY "Care network can view members and own invites" ON public.household_members
  FOR SELECT USING (
    public.is_care_network_member(user_id)
    OR member_user_id = auth.uid()
    OR (status = 'invited' AND email IS NOT NULL AND lower(email) = public.current_user_email())
  );
CREATE POLICY "Care network admins can invite members" ON public.household_members
  FOR INSERT WITH CHECK (public.is_care_network_admin(user_id));
CREATE POLICY "Care network admins can update members" ON public.household_members
  FOR UPDATE USING (public.is_care_network_admin(user_id));
CREATE POLICY "Care network members can remove or leave" ON public.household_members
  FOR DELETE USING (
    auth.uid() = user_id
    OR (public.is_care_network_admin(user_id) AND is_owner = false AND role NOT IN ('owner', 'admin'))
    OR member_user_id = auth.uid()
    OR (status = 'invited' AND email IS NOT NULL AND lower(email) = public.current_user_email())
  );

-- 9. Chat Conversations
ALTER TABLE public.chat_conversations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can manage own chat conversations" ON public.chat_conversations;
CREATE POLICY "Users can manage own chat conversations" ON public.chat_conversations
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 10. Vets Directory
ALTER TABLE public.vets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public read access to verified vets" ON public.vets;
DROP POLICY IF EXISTS "Authenticated users can insert vets" ON public.vets;

CREATE POLICY "Allow public read access to verified vets" ON public.vets
  FOR SELECT USING (true);
CREATE POLICY "Authenticated users can insert vets" ON public.vets
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

-- ==============================================================================
-- STORAGE BUCKETS & OWNER-SCOPED POLICIES
-- ==============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('pet-avatars', 'pet-avatars', true),
  ('food-scans', 'food-scans', false)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "Public can view pet avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload pet avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can update and delete pet avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can manage own pet avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can manage own food scans" ON storage.objects;

CREATE POLICY "Public can view pet avatars" ON storage.objects
  FOR SELECT USING (bucket_id = 'pet-avatars');

CREATE POLICY "Users can manage own pet avatars" ON storage.objects
  FOR ALL USING (
    bucket_id = 'pet-avatars' AND
    auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'pet-avatars' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can manage own food scans" ON storage.objects
  FOR ALL USING (
    bucket_id = 'food-scans' AND
    auth.uid()::text = (storage.foldername(name))[1]
  )
  WITH CHECK (
    bucket_id = 'food-scans' AND
    auth.uid()::text = (storage.foldername(name))[1]
  );

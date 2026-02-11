-- FILE: supabase/migrations/001_initial_schema.sql
-- Complete database schema for KeyGuardius
-- Run this in Supabase SQL Editor

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- PROFILES TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT username_length CHECK (char_length(username) >= 3 AND char_length(username) <= 30),
  CONSTRAINT username_format CHECK (username ~ '^[a-z0-9_-]+$')
);

CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles(username);

ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Profiles are viewable by everyone"
  ON profiles FOR SELECT USING (true);

CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE USING (auth.uid() = id);

-- ============================================================================
-- SCRIPTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS scripts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  game_name TEXT,
  is_public BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT title_length CHECK (char_length(title) >= 1 AND char_length(title) <= 200)
);

CREATE INDEX IF NOT EXISTS idx_scripts_user_id ON scripts(user_id);
CREATE INDEX IF NOT EXISTS idx_scripts_is_public ON scripts(is_public);

ALTER TABLE scripts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public scripts viewable by everyone"
  ON scripts FOR SELECT USING (is_public = true);

CREATE POLICY "Users can view own scripts"
  ON scripts FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own scripts"
  ON scripts FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own scripts"
  ON scripts FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own scripts"
  ON scripts FOR DELETE USING (auth.uid() = user_id);

-- ============================================================================
-- CHECKPOINTS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS checkpoints (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  script_id UUID NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('lootlabs', 'linkvertise', 'workink')),
  destination_url TEXT NOT NULL,
  label TEXT NOT NULL DEFAULT 'Complete Step',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT unique_script_step UNIQUE (script_id, step_order),
  CONSTRAINT valid_url CHECK (destination_url ~ '^https?://')
);

CREATE INDEX IF NOT EXISTS idx_checkpoints_script_id ON checkpoints(script_id);
CREATE INDEX IF NOT EXISTS idx_checkpoints_step_order ON checkpoints(script_id, step_order);

ALTER TABLE checkpoints ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Checkpoints viewable for public scripts"
  ON checkpoints FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM scripts 
      WHERE scripts.id = checkpoints.script_id 
      AND scripts.is_public = true
    )
  );

CREATE POLICY "Users can view own checkpoints"
  ON checkpoints FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own checkpoints"
  ON checkpoints FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own checkpoints"
  ON checkpoints FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own checkpoints"
  ON checkpoints FOR DELETE USING (auth.uid() = user_id);

-- ============================================================================
-- CHECKPOINT_COMPLETIONS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS checkpoint_completions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  checkpoint_id UUID NOT NULL REFERENCES checkpoints(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL,
  hwid TEXT,
  completed_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT unique_completion UNIQUE (checkpoint_id, session_token)
);

CREATE INDEX IF NOT EXISTS idx_completions_checkpoint ON checkpoint_completions(checkpoint_id);
CREATE INDEX IF NOT EXISTS idx_completions_session ON checkpoint_completions(session_token);

ALTER TABLE checkpoint_completions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Completions viewable by everyone"
  ON checkpoint_completions FOR SELECT USING (true);

CREATE POLICY "Anyone can insert completions"
  ON checkpoint_completions FOR INSERT WITH CHECK (true);

-- ============================================================================
-- GENERATED_KEYS TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS generated_keys (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  script_id UUID NOT NULL REFERENCES scripts(id) ON DELETE CASCADE,
  key_value TEXT NOT NULL,
  session_token TEXT NOT NULL,
  hwid TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  
  CONSTRAINT unique_key_value UNIQUE (key_value),
  CONSTRAINT unique_session_key UNIQUE (script_id, session_token)
);

CREATE INDEX IF NOT EXISTS idx_keys_script_id ON generated_keys(script_id);
CREATE INDEX IF NOT EXISTS idx_keys_key_value ON generated_keys(key_value);
CREATE INDEX IF NOT EXISTS idx_keys_expires_at ON generated_keys(expires_at);

ALTER TABLE generated_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Keys viewable by everyone for validation"
  ON generated_keys FOR SELECT USING (true);

CREATE POLICY "Anyone can insert keys"
  ON generated_keys FOR INSERT WITH CHECK (true);

-- ============================================================================
-- FUNCTIONS & TRIGGERS
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_profiles_updated_at ON profiles;
CREATE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_scripts_updated_at ON scripts;
CREATE TRIGGER update_scripts_updated_at
  BEFORE UPDATE ON scripts
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, username, display_name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'user' || substring(NEW.id::text from 1 for 8)),
    COALESCE(NEW.raw_user_meta_data->>'display_name', 'User')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- CLEANUP FUNCTION
-- ============================================================================

CREATE OR REPLACE FUNCTION clean_expired_keys()
RETURNS void AS $$
BEGIN
  DELETE FROM generated_keys WHERE expires_at < NOW();
  DELETE FROM checkpoint_completions WHERE completed_at < NOW() - INTERVAL '48 hours';
END;
$$ LANGUAGE plpgsql;

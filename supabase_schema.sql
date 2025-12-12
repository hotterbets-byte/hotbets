-- Supabase/Postgres schema for HOTBET
-- Run this in Supabase SQL editor

-- Enable extension for gen_random_uuid (if not available)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  fixture_id text,
  prediction jsonb,
  created_at timestamptz DEFAULT now(),
  resolved boolean DEFAULT false,
  result jsonb
);

CREATE INDEX IF NOT EXISTS idx_predictions_user ON predictions(user_id);

CREATE TABLE IF NOT EXISTS leaderboard (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  score numeric DEFAULT 0,
  updated_at timestamptz DEFAULT now()
);

-- Optional sessions table if you want DB-backed sessions
CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  token text UNIQUE,
  created_at timestamptz DEFAULT now(),
  expires_at timestamptz
);

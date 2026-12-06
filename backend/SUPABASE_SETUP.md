# LearnMate (LNM) — Supabase Database & Auth Setup Guide

This guide configures Supabase PostgreSQL, Supabase Authentication, and Row Level Security (RLS) for the LearnMate FastAPI backend without hardcoding or sharing secrets.

---

## 1. Create the Supabase Project

1. Go to https://supabase.com/dashboard and create a new project (for example `learnmate-lnm`).
2. Wait for the PostgreSQL database to finish provisioning.

---

## 2. Apply SQL Migrations

Open **SQL Editor** in your Supabase Dashboard and execute the migration scripts in exact order:

1. [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql)  
   Creates all 12 normalized tables, foreign keys, `CHECK` constraints, unique keys, performance indexes, and `updated_at` triggers.
2. [`supabase/migrations/002_rls_and_auth_triggers.sql`](supabase/migrations/002_rls_and_auth_triggers.sql)  
   Enables Row Level Security (RLS) on all tables, revokes anonymous access, attaches strict `auth.uid()` isolation policies, and sets up the `handle_new_user()` trigger on `auth.users`.

*(If you use the Supabase CLI locally, you can alternatively run `supabase db push` from `backend/`.)*

---

## 3. Configure Authentication Providers & Settings

1. In Supabase Dashboard, go to **Authentication → Providers → Email**.
2. Ensure **Enable Email provider** is enabled.
3. For local API testing (`POST /api/auth/register` immediately issuing an `access_token`), you may optionally disable **Confirm email** under **Authentication → Providers → Email** during development (keep it enabled in production).

---

## 4. Set Environment Variables in `backend/.env`

Copy `.env.example` to `.env` if you have not already, and populate values from **Project Settings → API** in Supabase:

- `SUPABASE_URL`: Project URL (`https://<project-ref>.supabase.co`)
- `SUPABASE_ANON_KEY`: Project `anon` / `publishable` key
- `SUPABASE_SERVICE_ROLE_KEY`: Backend-only `service_role` secret (**never** add to Vercel frontend or `VITE_*` variables)
- `SUPABASE_JWT_SECRET`: Required only if your project uses legacy `HS256` JWT signing; leave blank for modern asymmetric JWKS (`ES256` / `RS256`), which the backend verifies automatically via `{SUPABASE_URL}/auth/v1/.well-known/jwks.json`.

Ensure `backend/.env` remains listed in `.gitignore` and never commit it to Git.

---

## 5. Verify Connection & Run Tests

1. Start Uvicorn from `backend/`:
   ```powershell
   .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000
   ```
2. Check `GET http://127.0.0.1:8000/api/health`: confirm `"supabase_configured": true` and `"persistence_mode": "supabase_postgresql"`.
3. Run the automated backend test suite:
   ```powershell
   .\.venv\Scripts\python.exe -m unittest discover -s tests -v
   ```
4. To verify live Supabase cloud Auth + PostgreSQL + RLS isolation end-to-end with two isolated temporary student accounts, run:
   ```powershell
   .\.venv\Scripts\python.exe scripts/verify_live_supabase.py
   ```

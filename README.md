# LearnMate (LNM) — Personalized Academic Mentor for B.Tech CSE

LearnMate (LNM) is a research-grounded, AI-powered personalized learning platform designed to assess how a student thinks, diagnose conceptual knowledge gaps, guide with Socratic scaffolding, verify genuine understanding, and track multi-user progress securely.

---

## Core Architecture

- **Frontend (`src/`):** React 19, TypeScript, Vite, Tailwind CSS, `react-router-dom`, KaTeX (`MarkdownMath`), Mermaid.js (`MermaidDiagram`), and Recharts.
  - Five primary destinations: **Home** (`/`), **Learn** (`/learn`), **Subjects** (`/subjects`), **Practice** (`/practice`), **Progress** (`/progress`), plus secondary **Labs** (`Code Autopsy`, `Slip Mode`, `Revision Rescue`) and **Account Settings** (`/settings`).
  - Multilingual UI & tutor language selection: **English (`EN`)**, **Hindi (`हिं`)**, and **Marathi (`मर`)**.
- **Backend (`backend/`):** Python 3.12 + FastAPI (`app/main.py`) wrapping the preserved Python tutoring intelligence (`backend/learnmate_engine/tutor_core.py` & `visual_engine.py`), powered by Google Gemini (`google-genai`).
- **Database & Auth (`backend/supabase/`):** Normalized 12-table Supabase PostgreSQL schema (`001_initial_schema.sql`), strict PostgreSQL Row Level Security policies (`002_rls_and_auth_triggers.sql`), and JWT verification (`HS256` & JWKS `RS256`/`ES256`).

---

## Folder Structure

```text
learnmate-lnm/
├── src/                        # React + TypeScript frontend
│   ├── components/             # AppShell, AuthModal, VisualStudioModal, Primitives, MarkdownMath, MermaidDiagram
│   ├── context/                # AppStateContext (API-backed auth & learning state)
│   ├── i18n/                   # EN / HI / MR translations
│   ├── pages/                  # HomePage, LearnPage, SubjectsPage, PracticePage, ProgressPage, SettingsPage, Labs
│   └── services/               # Unified FastAPI client (learnmateApi.ts) & curriculum definitions
├── backend/                    # Python FastAPI service
│   ├── app/                    # FastAPI app, routes (/api/health, /api/auth/*, /api/tutor/*, /api/learning/*)
│   ├── learnmate_engine/       # Preserved Gemini AI tutoring engine & Mermaid/table visual engine
│   ├── supabase/migrations/    # 001_initial_schema.sql & 002_rls_and_auth_triggers.sql
│   ├── scripts/                # Live Supabase verification script
│   ├── tests/                  # Phase A, B & C automated unittest suite
│   ├── requirements.txt
│   └── SUPABASE_SETUP.md
├── render.yaml                 # Render Web Service Blueprint for FastAPI backend
├── vercel.json                 # Vercel SPA build & rewrite configuration
├── .env.example                # Frontend env template (VITE_API_BASE_URL)
└── package.json
```

---

## Local Development

### 1. Backend (`http://127.0.0.1:8000`)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements.txt
Copy-Item .env.example .env   # Populate GEMINI_API_KEY and Supabase keys locally
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend (`http://localhost:5173`)

```powershell
npm install
npm run dev -- --port 5173 --strictPort
```

Vite proxies `/api/*` requests to `http://127.0.0.1:8000` during local development (`vite.config.ts`).

---

## Automated Verification

```powershell
# Frontend lint & production build
npm run lint
npm run build

# Backend tests (Phase A AI engine, Phase B API, Phase C Auth/Persistence/RLS & 3-way practice)
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

---

## Production Deployment

1. **Supabase:** Run `backend/supabase/migrations/001_initial_schema.sql` and `002_rls_and_auth_triggers.sql` in the Supabase SQL Editor (see `backend/SUPABASE_SETUP.md`).
2. **Backend (Render):** Deploy `render.yaml` (root directory `backend`), configure `GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and set `CORS_ORIGINS=https://learnmate-lnm.vercel.app`.
3. **Frontend (Vercel):** Set `VITE_API_BASE_URL` to the public Render backend URL (`https://<your-render-service>.onrender.com`) in Vercel Environment Variables and deploy to `https://learnmate-lnm.vercel.app/`.

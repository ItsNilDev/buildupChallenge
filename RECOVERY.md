# NabzModir AI (BuildUp Challenge) — Recovery & Rebuild Blueprint

## 1. Project Location, Repository & Runtime
- **Local Permanent Path:** `C:\Users\wwwmo\.gemini\antigravity\scratch\buildup-starter`
- **GitHub Remote:** `https://github.com/ItsNilDev/buildupChallenge` (unified `main` branch integrating `feat/backend-engine`, `feat/frontend-core`, and `feat/data-report-demo`)
- **Backend Runtime:** Python `3.11+` (`backend/.venv`, FastAPI + Uvicorn + Pandas + OpenAI SDK + Pydantic + SQLite WAL)
- **Frontend Runtime:** Node.js `24+` (React 18 + Vite 6 + Tailwind CSS 4 + Recharts + offline `@fontsource/vazirmatn`)
- **Public Tunnel Binary:** `tools\cloudflared.exe` (Cloudflare Quick Tunnel, ignored in Git)
- **Pitch Deck:** `pitch-deck\slides.html` (7 offline Persian slides, printable to PDF with `Ctrl+P`)

## 2. Environment Variables (`backend/.env`)
Never commit `backend/.env` (ignored in `.gitignore`). Template lives in `backend/.env.example`:
- `AI_BASE_URL` (default: `https://api.avalai.ir/v1`)
- `AI_API_KEY` (secret — fill with AvalAI key when going live)
- `AI_MODEL` (default: `gpt-4o-mini`)
- `MOCK_MODE` (`true` for deterministic offline smart mode; set `false` once `AI_API_KEY` is configured)
- `AUTO_FALLBACK_ON_ERROR` (`true` — automatically falls back safely if Wi-Fi/API drops mid-demo)
- `BACKEND_HOST` (default: `0.0.0.0`)
- `BACKEND_PORT` (default: `8000`)
- `DB_PATH` (default: `data/app.db`)

## 3. Rebuild From Scratch
```powershell
git clone https://github.com/ItsNilDev/buildupChallenge.git
cd buildupChallenge

# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env

# Frontend
cd ..\frontend
npm install
npm run build
```

## 4. Run Commands & Ports
- **Unified Production/Demo Server (recommended):**
  - Run `cd backend && .\.venv\Scripts\uvicorn.exe app.main:app --host 0.0.0.0 --port 8000`
  - Serves both the built React SPA (`frontend/dist`) and FastAPI API at `http://localhost:8000` (`/api/health`, `/docs`).
- **Dev mode (one-click):** double-click `start.bat` (Backend `:8000` + Vite `:5173`).
- **Public HTTPS demo link for judges:** double-click `demo-public-tunnel.bat` (builds `frontend/dist`, runs port `8000`, opens `*.trycloudflare.com` via `tools\cloudflared.exe`).

## 5. Verification Commands
```powershell
.\backend\.venv\Scripts\python.exe backend\test_api.py
.\backend\.venv\Scripts\python.exe backend\tests\test_part3_assets.py
.\backend\.venv\Scripts\python.exe scripts\e2e_smoke_test.py http://127.0.0.1:8000
```

## 6. Database Backup & Restore (SQLite WAL)
- Active database: `backend\data\app.db` (WAL mode enabled; auto-seeded from `backend/app/seed_data/*.json`).
- Always back up via Python's SQLite Backup API:
```powershell
cd backend
.\.venv\Scripts\python.exe -c "from pathlib import Path; from app.db import backup_db; print(backup_db(Path('data/backup_app.db')))"
```
- To re-seed fresh from `backend/app/seed_data/*.json`, stop uvicorn, remove `backend\data\app.db*`, and restart.

## 7. Off-Site Sync Status
- Synced to `https://github.com/ItsNilDev/buildupChallenge` (`main` branch). Secrets (`.env`), virtualenvs (`.venv`), `node_modules/`, `dist/`, `.db` files, and `tools/*.exe` are excluded via `.gitignore`.

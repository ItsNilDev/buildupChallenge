# ModirYar AI (BuildUp Challenge) — Recovery & Rebuild Blueprint

## 1. Project Location, Repository & Runtime
- **Local Permanent Path:** `C:\Users\wwwmo\.gemini\antigravity\scratch\buildup-starter`
- **GitHub Remote:** `https://github.com/ItsNilDev/buildupChallenge` (`main` branch — unified ModirYar Ops + ModirYar AI + full security/accounting/UX audit fixes)
- **Backend Runtime:** Python `3.11+` (`backend/.venv`, FastAPI + Uvicorn + Pandas + OpenAI SDK + Pydantic + SQLite WAL)
- **Frontend Runtime:** Node.js `24+` (React 18 + Vite 6 with route/vendor code-splitting + Tailwind CSS 4 + Recharts + offline `@fontsource/vazirmatn`)
- **Public Tunnel Binary:** `tools\cloudflared.exe` (Cloudflare Quick Tunnel, ignored in Git)
- **Pitch Deck:** `pitch-deck\slides.html` (offline Persian slides, responsive + landscape print CSS)

## 2. Environment Variables (`backend/.env`)
Never commit `backend/.env` (ignored in `.gitignore`). Template lives in `backend/.env.example`:
- `AI_BASE_URL` (default: `https://api.avalai.ir/v1` — enforced against HTTPS provider allowlist)
- `AI_API_KEY` (secret — AvalAI key for live AI mode)
- `AI_MODEL` (default: `gpt-6.1-terra`; also verified: `gpt-5.4-mini`, `deepseek-v4.1-flash`, `claude-sonnet-5-6`)
- `MOCK_MODE` (`true` for deterministic offline smart mode; `false` for live AvalAI)
- `AUTO_FALLBACK_ON_ERROR` (`true` — zero-crash deterministic fallback if Wi-Fi/API drops)
- `BACKEND_HOST` (default: `127.0.0.1` — safe loopback binding; works with both localhost and `cloudflared`)
- `BACKEND_PORT` (default: `8000`)
- `DB_PATH` (default: `data/app.db`)
- `ADMIN_TOKEN` (optional — when set, requires `X-Admin-Token` or `Authorization: Bearer <token>` on mutating/settings endpoints)
- `CORS_ALLOW_ORIGINS` (optional CSV list of allowed CORS origins; defaults to localhost/127.0.0.1 on ports 5173 & 8000)
- `ALLOWED_AI_HOSTS` (optional extra HTTPS hostnames permitted for custom AI endpoints)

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
  - Run `cd backend; .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000`
  - Serves both the code-split React SPA (`frontend/dist`) and FastAPI API at `http://127.0.0.1:8000` (`/api/health`, `/docs`).
- **Dev mode (one-click):** double-click `start.bat` (Backend `:8000` + Vite `:5173`).
- **Public HTTPS demo link for judges:** double-click `demo-public-tunnel.bat` (builds `frontend/dist`, binds `127.0.0.1:8000`, opens `*.trycloudflare.com` via `tools\cloudflared.exe`).

## 5. Verification Commands
```powershell
.\backend\.venv\Scripts\python.exe backend\test_api.py
.\backend\.venv\Scripts\python.exe backend\tests\test_part3_assets.py
.\backend\.venv\Scripts\python.exe backend\tests\test_audit_fixes.py
.\backend\.venv\Scripts\python.exe scripts\e2e_smoke_test.py http://127.0.0.1:8000
```

## 6. Database Backup & Restore (SQLite WAL)
- Active database: `backend\data\app.db` (WAL mode, schema v2, `busy_timeout=5000`, stores both ModirYar AI workspaces AND `ops_snapshots` persistence for ModirYar Ops).
- Always back up via Python's SQLite Backup API:
```powershell
cd backend
.\.venv\Scripts\python.exe -c "from pathlib import Path; from app.db import backup_db; print(backup_db(Path('data/backup_app.db')))"
```
- To re-seed fresh from `backend/app/seed_data/*.json` and `backend/app/ops_data/*.csv`, stop uvicorn, remove `backend\data\app.db*`, and restart.

## 7. Off-Site Sync Status
- Synced to `https://github.com/ItsNilDev/buildupChallenge` (`main` branch). Secrets (`.env`), virtualenvs (`.venv`), `node_modules/`, `dist/`, `.db*` files, and `tools/*.exe` are strictly excluded via `.gitignore`.

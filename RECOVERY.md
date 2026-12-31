# BuildUp Starter — Recovery & Rebuild Blueprint

## 1. Project Location & Runtime
- **Local Permanent Path:** `C:\Users\wwwmo\.gemini\antigravity\scratch\buildup-starter`
- **Backend Runtime:** Python `3.11+` (`backend/.venv`, FastAPI + Uvicorn)
- **Frontend Runtime:** Node.js `24+` (React 18 + Vite 6 + Tailwind CSS 4 + offline `@fontsource/vazirmatn`)
- **Public Tunnel Binary:** `tools\cloudflared.exe` (Cloudflare Quick Tunnel, no account required)
- **Pitch Deck Template:** `pitch-deck\slides.html` (offline Vazirmatn font via `frontend/node_modules`, printable to PDF with `Ctrl+P`)

## 2. Environment Variables (`backend/.env`)
Never commit `backend/.env` (ignored in `.gitignore`). Template lives in `backend/.env.example`:
- `AI_BASE_URL` (default: `https://api.avalai.ir/v1`)
- `AI_API_KEY` (secret — fill on competition day)
- `AI_MODEL` (default: `gpt-4o-mini`)
- `MOCK_MODE` (`true` for offline demo, set `false` once `AI_API_KEY` is configured)
- `AUTO_FALLBACK_ON_ERROR` (`true` — falls back safely to mock response if Wi-Fi/API drops mid-demo)
- `BACKEND_HOST` (default: `0.0.0.0`)
- `BACKEND_PORT` (default: `8000`)
- `DB_PATH` (default: `data/app.db`)

## 3. Rebuild From Scratch
```powershell
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
Copy-Item .env.example .env

# Frontend
cd ..\frontend
npm install
```

## 4. Run Commands & Ports
- **Dev mode (one-click):** double-click `start.bat`
  - Backend: `http://localhost:8000` (`/api/health`)
  - Frontend: `http://localhost:5173` (proxies `/api` to `127.0.0.1:8000`)
- **Unified build + public HTTPS demo link:** double-click `demo-public-tunnel.bat`
  - Builds `frontend/dist`, serves both UI and API on port `8000`, and opens a `*.trycloudflare.com` tunnel via `tools\cloudflared.exe`.

## 5. Database Backup & Restore (SQLite WAL)
- Active database: `backend\data\app.db` (WAL mode enabled).
- Always back up using Python's SQLite Backup API (never raw copy while running):
```powershell
cd backend
.\.venv\Scripts\python.exe -c "from pathlib import Path; from app.db import backup_db; print(backup_db(Path('data/backup_app.db')))"
```
- To restore, stop the backend process, replace `backend\data\app.db` (and remove any stale `.db-wal`/`.db-shm` files), and restart.

## 6. Off-Site Sync Note
- Not yet pushed to a remote Git repository. Recommended before/during the competition: initialize Git (`git init`) and push to a **private** GitHub repository for team sharing (excluding `.env`, `.venv/`, `node_modules/`, and `data/*.db`).

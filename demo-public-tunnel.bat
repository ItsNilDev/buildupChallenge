@echo off
chcp 65001 >nul
title BuildUp Public Demo Tunnel
cd /d "%~dp0"

echo [1/3] Building frontend bundle...
cd /d "%~dp0frontend"
call npm run build
if errorlevel 1 (
  echo Frontend build failed!
  pause
  exit /b 1
)

echo [2/3] Starting unified server on port 8000...
start "BuildUp Unified Server (8000)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000"
timeout /t 2 /nobreak >nul

echo [3/3] Opening temporary Cloudflare public HTTPS link...
echo Share the trycloudflare.com URL below with the judges!
echo.
"%~dp0tools\cloudflared.exe" tunnel --url http://localhost:8000
pause

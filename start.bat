@echo off
chcp 65001 >nul
title BuildUp Starter - Dev Launcher
cd /d "%~dp0"

echo ============================================
echo   BuildUp Challenge Starter - Starting...
echo ============================================

start "BuildUp Backend (8000)" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\uvicorn.exe app.main:app --reload --host 0.0.0.0 --port 8000"
timeout /t 2 /nobreak >nul
start "BuildUp Frontend (5173)" cmd /k "cd /d "%~dp0frontend" && npm run dev"
timeout /t 3 /nobreak >nul
start "" "http://localhost:5173"

echo.
echo Backend : http://localhost:8000/api/health
echo Frontend: http://localhost:5173
echo.
pause

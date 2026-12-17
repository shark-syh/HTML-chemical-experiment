@echo off
setlocal
cd /d "%~dp0web" || exit /b 1
where npm.cmd >nul 2>&1
if errorlevel 1 (
  echo Please install Node.js with npm and try again.
  pause
  exit /b 1
)
if not exist "node_modules\.bin\vite.cmd" (
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
call npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort --open
if errorlevel 1 (
  echo If the server is already running, open http://127.0.0.1:5173/
  pause
  exit /b 1
)

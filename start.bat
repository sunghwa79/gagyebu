@echo off
setlocal enabledelayedexpansion
cd /d "%~dp0"
set PORT=5173
set URL=http://127.0.0.1:%PORT%/

echo [gagyebu] cleaning up existing server...
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>&1
)

if not exist "node_modules" (
  echo [gagyebu] installing dependencies...
  call npm install
)

echo.
echo ============================================
echo   Woori Gagyebu - service starting
echo   Open in browser:  %URL%
echo   ( use 127.0.0.1 , NOT localhost )
echo   ( stop: run stop.bat  or  Ctrl+C )
echo ============================================
echo.

REM open browser at 127.0.0.1 after a short delay (server binds to 127.0.0.1 via vite.config.js)
start "" cmd /c "timeout /t 3 >nul & start %URL%"

call npx vite

endlocal

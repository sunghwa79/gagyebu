@echo off
setlocal enabledelayedexpansion
set PORT=5173

echo [gagyebu] stopping server on port %PORT%...

set FOUND=0
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":%PORT% " ^| findstr "LISTENING"') do (
  taskkill /F /PID %%p >nul 2>&1
  echo   killed PID %%p
  set FOUND=1
)

if "!FOUND!"=="0" (
  echo   no running server found.
) else (
  echo [gagyebu] service stopped.
)

endlocal
echo.
pause

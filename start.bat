@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ======================================
echo    Personal Page — Local Server
echo ======================================
echo.

:: Check Python
python --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Python not found.
    echo Please install Python from https://www.python.org/downloads/
    echo Make sure to check "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)

echo Starting server at http://127.0.0.1:8080 ...
echo.

:: Brief pause to ensure server starts before browser opens
timeout /t 1 /nobreak >nul
start "" http://127.0.0.1:8080

echo Press Ctrl+C to stop the server.
echo.

python server.py

pause

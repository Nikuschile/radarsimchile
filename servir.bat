@echo off
title SCEL ATC Radar ? Servidor
echo ============================================
echo  SCEL ATC Radar ? Servidor Local
echo ============================================
echo.
echo  Abre el radar en tu navegador:
echo  http://localhost:8000/SCEL_ATC_Radar.html
echo.
echo  Fuentes ADS-B:
echo    - AirNav RadarBox (/live/airnav) -- cobertura Chile
echo    - adsb.fi (/live/adsbfi) -- 250 NM sin key
echo    - adsb.lol (/live/chile)
echo    - OpenSky (/live/opensky) -- 250 NM, 1 credito/10 min
echo    - Flightradar24 (/live/fr24)
echo.
echo  Ctrl+C para detener
echo ============================================
echo.

rem Prefer Windows Python; fall back to WSL Python if the Store stub is broken.
python -c "import sys" >nul 2>nul
if %errorlevel%==0 (
    python -u server.py
    exit /b %errorlevel%
)

where wsl >nul 2>nul
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Python no encontrado y WSL no esta disponible.
    echo Instala Python desde https://www.python.org/
    echo o abre el HTML directo sin trafico en vivo.
    pause
    exit /b 1
)

set "APPDIR=%~dp0"
set "APPDIR=%APPDIR:\=\\%"
for /f "delims=" %%i in ('wsl wslpath -a "%APPDIR%"') do set "WSLDIR=%%i"
echo [INFO] Usando Python de WSL en %WSLDIR%
wsl bash -lc "cd '%WSLDIR%' && python3 -u server.py"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] No se pudo iniciar server.py en WSL.
    pause
)
exit /b %errorlevel%

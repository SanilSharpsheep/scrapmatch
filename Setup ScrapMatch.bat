@echo off
title ScrapMatch setup
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Get the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node -e "const v=process.versions.node.split('.').map(Number);process.exit((v[0]===22&&v[1]>=12)||v[0]>=24?0:1)"
if errorlevel 1 (
  echo ScrapMatch needs Node.js 22.12+ or 24+. Yours is:
  node -v
  echo Get the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
echo Installing what ScrapMatch needs. This can take a minute...
call npm install
if errorlevel 1 (
  echo The install failed. Check your internet connection and run this again.
  pause
  exit /b 1
)
echo Building ScrapMatch...
call npm run build
if errorlevel 1 (
  echo The build failed. Run this again, and if it still fails, send the messages above to whoever gave you ScrapMatch.
  pause
  exit /b 1
)
echo.
echo Setup finished. Starting ScrapMatch. Keep this window open while you use it. Close it to stop.
echo.
node tools\serve-build.mjs --open
if errorlevel 1 call npm run dev -- --open
pause

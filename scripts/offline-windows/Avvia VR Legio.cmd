@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Node.js non trovato. Installa Node.js 24 una volta e riapri questo file.
  pause
  exit /b 1
)
node "%~dp0avvia.mjs"
if errorlevel 1 pause

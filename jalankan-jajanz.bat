@echo off
cd /d "%~dp0"
echo Menyalakan JAJANZ MVP di http://localhost:3000 ...
start "" http://localhost:3000
node server/index.mjs
pause

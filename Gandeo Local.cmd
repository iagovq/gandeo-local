@echo off
cd /d "%~dp0"
node local\launch.mjs
if errorlevel 1 pause

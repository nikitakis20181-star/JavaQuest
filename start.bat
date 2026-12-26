@echo off
cd /d "%~dp0"
py server\app.py || python server\app.py
pause

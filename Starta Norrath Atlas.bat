@echo off
cd /d "%~dp0"
start "" http://localhost:8139/atlas/
python -m http.server 8139

@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Bygger Norrath fran din EverQuest-installation. Tar nagra minuter.
node atlas\tools\eq\build.mjs %*
pause

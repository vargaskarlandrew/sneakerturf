@echo off
cd /d "%~dp0"
call npm.cmd run staging:start
pause

@echo off
title OPD Patient Statistics Server (HIS V 3.9)
cd /d "%~dp0"
echo Starting OPD Patient Statistics Web App on http://localhost:8080 ...
echo Press Ctrl+C to stop the server.
node server\src\index.js
pause

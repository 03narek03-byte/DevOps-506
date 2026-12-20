@echo off
cd /d "%~dp0"
title Orbita - Task Manager
node server.js --open
if errorlevel 1 pause

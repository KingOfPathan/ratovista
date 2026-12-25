@echo off
title Ratovista
"%~dp0node.exe" "%~dp0app\deploy\windows\start.mjs" %*
if errorlevel 1 pause

@echo off
setlocal DisableDelayedExpansion
title DSH Offline Plugin Installer
echo DSH offline plugin installer / DSH 离线插件安装器
echo.

rem Locate Desktop even when a system Node exists but dsh is not on PATH.
set "DSH_NODE=%DSH_NODE_EXECUTABLE%"
if not defined DSH_NODE (
  for /f "usebackq delims=" %%P in (`powershell.exe -NoProfile -Command "(Get-Process -Name 'DeepSeek Harness' -ErrorAction SilentlyContinue).Path"`) do set "DSH_NODE=%%P"
)
if not defined DSH_NODE if exist "%LOCALAPPDATA%\Programs\DeepSeek Harness\DeepSeek Harness.exe" set "DSH_NODE=%LOCALAPPDATA%\Programs\DeepSeek Harness\DeepSeek Harness.exe"
if not defined DSH_NODE if exist "%ProgramFiles%\DeepSeek Harness\DeepSeek Harness.exe" set "DSH_NODE=%ProgramFiles%\DeepSeek Harness\DeepSeek Harness.exe"
if defined DSH_NODE set "DSH_NODE_EXECUTABLE=%DSH_NODE%"
if defined DSH_NODE echo Using DSH runtime: %DSH_NODE%

if defined DSH_NODE goto :useDesktop
where node.exe >nul 2>nul
if errorlevel 1 goto :useDesktop
node.exe "%~dp0install.mjs" %*
set "EXIT_CODE=%ERRORLEVEL%"
goto :finish

:useDesktop
if not defined DSH_NODE (
  echo Cannot find DSH. Start DeepSeek Harness once, then run this file again.
  echo 找不到 DSH。请先启动 DeepSeek Harness，再双击本文件。
  set "EXIT_CODE=1"
  goto :finish
)
set "ELECTRON_RUN_AS_NODE=1"
"%DSH_NODE%" "%~dp0install.mjs" %*
set "EXIT_CODE=%ERRORLEVEL%"

:finish
echo.
if not "%EXIT_CODE%"=="0" echo Installation failed. See the message above. / 安装失败，请查看上方信息。
if not defined DSH_OFFLINE_NO_PAUSE pause
exit /b %EXIT_CODE%

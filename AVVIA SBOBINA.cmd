@echo off
setlocal
if not exist "%~dp0dist\Sbobina\Sbobina.exe" (
  echo Sbobina.exe non trovato in dist\Sbobina\Sbobina.exe
  pause
  exit /b 1
)
start "" "%~dp0dist\Sbobina\Sbobina.exe"
endlocal

@echo off
chcp 65001 >nul
title RETABLO - build
cd /d "%~dp0"
rem  Genera js\ desde src\ usando TypeScript instalado con npm.
where node >nul 2>nul
if errorlevel 1 (
  echo   No se encuentra Node.js. Instálalo y vuelve a abrir este archivo.
  pause
  exit /b 1
)
if not exist node_modules\typescript\bin\tsc (
  echo   Instala las dependencias primero con: npm install
  pause
  exit /b 1
)
call npm run build
if errorlevel 1 (
  echo.
  echo   Hay errores de TypeScript: están arriba. js\ no se ha actualizado del todo.
  pause
  exit /b 1
)
echo   Listo: abre index.html con doble clic.
timeout /t 3 >nul

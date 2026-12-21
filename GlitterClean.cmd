@echo off
cd /d "%~dp0"
if not exist node_modules call npm install
if not exist node_modules\electron\dist\GlitterClean.exe call node scripts\brand.js
if exist node_modules\electron\dist\GlitterClean.exe (
  start "" node_modules\electron\dist\GlitterClean.exe .
) else (
  start "" node_modules\electron\dist\electron.exe .
)

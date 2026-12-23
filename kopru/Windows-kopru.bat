@echo off
cd /d "%~dp0"
if not exist ozerp-kopru.js (
  echo Once zip dosyasina sag tiklayip "Tumunu ayikla" deyin, sonra cikan klasordeki bu dosyayi acin.
  pause
  exit /b 1
)
where node >nul 2>nul
if errorlevel 1 (
  echo Bu bilgisayarda Node.js yok. Acilan sayfadan LTS surumunu indirip kurun, sonra bu dosyayi yeniden acin.
  start "" https://nodejs.org
  pause
  exit /b 1
)
node ozerp-kopru.js
if errorlevel 1 pause

@echo off
setlocal
cd /d "%~dp0"
set "PORT=5180"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$url = 'http://localhost:5180/'; try { $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 2; if ($response.StatusCode -eq 200) { Start-Process $url; exit 0 } } catch { }; exit 1"
if not errorlevel 1 exit /b 0
start "HOOK local server" /D "%~dp0" cmd.exe /K "node server.mjs"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "$url = 'http://localhost:5180/'; for ($attempt = 0; $attempt -lt 30; $attempt++) { try { $response = Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 1; if ($response.StatusCode -eq 200) { Start-Process $url; exit 0 } } catch { }; Start-Sleep -Milliseconds 500 }; Write-Error 'HOOK did not start. Check the HOOK local server window.'; exit 1"
if errorlevel 1 pause

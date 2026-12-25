@echo off
setlocal
cd /d "%~dp0" || exit /b 1
set "WRANGLER_HIDE_BANNER=true"
set "WRANGLER_SEND_METRICS=false"
set "CLI=.\node_modules\.bin\wrangler.cmd"
if not exist "%CLI%" goto missing
if not exist "wrangler.pilot.jsonc" goto missing
if /i "%~1"=="--check" goto check
echo Sign in to the Cloudflare account that owns jinnah-fees-pilot.
echo Review the permissions in your browser. Keep this window open.
echo This step checks the connection only. It will not publish or import data.
call "%CLI%" login --use-keyring --scopes account:read user:read d1:write workers_scripts:write --config wrangler.pilot.jsonc
if errorlevel 1 goto failed
echo Checking the pilot database...
call "%CLI%" d1 info jinnah-fees-pilot --config wrangler.pilot.jsonc
if errorlevel 1 goto failed
echo.
echo PILOT CONNECTED
echo No tables or student records were changed.
pause
exit /b 0
:check
call "%CLI%" d1 info --help --config wrangler.pilot.jsonc
exit /b %errorlevel%
:missing
echo Missing project files. Open this file in the Jinnah Fees Management folder.
goto stop
:failed
echo Connection not verified. Check the error above.
:stop
echo Keep login links, codes and tokens private.
pause
exit /b 1

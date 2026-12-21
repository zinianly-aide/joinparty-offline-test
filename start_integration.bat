@echo off
cd /d "%~dp0"
echo Latest vendor frontend: http://127.0.0.1:8090/
echo Configure original/api-config.js or open the URL with ?api=YOUR_BACKEND_URL
where py >nul 2>&1
if errorlevel 1 goto use_python
py -3 -m http.server 8090 --bind 127.0.0.1 --directory original
goto finish
:use_python
python -m http.server 8090 --bind 127.0.0.1 --directory original
:finish
pause

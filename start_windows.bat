@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 goto use_python
py -3 setup_test.py
if errorlevel 1 goto failed
py -3 server.py
goto finish
:use_python
python setup_test.py
if errorlevel 1 goto failed
python server.py
goto finish
:failed
echo Setup failed. Check Python installation and error above.
:finish
pause

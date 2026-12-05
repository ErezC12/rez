@echo off
rem Rez - starts the music app (needs Python 3)
cd /d "%~dp0"
where pythonw >nul 2>&1 && (start "" pythonw "%~dp0app\server.py" & exit /b 0)
where pyw >nul 2>&1 && (start "" pyw -3 "%~dp0app\server.py" & exit /b 0)
echo Python 3 was not found. Install it from https://www.python.org and run this file again.
pause

@echo off
REM Inicia el servidor de cercanIA y abre la web en el navegador.
cd /d "%~dp0"
start "" http://127.0.0.1:8000
py server\app.py

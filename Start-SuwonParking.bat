@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ===================================================
echo   수원시 공영주차장 모바일 웹사이트 서버 시작
echo   접속 주소: http://localhost:3000
echo ===================================================
start "" "http://localhost:3000"
node server.js
pause

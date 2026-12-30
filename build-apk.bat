@echo off
setlocal
title SceneVoice APK Builder

echo ============================================
echo  SceneVoice - clean build of release APK
echo ============================================
echo.

cd /d "%~dp0"

echo [1/5] Stopping leftover Node, Java and Gradle processes...
taskkill /F /IM node.exe >nul 2>&1
taskkill /F /IM java.exe >nul 2>&1
taskkill /F /IM javaw.exe >nul 2>&1
timeout /t 3 /nobreak >nul

echo [2/5] Aligning package versions with Expo SDK 52...
call npx expo install --fix
if errorlevel 1 goto :fail

echo [3/5] Removing old build output...
if exist "android\app\build" rmdir /s /q "android\app\build"
if exist "android\build" rmdir /s /q "android\build"

echo [4/5] Building release APK (this takes 10-20 minutes)...
pushd android
call gradlew.bat --stop >nul 2>&1
call gradlew.bat clean assembleRelease --no-daemon
set BUILD_RESULT=%errorlevel%
popd
if not "%BUILD_RESULT%"=="0" goto :fail

echo [5/5] Copying APK to the project root...
copy /y "android\app\build\outputs\apk\release\app-release.apk" "SceneVoice.apk" >nul
if errorlevel 1 goto :fail

echo.
echo ============================================
echo  SUCCESS
echo  APK: %~dp0SceneVoice.apk
echo  Copy this file to your phone and install it.
echo ============================================
pause
exit /b 0

:fail
echo.
echo ============================================
echo  BUILD FAILED. Copy the error lines above
echo  and send them so the fix can be found.
echo ============================================
pause
exit /b 1

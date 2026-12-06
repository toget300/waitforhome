@echo off
rem Build Android: build-release.bat versionCode versionName [aab or apk]
rem Signing: android\key.properties (not in git) -> C:\Users\Ian\keystores\cyanarts-upload.jks
cd /d %~dp0
set "JAVA_HOME=C:\Program Files\Microsoft\jdk-21.0.13.102-hotspot"
if "%3"=="apk" (call "%~dp0gradlew.bat" assembleRelease -PversionCode=%1 -PversionName=%2) else (call "%~dp0gradlew.bat" bundleRelease -PversionCode=%1 -PversionName=%2)

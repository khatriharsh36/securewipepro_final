@echo off
title SecureWipe Pro - Installation Script
color 0A

echo.
echo ========================================
echo   SecureWipe Pro Installation Script
echo ========================================
echo.
echo This script will install SecureWipe Pro and its dependencies.
echo.

REM Check for administrator privileges
net session >nul 2>&1
if %errorLevel% == 0 (
    echo ✓ Administrator privileges detected
) else (
    echo ❌ This script requires administrator privileges
    echo Please run as administrator and try again.
    pause
    exit /b 1
)

echo.
echo Checking system requirements...

REM Check Node.js
node --version >nul 2>&1
if %errorLevel% == 0 (
    echo ✓ Node.js is installed
    for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
    echo   Version: %NODE_VERSION%
) else (
    echo ❌ Node.js is not installed
    echo Please install Node.js 16+ from https://nodejs.org
    pause
    exit /b 1
)

REM Check npm
npm --version >nul 2>&1
if %errorLevel% == 0 (
    echo ✓ npm is available
    for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
    echo   Version: %NPM_VERSION%
) else (
    echo ❌ npm is not available
    pause
    exit /b 1
)

echo.
echo Installing dependencies...
call npm install
if %errorLevel% neq 0 (
    echo ❌ Failed to install dependencies
    pause
    exit /b 1
)

echo.
echo ✓ Dependencies installed successfully

echo.
echo Building application...
call npm run build
if %errorLevel% neq 0 (
    echo ❌ Failed to build application
    pause
    exit /b 1
)

echo.
echo ✓ Application built successfully

echo.
echo Creating desktop shortcut...
set DESKTOP=%USERPROFILE%\Desktop
set SHORTCUT_PATH=%DESKTOP%\SecureWipe Pro.lnk
set TARGET_PATH=%CD%\dist\SecureWipe Pro.exe
set ICON_PATH=%CD%\assets\icon.ico

powershell -Command "$WshShell = New-Object -comObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut('%SHORTCUT_PATH%'); $Shortcut.TargetPath = '%TARGET_PATH%'; $Shortcut.IconLocation = '%ICON_PATH%'; $Shortcut.Description = 'SecureWipe Pro - Professional Data Wiping Solution'; $Shortcut.Save()"

if exist "%SHORTCUT_PATH%" (
    echo ✓ Desktop shortcut created
) else (
    echo ⚠ Could not create desktop shortcut
)

echo.
echo Creating start menu entry...
set STARTMENU=%APPDATA%\Microsoft\Windows\Start Menu\Programs
set STARTMENU_PATH=%STARTMENU%\SecureWipe Pro.lnk

powershell -Command "$WshShell = New-Object -comObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut('%STARTMENU_PATH%'); $Shortcut.TargetPath = '%TARGET_PATH%'; $Shortcut.IconLocation = '%ICON_PATH%'; $Shortcut.Description = 'SecureWipe Pro - Professional Data Wiping Solution'; $Shortcut.Save()"

if exist "%STARTMENU_PATH%" (
    echo ✓ Start menu entry created
) else (
    echo ⚠ Could not create start menu entry
)

echo.
echo Registering file associations...
reg add "HKCR\.swp" /ve /d "SecureWipeCertificate" /f >nul 2>&1
reg add "HKCR\SecureWipeCertificate" /ve /d "SecureWipe Pro Certificate" /f >nul 2>&1
reg add "HKCR\SecureWipeCertificate\DefaultIcon" /ve /d "%ICON_PATH%" /f >nul 2>&1
reg add "HKCR\SecureWipeCertificate\shell\open\command" /ve /d "\"%TARGET_PATH%\" \"%%1\"" /f >nul 2>&1

echo ✓ File associations registered

echo.
echo Creating uninstaller...
set UNINSTALLER_PATH=%CD%\uninstall.bat

(
echo @echo off
echo title SecureWipe Pro - Uninstaller
echo echo Uninstalling SecureWipe Pro...
echo.
echo REM Remove shortcuts
echo del "%SHORTCUT_PATH%" 2^>nul
echo del "%STARTMENU_PATH%" 2^>nul
echo.
echo REM Remove file associations
echo reg delete "HKCR\.swp" /f 2^>nul
echo reg delete "HKCR\SecureWipeCertificate" /f 2^>nul
echo.
echo REM Remove application files
echo rmdir /s /q "%CD%\dist" 2^>nul
echo rmdir /s /q "%CD%\node_modules" 2^>nul
echo.
echo echo SecureWipe Pro has been uninstalled.
echo pause
) > "%UNINSTALLER_PATH%"

echo ✓ Uninstaller created

echo.
echo ========================================
echo   Installation Complete!
echo ========================================
echo.
echo SecureWipe Pro has been successfully installed.
echo.
echo You can now:
echo • Launch from Desktop shortcut
echo • Launch from Start Menu
echo • Run from command line: npm start
echo.
echo For support and documentation:
echo • Website: https://securewipe.pro
echo • Email: support@securewipe.pro
echo • Documentation: https://docs.securewipe.pro
echo.
echo IMPORTANT SECURITY NOTICE:
echo This application can permanently destroy data.
echo Always backup important files before use.
echo.

set /p LAUNCH="Would you like to launch SecureWipe Pro now? (Y/N): "
if /i "%LAUNCH%"=="Y" (
    echo.
    echo Launching SecureWipe Pro...
    start "" "%TARGET_PATH%"
)

echo.
echo Thank you for installing SecureWipe Pro!
pause
const fs = require('fs');
const path = require('path');

class BootableCreator {
    constructor() {
        this.outputDir = path.join(__dirname, '../dist/bootable');
        this.isoDir = path.join(this.outputDir, 'iso');
        this.usbDir = path.join(this.outputDir, 'usb');
    }

    async createBootableMedia() {
        console.log('🚀 Creating bootable media for SecureWipe Pro...');
        
        try {
            await this.setupDirectories();
            await this.createLinuxISO();
            await this.createWindowsPE();
            await this.createUSBImage();
            
            console.log('✅ Bootable media created successfully!');
            console.log(`📁 Output directory: ${this.outputDir}`);
        } catch (error) {
            console.error('❌ Failed to create bootable media:', error.message);
            process.exit(1);
        }
    }

    async setupDirectories() {
        console.log('📁 Setting up directories...');
        
        [this.outputDir, this.isoDir, this.usbDir].forEach(dir => {
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
        });
    }

    async createLinuxISO() {
        console.log('🐧 Creating Linux bootable ISO...');
        
        const isoStructure = {
            'boot/grub/grub.cfg': this.generateGrubConfig(),
            'boot/vmlinuz': '# Kernel placeholder',
            'boot/initrd.img': '# InitRD placeholder',
            'live/filesystem.squashfs': '# SquashFS placeholder',
            'securewipe/app.AppImage': '# SecureWipe Pro AppImage',
            'autorun.inf': this.generateAutorun(),
            'README.txt': this.generateReadme()
        };

        for (const [filePath, content] of Object.entries(isoStructure)) {
            const fullPath = path.join(this.isoDir, filePath);
            const dir = path.dirname(fullPath);
            
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            
            fs.writeFileSync(fullPath, content);
        }

        console.log('✅ Linux ISO structure created');
    }

    async createWindowsPE() {
        console.log('🪟 Creating Windows PE bootable image...');
        
        const peStructure = {
            'Boot/BCD': '# Boot Configuration Data',
            'Boot/boot.sdi': '# System Deployment Image',
            'Boot/bootmgr': '# Windows Boot Manager',
            'sources/boot.wim': '# Windows Imaging Format',
            'securewipe/SecureWipe-Pro.exe': '# SecureWipe Pro Executable',
            'securewipe/autostart.bat': this.generateAutostart(),
            'autorun.inf': this.generateAutorun(),
            'README.txt': this.generateReadme()
        };

        const peDir = path.join(this.outputDir, 'winpe');
        if (!fs.existsSync(peDir)) {
            fs.mkdirSync(peDir, { recursive: true });
        }

        for (const [filePath, content] of Object.entries(peStructure)) {
            const fullPath = path.join(peDir, filePath);
            const dir = path.dirname(fullPath);
            
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            
            fs.writeFileSync(fullPath, content);
        }

        console.log('✅ Windows PE structure created');
    }

    async createUSBImage() {
        console.log('💾 Creating USB bootable image...');
        
        const usbStructure = {
            'EFI/BOOT/BOOTX64.EFI': '# UEFI Boot Loader',
            'boot/grub/grub.cfg': this.generateGrubConfig(),
            'securewipe-linux/SecureWipe-Pro.AppImage': '# Linux AppImage',
            'securewipe-windows/SecureWipe-Pro.exe': '# Windows Executable',
            'scripts/autostart.sh': this.generateLinuxAutostart(),
            'scripts/autostart.bat': this.generateAutostart(),
            'README.txt': this.generateReadme()
        };

        for (const [filePath, content] of Object.entries(usbStructure)) {
            const fullPath = path.join(this.usbDir, filePath);
            const dir = path.dirname(fullPath);
            
            if (!fs.existsSync(dir)) {
                fs.mkdirSync(dir, { recursive: true });
            }
            
            fs.writeFileSync(fullPath, content);
        }

        console.log('✅ USB image structure created');
    }

    generateGrubConfig() {
        return `# GRUB Configuration for SecureWipe Pro
set timeout=10
set default=0

menuentry "SecureWipe Pro Live (Safe Mode)" {
    linux /boot/vmlinuz boot=live components quiet splash nomodeset
    initrd /boot/initrd.img
}

menuentry "SecureWipe Pro Live (Normal Mode)" {
    linux /boot/vmlinuz boot=live components quiet splash
    initrd /boot/initrd.img
}

menuentry "Boot from Hard Drive" {
    chainloader +1
}`;
    }

    generateAutorun() {
        return `[autorun]
open=securewipe\\SecureWipe-Pro.exe
icon=securewipe\\icon.ico
label=SecureWipe Pro - Secure Data Wiping Solution`;
    }

    generateAutostart() {
        return `@echo off
title SecureWipe Pro - Bootable Environment
echo ========================================
echo   SecureWipe Pro - Secure Data Wiping
echo ========================================
echo Starting SecureWipe Pro...
cd /d "%~dp0"
if exist "SecureWipe-Pro.exe" (
    start "" "SecureWipe-Pro.exe"
) else (
    echo Error: SecureWipe Pro executable not found!
    pause
)`;
    }

    generateLinuxAutostart() {
        return `#!/bin/bash
echo "========================================"
echo "  SecureWipe Pro - Secure Data Wiping"
echo "========================================"
if [ -f "./SecureWipe-Pro.AppImage" ]; then
    echo "Starting SecureWipe Pro..."
    chmod +x "./SecureWipe-Pro.AppImage"
    ./SecureWipe-Pro.AppImage
else
    echo "Error: SecureWipe Pro AppImage not found!"
    read -p "Press Enter to continue..."
fi`;
    }

    generateReadme() {
        return `SecureWipe Pro - Bootable Media
================================

IMPORTANT SAFETY NOTICE:
- This tool will PERMANENTLY DESTROY all data on selected storage devices
- Ensure you have backed up any important data before proceeding

System Requirements:
- x86_64 compatible processor
- Minimum 2GB RAM (4GB recommended)
- UEFI or Legacy BIOS support

Features:
✓ NIST SP 800-88 compliant wiping
✓ DoD 5220.22-M military standard
✓ Gutmann 35-pass method
✓ Tamper-proof certificates
✓ Cross-platform support
✓ Offline operation

Version: 1.0.0
Copyright (c) 2024 SecureWipe Pro Team`;
    }
}

if (require.main === module) {
    const creator = new BootableCreator();
    creator.createBootableMedia().catch(console.error);
}

module.exports = BootableCreator;
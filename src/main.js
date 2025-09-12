const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const si = require('systeminformation');
const WipeEngine = require('./core/wipeEngine');
const CertificateGenerator = require('./core/certificateGenerator');

class SecureWipeApp {
    constructor() {
        this.mainWindow = null;
        this.wipeEngine = new WipeEngine();
        this.certificateGenerator = new CertificateGenerator();
    }

    createWindow() {
        this.mainWindow = new BrowserWindow({
            width: 1200,
            height: 800,
            minWidth: 800,
            minHeight: 600,
            webPreferences: {
                nodeIntegration: true,
                contextIsolation: false,
                enableRemoteModule: true
            },
            icon: path.join(__dirname, '../assets/icon.png'),
            titleBarStyle: 'default',
            show: false
        });

        this.mainWindow.loadFile(path.join(__dirname, 'renderer/index.html'));
        
        this.mainWindow.once('ready-to-show', () => {
            this.mainWindow.show();
        });

        if (process.argv.includes('--dev')) {
            this.mainWindow.webContents.openDevTools();
        }
    }

    setupIPC() {
        // System scan
        ipcMain.handle('scan-system', async () => {
            try {
                const [diskLayout, osInfo, system] = await Promise.all([
                    si.diskLayout(),
                    si.osInfo(),
                    si.system()
                ]);

                console.log(diskLayout);
                
                return {
                    success: true,
                    data: {
                        disks: diskLayout,
                        os: osInfo,
                        system: system,
                        timestamp: new Date().toISOString()
                    }
                };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        // Start wipe process
        ipcMain.handle('start-wipe', async (event, options) => {
            try {
                const result = await this.wipeEngine.startWipe(options, (progress) => {
                    this.mainWindow.webContents.send('wipe-progress', progress);
                });
                return result;
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        // Generate certificate
        ipcMain.handle('generate-certificate', async (event, wipeData) => {
            try {
                const certificate = await this.certificateGenerator.generate(wipeData);
                return { success: true, certificate };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        // Verify certificate
        ipcMain.handle('verify-certificate', async (event, certificatePath) => {
            try {
                const verification = await this.certificateGenerator.verify(certificatePath);
                return { success: true, verification };
            } catch (error) {
                return { success: false, error: error.message };
            }
        });

        // Show save dialog
        ipcMain.handle('show-save-dialog', async (event, options) => {
            const result = await dialog.showSaveDialog(this.mainWindow, options);
            return result;
        });

        // Open external link
        ipcMain.handle('open-external', async (event, url) => {
            shell.openExternal(url);
        });

        // Save certificate file
        ipcMain.handle('save-certificate-file', async (event, options) => {
            try {
                const { filePath, format, data } = options;
                
                if (format === 'pdf') {
                    // Handle PDF Uint8Array
                    const buffer = Buffer.from(data);
                    await require('fs').promises.writeFile(filePath, buffer);
                } else {
                    // Save JSON as text
                    await require('fs').promises.writeFile(filePath, data, 'utf8');
                }
                
                return { success: true };
            } catch (error) {
                console.error('Save error:', error);
                return { success: false, error: error.message };
            }
        });
    }

    init() {
        app.whenReady().then(() => {
            this.createWindow();
            this.setupIPC();
        });

        app.on('window-all-closed', () => {
            if (process.platform !== 'darwin') {
                app.quit();
            }
        });

        app.on('activate', () => {
            if (BrowserWindow.getAllWindows().length === 0) {
                this.createWindow();
            }
        });
    }
}

const secureWipeApp = new SecureWipeApp();
secureWipeApp.init();
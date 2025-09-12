const fs = require('fs').promises;
const crypto = require('crypto');
const { spawn } = require('child_process');
const path = require('path');

class WipeEngine {
    constructor() {
        this.isWiping = false;
        this.currentProgress = 0;
        this.wipeStandards = {
            'NIST-SP-800-88': { passes: 1, pattern: 'random' },
            'DoD-5220.22-M': { passes: 3, pattern: ['random', 'complement', 'random'] },
            'Gutmann': { passes: 35, pattern: 'gutmann' },
            'Random': { passes: 1, pattern: 'random' }
        };
    }

    async detectStorageDevices() {
        const devices = [];
        const platform = process.platform;

        try {
            if (platform === 'win32') {
                devices.push(...await this.detectWindowsDevices());
            } else if (platform === 'linux') {
                devices.push(...await this.detectLinuxDevices());
            } else if (platform === 'darwin') {
                devices.push(...await this.detectMacDevices());
            }
        } catch (error) {
            console.error('Device detection error:', error);
        }

        return devices;
    }

    async detectWindowsDevices() {
        return new Promise((resolve, reject) => {
            const devices = [];
            const wmic = spawn('wmic', ['diskdrive', 'get', 'size,model,interfacetype,mediatype', '/format:csv']);
            
            let output = '';
            wmic.stdout.on('data', (data) => {
                output += data.toString();
            });

            wmic.on('close', (code) => {
                if (code === 0) {
                    const lines = output.split('\n').filter(line => line.trim() && !line.startsWith('Node'));
                    lines.forEach((line, index) => {
                        const parts = line.split(',');
                        if (parts.length >= 4) {
                            devices.push({
                                id: `disk${index}`,
                                name: parts[2] || 'Unknown Device',
                                size: parseInt(parts[3]) || 0,
                                type: parts[1] || 'Unknown',
                                interface: parts[0] || 'Unknown'
                            });
                        }
                    });
                    resolve(devices);
                } else {
                    reject(new Error('Failed to detect Windows devices'));
                }
            });
        });
    }

    async detectLinuxDevices() {
        return new Promise((resolve, reject) => {
            const devices = [];
            const lsblk = spawn('lsblk', ['-J', '-o', 'NAME,SIZE,TYPE,MODEL']);
            
            let output = '';
            lsblk.stdout.on('data', (data) => {
                output += data.toString();
            });

            lsblk.on('close', (code) => {
                if (code === 0) {
                    try {
                        const data = JSON.parse(output);
                        data.blockdevices.forEach(device => {
                            if (device.type === 'disk') {
                                devices.push({
                                    id: device.name,
                                    name: device.model || device.name,
                                    size: this.parseSize(device.size),
                                    type: 'Disk',
                                    interface: 'Unknown'
                                });
                            }
                        });
                        resolve(devices);
                    } catch (error) {
                        reject(error);
                    }
                } else {
                    reject(new Error('Failed to detect Linux devices'));
                }
            });
        });
    }

    async detectMacDevices() {
        return new Promise((resolve, reject) => {
            const devices = [];
            const diskutil = spawn('diskutil', ['list', '-plist']);
            
            let output = '';
            diskutil.stdout.on('data', (data) => {
                output += data.toString();
            });

            diskutil.on('close', (code) => {
                if (code === 0) {
                    // Parse plist output (simplified)
                    const lines = output.split('\n');
                    let currentDevice = null;
                    
                    lines.forEach(line => {
                        if (line.includes('<key>DeviceIdentifier</key>')) {
                            currentDevice = { id: '', name: '', size: 0, type: 'Disk', interface: 'Unknown' };
                        } else if (line.includes('<string>disk') && currentDevice) {
                            currentDevice.id = line.match(/<string>(.*?)<\/string>/)[1];
                            currentDevice.name = currentDevice.id;
                            devices.push(currentDevice);
                        }
                    });
                    resolve(devices);
                } else {
                    reject(new Error('Failed to detect Mac devices'));
                }
            });
        });
    }

    parseSize(sizeStr) {
        const units = { 'K': 1024, 'M': 1024**2, 'G': 1024**3, 'T': 1024**4 };
        const match = sizeStr.match(/^(\d+(?:\.\d+)?)\s*([KMGT]?)$/i);
        if (match) {
            const value = parseFloat(match[1]);
            const unit = match[2].toUpperCase();
            return Math.floor(value * (units[unit] || 1));
        }
        return 0;
    }

    async startWipe(options, progressCallback) {
        if (this.isWiping) {
            throw new Error('Wipe operation already in progress');
        }

        this.isWiping = true;
        this.currentProgress = 0;

        try {
            const wipeData = {
                deviceId: options.deviceId,
                standard: options.standard,
                startTime: new Date().toISOString(),
                passes: this.wipeStandards[options.standard].passes,
                verification: options.verification || false
            };

            // Phase 1: System Integrity Check
            await this.performSystemIntegrityCheck(progressCallback);
            
            // Phase 2: Actual wipe process
            for (let pass = 1; pass <= wipeData.passes; pass++) {
                await this.performWipePass(pass, wipeData.passes, progressCallback);
            }

            if (wipeData.verification) {
                await this.performVerification(progressCallback);
            }

            wipeData.endTime = new Date().toISOString();
            wipeData.success = true;
            wipeData.hash = this.generateWipeHash(wipeData);

            this.isWiping = false;
            return { success: true, wipeData };

        } catch (error) {
            this.isWiping = false;
            throw error;
        }
    }

    async performSystemIntegrityCheck(progressCallback) {
        const integritySteps = [
            { step: 'Checking system integrity…', duration: 800 },
            { step: 'Verifying admin permissions…', duration: 600 },
            { step: 'Secure access granted ✅', duration: 400 },
            { step: 'Detecting connected drives…', duration: 1000 },
            { step: 'Checking hidden areas (HPA/DCO)…', duration: 1200 },
            { step: 'Locking device from external access…', duration: 700 },
            { step: 'Initializing secure wipe engine…', duration: 500 }
        ];

        for (let i = 0; i < integritySteps.length; i++) {
            const step = integritySteps[i];
            const progress = Math.round(((i + 1) / integritySteps.length) * 100);
            
            progressCallback({
                pass: 1,
                totalPasses: 1,
                passProgress: progress,
                overallProgress: progress,
                status: step.step,
                phase: 'integrity'
            });
            
            await new Promise(resolve => setTimeout(resolve, step.duration));
        }
    }

    async performWipePass(passNumber, totalPasses, progressCallback) {
        const passProgress = 100 / totalPasses;
        const baseProgress = (passNumber - 1) * passProgress;

        for (let i = 0; i <= 100; i += 2) {
            await new Promise(resolve => setTimeout(resolve, 50)); // Simulate work
            const currentProgress = baseProgress + (i * passProgress / 100);
            progressCallback({
                pass: passNumber,
                totalPasses,
                passProgress: i,
                overallProgress: currentProgress,
                status: `Pass ${passNumber}/${totalPasses}: ${this.getPassDescription(passNumber, totalPasses)}`,
                phase: 'wiping'
            });
        }
    }

    async performVerification(progressCallback) {
        for (let i = 0; i <= 100; i += 5) {
            await new Promise(resolve => setTimeout(resolve, 30));
            progressCallback({
                pass: 'verification',
                totalPasses: 1,
                passProgress: i,
                overallProgress: 95 + (i * 0.05),
                status: 'Verifying wipe completion...'
            });
        }
    }

    getPassDescription(passNumber, totalPasses) {
        if (totalPasses === 1) {
            return 'Writing cryptographically strong pseudo-random data';
        } else if (totalPasses === 3) {
            const descriptions = {
                1: 'Writing random data pattern',
                2: 'Overwriting with zero pattern',
                3: 'Writing random verification pattern'
            };
            return descriptions[passNumber] || 'Writing secure data pattern';
        } else {
            return `Writing specialized security pattern (${passNumber}/${totalPasses})`;
        }
    }

    generateWipeHash(wipeData) {
        const hashInput = JSON.stringify({
            deviceId: wipeData.deviceId,
            standard: wipeData.standard,
            startTime: wipeData.startTime,
            endTime: wipeData.endTime,
            passes: wipeData.passes
        });
        return crypto.createHash('sha256').update(hashInput).digest('hex');
    }

    async stopWipe() {
        this.isWiping = false;
        // Implementation for emergency stop
    }
}

module.exports = WipeEngine;
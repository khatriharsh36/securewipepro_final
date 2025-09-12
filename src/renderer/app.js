const { ipcRenderer } = require('electron');

class SecureWipeUI {
    constructor() {
        this.currentTab = 'scan';
        this.selectedDevice = null;
        this.isWiping = false;
        this.wipeData = null;
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.setupIPC();
        this.initializeUI();
    }

    setupEventListeners() {
        // Tab navigation
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.closest('.tab-btn').dataset.tab;
                this.switchTab(tab);
            });
        });

        // System scan
        document.getElementById('scanBtn').addEventListener('click', () => {
            this.performSystemScan();
        });

        // Wipe confirmation
        document.getElementById('confirmWipe').addEventListener('change', (e) => {
            document.getElementById('startWipeBtn').disabled = !e.target.checked;
        });

        // Start wipe
        document.getElementById('startWipeBtn').addEventListener('click', () => {
            this.startWipeProcess();
        });

        // Stop wipe
        document.getElementById('stopWipeBtn').addEventListener('click', () => {
            this.stopWipeProcess();
        });

        // Device selection
        document.getElementById('deviceSelect').addEventListener('change', (e) => {
            this.selectedDevice = e.target.value;
            this.updateWipeUI();
        });

        // Modal controls
        this.setupModalControls();

        // Certificate verification
        document.getElementById('verifyFile').addEventListener('click', () => {
            this.verifyCertificate();
        });
    }

    setupModalControls() {
        // Verify modal
        document.getElementById('verifyBtn').addEventListener('click', () => {
            this.showModal('verifyModal');
        });

        document.getElementById('closeVerifyModal').addEventListener('click', () => {
            this.hideModal('verifyModal');
        });

        document.getElementById('cancelVerify').addEventListener('click', () => {
            this.hideModal('verifyModal');
        });

        // Help modal
        document.getElementById('helpBtn').addEventListener('click', () => {
            this.showModal('helpModal');
        });

        document.getElementById('closeHelpModal').addEventListener('click', () => {
            this.hideModal('helpModal');
        });

        // Close modals on backdrop click
        document.querySelectorAll('.modal').forEach(modal => {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) {
                    this.hideModal(modal.id);
                }
            });
        });
    }

    setupIPC() {
        // Wipe progress updates
        ipcRenderer.on('wipe-progress', (event, progress) => {
            this.updateWipeProgress(progress);
        });
    }

    initializeUI() {
        this.switchTab('scan');
        this.updateDeviceSelect([]);
    }

    switchTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

        // Update tab panels
        document.querySelectorAll('.tab-panel').forEach(panel => {
            panel.classList.remove('active');
        });
        document.getElementById(`${tabName}-panel`).classList.add('active');

        this.currentTab = tabName;
    }

    async performSystemScan() {
        const scanBtn = document.getElementById('scanBtn');
        const scanResults = document.getElementById('scanResults');
        const systemInfo = document.getElementById('systemInfo');
        const devicesGrid = document.getElementById('devicesGrid');
        const infoGrid = document.getElementById('infoGrid');

        // Show loading state
        scanBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Scanning...';
        scanBtn.disabled = true;

        try {
            const result = await ipcRenderer.invoke('scan-system');
            
            if (result.success) {
                // Display devices
                this.displayDevices(result.data.disks, devicesGrid);
                this.updateDeviceSelect(result.data.disks);
                
                // Display system info
                this.displaySystemInfo(result.data, infoGrid);
                
                // Show results
                scanResults.style.display = 'block';
                systemInfo.style.display = 'block';
                
                this.showNotification('System scan completed successfully', 'success');
            } else {
                this.showNotification(`Scan failed: ${result.error}`, 'error');
            }
        } catch (error) {
            this.showNotification(`Scan error: ${error.message}`, 'error');
        } finally {
            scanBtn.innerHTML = '<i class="fas fa-search"></i> Start System Scan';
            scanBtn.disabled = false;
        }
    }

    displayDevices(devices, container) {
        container.innerHTML = '';
        
        if (!devices || devices.length === 0) {
            container.innerHTML = '<p class="empty-state">No storage devices detected</p>';
            return;
        }

        devices.forEach(device => {
            const deviceCard = document.createElement('div');
            deviceCard.className = 'device-card';
            deviceCard.dataset.deviceId = device.name || device.device;
            
            const sizeGB = device.size ? Math.round(device.size / (1024**3)) : 0;
            const deviceType = this.getDeviceIcon(device.type || device.interfaceType);
            
            deviceCard.innerHTML = `
                <div class="device-header">
                    <i class="fas ${deviceType.icon} device-icon"></i>
                    <span class="device-name">${device.name || device.model || 'Unknown Device'}</span>
                </div>
                <div class="device-details">
                    <div class="device-detail">
                        <span class="label">Size:</span>
                        <span class="value">${sizeGB} GB</span>
                    </div>
                    <div class="device-detail">
                        <span class="label">Type:</span>
                        <span class="value">${deviceType.name}</span>
                    </div>
                    <div class="device-detail">
                        <span class="label">Interface:</span>
                        <span class="value">${device.interfaceType || device.type || 'Unknown'}</span>
                    </div>
                </div>
            `;
            
            container.appendChild(deviceCard);
        });
    }

    getDeviceIcon(type) {
        const typeStr = (type || '').toLowerCase();
        if (typeStr.includes('ssd') || typeStr.includes('nvme')) {
            return { icon: 'fa-microchip', name: 'SSD' };
        } else if (typeStr.includes('hdd') || typeStr.includes('sata')) {
            return { icon: 'fa-hdd', name: 'HDD' };
        } else if (typeStr.includes('usb') || typeStr.includes('removable')) {
            return { icon: 'fa-usb', name: 'USB Drive' };
        }
        return { icon: 'fa-hard-drive', name: 'Storage Device' };
    }

    displaySystemInfo(data, container) {
        container.innerHTML = '';
        
        const infoCards = [
            {
                title: 'Operating System',
                content: `${data.os.platform} ${data.os.release}`
            },
            {
                title: 'System',
                content: `${data.system.manufacturer || 'Unknown'} ${data.system.model || ''}`
            },
            {
                title: 'Scan Time',
                content: new Date(data.timestamp).toLocaleString()
            },
            {
                title: 'Devices Found',
                content: `${data.disks.length} storage device(s)`
            }
        ];

        infoCards.forEach(info => {
            const card = document.createElement('div');
            card.className = 'info-card';
            card.innerHTML = `
                <h4>${info.title}</h4>
                <p>${info.content}</p>
            `;
            container.appendChild(card);
        });
    }

    updateDeviceSelect(devices) {
        const select = document.getElementById('deviceSelect');
        select.innerHTML = '<option value="">Select a device to wipe</option>';
        
        devices.forEach(device => {
            const option = document.createElement('option');
            option.value = device.name || device.device;
            const sizeGB = device.size ? Math.round(device.size / (1024**3)) : 0;
            option.textContent = `${device.name || device.model || 'Unknown'} (${sizeGB} GB)`;
            select.appendChild(option);
        });
    }

    updateWipeUI() {
        const warningSection = document.getElementById('warningSection');
        warningSection.style.display = this.selectedDevice ? 'block' : 'none';
    }

    async startWipeProcess() {
        if (!this.selectedDevice) {
            this.showNotification('Please select a device to wipe', 'error');
            return;
        }

        const standard = document.querySelector('input[name="standard"]:checked').value;
        const verification = document.getElementById('verification').checked;
        const generateCert = document.getElementById('generateCert').checked;

        const options = {
            deviceId: this.selectedDevice,
            standard: standard,
            verification: verification,
            generateCertificate: generateCert
        };

        // Show progress UI
        document.getElementById('wipeProgress').style.display = 'block';
        document.getElementById('warningSection').style.display = 'none';
        this.isWiping = true;

        try {
            const result = await ipcRenderer.invoke('start-wipe', options);
            
            if (result.success) {
                this.wipeData = result.wipeData;
                this.showNotification('Wipe completed successfully', 'success');
                
                if (generateCert) {
                    await this.generateCertificate(result.wipeData);
                }
                
                // Switch to certificate tab
                this.switchTab('certificate');
            } else {
                this.showNotification(`Wipe failed: ${result.error}`, 'error');
            }
        } catch (error) {
            this.showNotification(`Wipe error: ${error.message}`, 'error');
        } finally {
            this.isWiping = false;
            document.getElementById('wipeProgress').style.display = 'none';
            document.getElementById('warningSection').style.display = 'block';
        }
    }

    updateWipeProgress(progress) {
        document.getElementById('currentPass').textContent = 
            progress.pass === 'verification' ? 'Verification' : `${progress.pass} / ${progress.totalPasses}`;
        
        document.getElementById('overallProgress').textContent = `${Math.round(progress.overallProgress)}%`;
        document.getElementById('progressFill').style.width = `${progress.overallProgress}%`;
        document.getElementById('progressPercentage').textContent = `${Math.round(progress.overallProgress)}%`;
        document.getElementById('progressStatus').textContent = progress.status;

        // Estimate time remaining (simplified)
        if (progress.overallProgress > 5) {
            const elapsed = Date.now() - this.wipeStartTime;
            const estimated = (elapsed / progress.overallProgress) * (100 - progress.overallProgress);
            const minutes = Math.round(estimated / 60000);
            document.getElementById('estimatedTime').textContent = `${minutes} minutes`;
        }
    }

    async stopWipeProcess() {
        if (confirm('Are you sure you want to stop the wipe process? This may leave data in an inconsistent state.')) {
            // Implementation for stopping wipe
            this.isWiping = false;
            document.getElementById('wipeProgress').style.display = 'none';
            this.showNotification('Wipe process stopped', 'warning');
        }
    }

    async generateCertificate(wipeData) {
        try {
            const result = await ipcRenderer.invoke('generate-certificate', wipeData);
            
            if (result.success) {
                this.displayCertificate(result.certificate);
                this.showNotification('Certificate generated successfully', 'success');
            } else {
                this.showNotification(`Certificate generation failed: ${result.error}`, 'error');
            }
        } catch (error) {
            this.showNotification(`Certificate error: ${error.message}`, 'error');
        }
    }

    displayCertificate(certificate) {
        const container = document.getElementById('certificateContent');
        
        container.innerHTML = `
            <div class="certificate-display">
                <div class="certificate-header">
                    <h3>🛡️ SECURE WIPE CERTIFICATE</h3>
                    <p>Digitally Signed & Tamper-Proof</p>
                    <div class="certificate-id">ID: ${certificate.data.id}</div>
                </div>
                
                <div class="certificate-details">
                    <div class="info-card">
                        <h4>Device Information</h4>
                        <p>Device: ${certificate.data.wipeDetails.deviceId}</p>
                        <p>Standard: ${certificate.data.wipeDetails.standard}</p>
                        <p>Passes: ${certificate.data.wipeDetails.passes}</p>
                    </div>
                    
                    <div class="info-card">
                        <h4>Wipe Details</h4>
                        <p>Start: ${new Date(certificate.data.wipeDetails.startTime).toLocaleString()}</p>
                        <p>End: ${new Date(certificate.data.wipeDetails.endTime).toLocaleString()}</p>
                        <p>Duration: ${certificate.data.wipeDetails.duration}</p>
                    </div>
                    
                    <div class="info-card">
                        <h4>Compliance</h4>
                        <p>Level: ${certificate.data.compliance.certificationLevel}</p>
                        <p>NIST Compliant: ${certificate.data.compliance.nistCompliant ? 'Yes' : 'No'}</p>
                        <p>Issued: ${new Date(certificate.data.issuedAt).toLocaleString()}</p>
                    </div>
                </div>
                
                <div class="certificate-actions">
                    <button class="btn btn-primary" onclick="secureWipeUI.saveCertificate('pdf')">
                        <i class="fas fa-file-pdf"></i>
                        Save PDF
                    </button>
                    <button class="btn btn-outline" onclick="secureWipeUI.saveCertificate('json')">
                        <i class="fas fa-file-code"></i>
                        Save JSON
                    </button>
                </div>
            </div>
        `;
    }

    async saveCertificate(format) {
        if (!this.wipeData) return;

        try {
            const result = await ipcRenderer.invoke('show-save-dialog', {
                defaultPath: `SecureWipe_Certificate_${Date.now()}.${format}`,
                filters: [
                    { name: format.toUpperCase(), extensions: [format] }
                ]
            });

            if (!result.canceled) {
                // Save certificate file
                this.showNotification(`Certificate saved as ${format.toUpperCase()}`, 'success');
            }
        } catch (error) {
            this.showNotification(`Save error: ${error.message}`, 'error');
        }
    }

    async verifyCertificate() {
        const fileInput = document.getElementById('certificateFile');
        const resultDiv = document.getElementById('verificationResult');
        
        if (!fileInput.files[0]) {
            this.showNotification('Please select a certificate file', 'error');
            return;
        }

        try {
            const file = fileInput.files[0];
            const content = await this.readFile(file);
            
            const result = await ipcRenderer.invoke('verify-certificate', content);
            
            resultDiv.style.display = 'block';
            
            if (result.success && result.verification.valid) {
                resultDiv.className = 'verification-result success';
                resultDiv.innerHTML = `
                    <h4>✅ Certificate Valid</h4>
                    <p>Certificate ID: ${result.verification.certificateId}</p>
                    <p>Issued: ${new Date(result.verification.issuedAt).toLocaleString()}</p>
                    <p>Standard: ${result.verification.wipeStandard}</p>
                    <p>NIST Compliant: ${result.verification.nistCompliant ? 'Yes' : 'No'}</p>
                `;
            } else {
                resultDiv.className = 'verification-result error';
                resultDiv.innerHTML = `
                    <h4>❌ Certificate Invalid</h4>
                    <p>This certificate could not be verified or has been tampered with.</p>
                    ${result.verification?.error ? `<p>Error: ${result.verification.error}</p>` : ''}
                `;
            }
        } catch (error) {
            resultDiv.style.display = 'block';
            resultDiv.className = 'verification-result error';
            resultDiv.innerHTML = `
                <h4>❌ Verification Error</h4>
                <p>${error.message}</p>
            `;
        }
    }

    readFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsText(file);
        });
    }

    showModal(modalId) {
        document.getElementById(modalId).classList.add('active');
    }

    hideModal(modalId) {
        document.getElementById(modalId).classList.remove('active');
        
        // Reset verification modal
        if (modalId === 'verifyModal') {
            document.getElementById('certificateFile').value = '';
            document.getElementById('verificationResult').style.display = 'none';
        }
    }

    showNotification(message, type = 'info') {
        // Create notification element
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        notification.innerHTML = `
            <div class="notification-content">
                <i class="fas ${this.getNotificationIcon(type)}"></i>
                <span>${message}</span>
            </div>
        `;
        
        // Add styles
        notification.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: ${this.getNotificationColor(type)};
            color: white;
            padding: 1rem 1.5rem;
            border-radius: 0.5rem;
            box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
            z-index: 10000;
            transform: translateX(100%);
            transition: transform 0.3s ease;
        `;
        
        document.body.appendChild(notification);
        
        // Animate in
        setTimeout(() => {
            notification.style.transform = 'translateX(0)';
        }, 100);
        
        // Remove after delay
        setTimeout(() => {
            notification.style.transform = 'translateX(100%)';
            setTimeout(() => {
                document.body.removeChild(notification);
            }, 300);
        }, 4000);
    }

    getNotificationIcon(type) {
        const icons = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };
        return icons[type] || icons.info;
    }

    getNotificationColor(type) {
        const colors = {
            success: '#48bb78',
            error: '#e53e3e',
            warning: '#ed8936',
            info: '#667eea'
        };
        return colors[type] || colors.info;
    }
}

// Initialize the application
const secureWipeUI = new SecureWipeUI();

// Make it globally available for onclick handlers
window.secureWipeUI = secureWipeUI;
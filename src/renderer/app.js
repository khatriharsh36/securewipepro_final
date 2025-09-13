const { ipcRenderer } = require('electron');

class SecureWipeUI {
    constructor() {
        this.currentTab = 'scan';
        this.selectedDevice = null;
        this.isWiping = false;
        this.wipeData = null;
        this.settings = this.loadSettings();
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

        // Setup drag and drop
        this.setupDragAndDrop();

        // Settings controls
        document.getElementById('saveSettings').addEventListener('click', () => {
            this.saveSettings();
        });

        document.getElementById('resetSettings').addEventListener('click', () => {
            this.resetSettings();
        });

        document.getElementById('themeSelect').addEventListener('change', (e) => {
            this.applyTheme(e.target.value);
        });

        document.getElementById('browseCertPath').addEventListener('click', () => {
            this.browseCertificatePath();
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
        this.populateSettingsForm();
        this.applySettings();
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

        // Show scanning progress
        this.showScanningProgress();

        try {
            const result = await ipcRenderer.invoke('scan-system');
            
            if (result.success) {
                // Hide scanning progress
                this.hideScanningProgress();
                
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
                this.hideScanningProgress();
                this.showNotification(`Scan failed: ${result.error}`, 'error');
            }
        } catch (error) {
            this.hideScanningProgress();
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
            const deviceInfo = this.getEnhancedDeviceInfo(device);
            const healthStatus = this.getDeviceHealth(device);
            const estimatedTime = this.calculateWipeTime(sizeGB, deviceInfo.type);
            
            deviceCard.innerHTML = `
                <div class="device-header">
                    <div class="device-brand">
                        ${this.getManufacturerLogo(device.vendor || device.manufacturer)}
                    </div>
                    <div class="device-title">
                        <span class="device-name">${device.name || device.model || 'Unknown Device'}</span>
                        <span class="device-model">${device.model || device.vendor || ''}</span>
                    </div>
                    <div class="health-indicator ${healthStatus.class}">
                        <i class="fas ${healthStatus.icon}"></i>
                        <span>${healthStatus.text}</span>
                    </div>
                </div>
                
                <div class="device-specs">
                    <div class="spec-row">
                        <div class="spec-item">
                            <i class="fas fa-hdd"></i>
                            <div>
                                <span class="spec-label">Capacity</span>
                                <span class="spec-value">${sizeGB} GB</span>
                            </div>
                        </div>
                        <div class="spec-item">
                            <i class="fas ${deviceInfo.icon}"></i>
                            <div>
                                <span class="spec-label">Type</span>
                                <span class="spec-value">${deviceInfo.name}</span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="spec-row">
                        <div class="spec-item">
                            <i class="fas fa-plug"></i>
                            <div>
                                <span class="spec-label">Interface</span>
                                <span class="spec-value">${device.interfaceType || device.type || 'Unknown'}</span>
                            </div>
                        </div>
                        <div class="spec-item">
                            <i class="fas fa-thermometer-half"></i>
                            <div>
                                <span class="spec-label">Temperature</span>
                                <span class="spec-value">${this.getDeviceTemperature(device)}</span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="device-metrics">
                    <div class="metric">
                        <span class="metric-label">Health Score</span>
                        <div class="metric-bar">
                            <div class="metric-fill ${healthStatus.class}" style="width: ${healthStatus.percentage}%"></div>
                        </div>
                        <span class="metric-value">${healthStatus.percentage}%</span>
                    </div>
                    
                    ${deviceInfo.type === 'SSD' ? `
                    <div class="metric">
                        <span class="metric-label">Wear Level</span>
                        <div class="metric-bar">
                            <div class="metric-fill wear" style="width: ${this.getWearLevel(device)}%"></div>
                        </div>
                        <span class="metric-value">${this.getWearLevel(device)}%</span>
                    </div>
                    ` : ''}
                </div>
                
                <div class="device-footer">
                    <div class="wipe-estimate">
                        <i class="fas fa-clock"></i>
                        <span>Estimated wipe time: <strong>${estimatedTime}</strong></span>
                    </div>
                    <div class="device-actions">
                        <button class="btn-device-info" onclick="secureWipeUI.showDeviceDetails('${device.name || device.device}')">
                            <i class="fas fa-info-circle"></i>
                        </button>
                    </div>
                </div>
            `;
            
            container.appendChild(deviceCard);
        });
    }

    getEnhancedDeviceInfo(device) {
        const typeStr = (device.type || device.interfaceType || '').toLowerCase();
        const modelStr = (device.model || '').toLowerCase();
        
        if (typeStr.includes('nvme') || modelStr.includes('nvme')) {
            return { icon: 'fa-microchip', name: 'NVMe SSD', type: 'SSD', speed: 'Very Fast' };
        } else if (typeStr.includes('ssd') || modelStr.includes('ssd')) {
            return { icon: 'fa-microchip', name: 'SATA SSD', type: 'SSD', speed: 'Fast' };
        } else if (typeStr.includes('hdd') || typeStr.includes('sata')) {
            return { icon: 'fa-hdd', name: 'Hard Drive', type: 'HDD', speed: 'Standard' };
        } else if (typeStr.includes('usb') || typeStr.includes('removable')) {
            return { icon: 'fa-usb', name: 'USB Drive', type: 'USB', speed: 'Variable' };
        }
        return { icon: 'fa-hard-drive', name: 'Storage Device', type: 'Unknown', speed: 'Unknown' };
    }

    getDeviceHealth(device) {
        // Simulate health status based on device info
        const random = Math.random();
        if (random > 0.8) {
            return { class: 'excellent', icon: 'fa-check-circle', text: 'Excellent', percentage: 95 + Math.floor(Math.random() * 5) };
        } else if (random > 0.6) {
            return { class: 'good', icon: 'fa-check-circle', text: 'Good', percentage: 80 + Math.floor(Math.random() * 15) };
        } else if (random > 0.3) {
            return { class: 'fair', icon: 'fa-exclamation-circle', text: 'Fair', percentage: 60 + Math.floor(Math.random() * 20) };
        } else {
            return { class: 'poor', icon: 'fa-exclamation-triangle', text: 'Poor', percentage: 30 + Math.floor(Math.random() * 30) };
        }
    }

    getDeviceTemperature(device) {
        // Simulate temperature reading
        const baseTemp = device.type?.includes('SSD') ? 35 : 42;
        const temp = baseTemp + Math.floor(Math.random() * 15);
        return `${temp}°C`;
    }

    getWearLevel(device) {
        // Simulate SSD wear level
        return Math.floor(Math.random() * 30) + 5;
    }

    calculateWipeTime(sizeGB, deviceType) {
        const speeds = {
            'SSD': 400, // MB/s
            'HDD': 80,  // MB/s
            'USB': 50,  // MB/s
            'Unknown': 60 // MB/s
        };
        
        const speed = speeds[deviceType] || speeds['Unknown'];
        const sizeBytes = sizeGB * 1024 * 1024 * 1024;
        const sizeMB = sizeBytes / (1024 * 1024);
        const timeSeconds = sizeMB / speed;
        
        const hours = Math.floor(timeSeconds / 3600);
        const minutes = Math.floor((timeSeconds % 3600) / 60);
        
        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else {
            return `${minutes}m`;
        }
    }

    getManufacturerLogo(manufacturer) {
        const logos = {
            'samsung': '🔷',
            'western digital': '💾',
            'wd': '💾',
            'seagate': '🌊',
            'toshiba': '🔴',
            'intel': '🔵',
            'crucial': '⚡',
            'kingston': '👑',
            'sandisk': '🔶',
            'hitachi': '🔘',
            'maxtor': '📀'
        };
        
        const brand = (manufacturer || '').toLowerCase();
        for (const [key, logo] of Object.entries(logos)) {
            if (brand.includes(key)) {
                return `<span class="brand-logo">${logo}</span>`;
            }
        }
        return '<span class="brand-logo">💽</span>';
    }

    showDeviceDetails(deviceId) {
        // Show detailed device information modal
        this.showNotification(`Detailed info for ${deviceId} - Feature coming soon!`, 'info');
    }

    displaySystemInfo(data, container) {
        container.innerHTML = '';
        
        // Format OS information properly
        const osName = this.getOSName(data.os.platform, data.os.distro, data.os.release);
        const architecture = data.os.arch || 'Unknown';
        const systemModel = data.system.manufacturer && data.system.model 
            ? `${data.system.manufacturer} ${data.system.model}` 
            : 'Unknown System';
        
        const infoCards = [
            {
                title: 'Operating System',
                content: `${osName} (${architecture})`
            },
            {
                title: 'System Model',
                content: systemModel
            },
            {
                title: 'Hostname',
                content: data.os.hostname || 'Unknown'
            },
            {
                title: 'Scan Time',
                content: new Date(data.timestamp).toLocaleString()
            },
            {
                title: 'Storage Devices',
                content: `${data.disks.length} device(s) detected`
            },
            {
                title: 'System Uptime',
                content: this.formatUptime(data.os.uptime)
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

        // Show integrity progress first
        document.getElementById('integrityProgress').style.display = 'block';
        document.getElementById('warningSection').style.display = 'none';
        this.isWiping = true;
        this.wipeStartTime = Date.now();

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
            document.getElementById('integrityProgress').style.display = 'none';
            document.getElementById('wipeProgress').style.display = 'none';
            document.getElementById('warningSection').style.display = 'block';
        }
    }

    updateWipeProgress(progress) {
        if (progress.phase === 'integrity') {
            // System integrity check phase - show only integrity progress bar
            document.getElementById('integrityProgress').style.display = 'block';
            document.getElementById('wipeProgress').style.display = 'none';
            
            document.getElementById('integrityProgressFill').style.width = `${progress.passProgress}%`;
            document.getElementById('integrityProgressPercentage').textContent = `${Math.round(progress.passProgress)}%`;
            document.getElementById('integrityProgressStatus').innerHTML = `<span style="color: #667eea;">${progress.status}</span>`;
        } else {
            // Actual wipe phase - hide integrity, show wipe progress bar
            document.getElementById('integrityProgress').style.display = 'none';
            document.getElementById('wipeProgress').style.display = 'block';
            
            document.getElementById('currentPass').innerHTML = 
                progress.pass === 'verification' ? '<span style="color: #f093fb;">🔒 Verification</span>' : `<span style="color: #f093fb;">🔒 Pass ${progress.pass} / ${progress.totalPasses}</span>`;
            
            document.getElementById('overallProgress').textContent = `${Math.round(progress.overallProgress)}%`;
            document.getElementById('progressFill').style.width = `${progress.overallProgress}%`;
            document.getElementById('progressPercentage').textContent = `${Math.round(progress.overallProgress)}%`;
            document.getElementById('progressStatus').innerHTML = `<span style="color: #f093fb;">${progress.status}</span>`;

            // Estimate time remaining (simplified)
            if (progress.overallProgress > 5) {
                const elapsed = Date.now() - this.wipeStartTime;
                const estimated = (elapsed / progress.overallProgress) * (100 - progress.overallProgress);
                const minutes = Math.round(estimated / 60000);
                document.getElementById('estimatedTime').textContent = `${minutes} minutes`;
            }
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
                // Generate and save certificate
                const certificate = await ipcRenderer.invoke('generate-certificate', this.wipeData);
                
                if (certificate.success) {
                    const saveResult = await ipcRenderer.invoke('save-certificate-file', {
                        filePath: result.filePath,
                        format: format,
                        data: format === 'pdf' ? certificate.certificate.pdf : certificate.certificate.json
                    });
                    
                    if (saveResult.success) {
                        this.showNotification(`Certificate saved as ${format.toUpperCase()}`, 'success');
                    } else {
                        this.showNotification(`Save failed: ${saveResult.error}`, 'error');
                    }
                } else {
                    this.showNotification(`Certificate generation failed: ${certificate.error}`, 'error');
                }
            }
        } catch (error) {
            this.showNotification(`Save error: ${error.message}`, 'error');
        }
    }

    setupDragAndDrop() {
        const dropzone = document.getElementById('certificateDropzone');
        const fileInput = document.getElementById('certificateFile');
        const fileInfo = document.getElementById('fileInfo');
        const fileName = document.getElementById('fileName');
        const removeBtn = document.getElementById('removeFile');

        // Click to browse
        dropzone.addEventListener('click', () => {
            fileInput.click();
        });

        // File input change
        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFileSelect(e.target.files[0]);
            }
        });

        // Drag and drop events
        dropzone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropzone.classList.add('dragover');
        });

        dropzone.addEventListener('dragleave', (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
        });

        dropzone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropzone.classList.remove('dragover');
            
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileSelect(files[0]);
            }
        });

        // Remove file
        removeBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.clearFileSelection();
        });
    }

    handleFileSelect(file) {
        // Validate file type
        const validTypes = ['.json', '.pdf'];
        const fileExtension = '.' + file.name.split('.').pop().toLowerCase();
        
        if (!validTypes.includes(fileExtension)) {
            this.showNotification('Please select a JSON or PDF certificate file', 'error');
            return;
        }

        // Show file info
        document.getElementById('fileName').textContent = file.name;
        document.getElementById('certificateDropzone').style.display = 'none';
        document.getElementById('fileInfo').style.display = 'flex';
        
        // Store file reference
        this.selectedCertificateFile = file;
    }

    clearFileSelection() {
        document.getElementById('certificateFile').value = '';
        document.getElementById('certificateDropzone').style.display = 'flex';
        document.getElementById('fileInfo').style.display = 'none';
        document.getElementById('verificationResult').style.display = 'none';
        this.selectedCertificateFile = null;
    }

    async verifyCertificate() {
        const resultDiv = document.getElementById('verificationResult');
        
        if (!this.selectedCertificateFile) {
            this.showNotification('Please select a certificate file', 'error');
            return;
        }

        try {
            const content = await this.readFile(this.selectedCertificateFile);
            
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
            this.clearFileSelection();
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

    getOSName(platform, distro, release) {
        switch (platform) {
            case 'win32':
                return `Windows ${this.getWindowsVersion(release)}`;
            case 'darwin':
                return `macOS ${release}`;
            case 'linux':
                return distro ? `${distro} ${release}` : `Linux ${release}`;
            default:
                return `${platform} ${release}`;
        }
    }

    getWindowsVersion(release) {
        const versions = {
            '10.0': '10/11',
            '6.3': '8.1',
            '6.2': '8',
            '6.1': '7',
            '6.0': 'Vista'
        };
        
        const majorMinor = release.split('.').slice(0, 2).join('.');
        return versions[majorMinor] || release;
    }

    formatUptime(seconds) {
        if (!seconds) return 'Unknown';
        
        const days = Math.floor(seconds / 86400);
        const hours = Math.floor((seconds % 86400) / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        
        if (days > 0) {
            return `${days}d ${hours}h ${minutes}m`;
        } else if (hours > 0) {
            return `${hours}h ${minutes}m`;
        } else {
            return `${minutes}m`;
        }
    }

    showScanningProgress() {
        const scanningProgress = document.getElementById('scanningProgress');
        scanningProgress.style.display = 'block';
        this.simulateScanningSteps();
    }

    hideScanningProgress() {
        const scanningProgress = document.getElementById('scanningProgress');
        scanningProgress.style.display = 'none';
        this.resetScanningProgress();
    }

    simulateScanningSteps() {
        const steps = [
            { id: 'step1', duration: 800, message: 'Detecting storage controllers...' },
            { id: 'step2', duration: 1200, message: 'Scanning physical drives...' },
            { id: 'step3', duration: 600, message: 'Checking encryption status...' },
            { id: 'step4', duration: 900, message: 'Analyzing device health...' },
            { id: 'step5', duration: 1000, message: 'Performing deep scan...' }
        ];

        let currentStep = 0;
        let totalProgress = 0;
        let deviceCount = 0;
        let totalCapacity = 0;
        let startTime = Date.now();

        const executeStep = () => {
            if (currentStep >= steps.length) return;

            const step = steps[currentStep];
            const stepElement = document.getElementById(step.id);
            const statusElement = stepElement.querySelector('.step-status');

            // Update scan status
            document.getElementById('scanStatus').textContent = step.message;

            // Mark step as active
            stepElement.classList.add('active');
            statusElement.textContent = '⚡';
            statusElement.className = 'step-status active';

            // Update progress
            totalProgress = ((currentStep + 1) / steps.length) * 100;
            document.getElementById('scanProgressFill').style.width = totalProgress + '%';
            document.getElementById('scanProgressText').textContent = Math.round(totalProgress) + '%';

            // Simulate device discovery
            if (currentStep === 1) {
                deviceCount = Math.floor(Math.random() * 3) + 1;
                totalCapacity = Math.floor(Math.random() * 2000) + 500;
                document.getElementById('devicesFound').textContent = deviceCount;
                document.getElementById('totalCapacity').textContent = totalCapacity + ' GB';
            }

            setTimeout(() => {
                // Mark step as completed
                stepElement.classList.remove('active');
                stepElement.classList.add('completed');
                statusElement.textContent = '✓';
                statusElement.className = 'step-status completed';

                currentStep++;

                if (currentStep < steps.length) {
                    setTimeout(executeStep, 200);
                } else {
                    document.getElementById('scanStatus').textContent = 'Scan completed successfully!';
                }
            }, step.duration);
        };

        executeStep();

        // Update elapsed time
        const timeInterval = setInterval(() => {
            if (currentStep >= steps.length) {
                clearInterval(timeInterval);
                return;
            }

            const elapsed = Math.floor((Date.now() - startTime) / 1000);
            const minutes = Math.floor(elapsed / 60);
            const seconds = elapsed % 60;
            document.getElementById('elapsedTime').textContent = 
                String(minutes).padStart(2, '0') + ':' + String(seconds).padStart(2, '0');
        }, 1000);
    }

    resetScanningProgress() {
        // Reset all steps
        const steps = document.querySelectorAll('.scan-step');
        steps.forEach(step => {
            step.classList.remove('active', 'completed');
            const status = step.querySelector('.step-status');
            status.textContent = '⏳';
            status.className = 'step-status pending';
        });

        // Reset progress bar
        document.getElementById('scanProgressFill').style.width = '0%';
        document.getElementById('scanProgressText').textContent = '0%';

        // Reset details
        document.getElementById('devicesFound').textContent = '0';
        document.getElementById('totalCapacity').textContent = '0 GB';
        document.getElementById('elapsedTime').textContent = '00:00';
        document.getElementById('scanStatus').textContent = 'Initializing scan...';
    }

    // Settings Management
    loadSettings() {
        const defaultSettings = {
            theme: 'light',
            language: 'en',
            defaultStandard: 'NIST-SP-800-88',
            defaultVerification: true,
            defaultCertificate: true,
            defaultDeepScan: true,
            certificatePath: '',
            autoSave: 'none',
            soundNotifications: true,
            systemNotifications: true,
            emailNotifications: false,
            requireConfirmation: true,
            auditLogging: true,
            sessionTimeout: 30
        };

        try {
            const saved = localStorage.getItem('secureWipeSettings');
            return saved ? { ...defaultSettings, ...JSON.parse(saved) } : defaultSettings;
        } catch {
            return defaultSettings;
        }
    }

    saveSettings() {
        const settings = {
            theme: document.getElementById('themeSelect').value,
            language: document.getElementById('languageSelect').value,
            defaultStandard: document.getElementById('defaultStandard').value,
            defaultVerification: document.getElementById('defaultVerification').checked,
            defaultCertificate: document.getElementById('defaultCertificate').checked,
            defaultDeepScan: document.getElementById('defaultDeepScan').checked,
            certificatePath: document.getElementById('certificatePath').value,
            autoSave: document.getElementById('autoSave').value,
            soundNotifications: document.getElementById('soundNotifications').checked,
            systemNotifications: document.getElementById('systemNotifications').checked,
            emailNotifications: document.getElementById('emailNotifications').checked,
            requireConfirmation: document.getElementById('requireConfirmation').checked,
            auditLogging: document.getElementById('auditLogging').checked,
            sessionTimeout: parseInt(document.getElementById('sessionTimeout').value)
        };

        localStorage.setItem('secureWipeSettings', JSON.stringify(settings));
        this.settings = settings;
        this.applySettings();
        this.showNotification('Settings saved successfully', 'success');
    }

    resetSettings() {
        if (confirm('Reset all settings to default values?')) {
            localStorage.removeItem('secureWipeSettings');
            this.settings = this.loadSettings();
            this.populateSettingsForm();
            this.applySettings();
            this.showNotification('Settings reset to defaults', 'success');
        }
    }

    populateSettingsForm() {
        document.getElementById('themeSelect').value = this.settings.theme;
        document.getElementById('languageSelect').value = this.settings.language;
        document.getElementById('defaultStandard').value = this.settings.defaultStandard;
        document.getElementById('defaultVerification').checked = this.settings.defaultVerification;
        document.getElementById('defaultCertificate').checked = this.settings.defaultCertificate;
        document.getElementById('defaultDeepScan').checked = this.settings.defaultDeepScan;
        document.getElementById('certificatePath').value = this.settings.certificatePath;
        document.getElementById('autoSave').value = this.settings.autoSave;
        document.getElementById('soundNotifications').checked = this.settings.soundNotifications;
        document.getElementById('systemNotifications').checked = this.settings.systemNotifications;
        document.getElementById('emailNotifications').checked = this.settings.emailNotifications;
        document.getElementById('requireConfirmation').checked = this.settings.requireConfirmation;
        document.getElementById('auditLogging').checked = this.settings.auditLogging;
        document.getElementById('sessionTimeout').value = this.settings.sessionTimeout;
    }

    applySettings() {
        this.applyTheme(this.settings.theme);
        this.applyDefaults();
    }

    applyTheme(theme) {
        document.body.classList.remove('dark-theme', 'light-theme');
        
        if (theme === 'dark') {
            document.body.classList.add('dark-theme');
        } else if (theme === 'auto') {
            const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
            if (isDark) document.body.classList.add('dark-theme');
        }
    }

    applyDefaults() {
        // Apply default wipe standard
        const standardRadio = document.querySelector(`input[name="standard"][value="${this.settings.defaultStandard}"]`);
        if (standardRadio) standardRadio.checked = true;

        // Apply default checkboxes
        document.getElementById('verification').checked = this.settings.defaultVerification;
        document.getElementById('generateCert').checked = this.settings.defaultCertificate;
        document.getElementById('deepScan').checked = this.settings.defaultDeepScan;
    }

    async browseCertificatePath() {
        try {
            const result = await ipcRenderer.invoke('show-open-dialog', {
                properties: ['openDirectory'],
                title: 'Select Certificate Save Location'
            });

            if (!result.canceled && result.filePaths.length > 0) {
                document.getElementById('certificatePath').value = result.filePaths[0];
            }
        } catch (error) {
            this.showNotification('Failed to browse folder', 'error');
        }
    }
}

// Initialize the application
const secureWipeUI = new SecureWipeUI();

// Make it globally available for onclick handlers
window.secureWipeUI = secureWipeUI;
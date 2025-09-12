const fs = require('fs').promises;
const crypto = require('crypto');
const forge = require('node-forge');
const { jsPDF } = require('jspdf');
const QRCode = require('qrcode');

class CertificateGenerator {
    constructor() {
        this.privateKey = null;
        this.publicKey = null;
        this.initializeKeys();
    }

    initializeKeys() {
        // Generate RSA key pair for certificate signing
        const keypair = forge.pki.rsa.generateKeyPair(2048);
        this.privateKey = keypair.privateKey;
        this.publicKey = keypair.publicKey;
    }

    async generate(wipeData) {
        const certificateData = {
            id: this.generateCertificateId(),
            version: '1.0',
            issuer: 'SecureWipe Pro Certification Authority',
            issuedAt: new Date().toISOString(),
            wipeDetails: {
                deviceId: wipeData.deviceId,
                standard: wipeData.standard,
                passes: wipeData.passes,
                startTime: wipeData.startTime,
                endTime: wipeData.endTime,
                duration: this.calculateDuration(wipeData.startTime, wipeData.endTime),
                verification: wipeData.verification,
                hash: wipeData.hash
            },
            systemInfo: {
                os: process.platform,
                hostname: require('os').hostname(),
                timestamp: new Date().toISOString()
            },
            compliance: {
                nistCompliant: wipeData.standard.includes('NIST'),
                standard: wipeData.standard,
                certificationLevel: this.getCertificationLevel(wipeData.standard)
            }
        };

        // Generate digital signature
        const signature = this.signCertificate(certificateData);
        certificateData.signature = signature;

        // Generate QR code for verification
        const qrCode = await this.generateQRCode(certificateData);
        certificateData.qrCode = qrCode;

        // Generate PDF and JSON certificates
        const pdfCertificate = await this.generatePDFCertificate(certificateData);
        const jsonCertificate = JSON.stringify(certificateData, null, 2);

        return {
            pdf: pdfCertificate,
            json: jsonCertificate,
            data: certificateData
        };
    }

    generateCertificateId() {
        const timestamp = Date.now().toString(36);
        const random = Math.random().toString(36).substr(2, 9);
        return `SWP-${timestamp}-${random}`.toUpperCase();
    }

    calculateDuration(startTime, endTime) {
        const start = new Date(startTime);
        const end = new Date(endTime);
        const durationMs = end - start;
        
        const hours = Math.floor(durationMs / (1000 * 60 * 60));
        const minutes = Math.floor((durationMs % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((durationMs % (1000 * 60)) / 1000);
        
        return `${hours}h ${minutes}m ${seconds}s`;
    }

    getCertificationLevel(standard) {
        const levels = {
            'NIST-SP-800-88': 'Government Grade',
            'DoD-5220.22-M': 'Military Grade',
            'Gutmann': 'Maximum Security',
            'Random': 'Standard'
        };
        return levels[standard] || 'Standard';
    }

    signCertificate(certificateData) {
        const dataToSign = JSON.stringify({
            id: certificateData.id,
            wipeDetails: certificateData.wipeDetails,
            issuedAt: certificateData.issuedAt
        });

        const md = forge.md.sha256.create();
        md.update(dataToSign, 'utf8');
        const signature = this.privateKey.sign(md);
        return forge.util.encode64(signature);
    }

    async generateQRCode(certificateData) {
        const verificationUrl = `https://verify.securewipe.pro/cert/${certificateData.id}`;
        const qrCodeDataURL = await QRCode.toDataURL(verificationUrl, {
            width: 200,
            margin: 2,
            color: {
                dark: '#000000',
                light: '#FFFFFF'
            }
        });
        return qrCodeDataURL;
    }

    async generatePDFCertificate(certificateData) {
        const doc = new jsPDF();
        
        // Header
        doc.setFontSize(24);
        doc.setTextColor(0, 102, 204);
        doc.text('SECURE DATA WIPE CERTIFICATE', 105, 30, { align: 'center' });
        
        // Subtitle
        doc.setFontSize(12);
        doc.setTextColor(100, 100, 100);
        doc.text('Digitally Signed & Tamper-Proof Verification', 105, 40, { align: 'center' });
        
        // Certificate ID
        doc.setFontSize(14);
        doc.setTextColor(0, 0, 0);
        doc.text(`Certificate ID: ${certificateData.id}`, 20, 60);
        
        // Wipe Details Section
        doc.setFontSize(16);
        doc.setTextColor(0, 102, 204);
        doc.text('WIPE DETAILS', 20, 80);
        
        doc.setFontSize(11);
        doc.setTextColor(0, 0, 0);
        const wipeDetails = [
            `Device ID: ${certificateData.wipeDetails.deviceId}`,
            `Wipe Standard: ${certificateData.wipeDetails.standard}`,
            `Certification Level: ${certificateData.compliance.certificationLevel}`,
            `Number of Passes: ${certificateData.wipeDetails.passes}`,
            `Start Time: ${new Date(certificateData.wipeDetails.startTime).toLocaleString()}`,
            `End Time: ${new Date(certificateData.wipeDetails.endTime).toLocaleString()}`,
            `Duration: ${certificateData.wipeDetails.duration}`,
            `Verification: ${certificateData.wipeDetails.verification ? 'Completed' : 'Not Performed'}`,
            `NIST Compliant: ${certificateData.compliance.nistCompliant ? 'Yes' : 'No'}`
        ];
        
        wipeDetails.forEach((detail, index) => {
            doc.text(detail, 20, 95 + (index * 8));
        });
        
        // Security Hash
        doc.setFontSize(16);
        doc.setTextColor(0, 102, 204);
        doc.text('SECURITY VERIFICATION', 20, 180);
        
        doc.setFontSize(10);
        doc.setTextColor(0, 0, 0);
        doc.text(`Hash: ${certificateData.wipeDetails.hash}`, 20, 195);
        doc.text(`Signature: ${certificateData.signature.substring(0, 60)}...`, 20, 205);
        
        // QR Code
        if (certificateData.qrCode) {
            doc.addImage(certificateData.qrCode, 'PNG', 150, 160, 40, 40);
            doc.setFontSize(10);
            doc.text('Scan to verify online', 155, 210);
        }
        
        // Footer
        doc.setFontSize(8);
        doc.setTextColor(100, 100, 100);
        doc.text(`Issued by: ${certificateData.issuer}`, 20, 250);
        doc.text(`Issue Date: ${new Date(certificateData.issuedAt).toLocaleString()}`, 20, 260);
        doc.text('This certificate is digitally signed and tamper-proof', 20, 270);
        
        return doc.output('arraybuffer');
    }

    async verify(certificateData) {
        try {
            if (typeof certificateData === 'string') {
                certificateData = JSON.parse(certificateData);
            }

            // Verify signature
            const dataToVerify = JSON.stringify({
                id: certificateData.id,
                wipeDetails: certificateData.wipeDetails,
                issuedAt: certificateData.issuedAt
            });

            const md = forge.md.sha256.create();
            md.update(dataToVerify, 'utf8');
            const signature = forge.util.decode64(certificateData.signature);
            
            const isValid = this.publicKey.verify(md.digest().bytes(), signature);
            
            return {
                valid: isValid,
                certificateId: certificateData.id,
                issuedAt: certificateData.issuedAt,
                wipeStandard: certificateData.wipeDetails.standard,
                nistCompliant: certificateData.compliance.nistCompliant,
                verifiedAt: new Date().toISOString()
            };
        } catch (error) {
            return {
                valid: false,
                error: error.message,
                verifiedAt: new Date().toISOString()
            };
        }
    }
}

module.exports = CertificateGenerator;
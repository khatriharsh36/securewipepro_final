#!/bin/bash

# SecureWipe Pro Installation Script for Linux/macOS
# Copyright (c) 2024 SecureWipe Pro Team

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}❌${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_info() {
    echo -e "${BLUE}ℹ${NC} $1"
}

# Header
echo
echo "========================================"
echo "  SecureWipe Pro Installation Script"
echo "========================================"
echo
echo "This script will install SecureWipe Pro and its dependencies."
echo

# Check if running as root (not recommended for npm install)
if [[ $EUID -eq 0 ]]; then
    print_warning "Running as root is not recommended for npm installations"
    read -p "Continue anyway? (y/N): " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

# Detect OS
OS="unknown"
if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    OS="linux"
elif [[ "$OSTYPE" == "darwin"* ]]; then
    OS="macos"
else
    print_error "Unsupported operating system: $OSTYPE"
    exit 1
fi

print_info "Detected OS: $OS"

# Check system requirements
echo
echo "Checking system requirements..."

# Check Node.js
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    print_status "Node.js is installed: $NODE_VERSION"
    
    # Check if version is 16 or higher
    NODE_MAJOR=$(echo $NODE_VERSION | cut -d'.' -f1 | sed 's/v//')
    if [ "$NODE_MAJOR" -lt 16 ]; then
        print_error "Node.js version 16 or higher is required"
        exit 1
    fi
else
    print_error "Node.js is not installed"
    echo "Please install Node.js 16+ from https://nodejs.org"
    exit 1
fi

# Check npm
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm --version)
    print_status "npm is available: $NPM_VERSION"
else
    print_error "npm is not available"
    exit 1
fi

# Check for required system tools
if [[ "$OS" == "linux" ]]; then
    # Check for required Linux tools
    REQUIRED_TOOLS=("lsblk" "dd" "sync")
    for tool in "${REQUIRED_TOOLS[@]}"; do
        if command -v $tool &> /dev/null; then
            print_status "$tool is available"
        else
            print_error "$tool is required but not installed"
            echo "Please install $tool using your package manager"
            exit 1
        fi
    done
fi

# Install dependencies
echo
echo "Installing dependencies..."
if npm install; then
    print_status "Dependencies installed successfully"
else
    print_error "Failed to install dependencies"
    exit 1
fi

# Build application
echo
echo "Building application..."
if npm run build; then
    print_status "Application built successfully"
else
    print_error "Failed to build application"
    exit 1
fi

# Create application directory
APP_DIR="$HOME/.local/share/securewipe-pro"
BIN_DIR="$HOME/.local/bin"
DESKTOP_DIR="$HOME/.local/share/applications"

echo
echo "Installing application files..."

# Create directories
mkdir -p "$APP_DIR"
mkdir -p "$BIN_DIR"
mkdir -p "$DESKTOP_DIR"

# Copy application files
if [[ "$OS" == "linux" ]]; then
    cp -r dist/* "$APP_DIR/"
    cp assets/icon.png "$APP_DIR/"
elif [[ "$OS" == "macos" ]]; then
    cp -r "dist/SecureWipe Pro.app" "/Applications/"
    print_status "Application installed to /Applications/"
fi

# Create launcher script
LAUNCHER_SCRIPT="$BIN_DIR/securewipe-pro"
cat > "$LAUNCHER_SCRIPT" << EOF
#!/bin/bash
cd "$APP_DIR"
if [[ "$OS" == "linux" ]]; then
    ./SecureWipe-Pro.AppImage "\$@"
elif [[ "$OS" == "macos" ]]; then
    open "/Applications/SecureWipe Pro.app" --args "\$@"
fi
EOF

chmod +x "$LAUNCHER_SCRIPT"
print_status "Launcher script created"

# Create desktop entry (Linux only)
if [[ "$OS" == "linux" ]]; then
    DESKTOP_FILE="$DESKTOP_DIR/securewipe-pro.desktop"
    cat > "$DESKTOP_FILE" << EOF
[Desktop Entry]
Version=1.0
Type=Application
Name=SecureWipe Pro
Comment=Professional Data Wiping Solution
Exec=$LAUNCHER_SCRIPT
Icon=$APP_DIR/icon.png
Terminal=false
Categories=System;Security;
Keywords=wipe;secure;delete;erase;data;
MimeType=application/x-securewipe-certificate;
EOF

    chmod +x "$DESKTOP_FILE"
    print_status "Desktop entry created"
    
    # Update desktop database
    if command -v update-desktop-database &> /dev/null; then
        update-desktop-database "$DESKTOP_DIR" 2>/dev/null || true
    fi
fi

# Add to PATH if not already there
if [[ ":$PATH:" != *":$BIN_DIR:"* ]]; then
    echo
    print_info "Adding $BIN_DIR to PATH"
    
    # Determine shell config file
    SHELL_CONFIG=""
    if [[ -f "$HOME/.bashrc" ]]; then
        SHELL_CONFIG="$HOME/.bashrc"
    elif [[ -f "$HOME/.zshrc" ]]; then
        SHELL_CONFIG="$HOME/.zshrc"
    elif [[ -f "$HOME/.profile" ]]; then
        SHELL_CONFIG="$HOME/.profile"
    fi
    
    if [[ -n "$SHELL_CONFIG" ]]; then
        echo "export PATH=\"\$PATH:$BIN_DIR\"" >> "$SHELL_CONFIG"
        print_status "Added to PATH in $SHELL_CONFIG"
        print_info "Please restart your terminal or run: source $SHELL_CONFIG"
    fi
fi

# Set up file associations (Linux only)
if [[ "$OS" == "linux" ]]; then
    echo
    echo "Setting up file associations..."
    
    # Create MIME type for certificates
    MIME_DIR="$HOME/.local/share/mime/packages"
    mkdir -p "$MIME_DIR"
    
    cat > "$MIME_DIR/securewipe-certificate.xml" << EOF
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
    <mime-type type="application/x-securewipe-certificate">
        <comment>SecureWipe Pro Certificate</comment>
        <glob pattern="*.swp"/>
        <glob pattern="*.swc"/>
    </mime-type>
</mime-info>
EOF

    # Update MIME database
    if command -v update-mime-database &> /dev/null; then
        update-mime-database "$HOME/.local/share/mime" 2>/dev/null || true
        print_status "File associations configured"
    fi
fi

# Create uninstaller
echo
echo "Creating uninstaller..."
UNINSTALLER="$APP_DIR/uninstall.sh"
cat > "$UNINSTALLER" << EOF
#!/bin/bash
echo "Uninstalling SecureWipe Pro..."

# Remove application files
rm -rf "$APP_DIR"
rm -f "$LAUNCHER_SCRIPT"
rm -f "$DESKTOP_FILE"

# Remove from Applications (macOS)
if [[ "$OS" == "macos" ]]; then
    rm -rf "/Applications/SecureWipe Pro.app"
fi

# Remove MIME types (Linux)
if [[ "$OS" == "linux" ]]; then
    rm -f "$MIME_DIR/securewipe-certificate.xml"
    if command -v update-mime-database &> /dev/null; then
        update-mime-database "$HOME/.local/share/mime" 2>/dev/null || true
    fi
fi

echo "SecureWipe Pro has been uninstalled."
echo "You may need to manually remove the PATH entry from your shell configuration."
EOF

chmod +x "$UNINSTALLER"
print_status "Uninstaller created at $UNINSTALLER"

# Installation complete
echo
echo "========================================"
echo "  Installation Complete!"
echo "========================================"
echo
print_status "SecureWipe Pro has been successfully installed."
echo
echo "You can now:"
if [[ "$OS" == "linux" ]]; then
    echo "• Launch from applications menu"
    echo "• Run from terminal: securewipe-pro"
elif [[ "$OS" == "macos" ]]; then
    echo "• Launch from Applications folder"
    echo "• Run from terminal: securewipe-pro"
fi
echo "• Run from source: npm start"
echo
echo "For support and documentation:"
echo "• Website: https://securewipe.pro"
echo "• Email: support@securewipe.pro"
echo "• Documentation: https://docs.securewipe.pro"
echo
print_warning "IMPORTANT SECURITY NOTICE:"
echo "This application can permanently destroy data."
echo "Always backup important files before use."
echo

# Ask to launch
read -p "Would you like to launch SecureWipe Pro now? (y/N): " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo
    print_info "Launching SecureWipe Pro..."
    "$LAUNCHER_SCRIPT" &
fi

echo
print_status "Thank you for installing SecureWipe Pro!"
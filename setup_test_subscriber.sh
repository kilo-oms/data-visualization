#!/bin/bash
###############################################################################
# setup_test_subscriber.sh
# Setup script for TypeScript MBO test subscriber
# Author: Hoang Nguyen & Tan A. Pham
# Created: 2025-09-08
###############################################################################

set -e

echo "🔧 Setting up TypeScript MBO Test Subscriber Environment"
echo "========================================================"
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js (v16+) first."
    echo "   Visit: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node --version | cut -c 2-)
REQUIRED_VERSION="16.0.0"

# Simple version comparison
if [ "$(printf '%s\n' "$REQUIRED_VERSION" "$NODE_VERSION" | sort -V | head -n1)" != "$REQUIRED_VERSION" ]; then
    echo "❌ Node.js version $NODE_VERSION is too old. Please install Node.js v16+ first."
    exit 1
fi

echo "✅ Node.js version: $NODE_VERSION"

# Check if npm is available
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not available. Please install npm first."
    exit 1
fi

echo "✅ npm version: $(npm --version)"

# Install Node.js dependencies
echo ""
echo "📦 Installing Node.js dependencies..."
npm install

# Check if TypeScript dependencies are installed
echo ""
echo "🔍 Checking TypeScript setup..."
if [ ! -d "node_modules/typescript" ]; then
    echo "❌ TypeScript not found, installing..."
    npm install typescript ts-node @types/node
fi

echo "✅ TypeScript compiler: $(npx tsc --version)"

# Check if flatc is available for generating TypeScript bindings
if command -v flatc &> /dev/null; then
    echo "✅ FlatBuffers compiler found: $(flatc --version 2>&1 | head -1)"
    
    # Create generated directory
    mkdir -p generated
    
    echo ""
    echo "🔨 Generating TypeScript FlatBuffer bindings..."
    flatc --ts -o generated ../schema/orderbook.fbs
    
    if [ $? -eq 0 ]; then
        echo "✅ TypeScript bindings generated in src/generated/"
        ls -la generated/
    else
        echo "⚠️  Warning: Failed to generate TS bindings, using manual parser instead"
    fi
else
    echo "⚠️  FlatBuffers compiler (flatc) not found."
    echo "   TypeScript bindings will not be generated."
    echo "   Using manual parser instead (should still work)."
    echo "   To install: brew install flatbuffers (macOS) or apt-get install flatbuffers-compiler (Ubuntu)"
fi

# Compile TypeScript
echo ""
echo "🏗️  Compiling TypeScript..."
npm run build

if [ $? -eq 0 ]; then
    echo "✅ TypeScript compilation successful"
else
    echo "❌ TypeScript compilation failed"
    exit 1
fi

# Make scripts executable (for direct execution)
chmod +x src/EnhancedMBOSubscriber.ts

echo ""
echo "🎯 Setup Complete!"
echo "=================="
echo ""
echo "Available commands:"
echo "  🚀 Development mode (with hot reload):"
echo "     npm run dev"
echo ""
echo "  🏗️  Build and run production:"
echo "     npm run build && npm start"
echo ""
echo "  🧪 Run with verbose output:"
echo "     npm test"
echo ""
echo "Usage examples:"
echo ""
echo "  # Start in development mode with default settings"
echo "  npm run dev"
echo ""
echo "  # Development mode with custom endpoint and verbose output"
echo "  npm run dev -- --endpoint tcp://localhost:5578 --verbose"
echo ""
echo "  # Development mode subscribing only to snapshots"
echo "  npm run dev -- --topics mbo_snapshot --log snapshots.jsonl"
echo ""
echo "  # Build and run production version"
echo "  npm run build"
echo "  npm start -- --endpoint tcp://192.168.1.100:5577 --verbose"
echo ""
echo "  # Direct TypeScript execution"
echo "  npx ts-node src/enhanced_test_subscriber.ts --help"
echo ""
echo "Configuration files created:"
echo "  📋 package.json       - Node.js dependencies and scripts"
echo "  ⚙️  tsconfig.json      - TypeScript compiler configuration"
echo "  📂 src/               - TypeScript source code"
echo "  📂 src/types/         - Type definitions"
echo "  📂 src/parsers/       - FlatBuffer parsing logic"
echo "  📂 src/generated/     - Generated FlatBuffer bindings (if available)"
echo ""
echo "🚀 Ready to test MBO data flow with TypeScript!"
echo ""
echo "Quick start:"
echo "  1. Start the MBO publisher: ./bin/cboe_mbo_processing"
echo "  2. In another terminal: npm run dev"
echo "  3. Watch the real-time MBO message parsing!"
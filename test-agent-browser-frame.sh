#!/bin/bash
# Test agent-browser frame command with EniaCode webview

echo "=== Testing frame command with agent-browser ==="
echo ""

# Build the CLI first
echo "Building CLI..."
cd cli && cargo build --quiet 2>&1 | head -5 && cd ..

echo ""
echo "=== Test 1: Try to switch to EniaCode frame by URL ==="
./cli/target/debug/agent-browser frame --url "https://web-ui.eniacode.com" --cdp-port 9222

echo ""
echo "=== Test 2: List all frames (if such command exists) ==="
./cli/target/debug/agent-browser snapshot --cdp-port 9222 2>&1 | head -20

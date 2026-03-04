// Test script for frame switching with --name and --url
// Run with: node test-frame-switch.js

import WebSocket from 'ws';

let ws;
let msgId = 1;
const pending = new Map();

function send(method, params = {}, sessionId = null) {
  return new Promise((resolve, reject) => {
    const id = msgId++;
    const msg = { id, method, params };
    if (sessionId) msg.sessionId = sessionId;
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify(msg));
  });
}

async function main() {
  const cdpPort = process.argv[2] || '9222';

  // Get WebSocket URL
  const response = await fetch(`http://localhost:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = await response.json();
  console.log(`Connecting to: ${webSocketDebuggerUrl}\n`);

  ws = new WebSocket(webSocketDebuggerUrl);

  await new Promise(resolve => ws.on('open', resolve));

  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });

  // List all targets
  const { targetInfos } = await send('Target.getTargets');
  console.log(`Found ${targetInfos.length} CDP targets\n`);

  // Find the main page (VSCode window)
  const mainPageTarget = targetInfos.find(t =>
    t.type === 'page' && t.url.startsWith('vscode-file://')
  );

  if (!mainPageTarget) {
    console.log('Main page target not found!');
    ws.close();
    return;
  }

  console.log(`Main page: ${mainPageTarget.title}`);
  console.log(`URL: ${mainPageTarget.url.substring(0, 70)}...\n`);

  // Attach to main page
  const { sessionId } = await send('Target.attachToTarget', {
    targetId: mainPageTarget.targetId,
    flatten: true
  });

  // Enable domains
  await send('Runtime.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);

  // Get all frames in the page
  const { frameTree } = await send('Page.getFrameTree', {}, sessionId);

  console.log('=== Frame Tree ===');
  function printFrame(frame, indent = 0) {
    const prefix = '  '.repeat(indent);
    console.log(`${prefix}Frame ID: ${frame.frame.id}`);
    console.log(`${prefix}  URL: ${frame.frame.url.substring(0, 60)}`);
    if (frame.frame.name) {
      console.log(`${prefix}  Name: ${frame.frame.name}`);
    }
    if (frame.childFrames) {
      for (const child of frame.childFrames) {
        printFrame(child, indent + 1);
      }
    }
  }
  printFrame(frameTree);

  console.log('\n=== Finding EniaCode iframe ===');

  // Helper to find frame by URL pattern
  function findFrameByUrl(tree, pattern) {
    if (tree.frame.url.includes(pattern)) {
      return tree.frame;
    }
    if (tree.childFrames) {
      for (const child of tree.childFrames) {
        const found = findFrameByUrl(child, pattern);
        if (found) return found;
      }
    }
    return null;
  }

  const eniacodeFrame = findFrameByUrl(frameTree, 'eniacode.com');

  if (eniacodeFrame) {
    console.log(`Found EniaCode frame:`);
    console.log(`  ID: ${eniacodeFrame.id}`);
    console.log(`  URL: ${eniacodeFrame.url}`);
    if (eniacodeFrame.name) {
      console.log(`  Name: ${eniacodeFrame.name}`);
    }

    // Now try to evaluate in this frame
    console.log('\n=== Evaluating in EniaCode frame ===');
    const result = await send('Runtime.evaluate', {
      expression: 'document.title',
      contextId: eniacodeFrame.id,  // Try using frame ID as context
      returnByValue: true
    }, sessionId);

    console.log(`Result:`, result);
  } else {
    console.log('EniaCode frame not found in frame tree');
  }

  ws.close();
  console.log('\nDone!');
}

main().catch(e => {
  console.error('Error:', e.message);
  if (ws) ws.close();
});

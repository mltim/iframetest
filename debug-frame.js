// Debug script to test frame switching in VSCode webview
// Run with: node debug-frame.js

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
  console.log(`Connecting to: ${webSocketDebuggerUrl}`);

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
  console.log(`\nFound ${targetInfos.length} CDP targets:\n`);

  for (const target of targetInfos) {
    const marker = target.url.includes('eniacode.com') ? ' <<<< TARGET' : '';
    console.log(`[${target.type}] ${target.title || '(no title)'}${marker}`);
    console.log(`  URL: ${target.url.substring(0, 70)}`);
    console.log(`  ID: ${target.targetId}\n`);
  }

  // Find EniaCode target
  const eniacodeTarget = targetInfos.find(t => t.url.includes('eniacode.com'));
  if (!eniacodeTarget) {
    console.log('EniaCode target not found!');
    ws.close();
    return;
  }

  console.log('=== Attaching to EniaCode target ===');
  const { sessionId } = await send('Target.attachToTarget', {
    targetId: eniacodeTarget.targetId,
    flatten: true
  });
  console.log(`Session ID: ${sessionId}`);

  // Enable Runtime in this session
  await send('Runtime.enable', {}, sessionId);
  console.log('Runtime.enable OK');

  // Evaluate
  const result = await send('Runtime.evaluate', {
    expression: 'document.title',
    returnByValue: true
  }, sessionId);
  console.log(`\nPage title: ${result.result.value}`);

  // Get body text
  const bodyResult = await send('Runtime.evaluate', {
    expression: 'document.body.innerText.substring(0, 300)',
    returnByValue: true
  }, sessionId);
  console.log(`\nPage content (first 300 chars):\n${bodyResult.result.value}`);

  // List interactive elements
  const elementsResult = await send('Runtime.evaluate', {
    expression: `JSON.stringify(
      Array.from(document.querySelectorAll('button, input, a, [role="button"], textarea'))
        .slice(0, 15)
        .map((el, i) => ({
          ref: '@e' + (i+1),
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.value || el.placeholder || '').substring(0, 40).trim(),
          type: el.type || ''
        }))
    )`,
    returnByValue: true
  }, sessionId);

  console.log('\n=== Interactive Elements ===');
  const elements = JSON.parse(elementsResult.result.value);
  for (const el of elements) {
    console.log(`${el.ref} [${el.tag}${el.type ? ' type=' + el.type : ''}] "${el.text}"`);
  }

  ws.close();
  console.log('\nDone!');
}

main().catch(e => {
  console.error('Error:', e.message);
  if (ws) ws.close();
});

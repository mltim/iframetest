// Test frame navigation across different CDP targets
// VSCode webviews are separate targets, not nested frames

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

  // Get all targets
  const { targetInfos } = await send('Target.getTargets');
  console.log('=== All CDP Targets ===\n');

  const iframeTargets = [];
  for (const target of targetInfos) {
    if (target.type === 'iframe') {
      iframeTargets.push(target);
      const isEniacode = target.url.includes('eniacode.com');
      console.log(`${isEniacode ? '>>> ' : '    '}${target.type}: ${target.title || '(no title)'}`);
      console.log(`    URL: ${target.url.substring(0, 80)}`);
      console.log(`    ID: ${target.targetId}\n`);
    }
  }

  if (iframeTargets.length === 0) {
    console.log('No iframe targets found!');
    ws.close();
    return;
  }

  // Now test accessing the EniaCode iframe
  const eniacodeTarget = iframeTargets.find(t => t.url.includes('eniacode.com'));
  if (!eniacodeTarget) {
    console.log('EniaCode iframe not found');
    ws.close();
    return;
  }

  console.log('=== Testing Frame Access ===');
  console.log(`Target: ${eniacodeTarget.url.substring(0, 80)}\n`);

  // Attach to the iframe target
  const { sessionId } = await send('Target.attachToTarget', {
    targetId: eniacodeTarget.targetId,
    flatten: true
  });
  console.log(`Attached with session: ${sessionId}`);

  // Enable required domains
  await send('Runtime.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  console.log('Domains enabled');

  // Get page title
  const titleResult = await send('Runtime.evaluate', {
    expression: 'document.title',
    returnByValue: true
  }, sessionId);
  console.log(`\nPage title: ${titleResult.result.value}`);

  // Get current URL
  const urlResult = await send('Runtime.evaluate', {
    expression: 'window.location.href',
    returnByValue: true
  }, sessionId);
  console.log(`Current URL: ${urlResult.result.value}`);

  // List interactive elements
  const elementsResult = await send('Runtime.evaluate', {
    expression: `JSON.stringify(
      Array.from(document.querySelectorAll('button, input, a'))
        .slice(0, 10)
        .map((el, i) => ({
          index: i,
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.value || el.placeholder || '').substring(0, 30).trim(),
          type: el.type || ''
        }))
    )`,
    returnByValue: true
  }, sessionId);

  console.log('\n=== Interactive Elements ===');
  const elements = JSON.parse(elementsResult.result.value);
  for (const el of elements) {
    console.log(`[${el.index}] ${el.tag}${el.type ? ' type=' + el.type : ''} "${el.text}"`);
  }

  // Try to get iframes within this page
  console.log('\n=== Checking for nested iframes ===');
  const iframesResult = await send('Runtime.evaluate', {
    expression: `JSON.stringify(
      Array.from(document.querySelectorAll('iframe'))
        .map((iframe, i) => ({
          index: i,
          src: iframe.src || '',
          name: iframe.name || '',
          id: iframe.id || ''
        }))
    )`,
    returnByValue: true
  }, sessionId);

  const iframes = JSON.parse(iframesResult.result.value);
  if (iframes.length > 0) {
    console.log(`Found ${iframes.length} nested iframe(s):`);
    for (const iframe of iframes) {
      console.log(`  [${iframe.index}] ${iframe.src.substring(0, 60)}`);
      if (iframe.name) console.log(`    name="${iframe.name}"`);
      if (iframe.id) console.log(`    id="${iframe.id}"`);
    }

    // Now check if these nested iframes appear in the frame tree
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    console.log('\n=== Frame Tree ===');
    function printFrame(frame, indent = 0) {
      const prefix = '  '.repeat(indent);
      console.log(`${prefix}Frame: ${frame.frame.url.substring(0, 50)}`);
      if (frame.frame.name) {
        console.log(`${prefix}  name="${frame.frame.name}"`);
      }
      if (frame.childFrames) {
        for (const child of frame.childFrames) {
          printFrame(child, indent + 1);
        }
      }
    }
    printFrame(frameTree);
  } else {
    console.log('No nested iframes found');
  }

  ws.close();
  console.log('\n=== Done ===');
}

main().catch(e => {
  console.error('Error:', e.message);
  if (ws) ws.close();
});

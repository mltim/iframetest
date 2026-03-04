// Direct CDP automation for EniaCode webview
// Run with: node automate-eniacode.js

import { chromium } from 'playwright';

async function main() {
  const cdpPort = process.argv[2] || '9222';
  console.log(`Connecting to CDP on port ${cdpPort}...`);

  const browser = await chromium.connectOverCDP(`http://localhost:${cdpPort}`);
  const cdpSession = await browser.newBrowserCDPSession();

  // Find EniaCode target
  const { targetInfos } = await cdpSession.send('Target.getTargets');
  const eniacodeTarget = targetInfos.find(t => t.url.includes('eniacode.com'));

  if (!eniacodeTarget) {
    console.log('EniaCode target not found!');
    console.log('Available targets:');
    for (const t of targetInfos) {
      console.log(`  [${t.type}] ${t.url.substring(0, 60)}`);
    }
    return;
  }

  console.log(`Found EniaCode target: ${eniacodeTarget.targetId}`);

  // Create a session for this target
  const { sessionId } = await cdpSession.send('Target.attachToTarget', {
    targetId: eniacodeTarget.targetId,
    flatten: true
  });

  // Helper to send commands to this target
  async function sendToTarget(method, params = {}) {
    return cdpSession.send(method, params, sessionId);
  }

  // Enable necessary domains
  await sendToTarget('Runtime.enable');
  await sendToTarget('DOM.enable');
  await sendToTarget('Input.enable');

  // Helper to evaluate JS
  async function evaluate(expression) {
    const result = await sendToTarget('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true
    });
    return result.result.value;
  }

  // Helper to click element
  async function click(selector) {
    const box = await evaluate(`
      (() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const rect = el.getBoundingClientRect();
        return { x: rect.x + rect.width/2, y: rect.y + rect.height/2 };
      })()
    `);
    if (!box) throw new Error(`Element not found: ${selector}`);

    await sendToTarget('Input.dispatchMouseEvent', {
      type: 'mousePressed', x: box.x, y: box.y, button: 'left', clickCount: 1
    });
    await sendToTarget('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: box.x, y: box.y, button: 'left', clickCount: 1
    });
    console.log(`Clicked: ${selector}`);
  }

  // Helper to type text
  async function type(selector, text) {
    await click(selector);
    for (const char of text) {
      await sendToTarget('Input.dispatchKeyEvent', {
        type: 'keyDown', text: char
      });
      await sendToTarget('Input.dispatchKeyEvent', {
        type: 'keyUp', text: char
      });
    }
    console.log(`Typed "${text}" into ${selector}`);
  }

  // Helper to get snapshot
  async function snapshot() {
    const elements = await evaluate(`
      JSON.stringify(
        Array.from(document.querySelectorAll('button, input, a, [role="button"], textarea'))
          .map((el, i) => ({
            ref: '@e' + (i+1),
            tag: el.tagName.toLowerCase(),
            text: (el.innerText || el.value || el.placeholder || '').substring(0, 50),
            id: el.id,
            type: el.type || '',
            selector: el.id ? '#' + el.id : (el.className ? '.' + el.className.split(' ')[0] : el.tagName.toLowerCase())
          }))
      )
    `);
    return JSON.parse(elements);
  }

  // Demo: Get current state
  console.log('\n=== Current Page State ===');
  const title = await evaluate('document.title');
  console.log(`Title: ${title}`);

  const url = await evaluate('window.location.href');
  console.log(`URL: ${url.substring(0, 80)}...`);

  console.log('\n=== Interactive Elements ===');
  const elements = await snapshot();
  for (const el of elements.slice(0, 15)) {
    console.log(`${el.ref} [${el.tag}${el.type ? ' type=' + el.type : ''}] "${el.text}" ${el.selector}`);
  }

  // Uncomment to interact:
  // await click('button.login');
  // await type('input[type="email"]', 'test@example.com');

  console.log('\n=== Done ===');
  console.log('Modify this script to automate your workflow!');
}

main().catch(console.error);

// Correctly access iframe target using Playwright's CDP Session
import { chromium } from 'playwright';

async function main() {
  const cdpPort = '9222';
  const targetUrlPattern = 'eniacode.com';

  const versionResp = await fetch(`http://localhost:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = await versionResp.json();

  const browser = await chromium.connectOverCDP(webSocketDebuggerUrl);

  // Create a CDP session at browser level
  const browserCDP = await browser.newBrowserCDPSession();

  // Get all targets
  const { targetInfos } = await browserCDP.send('Target.getTargets');

  // Find our target
  const target = targetInfos.find(t =>
    t.url.toLowerCase().includes(targetUrlPattern.toLowerCase())
  );

  if (!target) {
    console.log('Target not found!');
    await browser.close();
    return;
  }

  console.log(`Found target: ${target.url.substring(0, 80)}\n`);

  // The problem: Playwright's connectOverCDP only exposes Pages it can see
  // iframe targets in VSCode are NOT exposed as Playwright Pages
  //
  // Solution: We cannot use Playwright's Page API for these targets
  // We must use pure CDP commands

  // Attach to the target and create a session
  const { sessionId } = await browserCDP.send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: true
  });

  console.log(`Attached to target, session: ${sessionId}\n`);

  // Now we have a problem: Playwright's CDP Session API doesn't support
  // sending to a specific sessionId properly

  // The REAL solution: We need to create a NEW CDP client for this specific target
  console.log('=== THE REAL SOLUTION ===');
  console.log('Playwright CDPSession has limited support for cross-target communication.');
  console.log('');
  console.log('Options:');
  console.log('1. Use native WebSocket CDP client (already works in debug-frame.js)');
  console.log('2. Implement CDP wrapper in agent-browser that manages sessions');
  console.log('3. Use Playwright 1.45+ which may have better multi-target support');
  console.log('');
  console.log('For agent-browser, the best approach is:');
  console.log('  - Use native CDP in Rust (cli/src/native/)');
  console.log('  - OR implement CDP session management in browser.ts');

  await browser.close();
}

main().catch(console.error);

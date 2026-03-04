// Test solution: Use CDP Session to attach to specific target
import { chromium } from 'playwright';

async function main() {
  const cdpPort = '9222';
  const targetUrlPattern = 'eniacode.com';

  // Step 1: Get WebSocket URL
  const versionResp = await fetch(`http://localhost:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = await versionResp.json();
  console.log(`Connecting to: ${webSocketDebuggerUrl}\n`);

  // Step 2: Connect to browser
  const browser = await chromium.connectOverCDP(webSocketDebuggerUrl);
  const cdpSession = await browser.newBrowserCDPSession();

  // Step 3: Get all targets
  const { targetInfos } = await cdpSession.send('Target.getTargets');
  console.log(`Found ${targetInfos.length} CDP targets\n`);

  // Step 4: Find matching target
  const matchingTarget = targetInfos.find(t =>
    t.url.toLowerCase().includes(targetUrlPattern.toLowerCase())
  );

  if (!matchingTarget) {
    console.log(`✗ No target found matching "${targetUrlPattern}"`);
    console.log('\nAvailable targets:');
    for (const t of targetInfos) {
      console.log(`  [${t.type}] ${t.url.substring(0, 80)}`);
    }
    await browser.close();
    return;
  }

  console.log(`✓ Found matching target:`);
  console.log(`  Type: ${matchingTarget.type}`);
  console.log(`  URL: ${matchingTarget.url.substring(0, 80)}...\n`);

  // Step 5: The KEY QUESTION - Can Playwright see this target as a Page?
  const contexts = browser.contexts();
  console.log(`Browser has ${contexts.length} context(s)`);

  for (let i = 0; i < contexts.length; i++) {
    const context = contexts[i];
    const pages = context.pages();
    console.log(`\nContext [${i}]: ${pages.length} page(s)`);

    for (const page of pages) {
      const url = page.url();
      const isMatch = url.toLowerCase().includes(targetUrlPattern.toLowerCase());
      console.log(`  ${isMatch ? '✓' : '  '} ${url.substring(0, 70)}`);
    }
  }

  // Step 6: Try to access the target via CDP Session
  console.log('\n=== Accessing target via CDP Session ===');
  const { sessionId } = await cdpSession.send('Target.attachToTarget', {
    targetId: matchingTarget.targetId,
    flatten: true
  });
  console.log(`Attached with session ID: ${sessionId}`);

  // Enable Runtime domain
  // Note: Playwright's CDP session API doesn't properly support sessionId parameter
  // We need to send directly to the attached target
  try {
    await cdpSession.send('Runtime.enable');
  } catch (e) {
    console.log('Note: Runtime.enable may already be active');
  }

  // Get page title - send without sessionId since we're attached
  const titleResult = await cdpSession.send('Runtime.evaluate', {
    expression: 'document.title',
    returnByValue: true
  });
  console.log(`\nPage title: ${titleResult.result.value}`);

  // Get interactive elements
  const elementsResult = await cdpSession.send('Runtime.evaluate', {
    expression: `JSON.stringify(
      Array.from(document.querySelectorAll('button, input, a'))
        .slice(0, 10)
        .map((el, i) => ({
          index: i,
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || el.value || '').substring(0, 30).trim()
        }))
    )`,
    returnByValue: true
  }, sessionId);

  console.log('\n=== Interactive Elements ===');
  const elements = JSON.parse(elementsResult.result.value);
  for (const el of elements) {
    console.log(`[${el.index}] ${el.tag} "${el.text}"`);
  }

  console.log('\n=== CONCLUSION ===');
  console.log('Playwright cannot see iframe targets as Pages.');
  console.log('We need to use CDP Session API to access them.');
  console.log('This requires either:');
  console.log('  1. Implementing CDP Session wrapper in browser.ts');
  console.log('  2. Using native CDP implementation in Rust');

  await browser.close();
}

main().catch(console.error);

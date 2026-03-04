// Test what pages Playwright sees when connecting to VSCode
import { chromium } from 'playwright';

async function main() {
  const cdpPort = process.argv[2] || '9222';
  console.log(`Getting WebSocket URL from port ${cdpPort}...`);

  // Get the WebSocket URL first
  const response = await fetch(`http://localhost:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = await response.json();
  console.log(`Connecting to: ${webSocketDebuggerUrl}\n`);

  const browser = await chromium.connectOverCDP(webSocketDebuggerUrl);

  console.log('\n=== Browser Contexts ===');
  const contexts = browser.contexts();
  console.log(`Found ${contexts.length} context(s)\n`);

  for (let i = 0; i < contexts.length; i++) {
    const context = contexts[i];
    const pages = context.pages();

    console.log(`Context [${i}]:`);
    console.log(`  ${pages.length} page(s)\n`);

    for (let j = 0; j < pages.length; j++) {
      const page = pages[j];
      const url = page.url();
      const title = await page.title().catch(() => '(error getting title)');

      const isEniacode = url.includes('eniacode.com');
      const marker = isEniacode ? ' <<<< ENIACODE' : '';

      console.log(`  Page [${j}]${marker}:`);
      console.log(`    Title: ${title}`);
      console.log(`    URL: ${url.substring(0, 100)}`);
      if (url.length > 100) {
        console.log(`         ${url.substring(100)}`);
      }

      // Try to get frames within this page
      const frames = page.frames();
      if (frames.length > 1) {
        console.log(`    Frames: ${frames.length}`);
        for (const frame of frames.slice(0, 5)) {
          console.log(`      - ${frame.url().substring(0, 60)}`);
        }
      }
      console.log('');
    }
  }

  // Summary
  const allPages = contexts.flatMap(c => c.pages());
  const eniacodePage = allPages.find(p => p.url().includes('eniacode.com'));

  console.log('=== Summary ===');
  console.log(`Total pages: ${allPages.length}`);

  if (eniacodePage) {
    console.log('\n✓ EniaCode page IS visible to Playwright!');
    console.log(`  URL: ${eniacodePage.url().substring(0, 80)}`);
    console.log('\nThis means frame --url should work if implemented correctly.');

    // Try to interact with it
    console.log('\n=== Testing interaction ===');
    const pageTitle = await eniacodePage.title();
    console.log(`Title: ${pageTitle}`);

    const bodyText = await eniacodePage.evaluate(() =>
      document.body.innerText.substring(0, 200)
    ).catch(e => `Error: ${e.message}`);
    console.log(`Body text: ${bodyText}`);
  } else {
    console.log('\n✗ EniaCode page NOT visible to Playwright');
    console.log('  It might be in a different CDP target that needs explicit attachment');
  }

  await browser.close();
}

main().catch(console.error);

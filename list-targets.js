// List all CDP targets with details
import WebSocket from 'ws';

async function main() {
  const cdpPort = process.argv[2] || '9222';
  const response = await fetch(`http://localhost:${cdpPort}/json/version`);
  const { webSocketDebuggerUrl } = await response.json();

  const ws = new WebSocket(webSocketDebuggerUrl);
  await new Promise(resolve => ws.on('open', resolve));

  let msgId = 1;
  const pending = new Map();

  ws.on('message', (data) => {
    const msg = JSON.parse(data.toString());
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    }
  });

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  const { targetInfos } = await send('Target.getTargets');

  console.log(`\nFound ${targetInfos.length} CDP targets:\n`);
  console.log('Index | Type          | Title / URL');
  console.log('------|---------------|' + '-'.repeat(80));

  targetInfos.forEach((t, i) => {
    const typeStr = t.type.padEnd(13);
    const marker = t.url.includes('eniacode.com') ? ' <<<' : '';
    console.log(`[${i.toString().padStart(2)}]   ${typeStr} | ${t.title || '(no title)'}`);
    console.log(`       ${' '.repeat(13)} | ${t.url.substring(0, 70)}${marker}`);
    if (t.url.length > 70) console.log(`       ${' '.repeat(13)} | ${t.url.substring(70, 140)}`);
    console.log('');
  });

  // Find and highlight the EniaCode target
  const eniacodeIdx = targetInfos.findIndex(t => t.url.includes('eniacode.com'));
  if (eniacodeIdx >= 0) {
    console.log(`\n>>> EniaCode target found at index [${eniacodeIdx}]`);
    console.log(`>>> To access it, you need to switch to this target\n`);
  }

  ws.close();
}

main().catch(console.error);

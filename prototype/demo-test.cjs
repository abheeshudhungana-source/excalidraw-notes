const { chromium } = require('playwright');
(async () => { const b = await chromium.launch({ executablePath: process.env.CHROME_BIN }); const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 200)));
  const fails = []; p.on('requestfailed', r => fails.push(r.url().slice(-80)));
  await p.goto((process.env.DEMO_URL || 'http://127.0.0.1:3011/dist-demo/demo.html?sim')); await p.waitForSelector('canvas.interactive', { timeout: 60000 }); await p.waitForTimeout(1000);
  const d = (fn, ...a) => p.evaluate(([fn, a]) => window.__demo[fn](...a), [fn, a]);
  await p.selectOption('[data-testid=intent]', 'heading'); await d('say', 'Spaced repetition', 5); await p.click('[data-testid=place]'); await p.waitForTimeout(400);
  await p.selectOption('[data-testid=intent]', 'note'); await d('say', 'Cramming feels productive but fades within a week', 5); await p.click('[data-testid=place]'); await p.waitForTimeout(400);
  // highlight a sentence and quote it
  await p.evaluate(() => { const el = document.querySelector('[data-testid=p-curve]'); const r = document.createRange(); r.setStart(el.firstChild, 0); r.setEnd(el.firstChild, el.firstChild.textContent.indexOf('.') + 1); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  const bb = await p.locator('[data-testid=p-curve]').boundingBox(); await p.mouse.move(bb.x + 40, bb.y + 10); await p.mouse.up();
  await p.evaluate(() => document.querySelector('.page').dispatchEvent(new MouseEvent('mouseup', { bubbles: true })));
  await p.click('[data-testid=quote-chip]'); await d('say', 'So the first review should come the next day', 5); await p.click('[data-testid=place]'); await p.waitForTimeout(400);
  await p.selectOption('[data-testid=intent]', 'sticky'); await d('say', 'Make 10 flashcards for the bio test', 5); await p.click('[data-testid=place]'); await p.waitForTimeout(900);
  const r = await p.evaluate(() => ({ count: document.querySelector('[data-testid=count]').textContent, els: window.__demo.api().getSceneElements().map(e => ({ t: e.type, y: Math.round(e.y), h: Math.round(e.height), link: !!e.link, intent: e.customData?.intent, text: (e.text || '').slice(0, 30) })) }));
  await p.screenshot({ path: '/private/tmp/claude-502/xnotes-spike/shots/demo.png' });
  console.log(JSON.stringify(r, null, 0)); console.log('errors', errs.length, errs.slice(0, 4), 'failed', fails.slice(0, 4)); await b.close(); })().catch(e => { console.error(e); process.exit(1); });

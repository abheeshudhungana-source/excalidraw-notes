const { chromium } = require('playwright');
const EXT = '/private/tmp/claude-502/xnotes-spike/dist'; const OUT = '/private/tmp/claude-502/xnotes-spike/shots';
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const ctx = await chromium.launchPersistentContext('/private/tmp/claude-502/xnotes-spike/profile', { headless: true, executablePath: process.env.CHROME_BIN, viewport: { width: 420, height: 800 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  let sw = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const id = sw.url().split('/')[2]; console.log('extension id', id);
  const p = await ctx.newPage(); const log = [];
  p.on('console', m => (m.type() === 'error' || m.type() === 'warning') && log.push(m.type() + ': ' + m.text().slice(0, 220)));
  p.on('pageerror', e => log.push('pageerror: ' + e.message.slice(0, 220)));
  const reqs = []; p.on('request', r => { const u = r.url(); if (!u.startsWith('chrome-extension://')) reqs.push(u.slice(0, 120)); });
  const failed = []; p.on('requestfailed', r => failed.push(r.url().slice(0, 120) + ' ' + r.failure()?.errorText));
  await p.goto(`chrome-extension://${id}/sidepanel.html`); await p.waitForSelector('canvas.interactive', { timeout: 30000 }); await p.waitForTimeout(1500);
  const speech = await p.evaluate(() => window.__notes.speech);
  // pipeline: 4 intents, check placement + undo
  for (const [it, t] of [['heading', 'Article: MV3 side panels'], ['note', 'Side panel can host React apps'], ['sticky', 'TODO: test mic permission'], ['quote', 'chrome.sidePanel is available from Chrome 114']]) {
    await p.selectOption('[data-testid=intent]', it); await p.fill('[data-testid=text]', t); await p.click('[data-testid=add]'); await p.waitForTimeout(200);
  }
  await p.waitForTimeout(800);
  const scene = await p.evaluate(() => window.__notes.api().getSceneElements().map(e => ({ type: e.type, x: Math.round(e.x), y: Math.round(e.y), h: Math.round(e.height), font: e.fontFamily, link: !!e.link, intent: e.customData?.intent })));
  const fontsLoaded = await p.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family).filter((v, i, a) => a.indexOf(v) === i); });
  await p.screenshot({ path: `${OUT}/sidepanel-notes.png` });
  await p.keyboard.press('Escape'); await p.mouse.click(200, 700); await p.keyboard.press('Meta+z'); await p.waitForTimeout(300);
  const afterUndo = await p.evaluate(() => window.__notes.api().getSceneElements().filter(e => !e.isDeleted).length);
  // mic: in extension tab (with fake UI auto-accept) and speech start
  const micInPanelTab = await p.evaluate(async () => { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach(t => t.stop()); return 'granted'; } catch (e) { return 'error ' + e.name; } });
  const speechStart = await p.evaluate(() => new Promise(res => { const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return res('no API'); const r = new SR(); r.onstart = () => { res('started'); r.abort(); }; r.onerror = (e) => res('error ' + e.error); try { r.start(); } catch (e) { res('throw ' + e.message); } setTimeout(() => res('no event in 5s'), 5000); }));
  console.log(JSON.stringify({ speechApiPresent: speech, micInExtensionTab: micInPanelTab, speechStart, scene, afterUndo, fontsLoaded, externalRequests: [...new Set(reqs)].slice(0, 10), failed: failed.slice(0, 8), consoleErrors: log.slice(0, 10) }, null, 1));
  await ctx.close();
})().catch(e => { console.error(e); process.exit(1); });

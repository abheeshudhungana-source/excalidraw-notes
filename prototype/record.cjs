const { chromium } = require('playwright');
const { spawn } = require('child_process');
const FPS = 15, OUT = process.env.OUT || 'video/excalidraw-notes-demo.webm';
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_BIN }); const p = await b.newPage({ viewport: { width: 1440, height: 860 } });
  await p.goto((process.env.DEMO_URL || 'http://127.0.0.1:3011/dist-demo/demo.html?sim')); await p.waitForSelector('canvas.interactive', { timeout: 60000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.fonts.load('28px Excalifont'));
  // visible cursor
  await p.evaluate(() => { const c = document.createElement('div'); c.id = 'fakecur'; Object.assign(c.style, { position: 'fixed', width: '18px', height: '18px', borderRadius: '50%', background: 'rgba(105,101,219,.55)', border: '2px solid #fff', boxShadow: '0 0 0 1px #6965db', zIndex: 99, pointerEvents: 'none', left: '-50px', top: '-50px', transform: 'translate(-50%,-50%)' }); document.body.appendChild(c); addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true); });
  const frames = []; let rec = true; const t0 = Date.now();
  (async () => { while (rec) { const buf = await p.screenshot({ type: 'jpeg', quality: 85 }); frames.push({ t: Date.now() - t0, buf }); } })();
  const cap = (t) => p.evaluate((t) => { const c = document.getElementById('cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; }, t);
  const wait = (ms) => p.waitForTimeout(ms);
  const move = async (sel, dx = 0, dy = 0) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2 + dx, bb.y + bb.height / 2 + dy, { steps: 18 }); };
  const say = (t) => p.evaluate((t) => window.__demo.say(t, 42), t);
  const intent = async (v) => { await move('[data-testid=intent]'); await wait(250); await p.selectOption('[data-testid=intent]', v); await wait(500); };
  const talk = async (t) => { await move('[data-testid=mic]'); await wait(250); await say(t); await wait(700); };
  const placeIt = async () => { await move('[data-testid=place]'); await wait(300); await p.click('[data-testid=place]'); await wait(1400); };

  await cap('Excalidraw Notes: take notes on the page you are reading, by voice'); await wait(3200);
  await move('.ext'); await cap('The extension lives in the browser side panel. Every web page gets its own Excalidraw board.'); await wait(3600);
  await intent('heading'); await cap('Pick what the note is, hold to talk, check the transcript, then place it.'); await talk('Spaced repetition'); await placeIt();
  await intent('note'); await cap('A plain note, spoken in one go.'); await talk('Cramming feels productive but most of it fades within a week'); await placeIt();
  // highlight a sentence with the real mouse
  await cap('Highlight a sentence on the page to quote it.');
  const rr = await p.evaluate(() => { const el = document.querySelector('[data-testid=p-curve]'); const tn = el.firstChild; const end = tn.textContent.indexOf('.') + 1; const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, 1); const a = r.getBoundingClientRect(); r.setStart(tn, end - 1); r.setEnd(tn, end); const z = r.getBoundingClientRect(); return { x1: a.left + 1, y1: a.top + a.height / 2, x2: z.right, y2: z.top + z.height / 2 }; });
  await p.mouse.move(rr.x1, rr.y1, { steps: 20 }); await wait(300); await p.mouse.down(); await p.mouse.move(rr.x2, rr.y2, { steps: 30 }); await p.mouse.up(); await wait(900);
  await move('[data-testid=quote-chip]'); await wait(400); await p.click('[data-testid=quote-chip]'); await wait(900);
  await cap('Add a spoken comment. The quote stays linked to the page it came from.'); await talk('So the first review should come the next day'); await placeIt();
  await intent('sticky'); await cap('Stickies for to-dos.'); await talk('Make ten flashcards for the bio test'); await placeIt();
  await cap('Each note is one undo step.'); await move('[data-testid=undo]'); await wait(400); await p.click('[data-testid=undo]'); await wait(1500);
  await cap('And one step to bring it back.'); const bb = await p.locator('.board').boundingBox(); await p.mouse.click(bb.x + bb.width - 30, bb.y + bb.height - 30); await p.keyboard.press('Meta+Shift+z'); await wait(1600);
  await cap('It is still a real Excalidraw board: draw on it, or export your notes as Markdown.'); await move('[data-testid=draw]'); await wait(300); await p.click('[data-testid=draw]'); await wait(2600); await p.click('[data-testid=draw]'); await wait(600);
  await move('text=Export Markdown'); await wait(1600);
  await cap('Generated with Agent Orchestrator for Abheeshu Dhungana. Real Excalidraw; the voice is simulated for this recording (Chrome speech recognition in the real thing).'); await p.mouse.move(700, 500, { steps: 10 }); await wait(4500);
  rec = false; await wait(400); await b.close();
  // encode at constant FPS
  const ff = spawn(process.env.HOME + '/Library/Caches/ms-playwright/ffmpeg-1011/ffmpeg-mac', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'vp8', '-crf', '6', '-b:v', '3M', '-pix_fmt', 'yuv420p', OUT]);
  const total = frames[frames.length - 1].t; let j = 0;
  for (let k = 0; k * 1000 / FPS <= total; k++) { const t = k * 1000 / FPS; while (j + 1 < frames.length && frames[j + 1].t <= t) j++; if (!ff.stdin.write(frames[j].buf)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('frames', frames.length, 'seconds', (total / 1000).toFixed(1), 'avg fps', (frames.length / total * 1000).toFixed(1));
})().catch(e => { console.error(e); process.exit(1); });

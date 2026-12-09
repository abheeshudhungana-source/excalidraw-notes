const { chromium } = require('playwright');
const { spawn } = require('child_process');
const FPS = 15, OUT = process.env.OUT || 'video/excalidraw-notes-pitch.webm';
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
  await p.evaluate(() => { const st = document.createElement('style'); st.textContent = `#card{position:fixed;inset:0;z-index:50;background:#16161f;color:#fff;display:none;flex-direction:column;justify-content:center;align-items:center;font-family:-apple-system,system-ui,sans-serif}#card .k{font-size:15px;letter-spacing:.18em;text-transform:uppercase;color:#a5a3ff;margin-bottom:26px}#card .phr{font-size:46px;font-weight:700;line-height:1.5;text-align:center}#card .phr span{display:block;opacity:0;transform:translateY(8px);transition:all .45s}#card .phr span.on{opacity:1;transform:none}#card .s{margin-top:28px;font-size:18px;color:#bbb}#foot{position:fixed;left:30px;bottom:2px;z-index:60;font:12px -apple-system,system-ui;color:#888}`; document.head.appendChild(st); const c = document.createElement('div'); c.id = 'card'; c.innerHTML = '<div class=k></div><div class=phr></div><div class=s></div>'; document.body.appendChild(c); const f = document.createElement('div'); f.id = 'foot'; f.textContent = 'Idea, spec and direction: Abheeshu Dhungana \u00b7 Prototype built with Agent Orchestrator'; document.body.appendChild(f); });
  const card = async (kicker, phrases, sub = '', hold = 1800) => {
    await p.evaluate(([k, ph, sub]) => { const c = document.getElementById('card'); c.querySelector('.k').textContent = k; c.querySelector('.phr').innerHTML = ph.map(x => '<span>' + x + '</span>').join(''); c.querySelector('.s').textContent = sub; c.style.display = 'flex'; }, [kicker, phrases, sub]);
    for (let i = 0; i < phrases.length; i++) { await wait(i ? 1100 : 500); await p.evaluate((i) => document.querySelectorAll('#card .phr span')[i].classList.add('on'), i); }
    await wait(hold);
  };
  const uncard = () => p.evaluate(() => { document.getElementById('card').style.display = 'none'; });
  const move = async (sel, dx = 0, dy = 0) => { const bb = await p.locator(sel).boundingBox(); await p.mouse.move(bb.x + bb.width / 2 + dx, bb.y + bb.height / 2 + dy, { steps: 18 }); };
  const say = (t) => p.evaluate((t) => window.__demo.say(t, 42), t);
  const intent = async (v) => { await move('[data-testid=intent]'); await wait(250); await p.selectOption('[data-testid=intent]', v); await wait(500); };
  const talk = async (t) => { await move('[data-testid=mic]'); await wait(250); await say(t); await wait(700); };
  const placeIt = async () => { await move('[data-testid=place]'); await wait(300); await p.click('[data-testid=place]'); await wait(1400); };

  await card('Who I am', ['Abheeshu Dhungana', 'Pursuit L3 builder', 'Fixed Excalidraw #9806'], 'Arrowheads now scale with thick strokes \u00b7 PR #12840', 2600);
  await card('The problem', ['Reading online', 'Notes scattered elsewhere', 'Context gets lost'], '', 2400);
  await card('The idea: Excalidraw Notes', ['Notes beside the page', 'Speak, don\u2019t type', 'Every note links back'], 'A browser extension built on the Excalidraw I already know', 2600);
  await uncard(); await cap(''); await wait(900);
  await move('.ext'); await cap('Side panel \u00b7 one board per page'); await wait(2600);
  await intent('heading'); await cap('Pick \u00b7 hold \u00b7 place'); await talk('Spaced repetition'); await placeIt();
  await intent('note'); await cap('Speak a note'); await talk('Cramming feels productive but most of it fades within a week'); await placeIt();
  await cap('Highlight \u00b7 quote \u00b7 comment');
  const rr = await p.evaluate(() => { const el = document.querySelector('[data-testid=p-curve]'); const tn = el.firstChild; const end = tn.textContent.indexOf('.') + 1; const r = document.createRange(); r.setStart(tn, 0); r.setEnd(tn, 1); const a = r.getBoundingClientRect(); r.setStart(tn, end - 1); r.setEnd(tn, end); const z = r.getBoundingClientRect(); return { x1: a.left + 1, y1: a.top + a.height / 2, x2: z.right, y2: z.top + z.height / 2 }; });
  await p.mouse.move(rr.x1, rr.y1, { steps: 20 }); await wait(300); await p.mouse.down(); await p.mouse.move(rr.x2, rr.y2, { steps: 30 }); await p.mouse.up(); await wait(900);
  await move('[data-testid=quote-chip]'); await wait(400); await p.click('[data-testid=quote-chip]'); await wait(900);
  await talk('So the first review should come the next day'); await placeIt();
  await intent('sticky'); await cap('Stickies for to-dos'); await talk('Make ten flashcards for the bio test'); await placeIt();
  await cap('One note \u00b7 one undo'); await move('[data-testid=undo]'); await wait(400); await p.click('[data-testid=undo]'); await wait(1300);
  { const bb = await p.locator('.board').boundingBox(); await p.mouse.click(bb.x + bb.width - 30, bb.y + bb.height - 30); } await p.keyboard.press('Meta+Shift+z'); await wait(1400);
  await cap('Export \u00b7 Markdown'); await move('text=Export Markdown'); await wait(2000); await cap('');
  await card('How it works', ['Chrome side panel', 'Excalidraw\u2019s own package', 'Browser speech-to-text'], 'No changes to Excalidraw itself (unlike PR #958 in 2020)', 2600);
  await card('Where it stands', ['Working prototype', 'Voice simulated in this video', 'Real mic test next'], '', 2400);
  await card('Next', ['Load it in Chrome', 'Teammates try it', 'Your feedback'], '', 3000);
  rec = false; await wait(400); await b.close();
  // encode at constant FPS
  const ff = spawn(process.env.HOME + '/Library/Caches/ms-playwright/ffmpeg-1011/ffmpeg-mac', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', 'pipe:0', '-c:v', 'vp8', '-crf', '6', '-b:v', '3M', '-pix_fmt', 'yuv420p', OUT]);
  const total = frames[frames.length - 1].t; let j = 0;
  for (let k = 0; k * 1000 / FPS <= total; k++) { const t = k * 1000 / FPS; while (j + 1 < frames.length && frames[j + 1].t <= t) j++; if (!ff.stdin.write(frames[j].buf)) await new Promise(r => ff.stdin.once('drain', r)); }
  ff.stdin.end(); await new Promise(r => ff.on('close', r)); console.log('frames', frames.length, 'seconds', (total / 1000).toFixed(1), 'avg fps', (frames.length / total * 1000).toFixed(1));
})().catch(e => { console.error(e); process.exit(1); });

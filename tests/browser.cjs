// Real-browser check (Playwright + Chromium): menu, a mouse order, free-match save, reload and resume,
// frame cost as the unit count grows, and the volume settings. Run: node tests/browser.cjs
// Needs the playwright package and its Chromium (CI installs both; see .github/workflows/test.yml).
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.json': 'application/json' };
// Frame budgets with about 300 units on the field, as means in ms over 120 frames.
// TICK is the simulation alone: plain JavaScript, steady (measured: about 6 ms).
// FRAME adds paint and the UI. It is a mean because headless Chromium rasterizes the canvas on the CPU
// and flushes it every few frames (one 40-50 ms frame among cheap ones, whatever the unit count),
// so a percentile would measure the flush, not the game (measured: about 40 ms).
// Both are 3-5x the measurement, so a slower runner passes and a real slowdown fails.
const TICK_BUDGET = Number(process.env.TICK_BUDGET_MS || 25);
const FRAME_BUDGET = Number(process.env.FRAME_BUDGET_MS || 120);

let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('  ok   ' + name + (detail ? ' · ' + detail : '')); }
  else { failed++; console.log('  FAIL ' + name + (detail ? ' · ' + detail : '')); }
}

function serve() {
  const server = http.createServer((req, res) => {
    const file = path.normalize(path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    const target = file.endsWith(path.sep) ? path.join(file, 'index.html') : file;
    if (!target.startsWith(root + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(target)] || 'application/octet-stream' });
    fs.createReadStream(target).pipe(res);
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

// Screen position of a world point on the battle map.
const screenOf = (page, point) => page.evaluate(({ x, y }) => {
  const rect = document.getElementById('map').getBoundingClientRect();
  return { x: rect.left + offsetX + x * fit, y: rect.top + offsetY + y * fit };
}, point);

async function main() {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [], missing = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('response', r => { if (r.status() >= 400) missing.push(r.status() + ' ' + r.url().replace(base, '')); });

  try {
    console.log('menu');
    await page.goto(base, { waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('chronicle').open);
    for (const id of ['menu-story', 'menu-battle', 'menu-free', 'menu-settings']) check('menu button ' + id + ' visible', await page.isVisible('#' + id));

    console.log('free match');
    await page.click('#menu-free');
    check('free pane opens', await page.isVisible('#free-start'));
    await page.selectOption('#free-map', 'green');
    await page.selectOption('#free-difficulty', 'normal');
    await page.selectOption('#free-win', 'keep');
    await page.click('#free-start');
    await page.waitForFunction(() => !document.getElementById('chronicle').open);
    const start = await page.evaluate(() => ({ free: Boolean(game.free), map: game.free?.config.map, units: game.units.length }));
    check('free match on green started', start.free && start.map === 'green', start.units + ' units');
    await page.waitForFunction(() => game.time > .5);
    check('the clock runs', await page.evaluate(() => game.time > .5));

    console.log('order with the mouse');
    await page.keyboard.press('KeyW');
    const picked = await page.evaluate(() => selection.map(u => game.units.indexOf(u)));
    check('W selects the workers', picked.length > 0 && !picked.includes(-1), picked.length + ' workers');
    // Open ground 280-500 px from the player's keep, clear of units, resources and buildings, so the walk outlasts the save.
    const goal = await page.evaluate(() => {
     
      const keep = game.buildings.find(b => b.team === 0 && b.kind === 'keep');
      for (let r = 280; r < 500; r += 20) for (let a = 0; a < 6.28; a += .4) {
        const p = { x: Math.round(keep.x + Math.cos(a) * r), y: Math.round(keep.y + Math.sin(a) * r) };
        if (!inside(p) || hitAt(p, 0) || hitAt(p, 1)) continue;
        if (resourceSites().some(n => distance(n, p) < 70) || game.buildings.some(b => distance(b, p) < b.radius + 30)) continue;
        if (game.terrain && snapToGround(p).x !== p.x) continue;
        return p;
      }
      return null;
     
    });
    check('found open ground for the order', Boolean(goal), goal ? goal.x + ',' + goal.y : '');
    const before = await page.evaluate(() => selection.map(u => ({ x: u.x, y: u.y })));
    const at = await screenOf(page, goal);
    await page.mouse.click(at.x, at.y, { button: 'right' });
    const ordered = await page.evaluate(() => selection.map(u => u.command?.action));
    check('right click gives every selected worker a move order', ordered.length && ordered.every(a => a === 'move'), ordered.join(','));
    await page.waitForTimeout(1500);
    const moved = await page.evaluate(({ before, goal }) => selection.map((u, i) =>
      Math.hypot(before[i].x - goal.x, before[i].y - goal.y) - Math.hypot(u.x - goal.x, u.y - goal.y)), { before, goal });
    check('the workers walk toward the point', moved.every(d => d > 10), 'closer by ' + moved.map(d => d.toFixed(0)).join(','));

    console.log('save, reload, resume');
    check('save button is shown in a free match', await page.isVisible('#save-free'));
    await page.click('#pause');
    const saved = await page.evaluate(() => ({
      time: game.time, units: game.units.length, buildings: game.buildings.length, stock: { ...game.stock },
      worker: { x: selection[0].x, y: selection[0].y, action: selection[0].command?.action, target: selection[0].command?.target && { ...selection[0].command.target } }
    }));
    await page.click('#save-free');
    const stored = await page.evaluate(() => localStorage.getItem('rise-of-power-free-v1')?.length || 0);
    check('save writes the match to localStorage', stored > 1000, (stored / 1024).toFixed(0) + ' KB');
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('chronicle').open);
    check('after reload the match is fresh until loaded', await page.evaluate(() => !game.free));
    await page.click('#menu-free');
    await page.click('#free-resume');
    await page.waitForFunction(() => !document.getElementById('chronicle').open);
    const back = await page.evaluate(({ x, y }) => {
      const w = game.units.filter(u => u.team === 0 && u.kind === 'worker').sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
      return { free: Boolean(game.free), map: game.free?.config.map, time: game.time, units: game.units.length, buildings: game.buildings.length,
        stock: { ...game.stock }, worker: { x: w.x, y: w.y, action: w.command?.action, target: w.command?.target && { ...w.command.target } }, paused: game.paused };
    }, saved.worker);
    check('resume restores the free match on green', back.free && back.map === 'green');
    check('resume restores clock, units, buildings and stock',
      Math.abs(back.time - saved.time) < .2 && back.units === saved.units && back.buildings === saved.buildings && JSON.stringify(back.stock) === JSON.stringify(saved.stock),
      back.time.toFixed(1) + 's ' + back.units + ' units ' + back.buildings + ' buildings');
    check('resume keeps the ordered worker where it was, still on its order',
      saved.worker.action === 'move' && back.worker.action === 'move' && Math.hypot(back.worker.x - saved.worker.x, back.worker.y - saved.worker.y) < 40 &&
      Math.hypot(back.worker.target.x - saved.worker.target.x, back.worker.target.y - saved.worker.target.y) < .01,
      'moved ' + Math.hypot(back.worker.x - saved.worker.x, back.worker.y - saved.worker.y).toFixed(1) + ' px since the save, order ' + (back.worker.action || 'lost'));
    await page.waitForTimeout(400);
    check('the resumed match runs', await page.evaluate(t => game.time > t, back.time));

    console.log('frame cost as units grow');
    const costs = [];
    for (const count of [50, 150, 300]) {
      const sample = await page.evaluate(count => {
        const kinds = ['guard', 'rider', 'chariot', 'worker'];
        let n = game.units.filter(u => u.hp > 0).length, i = 0;
        while (n < count) {
          const team = i % 2, x = team ? 900 + (i * 37) % 260 : 120 + (i * 37) % 260, y = 150 + (i * 53) % 420;
          const p = snapToGround({ x, y });
          spawn(kinds[i % kinds.length], team, p.x, p.y); i++; n++;
        }
        refreshVisibility();
        const ticks = [], frames = [];
        for (let f = 0; f < 120; f++) {
          const t0 = performance.now();
          tick(1 / 60);
          const t1 = performance.now();
          paint(); if (f % 9 === 0) updateUI();
          ticks.push(t1 - t0); frames.push(performance.now() - t0);
        }
        const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
        frames.sort((a, b) => a - b);
        return { units: game.units.filter(u => u.hp > 0).length, tick: mean(ticks), frame: mean(frames), median: frames[60], max: frames[frames.length - 1] };
      }, count);
      costs.push(sample);
      const line = sample.units + ' alive · tick ' + sample.tick.toFixed(1) + ' ms · frame mean ' + sample.frame.toFixed(1) +
        ' / median ' + sample.median.toFixed(1) + ' / max ' + sample.max.toFixed(1) + ' ms';
      if (count < 300) console.log('  info ' + line);
      else check('frame work with ~300 units within budget', sample.tick < TICK_BUDGET && sample.frame < FRAME_BUDGET,
        line + ' (budget tick ' + TICK_BUDGET + ', frame ' + FRAME_BUDGET + ')');
    }
    // Real frame pacing through requestAnimationFrame with the big army on the field.
    const pacing = await page.evaluate(() => new Promise(done => {
      const stamps = [];
      const step = t => { stamps.push(t); if (stamps.length < 61) requestAnimationFrame(step); else {
        const gaps = stamps.slice(1).map((s, i) => s - stamps[i]).sort((a, b) => a - b);
        done({ median: gaps[30], p95: gaps[Math.floor(gaps.length * .95)] });
      } };
      requestAnimationFrame(step);
    }));
    check('requestAnimationFrame keeps going with the big army', pacing.median < FRAME_BUDGET,
      'median gap ' + pacing.median.toFixed(1) + ' ms · p95 ' + pacing.p95.toFixed(1) + ' ms');

    console.log('volume');
    await page.click('#open-chronicle');
    await page.click('#menu-settings');
    const volume = async (id, value) => {
      await page.$eval('#' + id, (el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, value);
    };
    await volume('master-volume', 30);
    await volume('music-volume', 10);
    const prefs = await page.evaluate(() => ({ live: gameAudio.state(), stored: JSON.parse(localStorage.getItem('rise-of-power-audio-v1') || '{}') }));
    check('audio unlocked by the clicks', prefs.live.context === 'running', prefs.live.context + ' · ' + prefs.live.loaded + '/' + prefs.live.total + ' samples');
    check('all sound samples decode', prefs.live.loaded === prefs.live.total);
    check('sliders set the live levels', prefs.live.prefs.master === 30 && prefs.live.prefs.music === 10);
    check('sliders are stored', prefs.stored.master === 30 && prefs.stored.music === 10);
    await page.click('#menu-mute');
    const muted = await page.evaluate(() => ({ muted: gameAudio.state().muted, label: document.getElementById('mute').getAttribute('aria-pressed') }));
    check('mute in settings mutes and updates the header button', muted.muted && muted.label === 'true');
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.getElementById('chronicle').open);
    const after = await page.evaluate(() => ({ master: document.getElementById('master-volume').value, music: document.getElementById('music-volume').value,
      muted: gameAudio.state().muted, button: document.getElementById('menu-mute').getAttribute('aria-pressed') }));
    check('levels and mute survive a reload', after.master === '30' && after.music === '10' && after.muted && after.button === 'true',
      'master ' + after.master + ' music ' + after.music + ' muted ' + after.muted);

    console.log('page health');
    check('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
    check('no missing files', missing.length === 0, missing.slice(0, 5).join(' | '));
    console.log('\nframe cost (tick / frame mean): ' + costs.map(c => c.units + ' units ' + c.tick.toFixed(1) + ' / ' + c.frame.toFixed(1) + ' ms').join(' · ') +
      ' · rAF gap with the big army: median ' + pacing.median.toFixed(1) + ' ms');
  } catch (error) {
    failed++;
    console.log('  FAIL ' + (error.stack || error));
  } finally {
    await browser.close();
    server.close();
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
}
main();

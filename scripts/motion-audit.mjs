import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

let TARGET = process.env.AUDIT_URL || 'http://127.0.0.1:4000/';
const SERVE_LOCAL = process.argv.includes('--serve');
const SITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME_TYPES = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'],
  ['.xml', 'application/xml; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
]);

function startStaticServer() {
  const rootPrefix = `${SITE_ROOT}${path.sep}`;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const cleanPath = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
      const candidate = path.resolve(SITE_ROOT, `.${cleanPath}`);

      if (candidate !== SITE_ROOT && !candidate.startsWith(rootPrefix)) {
        res.writeHead(403).end('Forbidden');
        return;
      }

      const info = await stat(candidate);
      const finalPath = info.isDirectory() ? path.join(candidate, 'index.html') : candidate;
      const body = await readFile(finalPath);
      res.writeHead(200, {
        'content-type': MIME_TYPES.get(path.extname(finalPath).toLowerCase()) || 'application/octet-stream',
        'cache-control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
    }
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}/` });
    });
  });
}

// 2026-12-22, redesign of the page. What these checks expect since then:
//   - The slide show of the first screen (.hero__scenes, [data-scene]) is gone; its checks went with it. The stop button stayed.
//   - Motion runs unless the visitor stops it on the page, whatever the operating system asks for. Before, prefers-reduced-motion
//     stopped everything but the ticker. The runs with reducedMotion now expect a page that moves and is complete.
//   - The services pass by on a sticky stage, one at a time: each must come up fully while the page is scrolled ("services in turn"),
//     instead of all of them standing there at the end.
//   - The core strengths follow each other in one frame, one at a time: words and picture of each must come up fully, and no two ships
//     may show at once ("strengths in turn"). Since 2026-12-23 they change by themselves while the frame is on the screen, and the frame
//     moves with the page: before, it stood still while the page was scrolled. With motion stopped they are plain cards and judged as such.
//   - The safety cycle is a ring without numbers: its words must keep their contrast while it turns and stay clear of the ring.

// Everything the page brings in with motion, as the visitor sees it.
const REVEALED = [
  '.hero__eyebrow', '.hero__title > span', '.hero__lead', '.hero__cta', '.hero__dock > a',
  '.section__head .eyebrow', '.section__head h2', '.section__head .lead',
  '.kpi__card', '.about__quote-line', '.about__visual cite', '.mv', '.why__item', '.stats-dark__card',
  '.fleet__cat', '.fleet__cat-media img', '.fleet__table-wrap > *', '.nb', '.owner', '.service', '.service__team',
  '.esg-col', '.safety-col', '.safety-cycle', '.safety-cycle__step', '.org__box', '.tl__row', '.cert', '.careers-portal',
  '.direction', '.direction__info',
].join(', ');
// On the stage only one of them shows at a time; checkServicesInTurn and checkStrengthsInTurn look at these.
const ON_STAGE = '.services.is-voyage, .is-voyage .services__stage, .why.is-in-turn';

const CONTROL_VIEWPORTS = [
  { width: 1920, height: 1080 },
  { width: 1536, height: 864 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768, touch: true },
  { width: 768, height: 1024, touch: true },
  { width: 390, height: 844, touch: true },
  { width: 360, height: 800, touch: true },
];

// Content that is already on screen must not be hidden again when its reveal starts.
const REVEAL_CASES = [
  { observed: '#ceo .section__head', shown: '#ceo .section__head h2' },
  { observed: '#why .section__head', shown: '#why .section__head h2' },
  { observed: '#newbuilding', shown: '#newbuilding' },
  { observed: '#ownersGrid', shown: '#ownersGrid > *' },
  { observed: '#fleet .fleet__cat', shown: '#fleet .fleet__cat' },
  { observed: '#safety .safety-col', shown: '#safety .safety-col' },
  { observed: '#careers .careers-portal', shown: '#careers .careers-portal' },
];

let browser;

async function openPage({ width = 1440, height = 900, touch = false, reducedMotion = 'no-preference', lang, init } = {}) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion });
  if (lang) {
    await page.addInitScript(value => {
      try { localStorage.setItem('samjoo-lang', value); } catch {}
    }, lang);
  }
  if (init) await page.addInitScript(init);
  await page.goto(TARGET, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 8000 });
  return page;
}

// The stop button the visitor sees: in the header from 1025 px up, on the first screen below that.
const seenMotionButton = page => page.evaluate(() => {
  for (const button of document.querySelectorAll('[data-motion-toggle]')) {
    const box = button.getBoundingClientRect();
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    if (!box.width || !button.contains(document.elementFromPoint(x, y))) continue;
    const [pause, play] = [...button.querySelectorAll('svg')].map(icon => getComputedStyle(icon).display !== 'none');
    return { x, y, label: button.getAttribute('aria-label'), pressed: button.getAttribute('aria-pressed'), pauseIcon: pause, playIcon: play };
  }
  return null;
});
async function pressMotionButton(page) {
  const button = await seenMotionButton(page);
  if (!button) throw new Error('no motion button in sight');
  await page.mouse.click(button.x, button.y);      // at the place itself: page.click() waits for frames, and a sea drawn in software has few
}

const scrollToY = (page, top) => page.evaluate(y => window.scrollTo({ top: y, behavior: 'instant' }), top);

async function scrollThrough(page) {
  const { height, step } = await page.evaluate(() => ({
    height: document.scrollingElement.scrollHeight,
    step: Math.round(window.innerHeight * 0.6),
  }));
  for (let y = 0; y <= height; y += step) {
    await scrollToY(page, y);
    await page.waitForTimeout(110);
  }
  await page.waitForTimeout(2200);
}

// The words over the opening film come and go with the scroll position, so each of them is judged where it belongs:
// the first screen at the top of the page, a figure and the quote in the middle of the screen.
async function findHidden(page, { inPlace = true } = {}) {
  const measure = () => page.evaluate(({ selector, stage }) => [...document.querySelectorAll(selector)].flatMap((element, index) => {
    if (!element.getClientRects().length || element.closest(stage)) return [];
    let opacity = 1;
    for (let node = element; node && node.nodeType === 1; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
    const name = `${element.tagName.toLowerCase()}.${[...element.classList].join('.')} "${element.textContent.trim().slice(0, 18)}"`;
    return opacity < 0.99 ? [{ index, film: Boolean(element.closest('#voyage')), message: `${name} opacity ${opacity.toFixed(2)}` }] : [];
  }), { selector: REVEALED, stage: ON_STAGE });
  const hidden = [];
  for (const item of await measure()) {
    if (item.film && inPlace) {
      await page.evaluate(({ selector, index }) => {
        const element = document.querySelectorAll(selector)[index];
        const box = element.getBoundingClientRect();
        window.scrollTo({ top: element.closest('.hero') ? 0 : window.scrollY + box.top + box.height / 2 - window.innerHeight / 2, behavior: 'instant' });
      }, { selector: REVEALED, index: item.index });
      await page.waitForTimeout(1600);
      const still = (await measure()).find(({ index }) => index === item.index);
      if (still) hidden.push(still.message);
    } else hidden.push(item.message);
  }
  return hidden;
}

async function checkMotionLoaded() {
  const page = await openPage();
  const loaded = await page.evaluate(() => typeof window.CompanyMotion === 'object'
    && document.body.classList.contains('has-company-motion'));
  await page.close();
  return loaded ? [] : ['motion script did not start (window.CompanyMotion missing)'];
}

async function checkHeroControls() {
  const issues = [];
  for (const viewport of CONTROL_VIEWPORTS) {
    const page = await openPage(viewport);
    await page.waitForTimeout(1800);
    const overlaps = await page.evaluate(() => {
      const box = selector => {
        const element = document.querySelector(selector);
        return element && getComputedStyle(element).display !== 'none' ? element.getBoundingClientRect() : null;
      };
      // from 1025 px up the header carries the stop button, below that the first screen
      const wide = window.innerWidth >= 1025;
      const control = wide ? [...document.querySelectorAll('.nav [data-motion-toggle]')].map(button => button.getBoundingClientRect()).find(b => b.width > 0 && b.top >= 0 && b.right <= window.innerWidth) : box('#motionToggle');
      if (!control) return ['the stop button is missing'];
      const found = [];
      if (Math.min(control.width, control.height) < 44) found.push(`#motionToggle is only ${Math.round(control.width)}x${Math.round(control.height)}px`);
      for (const other of ['.hero__dock', '.hero__cta', '.hero__lead']) {
        const b = box(other);
        if (!b) { found.push(`${other} is missing`); continue; }
        const x = Math.min(control.right, b.right) - Math.max(control.left, b.left);
        const y = Math.min(control.bottom, b.bottom) - Math.max(control.top, b.top);
        if (x > 0.5 && y > 0.5) found.push(`#motionToggle overlaps ${other} by ${Math.round(y)}px`);
      }
      return found;
    });
    overlaps.forEach(message => issues.push(`${viewport.width}x${viewport.height} | ${message}`));
    await page.close();
  }
  return issues;
}

async function checkMotionSwitch() {
  const issues = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, touch: true }]) {
    const expect = async (page, when, expected) => {
      const button = await seenMotionButton(page);
      if (!button) { issues.push(`${viewport.width}px ${when} | no motion button in sight`); return; }
      const now = await page.evaluate(label => ({
        on: window.CompanyMotion.isOn(),
        others: [...document.querySelectorAll('[data-motion-toggle]')].every(one => one.getAttribute('aria-label') === label),
      }), button.label);
      for (const [key, value] of Object.entries({ others: true, pressed: null, ...expected })) {
        const found = { ...button, ...now }[key];
        if (found !== value) issues.push(`${viewport.width}px ${when} | ${key} is ${JSON.stringify(found)}, expected ${JSON.stringify(value)}`);
      }
    };

    // The button says what pressing it does; it is not also a pressed/unpressed toggle.
    let page = await openPage(viewport);
    await page.waitForTimeout(800);
    await expect(page, 'before pausing', { on: true, label: '모션 일시정지', pauseIcon: true, playIcon: false });
    await pressMotionButton(page);
    await expect(page, 'while paused', { on: false, label: '모션 재생', pauseIcon: false, playIcon: true });

    // The visitor's choice stays for the next visit.
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 8000 });
    await expect(page, 'paused, next visit', { on: false, label: '모션 재생', pauseIcon: false, playIcon: true });

    await page.click('#langToggle');
    await page.waitForTimeout(600);
    await expect(page, 'while paused in English', { on: false, label: 'Resume motion', pauseIcon: false, playIcon: true });
    await pressMotionButton(page);
    await expect(page, 'after resuming in English', { on: true, label: 'Pause motion', pauseIcon: true, playIcon: false });
    await page.close();

    page = await openPage({ ...viewport, reducedMotion: 'reduce' });
    await page.waitForTimeout(800);
    await expect(page, 'reduced motion asked for by the system', { on: true, label: '모션 일시정지', pauseIcon: true, playIcon: false });
    await page.close();
  }
  return issues;
}

// Every service comes up fully, one after the other, while the page is scrolled through the passage.
async function checkServicesInTurn() {
  const issues = [];
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, touch: true }]) {
    const page = await openPage(viewport);
    await page.waitForTimeout(1200);
    const way = await page.evaluate(() => {
      const section = document.getElementById('services');
      return { top: section.getBoundingClientRect().top + window.scrollY, height: section.offsetHeight, step: Math.round(window.innerHeight * 0.12), voyage: section.classList.contains('is-voyage') };
    });
    if (!way.voyage) issues.push(`${viewport.width}px | the services stage did not start`);
    const best = {};
    for (let y = way.top; y < way.top + way.height; y += way.step) {
      await scrollToY(page, y);
      await page.waitForTimeout(140);
      const look = () => page.evaluate(() => [...document.querySelectorAll('#services .section__head, #services .service')].map(element => {
        const box = element.getBoundingClientRect();
        return [element.querySelector('h2, h3').textContent.trim(), box.top >= 0 && box.bottom <= window.innerHeight ? Number(getComputedStyle(element).opacity) : 0];
      }));
      let now = await look();
      if (now.some(([name, opacity]) => opacity > 0 && opacity < 0.99 && (best[name] ?? 0) < 0.99)) {      // stop here: the words come up within a second and a half
        await page.waitForTimeout(1500);
        now = await look();
      }
      for (const [name, opacity] of now) best[name] = Math.max(best[name] ?? 0, opacity);
    }
    if (Object.keys(best).length !== 5) issues.push(`${viewport.width}px | ${Object.keys(best).length} blocks instead of the head and four services`);
    for (const [name, opacity] of Object.entries(best)) {
      if (opacity < 0.99) issues.push(`${viewport.width}px | "${name}" never shows fully (highest opacity ${opacity.toFixed(2)})`);
    }
    await page.close();
  }
  return issues;
}

// Every strength comes up fully, words and picture, one after the other, while the frame is on the screen; a name leads straight to one.
// The frame never holds the page.
async function checkStrengthsInTurn() {
  const issues = [];
  // Phone windows as they are between the bars of the browser: the frame stands there as well, whole, with its words below the picture.
  for (const viewport of [{ width: 340, height: 560, touch: true }, { width: 360, height: 614, touch: true }, { width: 384, height: 700, touch: true }, { width: 412, height: 760, touch: true }, { width: 390, height: 844, touch: true }]) {
    for (const lang of ['ko', 'en']) {
      const page = await openPage({ ...viewport, lang });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const fault = await page.evaluate(async () => {
        const list = document.querySelector('#why .why');
        if (!list.classList.contains('is-in-turn')) return 'the strengths stand as plain cards';
        const stage = list.querySelector('.why__stage');
        const box = element => element.getBoundingClientRect();
        const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h'));
        window.scrollTo({ top: box(stage).top + window.scrollY - header - (window.innerHeight - header - box(stage).height) / 2, behavior: 'instant' });
        await new Promise(done => setTimeout(done, 200));
        if (box(stage).top < header || box(stage).bottom > window.innerHeight) return `the frame stands from ${Math.round(box(stage).top)} to ${Math.round(box(stage).bottom)} px, below the header at ${header} px`;
        const picture = box(list.querySelector('.why__pic'));
        if (picture.height < 140) return `the picture is only ${Math.round(picture.height)} px high`;
        const over = [...list.querySelectorAll('.why__words')].find(words => box(words).top < picture.bottom - 1 || box(words).bottom > box(list.querySelector('.why__frame')).bottom + 1);
        if (over) return `the words "${over.querySelector('h3').textContent.trim()}" lie on the picture or are cut off`;
        const name = [...list.querySelectorAll('.why__index button')].find(link => link.scrollWidth > link.clientWidth + 1 || box(link).right > window.innerWidth || box(link).height < 44);
        return name ? `the name "${name.textContent.trim()}" below the frame is cut off or too low to be tapped` : '';
      });
      if (fault) issues.push(`${viewport.width}x${viewport.height} ${lang} | ${fault}`);
      await page.close();
    }
  }
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844, touch: true }, { width: 360, height: 614, touch: true }]) {
    const page = await openPage(viewport);
    await page.waitForTimeout(1200);
    const seen = await page.evaluate(async () => {
      const list = document.querySelector('#why .why');
      if (!list.classList.contains('is-in-turn')) return null;
      const wait = time => new Promise(done => setTimeout(done, time));
      const box = element => element.getBoundingClientRect();
      const light = node => { const style = getComputedStyle(node); return style.visibility === 'hidden' ? 0 : Number(style.opacity); };
      const items = [...list.querySelectorAll('.why__item')];
      const look = () => items.map(item => ({ name: item.querySelector('h3').textContent.trim(), words: light(item.querySelector('.why__words')), ship: light(item.querySelector('.why__pic')) }));
      // the reader comes down to the frame: words and picture stand there already
      const near = box(list).top + window.scrollY - window.innerHeight;
      window.scrollTo({ top: near - window.innerHeight * 0.3, behavior: 'instant' });
      const loaded = () => [...items[0].querySelectorAll('img')].every(picture => picture.complete && picture.naturalWidth);
      for (let i = 0; i < 60 && !loaded(); i++) await wait(100);
      await wait(600);
      window.scrollTo({ top: near + window.innerHeight * 0.5, behavior: 'instant' });
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      const arrival = Math.min(look()[0].words, look()[0].ship);
      // the page goes on by as much as it is scrolled, wherever the frame is
      const held = [];
      for (let y = box(list).top + window.scrollY - window.innerHeight; y < box(list).bottom + window.scrollY; y += 90) {
        window.scrollTo({ top: y, behavior: 'instant' });
        const before = box(items[0].querySelector('.why__words')).top;
        window.scrollBy({ top: 60, behavior: 'instant' });
        await new Promise(requestAnimationFrame);
        if (Math.abs(before - box(items[0].querySelector('.why__words')).top - 60) > 1.5) held.push(Math.round(y));
      }
      // all four by themselves, from the first to the last and on
      const best = {}, order = [];
      let crowd = 0;
      window.scrollTo({ top: box(list).top + window.scrollY - (window.innerHeight - box(list).height) / 2, behavior: 'instant' });
      for (const start = performance.now(); performance.now() - start < 45000 && order.length < 5;) {
        const now = look();
        crowd = Math.max(crowd, now.filter(({ ship }) => ship > 0.02).length);
        for (const { name, words, ship } of now) {
          best[name] = Math.max(best[name] ?? 0, Math.min(words, ship));
          if (Math.min(words, ship) > 0.99 && order.at(-1) !== name) order.push(name);
        }
        await wait(50);
      }
      // called by name, in quick succession: the last one counts, and the page stays where it is
      const links = [...list.querySelectorAll('.why__index button')];
      const place = window.scrollY;
      for (const n of [3, 1, 2]) { links[n].click(); await wait(500); }
      await wait(4500);
      return { arrival, held, best, order, crowd, called: look().map(({ words, ship }) => Math.min(words, ship)), marked: links.findIndex(link => link.getAttribute('aria-current') === 'true'), moved: Math.abs(window.scrollY - place), names: items.map(item => item.querySelector('h3').textContent.trim()) };
    });
    const at = `${viewport.width}px | `;
    if (!seen) issues.push(`${at}the frame of the strengths did not start`);
    else {
      if (seen.arrival < 0.99) issues.push(`${at}the frame comes on the screen without its picture (opacity ${seen.arrival.toFixed(2)})`);
      if (seen.held.length) issues.push(`${at}the page is held at ${seen.held.slice(0, 5).join(', ')} px`);
      if (seen.names.length !== 4) issues.push(`${at}${seen.names.length} strengths instead of four`);
      for (const name of seen.names) if (!(seen.best[name] >= 0.99)) issues.push(`${at}"${name}" never shows fully with its picture (highest opacity ${(seen.best[name] ?? 0).toFixed(2)})`);
      if (seen.order.slice(0, 5).join() !== [...seen.names, seen.names[0]].join()) issues.push(`${at}the strengths come in the order ${seen.order.join(', ')}`);
      if (seen.crowd > 1) issues.push(`${at}${seen.crowd} ships in the frame at the same time`);
      if (seen.marked !== 2 || seen.called.some((light, n) => (n === 2 ? light < 0.99 : light > 0.02))) issues.push(`${at}the third name was called, the frame shows ${seen.called.map(light => light.toFixed(2)).join(' ')}`);
      if (seen.moved > 1) issues.push(`${at}calling a name moves the page by ${Math.round(seen.moved)} px`);
    }
    await page.close();
  }
  // a thumb seldom goes straight up: the page follows all the same, and a stroke to the side brings the next strength
  {
    const page = await openPage({ width: 360, height: 614, touch: true });
    await page.waitForTimeout(800);
    await page.evaluate(() => { const box = document.querySelector('#why .why').getBoundingClientRect(); window.scrollTo({ top: box.top + window.scrollY - 90, behavior: 'instant' }); });
    await page.waitForTimeout(500);
    const cdp = await page.context().newCDPSession(page);
    const stroke = async points => {
      const send = (type, [x, y] = []) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y }] });
      await send('touchStart', points[0]);
      for (let i = 1; i < points.length; i++) for (let k = 1; k <= 10; k++) { await send('touchMove', points[i].map((to, axis) => points[i - 1][axis] + (to - points[i - 1][axis]) * k / 10)); await page.waitForTimeout(12); }
      await send('touchEnd');
      await page.waitForTimeout(500);
    };
    const state = () => page.evaluate(() => ({ y: window.scrollY, on: [...document.querySelectorAll('#why .why__index button')].findIndex(name => name.hasAttribute('aria-current')) }));
    const before = await state();
    await stroke([[280, 300], [120, 305]]);
    const side = await state();
    if (side.on !== (before.on + 1) % 4 || Math.abs(side.y - before.y) > 2) issues.push(`a stroke to the side leads from strength ${before.on + 1} to ${side.on + 1} and moves the page by ${Math.round(side.y - before.y)} px`);
    await stroke([[200, 420], [214, 420], [214, 220]]);
    const up = await state();
    if (up.y - side.y < 80) issues.push(`a stroke up that starts to the side moves the page by ${Math.round(up.y - side.y)} px only`);
    await page.close();
  }
  // another window while the reader looks at the frame: it stays before him, as a frame or as the card of the same strength
  for (const [from, to] of [[{ width: 1440, height: 900 }, { width: 1200, height: 800 }], [{ width: 390, height: 844, touch: true }, { width: 844, height: 390 }], [{ width: 820, height: 1180, touch: true }, { width: 1180, height: 820 }], [{ width: 1440, height: 900 }, { width: 1440, height: 560 }]]) {
    const page = await openPage(from);
    await page.waitForTimeout(800);
    await page.evaluate(() => { const box = document.querySelector('#why .why').getBoundingClientRect(); window.scrollTo({ top: box.top + window.scrollY - 100, behavior: 'instant' }); });
    await page.waitForTimeout(600);
    await page.locator('#why .why__index button').nth(1).click();
    await page.waitForTimeout(600);
    await page.setViewportSize({ width: to.width, height: to.height });
    await page.waitForTimeout(900);
    const top = await page.evaluate(() => {
      const list = document.querySelector('#why .why'), inFrame = list.classList.contains('is-in-turn');
      return (inFrame ? list : list.querySelectorAll('.why__item')[1]).getBoundingClientRect().top;
    });
    if (top < 0 || top > to.height * 0.4) issues.push(`${from.width}x${from.height} to ${to.width}x${to.height} | the second strength is at ${Math.round(top)} px afterwards`);
    await page.close();
  }
  return issues;
}

// Whoever opens or reloads the page sees the first screen, whatever stands behind the # in the address, and moving about in the page leaves
// nothing there. Only the addresses of the policies (README) and the page 404.html lead further down.
async function checkEntry() {
  const issues = [];
  const page = await browser.newPage({ viewport: { width: 360, height: 614 }, isMobile: true, hasTouch: true });
  const place = async () => {
    await page.waitForFunction(() => document.body.classList.contains('is-ready'), null, { timeout: 8000 });
    await page.waitForTimeout(700);
    return page.evaluate(() => ({ y: Math.round(window.scrollY), hash: location.hash }));
  };
  for (const hash of ['', '#fleet', '#contact', '#:~:text=%ED%9A%8C%EC%82%AC%20%EB%B0%A9%EC%B9%A8']) {
    await page.goto('about:blank');
    await page.goto(TARGET + hash, { waitUntil: 'load' });
    const { y, hash: left } = await place();
    if (y > 1 || left) issues.push(`${hash || 'no hash'} | opens at ${y} px${left ? `, ${left} stays in the address` : ''}`);
  }
  for (const hash of ['#policy', '#shqe', '#drug', '#ethics']) {
    await page.goto('about:blank');
    await page.goto(TARGET + hash, { waitUntil: 'load' });
    await place();
    const found = await page.evaluate(id => ({ top: document.getElementById(id).getBoundingClientRect().top, open: id === 'policy' || document.getElementById(`${id}-text`).offsetHeight > 0 }), hash.slice(1));
    if (Math.abs(found.top) > 160 || !found.open) issues.push(`${hash} | the policy is at ${Math.round(found.top)} px, ${found.open ? 'open' : 'folded'}`);
  }
  await page.reload({ waitUntil: 'load' });
  if ((await place()).y > 1) issues.push('reload at a policy does not open the first screen');
  // to a section by the menu: the address stays clean, back leads to the place left, reload to the first screen
  await page.evaluate(() => document.querySelector('.nav__menu a[href="#directions"]').click());
  await page.waitForTimeout(3500);
  const left = await place();
  await page.evaluate(() => document.querySelector('.nav__menu a[href="#policy"]').click());
  await page.waitForTimeout(3500);
  const there = await place();
  if (left.y < 1000 || there.y < 1000 || left.hash || there.hash) issues.push(`the menu leads to ${left.y} and ${there.y} px and leaves "${left.hash}${there.hash}" in the address`);
  await page.evaluate(() => document.getElementById('drug-upper').click());
  await page.goBack();
  await page.waitForTimeout(3500);
  const back = await page.evaluate(() => document.getElementById('directions').getBoundingClientRect().top);
  if (Math.abs(back) > 160) issues.push(`back, after a policy was opened | the section left is at ${Math.round(back)} px`);
  await page.reload({ waitUntil: 'load' });
  if ((await place()).y > 1) issues.push('reload further down does not open the first screen');
  await page.goto(`${TARGET}404.html`, { waitUntil: 'load' });
  await page.locator('a[href="/#careers"]').click();
  await page.waitForLoadState('load');
  if ((await place()).y < 1000) issues.push('the link of 404.html to #careers opens the first screen');
  await page.close();
  return issues;
}

// The fleet stage: every vessel with pictures can be called, by mouse and by keyboard, and it does not run on once motion is stopped.
// A vessel without scenes stands in the register only, with her side view; there her name is no button.
async function checkFleetStage() {
  const issues = [];
  const page = await openPage();
  await page.locator('#fleetStage').scrollIntoViewIfNeeded();
  await page.waitForTimeout(1500);
  const register = await page.evaluate(() => Promise.all([...document.querySelectorAll('#vesselBody .vessel-ship')].map(async ship => {
    const picture = ship.querySelector('img');
    if (picture) picture.loading = 'eager';
    return { name: ship.querySelector('.vessel-ship__name').textContent.trim(), called: Boolean(ship.querySelector('button.vessel-ship__name')), picture: Boolean(picture) && await picture.decode().then(() => picture.naturalWidth > 0, () => false) };
  })));
  for (const { name, picture } of register) if (!picture) issues.push(`${name} has no picture in the register`);
  const vessels = register.filter(({ called }) => called).map(({ name }) => name);
  const scenes = await page.evaluate(() => Object.keys(window.FLEET_SCENES).length);
  const picks = page.locator('.fleet-stage__pick');
  const count = await picks.count();
  if (!count || count !== vessels.length || count !== scenes) issues.push(`${count} vessels on the stage, ${vessels.length} to be called in the register, scenes for ${scenes}`);
  const shown = () => page.evaluate(() => document.querySelector('.fleet-stage__pick[aria-selected="true"]')?.textContent ?? '');
  await page.click('#langToggle');
  await page.waitForTimeout(400);
  await page.evaluate(() => document.querySelector('[data-motion-toggle]').click());
  for (let i = 0; i < count; i++) {
    await picks.nth(i).click();
    await page.waitForTimeout(60);
    if (!(await shown()).includes(vessels[i])) issues.push(`choosing ${vessels[i]} shows "${await shown()}"`);
  }
  await picks.nth(0).focus();
  await page.keyboard.press('End');
  if (!(await shown()).includes(vessels.at(-1))) issues.push('End does not lead to the last vessel');
  // the tab answers at once, the particulars and the picture follow when they are loaded
  await page.waitForFunction(last => document.getElementById('fleetStage').dataset.vessel === String(last), count - 1, { timeout: 30000 }).catch(() => issues.push('the picture of the last vessel does not follow the choice'));
  await page.keyboard.press('Home');
  if (!(await shown()).includes(vessels[0])) issues.push('Home does not lead to the first vessel');
  const before = await shown();
  await page.waitForTimeout(11000);
  if (await shown() !== before) issues.push('the stage goes on to the next vessel although motion is stopped');
  await page.close();
  return issues;
}

async function checkSafetyCycle() {
  const issues = [];
  const page = await openPage();
  await page.locator('.safety-cycle').scrollIntoViewIfNeeded();
  await page.waitForTimeout(2600);
  const measured = await page.evaluate(async () => {
    const channels = value => value.match(/[\d.]+/g).slice(0, 3).map(Number);
    const luminance = rgb => {
      const [r, g, b] = rgb.map(v => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ground = element => {
      for (let node = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (!/, 0\)$|transparent/.test(color)) return channels(color);
      }
      return [255, 255, 255];
    };
    const words = [...document.querySelectorAll('.safety-cycle__step strong, .safety-cycle__step span')];
    const track = document.querySelector('.safety-ring__track').getBoundingClientRect();
    const [cx, cy, radius] = [track.left + track.width / 2, track.top + track.height / 2, track.width / 2];
    // nearest and farthest point of a line of text from the middle of the ring: the ring must not run through it
    const struck = words.filter(word => {
      const range = document.createRange();
      range.selectNodeContents(word);
      return [...range.getClientRects()].some(box => {
        const near = Math.hypot(Math.max(box.left - cx, 0, cx - box.right), Math.max(box.top - cy, 0, cy - box.bottom));
        const far = Math.max(...[box.left, box.right].flatMap(x => [box.top, box.bottom].map(y => Math.hypot(x - cx, y - cy))));
        return near < radius && far > radius;
      });
    }).map(word => word.textContent.trim());
    let low = 99, active = new Set();
    for (const start = performance.now(); performance.now() - start < 15000;) {
      for (const word of words) {
        const [light, dark] = [luminance(channels(getComputedStyle(word).color)), luminance(ground(word))].sort((a, b) => b - a);
        low = Math.min(low, (light + 0.05) / (dark + 0.05));
      }
      active.add(document.querySelector('.safety-cycle__step.is-active')?.dataset.step);
      await new Promise(resolve => setTimeout(resolve, 200));
    }
    return { struck, low, steps: ['1', '2', '3', '4'].filter(step => !active.has(step)) };
  });
  if (measured.struck.length) issues.push(`the ring runs through ${measured.struck.join(', ')}`);
  if (measured.low < 4.5) issues.push(`contrast of the steps falls to ${measured.low.toFixed(2)}:1 (needs 4.5:1)`);
  if (measured.steps.length) issues.push(`step(s) ${measured.steps.join(', ')} not reached within one round`);
  await page.close();
  return issues;
}

function sampleHeroIntro() {
  const targets = ['.hero__eyebrow', '.hero__title > span:first-child', '.hero__title > .accent', '.hero__lead', '.hero__cta', '.hero__dock > a'];
  window.__heroSamples = { targets, frames: [] };
  const frame = () => {
    const loading = document.getElementById('loading');
    if (document.body && loading) {
      const style = getComputedStyle(loading);
      window.__heroSamples.frames.push({
        curtain: style.display === 'none' ? 0 : Number(style.opacity),
        opacity: targets.map(selector => {
          const element = document.querySelector(selector);
          return element ? Number(getComputedStyle(element).opacity) : 1;
        }),
      });
    }
    if (performance.now() < 6000) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

async function checkHeroIntro() {
  const page = await openPage({ init: sampleHeroIntro });
  await page.waitForTimeout(3000);
  const { targets, frames } = await page.evaluate(() => window.__heroSamples);
  await page.close();
  const issues = [];
  // What the visitor sees is the element's opacity through the fading curtain. A flash is a fall
  // to under half of what was already seen; a normal fade-in only ever rises.
  targets.forEach((selector, i) => {
    let shown = 0;
    for (const frame of frames) {
      const seen = frame.opacity[i] * (1 - frame.curtain);
      if (shown > 0.15 && seen < shown * 0.5) {
        issues.push(`${selector} was shown (${shown.toFixed(2)}) as the loading screen lifted, then hidden again (${seen.toFixed(2)})`);
        break;
      }
      shown = Math.max(shown, seen);
    }
  });
  return issues;
}

async function checkRevealKeepsShownContent() {
  const issues = [];
  for (const { observed, shown } of REVEAL_CASES) {
    const page = await openPage();
    await page.waitForTimeout(1200);
    const geometry = await page.evaluate(selector => {
      const rect = document.querySelector(selector).getBoundingClientRect();
      return { top: rect.top + window.scrollY, height: rect.height, viewport: window.innerHeight };
    }, observed);
    // Deepest scroll that stays just short of the reveal threshold (8% visible, bottom margin 6% of the window).
    const before = geometry.top - geometry.viewport * 0.94 + Math.floor(geometry.height * 0.08) - 6;
    await scrollToY(page, before);
    await page.waitForTimeout(300);

    const visible = await page.evaluate(selector => {
      const element = document.querySelector(selector);
      let opacity = 1;
      for (let node = element; node && node.nodeType === 1; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
      return element.getBoundingClientRect().top < window.innerHeight - 2 && opacity > 0.5;
    }, shown);

    await scrollToY(page, before + 60);
    const lowest = await page.evaluate(selector => new Promise(resolve => {
      const element = document.querySelector(selector);
      let least = 1;
      const start = performance.now();
      const frame = () => {
        let opacity = 1;
        for (let node = element; node && node.nodeType === 1; node = node.parentElement) opacity *= Number(getComputedStyle(node).opacity);
        least = Math.min(least, opacity);
        if (performance.now() - start < 600) requestAnimationFrame(frame);
        else resolve(least);
      };
      requestAnimationFrame(frame);
    }), shown);

    if (visible && lowest < 0.5) issues.push(`${shown} was already showing, then its reveal hid it again (opacity ${lowest.toFixed(2)})`);
    await page.close();
  }
  return issues;
}

// Each of them is a check of its own, so that they can run side by side: --only="nothing stays hidden, scroll"
const HIDDEN_RUNS = [
  { name: 'scroll', open: {} },
  { name: 'reduced motion asked for by the system', open: { reducedMotion: 'reduce' } },
  { name: 'motion paused', open: {}, before: pressMotionButton },
  {
    name: 'language switched mid-page',
    open: {},
    before: async page => {
      const y = await page.evaluate(() => document.querySelector('#services').getBoundingClientRect().top + window.scrollY);
      await scrollToY(page, y);
      await page.waitForTimeout(600);
      const box = await page.locator('#langToggle').boundingBox();      // a click at the place itself: page.click() waits for frames, and a sea drawn in software has few
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForFunction(() => document.documentElement.lang === 'en');
      await page.waitForTimeout(600);
    },
  },
];

async function checkNothingStaysHidden(run) {
  const issues = [];
  const page = await openPage(run.open);
  await page.waitForTimeout(1200);
  if (run.before) await run.before(page);
  await scrollThrough(page);
  const hidden = await findHidden(page);
  hidden.slice(0, 6).forEach(message => issues.push(message));
  if (hidden.length > 6) issues.push(`...and ${hidden.length - 6} more`);
  await page.close();
  return issues;
}

async function checkNothingStaysHiddenInPrint() {
  const issues = [];
  const page = await openPage();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));      // the browser sends it before it prints
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(300);
  const hidden = await findHidden(page, { inPlace: false });
  hidden.slice(0, 6).forEach(message => issues.push(message));
  await page.close();
  return issues;
}

async function tickerMoves(page) {
  const y = await page.evaluate(() => document.querySelector('.ticker').getBoundingClientRect().top + window.scrollY - 300);
  await scrollToY(page, y);
  await page.waitForTimeout(400);
  const first = await page.evaluate(() => document.getElementById('vesselTicker').style.transform);
  await page.waitForTimeout(1500);
  const second = await page.evaluate(() => document.getElementById('vesselTicker').style.transform);
  return first !== second;
}

async function checkTicker() {
  const issues = [];
  // Decided 2026-07-11: the vessel ticker moves even when the OS asks for reduced motion (since 2026-12-22 the whole page does).
  let page = await openPage({ reducedMotion: 'reduce' });
  await page.waitForTimeout(800);
  if (!await tickerMoves(page)) issues.push('ticker does not move under prefers-reduced-motion');
  await page.close();

  page = await openPage();
  await page.waitForTimeout(800);
  await pressMotionButton(page);
  if (await tickerMoves(page)) issues.push('ticker keeps moving after the motion pause button is pressed');
  await page.close();
  return issues;
}

const CHECKS = [
  ['opens at the first screen', checkEntry],
  ['motion loaded', checkMotionLoaded],
  ['stop button clear of the first screen', checkHeroControls],
  ['motion switch', checkMotionSwitch],
  ['fleet stage', checkFleetStage],
  ['services in turn', checkServicesInTurn],
  ['strengths in turn', checkStrengthsInTurn],
  ['safety cycle', checkSafetyCycle],
  ['hero intro', checkHeroIntro],
  ['reveal keeps shown content', checkRevealKeepsShownContent],
  ...HIDDEN_RUNS.map(run => [`nothing stays hidden, ${run.name}`, () => checkNothingStaysHidden(run)]),
  ['nothing stays hidden, print', checkNothingStaysHiddenInPrint],
  ['vessel ticker', checkTicker],
];
// --only=<text> runs the checks whose name contains <text>, e.g. --only=ticker
const ONLY = process.argv.find(arg => arg.startsWith('--only='))?.slice('--only='.length);
const SELECTED = ONLY ? CHECKS.filter(([name]) => name.includes(ONLY)) : CHECKS;

const localServer = SERVE_LOCAL ? await startStaticServer() : null;
if (localServer) TARGET = localServer.url;

const launchOptions = { headless: true };
if (process.env.PLAYWRIGHT_CHANNEL) {
  launchOptions.channel = process.env.PLAYWRIGHT_CHANNEL;
} else if (process.platform === 'win32') {
  launchOptions.channel = 'msedge';
}

const allIssues = [];

try {
  browser = await chromium.launch(launchOptions);
  for (const [name, check] of SELECTED) {
    const issues = await check();
    issues.forEach(message => allIssues.push(`${name} | ${message}`));
  }
} finally {
  await browser?.close();
  if (localServer) {
    await new Promise(resolve => localServer.server.close(resolve));
  }
}

if (allIssues.length) {
  console.error('Motion audit failed:');
  for (const issue of allIssues) console.error(`- ${issue}`);
  process.exit(1);
}

console.log(`Motion audit passed (${SELECTED.map(([name]) => name).join(', ')}).`);

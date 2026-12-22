/**
 * Opening film behind the first screen, the figures and the company profile: ships of the fleet under way.
 *
 * Each part of the text has pictures of its own (FILM). While the reader stays, one follows the other: another ship, another sea,
 * another angle. When the text moves on, the film passes to the pictures of the next part. Every change is the same slow dissolve:
 * the ship goes into the haze, sea and sky pass over, the next ship comes out of it - never two ships at once, no zoom, no cut.
 * The page scrolls as any other page; how far or how fast does not move the camera. At its end the film passes into the colour
 * of the page, and the text goes on over it.
 *
 *   js/fleet-ships.js, js/fleet-scenes.js     pictures, waterlines, water and light of the ships, shared with the fleet stage
 *   js/fleet-sea.js                           draws water and ship (WebGL2); its two seas are shared with the sections further down
 *   images/fleet/voyage/                      first-* = finished picture of the beginning, lies exactly where the film begins;
 *                                             <ship>-<angle> = the other finished pictures (window of STILL), -sea = the same without the ship
 *
 * Without WebGL2, or on a machine that would draw it in software, the finished pictures follow each other in the same way.
 * With the motion button on stop the sea stands still and the picture changes only with the text.
 */
window.Voyage = (() => {
    'use strict';
    const SHIPS = 'images/fleet/vessels/';
    const SKIES = 'images/fleet/skies/';
    const STILLS = 'images/fleet/voyage/';
    const HOLD = 11;                                // seconds per picture, counted from the start of the dissolve into it
    const TURN = 4.8;                               // seconds: the dissolve while the reader stays
    const CALLED = 3.6;                             // the same when the text has moved on
    const COMES = 1.6;                              // the live picture over the standing one it goes on from
    const GATHERS = 3;                              // seconds after that until the camera is fully under way
    const HURRY = 1.7;                              // how much faster a dissolve gets, softly, while the text is already further on
    const RESTS = 1.8;                              // least time a picture stands between two dissolves, however fast the text goes by,
    const RESTS_QUOTE = 0.5;                        // and before the one of the quote, whose words need the lower half of the screen
    const TICK = 9.5;                               // ms: screens up to 100 Hz draw every frame, faster ones every other
    const SPEED = 7.4;                              // m/s
    const STILL = [1600, 1000];                     // window in which the finished pictures have been made
    const PLATE = [0.70, 0.42];                     // sky pictures: half width and height (tangents)
    const RAD = Math.PI / 180;

    // How each kind of picture is framed and how the camera moves in it. size = width of the ship in screen widths (seen from above:
    // length in screen heights), at = her middle, horizon, top and low = the highest and the lowest place she may reach, in screen heights
    // (phone: of the window between the bars of the browser, for the words are laid out in that one);
    // pan (degrees round her), push and rise (share of the distance, ship lengths), cross (way she makes through the picture, ship lengths)
    const KINDS = {
        bow: { size: 0.60, at: 0.655, horizon: 0.655, top: 0.20, low: 0.83, pan: 8, push: 0.06, rise: 0.012, tall: { size: 0.94, at: 0.51, horizon: 0.70, top: 0.50 }, phone: { size: 1.12, at: 0.64, horizon: 0.285, top: 0.11 } },
        front: { size: 0.36, at: 0.72, horizon: 0.67, top: 0.17, low: 0.84, pan: 5, push: 0.14, rise: 0.008, tall: { size: 0.56, at: 0.5, horizon: 0.74, top: 0.50 }, phone: { size: 0.80, at: 0.5, horizon: 0.33, top: 0.085 } },
        astern: { size: 0.34, at: 0.72, horizon: 0.54, top: 0.17, low: 0.80, pan: -7, push: -0.14, rise: 0.016, tall: { size: 0.52, at: 0.5, horizon: 0.68, top: 0.50 }, phone: { size: 0.70, at: 0.46, horizon: 0.25, top: 0.10 } },
        close: { size: 0.53, at: 0.72, horizon: 0.70, top: 0.17, low: 0.86, pan: 6, push: 0.12, tall: { size: 0.92, at: 0.5, horizon: 0.76, top: 0.48 }, phone: { size: 1.10, at: 0.60, horizon: 0.34, top: 0.075 } },
        beam: { size: 0.66, at: 0.62, horizon: 0.66, top: 0.20, cross: 0.06, pan: 9, push: 0.08, rise: 0.01, tall: { size: 0.96, at: 0.5, horizon: 0.70, top: 0.5 }, phone: { size: 1.4, at: 0.5, horizon: 0.32, cross: 0.2 } },
        above: { size: 0.51, at: 0.72, horizon: 0.20, pan: 8, push: 0.08, rise: 0.03, tall: { size: 0.96, at: 0.5, horizon: 0.34 }, phone: { size: 1.24, at: 0.58, horizon: 0.05 } },
        top: { size: 1.02, at: 0.74, centre: 0.52, heading: 90, cross: 0.12, tall: { size: 0.9, at: 0.72, centre: 0.5 }, phone: { size: 0.98, at: 0.68, centre: 0.46 } },
    };
    // ship, kind and what differs here: the framing, or water and light (scene). sky = least scale of the sky picture by the width
    // of the window: the finished pictures of the beginning have been made with it (css/voyage.css). narrow: true = only on phones,
    // false = not there: a small ship needs daylight
    const GLORY = { ship: 'sj-glory', id: 'beam', wide: { horizon: 0.38, top: 0.13 }, phone: { size: 0.98, cross: 0.05, horizon: 0.28 } };
    const AH = { ship: 'ah-shin', id: 'beam', wide: { at: 0.5, horizon: 0.38, top: 0.13 }, phone: { horizon: 0.29 } };
    const FILM = [
        // first screen: dawn, day, sunset, gale, northern lights
        [{ ship: 'soo-shin', id: 'bow', scene: { sun: [-0.55, 0.23, 0.2, 120] }, sky: { tall: 1.21, wide: 1.14, broad: 1.26, ultra: 1.76 } }, { ship: 'sj-colombo', id: 'bow' }, { ship: 'hae-shin', id: 'astern', scene: { sun: [0.194, 0.087, 1, 260] }, narrow: false }, { ship: 'g-poseidon', id: 'front', narrow: false }, { ship: 'young-shin', id: 'close', narrow: false },
            { ship: 'hae-shin', id: 'bow', phone: { at: 0.4 }, narrow: true }, { ...AH, narrow: true }],
        // the four figures
        [{ ship: 'sj-asia', id: 'above', scene: { deep: '#123642', body: '#2F6472', high: '#A6BCC6', snow: 0.4 } }, { ship: 'sj-asia', id: 'front' }],
        [{ ship: 'ah-shin', id: 'astern' }, { ship: 'ah-shin', id: 'top', narrow: false }],
        [{ ship: 'sj-colombo', id: 'top', wide: { at: 0.83 }, narrow: false }, { ship: 'sj-colombo', id: 'bow' }],
        [{ ship: 'sj-glory', id: 'astern' }, GLORY],
        // the quote, low on the screen: the ship passes above it
        [GLORY, AH],
    ];
    // the darker ground under the words, in the hue of the picture
    const SCRIM = { 'soo-shin': '44 18 52', 'sj-colombo': '2 30 52', 'hae-shin': '52 16 10', 'g-poseidon': '10 18 24', 'young-shin': '2 14 22', 'sj-asia': '18 32 42', 'ah-shin': '2 28 58', 'sj-glory': '28 38 56' };
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = t => t * t * (3 - 2 * t);
    const ease = (v, a, b) => smooth(clamp((v - a) / (b - a)));
    // 0 at the start of a picture, 1 at its end, almost linear; one that is kept for longer swings gently back and forth
    const course = t => 0.5 + 0.9 * Math.sin((t - 0.5) / 0.9);

    let root, stage, still, blank, nav, cards;
    let layers = [];                                // [the one in front, the one behind it]
    let marks = null;                               // scroll positions: where each part begins, where the film has gone into the page, how far below it gets ready again
    let texts = [];                                 // words over the film: { el, comes: [from, to], goes: [from, to] }, scroll positions
    let stale = false;                              // the page has changed since they were measured
    let part = 0;                                   // the part the text is in
    let y = 0;                                      // scroll position; stays while the menu holds the page
    let at = 0;                                     // the same with a short delay: shades and words follow it, with motion
    let svh = 0;                                    // height of the window between the bars of the browser (svh)
    let gone = 0;                                   // px the page has moved in one direction, for the header
    let turn = null;                                // running dissolve: { kind, t, length, rate, was }
    let asked = false;                              // pictures of the next one are on their way
    let job = 0;                                    // what was asked for last; anything older comes too late
    let placed = null;                              // promise: a finished picture is being put there
    let coming = null;                              // its ship, coming out of the haze
    let wait = 0;                                   // seconds until the next attempt after a failed one
    let rest = 0;                                   // seconds since the last dissolve
    let clock = 0;
    let frame = 0;
    let last = null;                                // null: the first frame after a pause takes no time
    let pace = 16;
    let stalls = 0;
    let began = 0;
    let visible = false;
    let near = false;                               // on the screen or about to come back to it
    let live = false;                               // the seas belong to us
    let boarding = false;
    let slow = false;                               // finished pictures for good
    let on = true;
    const pictures = new Map();
    const shown = FILM.map((_, p) => (p ? -1 : 0)); // picture shown last in each part; the film begins with the first one

    const shotsOf = ship => window.FLEET_SCENES[ship].all ?? window.FLEET_SCENES[ship].shots;
    const sceneOf = ({ ship, id, scene }) => ({ ...window.FLEET_SCENES[ship], ...shotsOf(ship).find(s => s.id === id)?.scene, lightning: false, ...scene });
    const metaOf = ({ ship, id }) => window.FLEET_SHIPS[ship][id];

    function load(url) {
        if (!pictures.has(url)) {
            const image = new Image();
            image.alt = '';
            image.src = url;
            pictures.set(url, image.decode().then(() => image));
            pictures.get(url).catch(() => pictures.delete(url));
        }
        return pictures.get(url);
    }
    // for the sea: ship, sky, distances; else the finished picture and the same without the ship
    function fetchShot(shot, forSea = !slow) {
        const { ship, id } = shot;
        if (!forSea) return Promise.all([load(`${STILLS}${ship}-${id}.webp`), load(`${STILLS}${ship}-${id}-sea.webp`).catch(() => null)]);
        const size = stage.clientWidth * Math.min(devicePixelRatio, 2) > 1300 ? 2200 : 1200;
        const sky = id === 'top' ? shotsOf(ship).find(s => s.id !== 'top').id : id;         // no horizon in view: the sky of another angle for the reflections
        const gap = metaOf(shot).grid ? load(`${SHIPS}${ship}-${id}-gap.png`).catch(() => null) : null;
        return Promise.all([load(`${SHIPS}${ship}-${id}-${size}.webp`), load(`${SKIES}${ship}-${sky}.webp`), gap]);
    }

    /* ---------- where the text is ---------- */
    const menuOpen = () => document.body.classList.contains('is-nav-open');                  // the page is held behind the menu
    function measure() {
        stale = menuOpen();                                                                  // measured when that closes
        if (stale || !cards.length) return;
        const H = window.innerHeight;
        const base = root.offsetTop - root.getBoundingClientRect().top;                      // from the window to the page
        const top = el => el.getBoundingClientRect().top + base;
        const middle = el => (top(el.firstElementChild) + el.lastElementChild.getBoundingClientRect().bottom + base) / 2;
        const say = root.querySelector('.about__visual');
        const panel = top(root.querySelector('.about__mv'));
        const below = document.querySelector('.fleet-top');                                  // the next one that needs the seas; it takes them 400 px ahead
        const phone = stage.clientWidth < 700;
        const figures = [...cards].map(middle);
        const end = top(say) + say.offsetHeight - H;                                         // the quote stands complete at the foot of the window
        const quote = end - H * 0.5;
        const paper = [end + H * 0.50, end + H * 1.34];                                      // the first words after it come up on the way
        const out = root.classList.contains('has-paper') ? paper[1] : panel;
        const taken = below ? top(below) - H - 408 : Infinity;
        // a dissolve takes its time: the ship has gone when the figure comes to her place, the first and largest one above all
        marks = { parts: [-Infinity, ...figures.slice(0, FILM.length - 2).map((m, i) => m - H * (i ? 1.06 : 1.5)), end - H * 0.62], phone, figures: figures[0] - H * 0.9, quote, end, paper, out, near: Math.min(out + H * 1.5, taken), bar: panel - nav.offsetHeight };
        const ticker = top(root.querySelector('.ticker')) - H * 0.94;
        const words = root.querySelector('.hero__content');
        stage.style.setProperty('--words', `${Math.round(top(words))}px`);                   // the ground on phones begins there
        // on phones the words pass below her: they are gone before they reach her
        texts = [
            { el: words, goes: phone ? [0.04, 0.26] : [0.14, 0.50] },
            { el: root.querySelector('.hero__dock'), goes: phone ? [0.14, 0.40] : [0.02, 0.24] },
            { el: root.querySelector('.ticker'), goes: (phone ? [0.24, 0.50] : [0.02, 0.24]).map(v => v + ticker / H) },
        ].map(({ el, goes }) => ({ el, goes: goes.map(v => v * H) }));
        figures.forEach((m, i) => texts.push({ card: i, comes: phone ? [m - H * 0.96, m - H * 0.80] : [m - H * 0.98, m - H * 0.76], goes: (phone ? [0.60, 0.47] : [0.24, 0.05]).map(v => m - H * v) }));
        texts.push({ el: say.querySelector('.container'), comes: [end - H * 0.44, end - H * 0.16], goes: [end + H * 0.38, end + H * 0.60] });
        texts.push({ el: say.querySelector('.section__head'), goes: (phone ? [0.28, 0.46] : [0.38, 0.60]).map(v => end + H * v) });       // above the quote: on phones it is the first to come near her
        onScroll();
    }

    function onScroll() {
        if (menuOpen()) { nav.classList.remove('is-away'); return; }
        if (stale) return measure();
        if (!marks) return;
        const step = window.scrollY - y;
        const leap = Math.abs(step) > window.innerHeight * 0.3;                               // the page flies, or another place has been called up
        y = window.scrollY;
        header(step);
        part = marks.parts.findLastIndex(from => y >= from);
        const seen = visible;
        visible = y < marks.out;
        near = y < marks.near;
        if (visible && !seen) {
            if (Math.abs(y - at) > window.innerHeight) { at = y; shades(); }
            if (layers[0].part !== part || leap && !live) place(part, leap);
        } else if (visible && !live && !slow && layers[0].part !== part && (leap || performance.now() - began < 700)) place(part, leap);       // still flying; or the page opens further down, behind the loading screen
        if (leap) rest = RESTS;
        if (!visible) blank ??= withoutShip();
        if (near) board();
        wake();
    }
    // On the way down through the film the header steps aside, on the way up it comes back; a small tick of the wheel does not move it.
    function header(step) {
        gone = Math.sign(step) === -Math.sign(gone) ? step : gone + step;
        if (y <= window.innerHeight * 0.12 || y >= marks.bar || gone < -12) nav.classList.remove('is-away');
        else if (gone > 24) nav.classList.add('is-away');
    }

    /* ---------- framing ---------- */
    function view({ shot }, W = stage.clientWidth, full = stage.clientHeight) {
        const kind = KINDS[shot.id];
        const form = W < 700 ? 'phone' : W < full * 1.2 ? 'tall' : 'wide';
        const H = form === 'phone' ? Math.min(full, svh || full) : full;
        const s = { ...kind, ...kind[form], ...shot[form] };
        const m = metaOf(shot);
        const [a, b] = m.flip ? [-m.rect[2], -m.rect[0]] : [m.rect[0], m.rect[2]];              // ends of the ship on the screen
        if (m.view === 'top') return { W, H, s, m, f: H * s.size / (b - a), k: 1, cx: W * s.at, hy: H * s.centre, heading: s.heading };
        const hy = H * s.horizon;
        let f = W * s.size / (b - a);
        if (m.rect[1] < 0) f = Math.min(f, (hy - H * s.top) / -m.rect[1], (H * (s.low ?? 0.84) - hy) / m.rect[3]);
        const cx = W * s.at - f * (a + b) / 2;
        const least = shot.sky?.[form !== 'wide' || W < H * 2.1 ? form : W < H * 2.75 ? 'broad' : 'ultra'] ?? 1;
        const k = Math.max(least, (Math.max(cx, W - cx) / f + 0.04 + Math.tan(Math.abs(s.pan ?? 0) * 0.5 * RAD)) / PLATE[0], hy / f / PLATE[1] * 1.02);     // the sky must fill the screen
        return { W, H, s, m, hy, cx, f, k };
    }

    function motion(l, { s, m }) {
        const t = clock;
        const way = l.scene.sway ?? 1;
        const p = course(l.run / HOLD) - 0.5;
        const pan = p * (s.pan ?? 0);
        const cross = s.cross ?? 0;
        const roll = Math.min(way, 2) * 0.007 * Math.sin(t * 0.46 + 0.4);
        const trim = way * (0.0021 * Math.sin(t * 0.58 + 1.2) + 0.0009 * Math.sin(t * 0.97));
        return {
            time: t,
            way: t * SPEED * (l.scene.speed ?? 1) - cross * p * m.L,                            // what the ship makes through the picture the sea does not make
            surge: (cross || 0.004) * p,
            heave: way * (0.26 * Math.sin(t * 0.72) + 0.12 * Math.sin(t * 1.13 + 1)),
            trim, roll,
            show: l.here, flash: 0, ink: 1,
            pan, rise: (s.rise ?? 0) * p, push: -(s.push ?? 0) * p,
            drift: Math.tan(pan * RAD) * (m.flip ? -1 : 1),
        };
    }

    function paint(l) {
        if (l.whole) { l.whole.style.opacity = l.here < 1 ? l.here.toFixed(4) : ''; return; }
        if (!l.sea || !l.shot) return;
        const v = view(l);
        const state = motion(l, v);
        const image = l.sky.firstElementChild;
        if (image) {
            const [w, h] = [2 * PLATE[0] * v.f * v.k, PLATE[1] * v.f * v.k];
            image.style.width = `${w}px`;
            image.style.height = `${h}px`;
            image.style.transform = `translate3d(${(v.cx - w / 2 - state.drift * v.f).toFixed(2)}px, ${(v.hy - h + 1).toFixed(2)}px, 0)`;
        }
        if (l.scene.sun) l.sea.tone({ sun: [l.scene.sun[0], l.scene.sun[1], l.scene.sun[2] * l.here, l.scene.sun[3]] });       // the light on the water comes and goes with the ship: never two suns
        const s = l.sea.canvas.width / Math.max(v.W, 1);
        l.sea.draw({ cx: v.cx * s, hy: v.hy * s, f: v.f * s, k: v.k, heading: v.heading }, state);
    }
    const stands = l => !l.shot || Boolean(l.whole || l.copy);                              // no ship of its own to send into the haze
    const inSight = (l, i) => (i ? turn.over < 1 : turn.over > 0);                          // in a dissolve: not yet, or no more
    const paintAll = () => (turn ? layers : [layers[0]]).forEach(paint);

    /* ---------- what a layer holds: a live picture; the last frame of one (copy); a finished picture (whole) over the same without the ship ---------- */
    function clear(l) {
        l.copy?.remove();
        Object.assign(l, { shot: null, copy: null, whole: null });
        l.sky.replaceChildren();
    }
    // On a phone a finished picture would stand with its ship behind the words: it hangs where the live one would show her, and ends in the sea.
    function hang(l) {
        const images = l.sky.querySelectorAll('.voyage__still');
        if (!images.length) return;
        let box = { left: '', top: '', width: '', height: '' };
        if (stage.clientWidth < 700) {
            const [is, was] = [view(l), view(l, ...STILL)];
            const mast = was.hy + is.m.rect[1] * was.f;                                      // the picture reaches to the upper edge, and she stands clear of the header
            const size = Math.max(is.f / was.f, is.W / STILL[0], Math.min(is.hy / was.hy, is.H * 0.13 / mast));
            box = { left: clamp(is.cx - was.cx * size, is.W - STILL[0] * size, 0), top: Math.min(is.hy - was.hy * size, 0), width: STILL[0] * size, height: STILL[1] * size };
            for (const name in box) box[name] = `${box[name].toFixed(1)}px`;
        }
        for (const image of images) Object.assign(image.style, box);
    }
    function fill(l, p, shot, [first, second, gap], time = on ? 0 : HOLD / 2) {
        clear(l);
        Object.assign(l, { part: p, shot, time, run: time, since: null, here: 1, scene: sceneOf(shot) });
        l.el.style.setProperty('--sky-low', l.scene.low);
        l.el.style.setProperty('--sea', l.scene.deep);
        l.el.style.setProperty('--scrim', SCRIM[shot.ship]);
        if (!live) {
            for (const image of [first, second]) if (image) { image.className = 'voyage__still'; image.style.opacity = ''; image.style.objectPosition = `${100 * KINDS[shot.id].at}% 60%`; }
            l.sky.append(...[second, first].filter(Boolean));
            l.whole = first;
            return hang(l);
        }
        if (metaOf(shot).view !== 'top') l.sky.append(second);
        fit(l);                                                                             // nobody sees this layer now
        l.sea.setScene(l.scene, second, PLATE);
        l.sea.setShip(metaOf(shot), first, gap);
    }
    // The seas go to another section: what was on the screen last stays there as a standing picture.
    function keep(l) {
        const { canvas } = l.sea;
        if (!canvas.width) return;
        paint(l);
        l.copy = document.createElement('canvas');
        [l.copy.width, l.copy.height] = [canvas.width, canvas.height];
        l.copy.getContext('2d').drawImage(canvas, 0, 0);
        l.copy.className = 'voyage__sea';
        l.sky.after(l.copy);
        l.size = `${stage.clientWidth}x${stage.clientHeight}`;
    }
    // The seas are back: the same picture goes on where it stopped, under the standing one.
    function goOn(l, loaded) {
        const { part: p, shot, time, run, copy } = l;
        l.copy = null;
        fill(l, p, shot, loaded, time);
        Object.assign(l, { run, since: time });
        if (!visible) return copy.remove();
        l.sea.canvas.after(copy);
        copy.animate({ opacity: [1, 0] }, { duration: COMES * 1000, easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'forwards' }).finished.then(() => copy.remove(), () => copy.remove());
    }
    // The live beginning comes up over the finished picture of it; the camera gathers way only then.
    function rise(l) {
        Object.assign(l, { time: 2, run: 0, since: 2 });
        l.el.style.opacity = '0';
        l.el.classList.add('is-on');
        turn = { kind: 'same', t: 0, length: COMES, rate: 1 };
    }
    // The first picture without its ship, under it
    function withoutShip() {
        const picture = still.closest('picture').cloneNode(true);
        for (const el of picture.children) for (const name of ['src', 'srcset']) if (el.hasAttribute(name)) el.setAttribute(name, el.getAttribute(name).replace('.webp', '-sea.webp'));
        still.closest('picture').after(picture);
        picture.lastElementChild.classList.add('voyage__still--blank', 'is-on');
        return picture.lastElementChild;
    }
    // After a leap the place the reader comes from may still be fading away, ship and all: the ship of this picture comes a little later.
    function late(ship, sea) {
        coming?.cancel();
        coming = null;
        if (!on || !sea?.naturalWidth) return null;
        coming = ship.animate({ opacity: [0, 0, 1], offset: [0, 0.36, 1], easing: ['linear', 'cubic-bezier(.45, 0, .55, 1)'] }, 2600);
        return coming.finished.catch(() => {});
    }
    // Finished picture of a part, at once: the live one is not there.
    function stand(p, leap) {
        const n = Math.max(shown[p], 0);
        const mine = ++job;
        layers[0].part = p;
        placed = fetchShot(FILM[p][n], false).then(loaded => {
            if (mine !== job || live) return;
            shown[p] = n;
            fill(layers[0], p, FILM[p][n], loaded);
            settle();
            rest = RESTS;
            wake();
            return leap ? late(...loaded) : null;
        }).catch(() => {});
    }
    // The film comes into view in another part than it was left in: that picture is put there before anyone looks at it.
    function place(p, leap) {
        job += 1;
        asked = false;
        turn = null;
        if (!p) {                                                                           // the beginning has a picture of its own
            shown[0] = 0;
            clear(layers[0]);
            Object.assign(layers[0], { part: 0, time: 0 });
            settle();
            if (leap && !live) placed = late(still, blank);
        } else if (!live) stand(p, leap);
        if (live) arrive(p);
    }
    async function arrive(p) {
        const n = Math.max(shown[p], 0);
        const mine = ++job;
        asked = true;
        const loaded = await fetchShot(FILM[p][n]).catch(() => null);
        if (loaded) await bring(layers[0], loaded);
        if (mine !== job) return;
        asked = false;
        if (!loaded) { wait = 4; return; }
        shown[p] = n;
        fill(layers[0], p, FILM[p][n], loaded);
        if (p) settle(); else rise(layers[0]);
        paintAll();
    }

    /* ---------- one picture after the other ---------- */
    function nextIn(p) {
        const phone = stage.clientWidth < 700;
        const next = FILM[p].map((_, i) => (shown[p] + 1 + i) % FILM[p].length).filter(n => (FILM[p][n].narrow ?? phone) === phone);
        return next.find(n => !layers.some(({ shot }) => shot && shot.ship === FILM[p][n].ship && shot.id === FILM[p][n].id)) ?? next[0];
    }
    // Shares of a dissolve: the old ship goes, the new picture comes over the old one, the new ship comes. A standing picture keeps its ship
    // until sea and sky of the next one have covered it.
    const SHARES = { live: { goes: [0, 0.47], over: [0.18, 0.72], comes: [0.47, 0.97] }, standing: { goes: [1, 1], over: [0.02, 0.56], comes: [0.52, 1] } };
    const unseen = () => turn.kind !== 'same' && turn.t <= turn.length * SHARES[turn.kind].over[0];

    async function pass(length) {
        const p = part;
        const n = nextIn(p);
        const mine = ++job;
        asked = true;
        const loaded = await fetchShot(FILM[p][n]).catch(() => null);
        if (loaded) await bring(layers[turn ? 0 : 1], loaded);
        if (mine !== job) return;
        asked = false;
        if (!loaded) { wait = 4; return; }
        if (!visible || p !== part || turn && !unseen()) return;                            // the text has moved on in the meantime
        if (turn) shown[layers[0].part] = turn.was;                                         // nothing of the next picture shows yet: it is changed for this one
        else layers.reverse();
        const [next, old] = layers;
        turn = { kind: stands(old) ? 'standing' : 'live', t: turn?.t ?? 0, length, rate: 1, was: shown[p] };
        shown[p] = n;
        fill(next, p, FILM[p][n], loaded);
        next.el.style.zIndex = '1';
        old.el.style.zIndex = '0';
        next.el.classList.add('is-on');
        dissolve(0);
        paint(next);                                                                        // the first one while nobody sees it
        getReady(p);
    }
    function dissolve(dt) {
        const [next, old] = layers;
        if (turn.kind === 'same') {
            turn.t += dt;
            turn.over = smooth(clamp(turn.t / turn.length));
            next.el.style.opacity = turn.over.toFixed(4);
            if (turn.t >= turn.length) { settle(); rest = RESTS; }                              // the same picture: the next one need not wait
            return;
        }
        const ahead = next.part !== part;
        const back = ahead && old.part === part;                                            // the reader has turned round, and so does the dissolve
        turn.rate += ((back ? -1 : ahead ? HURRY : 1) - turn.rate) * (1 - Math.exp(-dt / 0.35));
        turn.t += dt * turn.rate;
        if (turn.t < 0 && back) {
            shown[next.part] = turn.was;
            layers.reverse();
            old.time = Math.min(old.time, HOLD / 2);                                        // she has just come back: she stays a while
            return settle();
        }
        if (ahead && !back && !asked && unseen()) pass(CALLED);
        const p = clamp(turn.t / turn.length);
        const { goes, over, comes } = SHARES[turn.kind];
        turn.over = ease(p, ...over);
        next.el.style.opacity = turn.over.toFixed(4);
        if (turn.kind === 'live') old.here = 1 - ease(p, ...goes);
        next.here = ease(p, ...comes);
        if (p >= 1) settle();
    }
    function settle() {
        turn = null;
        rest = 0;
        layers.forEach((l, i) => {
            if (i) clear(l);
            l.here = 1;
            l.el.style.opacity = '';
            l.el.style.zIndex = i ? '0' : '1';
            l.el.classList.toggle('is-on', !i && Boolean(l.shot));
        });
        still.classList.toggle('is-on', !layers[0].shot);
        if (layers[0].whole) paint(layers[0]);
        if (!live && !slow) return;
        getReady(layers[0].part);
    }
    // the pictures that may be wanted next, up to the sea that will show them
    const bring = async (l, [ship, sky]) => { if (live) await l.sea.bring(ship, sky); };
    async function getReady(p) {
        for (const q of [p + 1, p]) if (FILM[q]) await fetchShot(FILM[q][nextIn(q)]).then(loaded => bring(layers[1], loaded)).catch(() => {});
    }

    /* ---------- shades and words ---------- */
    function shades() {
        const H = window.innerHeight;
        const here = on ? at : y;
        const set = (name, value) => stage.style.setProperty(name, value.toFixed(3));
        const goes = on ? 1 - ease(here, marks.end + H * 0.38, marks.end + H * 0.70) : 1;
        set('--shade-1', 1 - (marks.phone ? ease(here, H * 0.06, H * 0.32) : ease(here, H * 0.35, H * 0.95)));      // on phones it moves: it goes before it reaches the ship
        set('--shade-2', ease(here, marks.figures - H * 0.35, marks.figures) * (1 - ease(here, marks.quote, marks.quote + H * 0.35)));
        set('--shade-3', ease(here, marks.end - H * 0.60, marks.end - H * 0.20) * goes);
        stage.style.setProperty('--head', `${-clamp(y, 0, H).toFixed(1)}px`);                        // on narrow screens the ground goes with the words
        stage.style.setProperty('--quote', `${clamp(marks.end - y, -H, H).toFixed(1)}px`);
        set('--paper', on ? ease(Math.max(here, y - H * 0.25), ...marks.paper) : 0);
        for (const { el, card, comes, goes: leaves } of texts) {
            const target = el ?? cards[card];
            if (!target) continue;
            const share = on ? (comes ? ease(here, ...comes) : 1) * (1 - ease(here, ...leaves)) : card !== undefined && marks.phone ? 1 - ease(here, ...leaves) : 1;      // on phones a figure goes before it reaches the ship, without motion too
            target.style.opacity = share < 0.999 ? share.toFixed(3) : '';
            target.style.pointerEvents = share < 0.3 ? 'none' : '';
        }
    }

    function tick(now) {
        frame = 0;
        if (document.hidden || !marks) return;
        const calm = Math.abs(y - at) < 0.5;
        if (!visible && calm) { at = y; shades(); return; }
        const front = layers[0];
        const moves = on || turn || asked || !calm || front.part !== part;
        const gap = last === null ? 0 : now - last;
        if (moves) frame = requestAnimationFrame(tick);
        if (moves && last !== null && gap < TICK) return;
        last = now;
        const dt = Math.min(gap / 1000, 0.05);
        at = calm ? y : at + (y - at) * (1 - Math.exp(-dt / 0.17));
        shades();
        if (!visible || !live && !slow) return;
        if (on) {
            clock += dt;
            for (const l of layers) { l.time += dt; l.run += dt * (l.since === null ? 1 : ease(l.time - l.since, COMES * 0.7, COMES + GATHERS)); }
        }
        wait = Math.max(0, wait - dt);
        rest += dt;
        if (turn) dissolve(dt);
        else if (!asked && !wait) {
            if (front.part !== part) { if (rest > (part === FILM.length - 1 ? RESTS_QUOTE : RESTS) && Math.abs(y - at) < window.innerHeight * 0.35) pass(CALLED); }       // not while the page flies past
            else if (live && !front.shot) arrive(part);
            else if (on && front.time >= (live && front.whole ? RESTS : HOLD)) pass(TURN);         // a standing picture soon makes way for a live one
        }
        if (!live) { paintAll(); return; }
        for (const l of turn ? layers.filter(inSight) : [layers[0]]) if (l.whole || l.shot && !l.copy && !l.sea.busy()) paint(l);
        if (!gap) return;
        pace = pace * 0.965 + Math.min(gap, 200) * 0.035;
        stalls = gap > 250 ? stalls + 1 : 0;
        if (pace > 110 || stalls > 4 || window.SeaPool.slow()) { slow = true; api.leave(); }     // drawn in software: finished pictures instead
    }
    function wake() { if (!frame && !document.hidden && (visible || at !== y)) { last = null; frame = requestAnimationFrame(tick); } }

    // The address bar of a phone comes and goes: the ship must not move with it.
    function lowest() {
        const rod = document.createElement('i');
        rod.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden';
        document.body.append(rod);
        const high = rod.offsetHeight;
        rod.remove();
        return high;
    }
    const fit = (l, always) => window.SeaPool.fit(l.sea.canvas, stage.clientWidth, stage.clientHeight, always);
    function resize() {
        if (!stage?.clientWidth) return;
        svh = lowest();
        measure();
        layers.forEach(hang);
        if (live) for (const l of layers) fit(l, true);
        paintAll();
        const [l] = layers;
        if (!live && l.copy && l.size !== `${stage.clientWidth}x${stage.clientHeight}`) stand(l.part);        // the last frame does not fit any more
    }

    /* ---------- the seas, shared with the sections further down ---------- */
    async function board() {
        if (live || boarding || slow) return;
        boarding = true;
        try {
            if (!await window.SeaPool.ready()) { slow = true; return wake(); }
            await placed;
            while (near && !window.SeaPool.free(api)) await new Promise(next => setTimeout(next, 120));
            if (!near) return;
            const [l] = layers;
            const mine = job;
            const same = Boolean(l.copy) && (visible || l.part === part);                   // goes on where it stopped
            const anew = !same && (!visible || !l.shot && !part);                           // nobody sees it, or the beginning over its finished picture
            const p = same ? l.part : part;
            const n = Math.max(shown[p], 0);
            const loaded = same || anew ? await fetchShot(FILM[p][n], true) : null;         // else: the finished picture stays, the next one is a live one
            if (loaded) await window.SeaPool.bring(0, loaded[0], loaded[1]);
            if (mine !== job) { boarding = false; return await board(); }
            if (!near) return;
            const seas = window.SeaPool.claim(api);
            if (!seas) { slow = true; return wake(); }
            live = true;
            layers.forEach((one, i) => {
                one.sea = seas[i];
                one.sea.canvas.className = 'voyage__sea';
                if (!same && !anew) one.sea.canvas.width = 0;                               // the finished picture stays: nothing over it of what it showed elsewhere
                one.sky.after(one.sea.canvas);
            });
            if (same) goOn(l, loaded);
            else if (anew) {
                shown[p] = n;
                fill(l, p, FILM[p][n], loaded);
                if (visible) rise(l); else settle();
            }
            paintAll();
            stage.classList.add('is-live');
            pace = 16;
            wake();
        } catch (error) { console.warn('voyage', error); setTimeout(() => { if (near) board(); }, 5000); } finally { boarding = false; }
    }

    const api = {
        // another section takes the seas, or the browser took them away (lost)
        leave(lost) {
            job += 1;
            asked = false;
            if (turn) settle();
            const [l] = layers;
            const playing = live && l.shot && !l.whole;
            if (playing && !lost) keep(l);
            live = false;
            stage.classList.remove('is-live');
            for (const one of layers) { if (one.sea?.lost()) one.sea.canvas.remove(); one.sea = null; }
            if (playing && lost) stand(l.part);
            wake();
        },
        again() { if (near) board(); },
        visible: () => live && visible,
        // after a jump, behind the veil (js/main.js): the picture of the place the reader comes to, without a dissolve
        land() {
            if (!marks) return;
            const seen = visible;
            onScroll();
            if (!visible) return;
            at = y;
            shades();
            if (seen && live && layers[0].part !== part) place(part);
        },
        start() {
            root = document.getElementById('voyage');
            if (!root) return;
            began = performance.now();
            nav = document.getElementById('nav');
            stage = root.querySelector('.voyage__stage');
            still = stage.querySelector('.voyage__still--first');
            cards = root.getElementsByClassName('kpi__card');                               // made anew when the language changes
            layers = [...stage.querySelectorAll('.voyage__layer')].map(el => ({ el, sky: el.querySelector('.voyage__sky'), sea: null, shot: null, copy: null, whole: null, part: 0, time: 0, run: 0, since: null, here: 1 }));
            for (const l of layers) l.el.append(...[...stage.querySelectorAll(':scope > .voyage__shade')].map(shade => shade.cloneNode()));
            on = window.CompanyMotion?.isOn() ?? true;
            root.classList.toggle('has-paper', on);
            resize();
            new ResizeObserver(resize).observe(root);
            window.addEventListener('scroll', onScroll, { passive: true });
            document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(frame); frame = 0; } else wake(); });
            document.addEventListener('companymotion', switched);
        },
    };
    // Motion on or off: the way into the page colour is there only with motion. The text the reader looks at stays where it is.
    function switched() {
        on = window.CompanyMotion.isOn();
        const page = document.documentElement;
        const panel = root.querySelector('.about__mv');
        const was = panel.getBoundingClientRect().top;
        page.style.overflowAnchor = 'none';
        root.classList.toggle('has-paper', on);
        const now = panel.getBoundingClientRect().top;
        if (was < window.innerHeight && now !== was) window.scrollBy({ top: now - was, behavior: 'instant' });
        requestAnimationFrame(() => { page.style.overflowAnchor = ''; });
        measure();
        at = y;
        shades();
        wake();
    }
    return api;
})();

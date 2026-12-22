/**
 * Opening film: one ship, one camera. The scroll position is the only control.
 *
 * Side view at sunrise - the camera rises from the water until it looks down on her - she turns bow up and the camera
 * travels along the deck past the figures - down to the bridge - the view ahead. Wide screens; upright screens meet her head on.
 *
 * The texts are ordinary page content that scrolls over the picture; nothing holds the scroll. The picture follows with a
 * short delay, so wheel steps become one even movement. The sea runs on its own clock.
 *
 *   images/fleet/voyage/   s0 … s5 (side view from 1, 18, 43, 60, 76 and 90 degrees), top, aft (the after part again, sharper), bridge, front;
 *                          -gap = distances of the parts (js/fleet-sea.js); sky-side, sky-bridge; still-* = finished pictures
 *   js/fleet-ships.js      camera data, FLEET_SHIPS.voyage
 *
 * Without WebGL2, or on a machine that would draw it in software, three finished pictures take each other's place instead.
 * With the motion button on stop the sea stands still and the camera goes from mark to mark without travelling.
 */
window.Voyage = (() => {
    'use strict';
    const DIR = 'images/fleet/voyage/';
    const SPEED = 7.2;                              // m/s
    const AFT = -0.205;                             // forward end of the picture 'aft'
    const RAD = Math.PI / 180;
    const DAWN = { deep: '#0A2A38', body: '#1C5262', high: '#6E8CA3', foam: '#EAF1F2', sunColor: '#FFBE86', wave: 0.6, ripple: 1, caps: 0.12, sight: 26, wind: 5, chop: 1.6, breaking: 0.52, spray: 0.3, wake: 0.8 };
    const ABOVE = { deep: '#04202B', body: '#134250', high: '#4A6678' };                        // the same water seen from straight above
    // pictures of the climb: [name, degrees above the water, taken over from the one before between … and …]
    const CLIMB = [['s0', 0.87, 0, 0], ['s1', 18, 4, 13], ['s2', 42.6, 25, 36], ['s3', 60, 47, 56], ['s4', 76, 64, 72], ['s5', 90, 79, 87]];
    const SCENES = {
        side: { scene: DAWN, sky: 'sky-side', plate: [0.80, 0.42] },
        plan: { scene: { ...DAWN, ...ABOVE, lamp: [0.5, -0.35, 1], shade: [0, 0] }, sky: 'sky-side', plate: [0.80, 0.42] },
        bridge: { scene: { ...DAWN, deep: '#0B2230', body: '#1D4654', high: '#8C8794', caps: 0.2, sun: [0.364, 0.045, 1.35, 240] }, sky: 'sky-bridge', plate: [0.80, 0.48] },
    };
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const geo = (a, b, t) => a * Math.pow(b / a, t);                // even growth of the picture
    const smooth = t => t * t * (3 - 2 * t);
    const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
    const blend = (a, b, t) => rgb(a).map((v, i) => mix(v, rgb(b)[i], t));
    const ease = (v, a, b) => smooth(clamp((v - a) / (b - a)));

    let root, stage, stills, rows, first, final, low, over;             // low: side view and bridge, over: straight down
    let tall = false;                               // upright screen: she is met head on, with pictures of her own
    let marks = null;                               // scroll positions: first figure, the other figures, the quote
    let at = 0;                                     // where the picture is
    let was = 0;                                    // last scroll position the header reacted to
    let clock = 0;
    let frame = 0;
    let last = 0;
    let pace = 16;
    let quality = 1;
    let visible = false;
    let live = false;                               // the seas belong to us and their pictures are there
    let on = true;
    let slow = false;
    const pictures = new Map();

    const upright = () => stage.clientWidth < 700;
    const size = () => (stage.clientWidth * Math.min(devicePixelRatio, 2) > 1500 ? 'l' : 's');
    const metaOf = id => window.FLEET_SHIPS?.voyage?.[id];

    function load(name) {
        if (!pictures.has(name)) {
            const image = new Image();
            image.src = DIR + name;
            pictures.set(name, image.decode().then(() => image));
            pictures.get(name).catch(() => pictures.delete(name));
        }
        return pictures.get(name);
    }

    /* ---------- the way of the camera ---------- */
    function measure() {
        const H = window.innerHeight;
        const y = (el, own, view) => el.getBoundingClientRect().top + window.scrollY + el.offsetHeight * own - H * view;
        const cards = root.querySelectorAll('.kpi__card');
        first = cards[0];
        final = cards[cards.length - 1];
        const say = root.querySelector('.about__visual');
        if (!cards.length || !say) return;
        const one = y(cards[0], 0.5, 0.5);
        const rest = y(cards[1], 0.5, 0.5);
        const row = Math.max(rest, y(cards[cards.length - 1], 0.5, 0.5));
        const panel = root.querySelector('.about__mv').getBoundingClientRect().top + window.scrollY;
        marks = { one, two: row, end: Math.max(y(say, 1, 1), row + 1), out: panel, bar: panel - document.getElementById('nav').offsetHeight };
        onScroll();
    }

    // The film is on the screen until the white panel has covered it.
    function onScroll() {
        if (document.body.classList.contains('is-nav-open')) { document.getElementById('nav').classList.remove('is-away'); return; }      // the page is held behind the menu
        const y = window.scrollY;
        // on the way down through the film the header steps aside, on the way up it is back at once
        const nav = document.getElementById('nav');
        if (Math.abs(y - was) > 6) { nav.classList.toggle('is-away', y > was && y > window.innerHeight * 0.12 && y < marks.bar); was = y; }
        const now = y < marks.out;
        if (now !== visible) { visible = now; if (visible) { at = clamp(y, 0, marks.end); if (y > window.innerHeight) plain(); board(); } }
        if (visible && !frame) wake();
    }

    // Everything that is on the screen at scroll position u: which pictures, from where, how strong.
    function shot(u, t) {
        const W = stage.clientWidth;
        const H = stage.clientHeight;
        const { one, two, end } = marks;
        const top = metaOf('top')?.rect ?? [-0.53, -0.108, 0.53, 0.108];
        const beam = 2 * 0.0784;                                                    // breadth, ship lengths
        const gap = end - two;
        // down towards the roof of the bridge, through dusk, and out of it to the view ahead: nothing is seen double
        const dive = ease(u, two + gap * 0.02, two + gap * 0.60);
        const aboard = ease(u, two + gap * 0.455, two + gap * 0.62);
        const ROOF = -0.4025;                                                       // middle of the white roof, ship lengths from midship
        const film = { W, H, aboard, veil: ease(dive, 0.45, 0.85) };         // dusk before the picture would be larger than it is sharp

        // along the deck: station under the camera, from the forecastle to the bridge
        const close = upright() ? 2.4 : 1.5;                                       // breadth on the screen when the camera is down
        const wide = upright() ? 0.60 : 0.30;
        if (upright()) {
            // the first screen goes up as a whole, ship and words together, down to open water; there she comes in from below
            const seen = ease(u, one * 0.30, one * 0.52);
            const m = metaOf('front');
            if (m && seen < 1) {
                const [a, b] = m.flip ? [-m.rect[2], -m.rect[0]] : [m.rect[0], m.rect[2]];
                const f = W * 0.86 / (b - a);
                film.low = { id: 'front', f, cx: W / 2 - f * (a + b) / 2, hy: H * 0.30 - u, at: { psi: m.psi + 1.6 * Math.sin(t * 0.13), hc: m.hc, dist: m.dist * 1.06 } };
            }
            const run = clamp((u - one * 0.30) / (two - one * 0.30));
            film.share = seen;
            film.over = { f: geo(wide, close, dive) * W / beam, cx: W / 2, cy: H / 2, turn: 90, shade: 1, at: mix(mix(0.74, -0.32, run), ROOF, dive) };
        } else {
            const rise = ease(u, one * 0.03, one * 0.60);
            // The camera climbs from the water to straight above her and draws back with a longer lens, so that at the
            // top the perspective is gone and the plan picture takes over without anything moving.
            const angle = mix(0.87, 90, rise);
            const range = 1.32 + 0.0078 * angle + (angle > 45 ? 3 * Math.pow((angle - 45) / 45, 2.2) : 0);
            const lean = angle * smooth(clamp((angle - 20) / 38));
            const [dist, hc] = [range * Math.cos(angle * RAD), range * Math.sin(angle * RAD)];
            const length = mix(Math.min(0.74 * W, 1.28 * H), 0.80 * W, rise);
            const f = length * range * Math.cos((angle - lean) * RAD);
            const y = mix(H * 0.69 + f * 0.0152, H * 0.52, rise);                  // midship at the waterline, on the screen
            const seen = ease(rise, 0.955, 1);
            const cx = mix(0.925 * W - length / 2, 0.5 * W, rise);
            if (seen < 1) {
                const n = Math.max(1, CLIMB.findIndex(([, , , full], i) => i && angle < full));
                const [now, next] = angle >= CLIMB[5][3] ? [CLIMB[5], CLIMB[5]] : [CLIMB[n - 1], CLIMB[n]];
                film.low = { id: now[0], other: next[0], blend: ease(angle, next[2], next[3]), f, cx, hy: y - f * Math.tan((angle - lean) * RAD), at: { psi: 90 + 3 * Math.sin(t * 0.12) * (1 - rise), hc, dist: Math.max(dist, 1e-5), lean }, above: smooth(clamp((angle - 20) / 60)) };
            }
            const turn = ease(u, one * 0.52, one * 0.93);
            // Along the deck the picture moves exactly with the page: each figure keeps its place beside the ship.
            const start = one * 0.90;
            const way = clamp((two - start) / (wide * W / beam), 0.46, 0.76);
            const fore = clamp(way - 0.32, 0.26, 0.44);
            const run = clamp((u - start) / (two - start));
            film.share = seen;
            film.over = {
                f: geo(geo(length, wide * W / beam, turn), close * W / beam, dive),
                cx: mix(mix(cx, 0.665 * W, turn), W / 2, dive), cy: mix(y, H / 2, turn), turn: 90 * turn, shade: ease(turn, 0.1, 1),
                at: mix(mix(mix(0, fore, turn), fore - way, run), ROOF, dive),
            };
        }
        if (aboard > 0) {
            const m = metaOf('bridge');
            const f = W * (upright() ? 3.45 : 1.12) / (m.rect[2] - m.rect[0]) * mix(1.10, 1, ease(u, two + gap * 0.45, end));
            film.low = { id: 'bridge', f, cx: W / 2, hy: H * (upright() ? 0.485 : 0.42), bridge: true };
            film.share = 1 - aboard;
        }
        film.rect = top;
        return film;
    }

    const ship = t => ({ time: t, way: t * SPEED, surge: 0, heave: 0.14 * Math.sin(t * 0.72), trim: 0.0012 * Math.sin(t * 0.58 + 1.2), roll: 0.003 * Math.sin(t * 0.46), show: 1, flash: 0, pan: 0, rise: 0, push: 0, drift: 0, shift: [0, 0], tilt: [0, 0], ink: 1 });

    function scene(l, name) {
        if (l.scene === name) return;
        l.scene = name;
        const { scene: values, sky, plate } = SCENES[name];
        l.plate = plate;
        l.sea.setScene(values, l.skies[sky], plate);
        if (name !== 'plan') { l.skies[sky].alt = ''; l.sky.replaceChildren(l.skies[sky]); }
    }

    function placeSky(l, v, k, drift, roll, pitch) {
        const image = l.sky.firstElementChild;
        const [w, h] = [2 * l.plate[0] * v.f * k, l.plate[1] * v.f * k];
        image.style.width = `${w}px`;
        image.style.height = `${h}px`;
        image.style.transform = `translate3d(${(v.cx - w / 2 - drift * v.f).toFixed(2)}px, ${(v.hy - h - pitch * v.f + 1).toFixed(2)}px, 0) rotate(${(-roll / RAD).toFixed(3)}deg)`;
    }

    function draw() {
        if (first && !first.isConnected) measure();                                 // other language, other cards
        if (!marks) return;
        const film = shot(at, clock);
        const { W, H, share } = film;
        const words = [1 - ease(at, 0, marks.one * 0.34), ease(at, marks.one * 0.72, marks.one * 0.95) * (1 - ease(at, marks.two + (marks.end - marks.two) * 0.12, marks.two + (marks.end - marks.two) * 0.34)), ease(at, marks.two + (marks.end - marks.two) * 0.62, marks.end * 0.985)];
        words.forEach((value, i) => stage.style.setProperty(`--shade-${i + 1}`, value.toFixed(3)));
        // the rows below the first screen leave before they reach the ship; the first figure waits until she has turned out of its way
        for (const el of rows) { const top = el.getBoundingClientRect().top / H; el.style.opacity = on ? ease(top, 0.70, 0.82).toFixed(3) : ''; }
        if (first) first.style.opacity = on && !upright() ? ease(at, marks.one * 0.80, marks.one * 0.95).toFixed(3) : '';
        if (final) final.style.opacity = on && !upright() ? (1 - ease(at, marks.two + (marks.end - marks.two) * 0.04, marks.two + (marks.end - marks.two) * 0.20)).toFixed(3) : '';      // gone before she fills the picture
        if (!live) {                                                                // finished pictures
            const now = film.aboard > 0.5 ? 2 : share > 0.5 ? 1 : 0;
            stills.forEach((image, i) => image.classList.toggle('is-on', i === now));      // one goes, then the next one comes: never two ships at once
            return;
        }
        const s = low.sea.canvas.width / Math.max(W, 1);
        over.el.style.opacity = share.toFixed(4);
        over.el.style.visibility = share > 0 ? '' : 'hidden';
        over.el.style.setProperty('--veil', film.veil.toFixed(3));
        if (film.low && share < 1) {
            const v = film.low;
            scene(low, v.bridge ? 'bridge' : 'side');
            low.sea.use(v.id, v.other);
            if (v.above !== undefined) low.sea.tone({ deep: blend(DAWN.deep, ABOVE.deep, v.above), body: blend(DAWN.body, ABOVE.body, v.above), high: blend(DAWN.high, ABOVE.high, v.above), lamp: [0.5, -0.35, v.above] });
            const reach = Math.max(v.cx, W - v.cx) / v.f + 0.07;
            const k = Math.max(1, reach / low.plate[0], v.hy / v.f / low.plate[1] * (v.bridge ? 1.05 : 1));
            const drift = v.at ? Math.tan((v.at.psi - (metaOf(v.id).psi)) * RAD) * (metaOf(v.id).flip ? -1 : 1) : 0;
            const tilt = v.bridge ? [0.011 * Math.sin(clock * 0.46), 0.004 * Math.sin(clock * 0.58 + 1.2)] : [0, 0];
            const horizon = v.hy - v.f * Math.tan((v.at?.lean || 0) * RAD);
            if (horizon > -40 && !(v.at?.lean > 80)) placeSky(low, { ...v, hy: horizon }, k, drift, tilt[0], tilt[1]);
            low.sea.draw({ cx: v.cx * s, hy: v.hy * s, f: v.f * s, k }, { ...ship(clock), at: v.at, blend: v.blend, drift, tilt });
        }
        if (share > 0) {
            const v = film.over;
            scene(over, 'plan');
            over.sea.tone({ shade: [-10 * v.shade, 14 * v.shade] });
            over.sea.use(over.sea.has('aft') && v.at + H / 2 / v.f < AFT - 0.004 && v.turn > 89 ? 'aft' : 'top');
            over.sea.draw({ cx: v.cx * s, hy: v.cy * s, f: v.f * s, k: 1, heading: v.turn }, { ...ship(clock), shift: [v.at, 0] });
        }
    }

    /* ---------- running ---------- */
    function resize() {
        if (!stage?.clientWidth) return;
        if (upright() !== tall) turned();
        measure();
        if (live) {
            const scale = clamp(Math.min(devicePixelRatio, 1.5) * quality, 0.35, 2300 / stage.clientWidth);
            const [w, h] = [Math.round(stage.clientWidth * scale), Math.round(stage.clientHeight * scale)];
            for (const { sea: { canvas } } of [low, over]) if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        }
        if (!on) at = stop();
        draw();
    }

    // A phone was turned: the other way of the camera has its own pictures, and the rows below the first screen behave differently.
    function turned() {
        tall = upright();
        for (const el of rows) el.style.opacity = '';
        rows = tall ? [] : [root.querySelector('.hero__dock'), root.querySelector('.ticker')];
        if (live) { api.leave(true); board(); }
    }

    const stop = () => {                                                            // nearest mark, for the page without motion
        const y = window.scrollY;
        return [0, marks.one, marks.two, marks.end].reduce((best, m) => (Math.abs(m - y) < Math.abs(best - y) ? m : best), 0);
    };

    function tick(now) {
        frame = 0;
        if (!visible || document.hidden || !marks) return;
        const gap = now - last;
        if (on) frame = requestAnimationFrame(tick);
        if (on && gap < 12) return;                                                 // 120 Hz and faster screens: every other frame is enough
        last = now;
        const dt = Math.min(gap / 1000, 0.1);
        if (on) { clock += dt; at += (clamp(window.scrollY, 0, marks.end) - at) * (1 - Math.exp(-dt / 0.17)); } else at = stop();
        draw();
        if (live && gap < 400) {
            pace = pace * 0.95 + gap * 0.05;
            if (pace > 36 && quality > 0.4) { quality *= 0.8; pace = 18; resize(); }
            else if (pace > 110) { slow = true; plain(); api.leave(); }                      // drawn in software: finished pictures instead
        }
    }
    function wake() { if (visible && !frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }

    /* ---------- the seas, shared with the fleet stage ---------- */
    async function board() {
        if (live || low.waiting || slow) return;
        low.waiting = true;
        const n = size();
        const form = tall;
        const first = form ? ['front'] : CLIMB.map(([id]) => id);
        const get = async id => [id, metaOf(id), await load(`${id}-${n}.webp`), metaOf(id)?.grid ? await load(`${id}-gap.png`) : null];
        const skies = Promise.all(['sky-side', 'sky-bridge'].map(name => load(`${name}-${n}.webp`)));
        try {
            const start = await Promise.all(first.map(get));
            const [side, ahead] = await skies;
            const late = await Promise.all(['top', 'bridge'].map(get));
            if (!visible || form !== tall) return;
            const [a, b] = window.SeaPool.claim(api) || [];
            if (!a || !b) { slow = true; plain(); draw(); return; }
            for (const [l, sea] of [[low, a], [over, b]]) {
                Object.assign(l, { sea, scene: '', skies: { 'sky-side': side, 'sky-bridge': ahead } });
                sea.canvas.className = 'voyage__sea';
                l.el.append(sea.canvas);
            }
            for (const [id, ...rest] of [...start, late[1]]) if (!low.sea.has(id)) low.sea.keep(id, ...rest);
            if (!over.sea.has('top')) over.sea.keep('top', ...late[0].slice(1));
            live = true;
            resize();
            stage.classList.add('is-live');
            wake();
            if (!over.sea.has('aft')) get('aft').then(([id, ...rest]) => { over.sea?.keep(id, ...rest); }).catch(() => {});
        } catch (error) { console.warn('voyage', error); plain(); } finally {
            low.waiting = false;
            if (form !== tall && visible) board();                                  // turned in the meantime
        }
    }

    // no WebGL2, or drawn in software: the finished pictures take over
    function plain() { for (const image of stills) if (image.dataset.src) { image.src = image.dataset.src; delete image.dataset.src; } }

    const api = {
        // another section takes the seas, or the browser took them away; bare: the finished pictures are needed now
        leave(bare) {
            live = false;
            for (const l of [low, over]) { if (l.sea?.lost()) l.sea.canvas.remove(); l.sea = null; }
            stage.classList.remove('is-live');
            if (bare) { plain(); draw(); }
        },
        again() { if (visible) board(); },
        start() {
            root = document.getElementById('voyage');
            if (!root) return;
            stage = root.querySelector('.voyage__stage');
            stills = [...stage.querySelectorAll('.voyage__still')];
            [low, over] = [...stage.querySelectorAll('.voyage__layer')].map(el => ({ el, sky: el.querySelector('.voyage__sky'), sea: null, scene: '' }));
            rows = [];
            tall = !upright();
            turned();
            on = window.CompanyMotion?.isOn() ?? true;
            measure();
            new ResizeObserver(resize).observe(root);
            window.addEventListener('scroll', onScroll, { passive: true });
            document.addEventListener('visibilitychange', wake);
            document.addEventListener('companymotion', () => { on = window.CompanyMotion.isOn(); wake(); });
        },
    };
    return api;
})();

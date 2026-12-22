/**
 * Fleet stage: the selected vessel under way, every vessel in its own weather and light, seen from several angles.
 *
 *   js/fleet-scenes.js  sky, water, weather and camera angles per vessel
 *   js/fleet-ships.js   picture bounds and waterline per vessel and angle
 *   js/fleet-sea.js     draws water and ship (WebGL2)
 *   images/fleet/vessels/<slug>-<angle>-{2200,1200}.webp  cut-out ship; <slug>-<angle>-gap.png  distance of its parts, so that
 *                                                         the camera can go round her; <slug>-still.webp  finished picture without WebGL2
 *   images/fleet/skies/<slug>-<angle>.webp                sky above the horizon
 *
 * Two complete layers (sky, name, sea with ship) lie on top of each other. The hidden one is given the next shot and then
 * faded in slowly while both keep moving: a film dissolve, no wipe, no zoom, no frozen picture.
 * One clock drives everything. It runs whatever the OS motion setting is (the ship under way is the content here, as with
 * the ticker) and always has its own stop button; the site-wide motion button stops it as well.
 */
window.FleetStage = (() => {
    'use strict';
    const SHIPS = 'images/fleet/vessels/';
    const SKIES = 'images/fleet/skies/';
    const HOLD = [9, 8, 8];                         // seconds per angle, counted from the start of the dissolve into it
    const TURN = { angle: 3.4, vessel: 4.2 };       // seconds: dissolve to the next angle, to the next vessel
    const PICKED = { angle: 2.2, vessel: 2.8 };     // the same when the visitor asked for it
    const HURRY = 1.9;                              // how much faster a dissolve gets, softly, while the next choice is waiting
    const TICK = 9.5;                               // ms: screens up to 100 Hz draw every frame, faster ones every other
    const SPEED = 7.7;              // m/s, 15 knots
    const PLATE = [0.70, 0.42];     // sky picture: half width and height (tangents)
    const RAD = Math.PI / 180;
    // How each kind of shot is framed and how the camera moves in it; js/fleet-scenes.js may change any of it.
    // size = ship width in screen widths, at = its centre, horizon in screen heights; cross = way the ship makes through the
    // picture (ship lengths), pan (degrees round the ship), rise and push (ship lengths, share of the distance) during the shot
    // tour = the longer way round the ship when the distances of the parts are known (gap picture)
    const SHOTS = {
        beam: { size: 0.80, at: 0.5, horizon: 0.60, cross: 0.16, pan: 0, push: 0, tour: { cross: 0.05, pan: 10, push: 0.10, rise: 0.01 }, narrow: { size: 1.7, horizon: 0.62, cross: 0.62 } },
        front: { size: 0.56, at: 0.5, horizon: 0.655, pan: 0.6, push: 0.08, tour: { pan: 5, push: 0.16, rise: 0.010 }, narrow: { size: 0.86, at: 0.5, horizon: 0.64 } },
        astern: { size: 0.52, at: 0.5, horizon: 0.52, pan: 0.8, push: -0.07, tour: { pan: -8, push: -0.16, rise: 0.02 }, narrow: { size: 0.86, at: 0.5, horizon: 0.55 } },
        bow: { size: 0.78, at: 0.53, horizon: 0.56, pan: 1.8, push: 0.022, tour: { pan: 9, push: 0.08, rise: 0.014 } },
        stern: { size: 0.78, at: 0.53, horizon: 0.56, pan: 1.8, push: 0.022, tour: { pan: 9, push: 0.08, rise: 0.014 } },
        close: { size: 0.72, at: 0.5, horizon: 0.62, pan: 2, push: 0.05, tour: { pan: 7, push: 0.14 }, narrow: { size: 1.25, horizon: 0.64 } },
        above: { size: 0.70, at: 0.53, horizon: 0.27, pan: 2, push: 0.02, tour: { pan: 8, push: 0.08, rise: 0.03 }, narrow: { size: 0.98, at: 0.5, horizon: 0.36 } },
        top: { size: 0.84, at: 0.5, centre: 0.53, cross: 0.05, push: -0.05, narrow: { size: 0.68, centre: 0.59 } },
        bridge: { size: 1.12, at: 0.5, horizon: 0.40, push: 0, narrow: { size: 2.5, at: 0.5, horizon: 0.46 } },
    };
    const slugOf = vessel => vessel.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const isBulk = vessel => /BULK/i.test(vessel.type);
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = t => t * t * (3 - 2 * t);

    let root = null;
    let vessels = [];
    let words = {};
    let layers = [];            // [the one in front, the one behind it]
    let playing = true;         // the stop button
    let auto = true;            // goes on to the next vessel until the visitor picks one
    let wanted = 0;             // vessel asked for last; her pictures follow as soon as they are there
    let fixed = false;          // the visitor picked an angle: stay with it
    let visible = false;
    let seen = false;
    let held = false;           // pointer or keyboard focus on the choices: do not take the vessel away
    let ready = false;          // the first picture is there
    let near = false;           // the stage is on the screen or close to it
    let failed = 0;             // attempts to get the first picture
    let frame = 0;
    let last = null;            // null: the first frame after a pause takes no time
    let request = 0;
    let clock = 0;              // seconds, sea and ship motion
    let due = Infinity;         // time in the current shot at which the next one begins
    let turn = null;            // running dissolve: { kind, t, length, rate, hurry, names, marked, end }
    let coming = false;         // the seas are on their way to the stage
    const pictures = new Map();

    const $ = selector => root.querySelector(selector);
    const front = () => layers[0];
    const running = () => playing && visible && !document.hidden;
    const sceneOf = i => window.FLEET_SCENES[slugOf(vessels[i])];
    const metaOf = (i, s) => window.FLEET_SHIPS[slugOf(vessels[i])]?.[sceneOf(i).shots[s].id];
    const shotOf = (i, s) => {
        const own = sceneOf(i).shots[s];
        const { tour, ...kind } = SHOTS[own.id];
        const free = Boolean(metaOf(i, s)?.grid);
        return { ...kind, ...(free && tour), ...own, ...(free && own.tour), narrow: { ...kind.narrow, ...(free && tour?.cross != null && { cross: 0.3 }), ...own.narrow } };
    };
    const holdOf = s => HOLD[Math.min(s, HOLD.length - 1)];
    const total = i => sceneOf(i).shots.reduce((sum, _, s) => sum + holdOf(s), 0);
    const kindOf = l => sceneOf(l.index).shots[l.shot].id;
    // 0 at the start of a shot, 1 at its end, almost linear; a shot that is kept for longer swings gently back and forth
    const course = t => 0.5 + 0.9 * Math.sin((t - 0.5) / 0.9);

    function makeLayer(el) {
        const part = name => el.querySelector(`.fleet-stage__${name}`);
        return { el, sky: part('sky'), name: part('name'), letters: document.createElement('canvas'), sea: null, index: 0, shot: 0, time: 0, age: 0, ink: 1 };
    }

    function load(url) {
        if (!pictures.has(url)) {
            const image = new Image();
            image.src = url;
            pictures.set(url, image.decode().then(() => image));
            pictures.get(url).catch(() => pictures.delete(url));
        }
        return pictures.get(url);
    }
    function fetchShot(i, s) {
        const slug = slugOf(vessels[i]);
        const { all, shots } = sceneOf(i);
        const { id } = shots[s];
        const size = root.clientWidth * Math.min(devicePixelRatio, 2) > 1300 ? 2200 : 1200;
        const above = id === 'top' && all.find(other => other.id !== 'top').id;    // no horizon in view: the sky of another angle for the reflections
        const gap = metaOf(i, s)?.grid ? load(`${SHIPS}${slug}-${id}-gap.png`).catch(() => null) : null;
        return Promise.all([window.FleetSea.picture(`${SHIPS}${slug}-${id}-${size}.webp`), load(`${SKIES}${slug}-${above || id}.webp`), gap]);
    }

    /* ---------- framing: where horizon and ship stand for this angle and screen ---------- */
    function view(l) {
        const W = l.el.clientWidth;
        const H = l.el.clientHeight;
        const wide = clamp((W - 480) / 620, 0, 1);
        const s = shotOf(l.index, l.shot);
        const m = metaOf(l.index, l.shot);
        const pick = key => mix(s.narrow[key] ?? s[key], s[key], wide);
        if (m?.view === 'top') {                                        // plan view: f = px per ship length; upright on narrow screens
            const upright = W < 700;
            const [a, b] = [m.rect[0], m.rect[2]];
            const f = (upright ? H * s.narrow.size : Math.min(W * s.size, H * 1.45)) / (b - a);
            const size = Math.min(W * (upright ? 0.17 : 0.19), H * 0.30);
            return { W, H, f, k: 1, hy: H * (upright ? s.narrow.centre : s.centre), cx: W * s.at - (upright ? 0 : f * (a + b) / 2), heading: upright ? 90 : 0, top: true, letters: size };
        }
        const hy = H * pick('horizon');
        if (!m) return { W, H, hy, cx: W / 2, f: W, k: 1 };
        const [a, b] = m.flip ? [-m.rect[2], -m.rect[0]] : [m.rect[0], m.rect[2]];      // ends of the ship on the screen
        const size = mix(s.narrow.size ?? 1.55, s.size, wide);                           // ship width in screen widths
        const f = m.view === 'deck' ? W * size / (b - a)
            : Math.min(W * size / (b - a), m.rect[1] < 0 ? mix(hy - 130, hy * 0.88, wide) / -m.rect[1] / (1 + Math.abs(s.push ?? 0) * 0.55) : Infinity, (H * 0.86 - hy) / Math.max(m.rect[3], 0.02));
        const nearRight = (m.psi < 90) !== Boolean(m.flip);                              // the nearer end points to the right
        const centred = W * s.at - f * (a + b) / 2;
        const edge = nearRight ? W * 0.965 - f * b : W * 0.035 - f * a;
        const cx = mix(s.narrow.at ? W * s.narrow.at - f * (a + b) / 2 : edge, centred, wide);
        const k = Math.max(1, (Math.max(cx, W - cx) / f + 0.04 + Math.tan(Math.abs(s.pan ?? 0) * 0.5 * RAD)) / PLATE[0], hy / f / PLATE[1] * (m.view === 'deck' ? 1.12 : 1.01));    // the sky must fill the screen
        return { W, H, hy, cx, f, k };
    }

    function resize() {
        if (!root?.firstElementChild || !front()?.el.clientWidth) return;
        for (const l of layers) { fit(l, true); fitName(l); }
        layers.forEach(paint);
    }
    const fit = (l, always) => { if (l.sea) window.SeaPool.fit(l.sea.canvas, l.el.clientWidth, l.el.clientHeight, always); };

    function fitName(l) {
        const { name } = l;
        const kind = kindOf(l);
        name.hidden = kind === 'top' && Boolean(l.sea);             // straight down: the letters float on the water, see lettering()
        if (name.hidden) return;                                    // a hidden name has no width to measure
        name.style.fontSize = '100px';
        const natural = name.firstElementChild.offsetWidth || 1;
        const W = l.el.clientWidth;
        const wide = W > 700;
        let size = Math.min(W * (wide ? 0.87 : 0.9) / natural * 100, W * 0.19, wide ? root.clientHeight * 0.31 : W);
        const high = kind === 'above' || kind === 'bridge';         // high camera: the letters stand on the horizon
        name.classList.toggle('is-on-horizon', high);
        if (high) size = Math.min(size, (view(l).hy - (wide ? 130 : 118)) / 0.73);
        name.style.fontSize = `${size}px`;
    }

    // In the view from above the name floats on the water, so it is drawn by the sea, not by the page.
    function lettering({ letters }, v) {
        const width = letters.width / letters.height * v.letters * 1.2;
        const fit = Math.min(1, v.W * 0.90 / width);
        const [w, h] = [width * fit, v.letters * 1.2 * fit];
        const x = (v.W - w) / 2;
        return v.heading ? [x, Math.max(v.H * 0.13, 102), w, h] : [x, v.hy - v.f * 0.105 - h * 0.80, w, h];
    }
    function drawLetters(l) {
        const { letters } = l;
        const c = letters.getContext('2d');
        const style = getComputedStyle(l.name);
        const name = vessels[l.index].name;
        const size = 256;
        const font = `800 ${size}px ${style.fontFamily}`;
        c.font = font;
        if ('letterSpacing' in c) c.letterSpacing = `${-0.045 * size}px`;
        letters.width = Math.ceil(c.measureText(name).width + size * 0.12);
        letters.height = Math.round(size * 1.2);
        c.font = font;
        if ('letterSpacing' in c) c.letterSpacing = `${-0.045 * size}px`;
        c.fillStyle = '#fff';
        c.textBaseline = 'alphabetic';
        c.fillText(name, size * 0.06, size * 0.95);
        l.sea.setName(letters);
    }

    /* ---------- one frame ---------- */
    function flash(t) {                                     // lightning: a double stroke every seven seconds or so
        const n = Math.floor(t / 7.3);
        const u = t - n * 7.3 - 2.2 - 2.6 * (Math.sin(n * 91.7) * 0.5 + 0.5);
        const stroke = (at, length, power) => (u > at ? power * Math.exp((at - u) / length) : 0);
        return stroke(0, 0.05, 1) + stroke(0.13, 0.16, 0.75);
    }

    function motion(l) {
        const t = clock;
        const scene = sceneOf(l.index);
        const s = shotOf(l.index, l.shot);
        const narrow = root.clientWidth < 700;
        const p = course(l.time / holdOf(l.shot)) - 0.5;
        const m = metaOf(l.index, l.shot);
        const way = scene.sway ?? 1;
        const pan = p * (s.pan ?? 0);                       // degrees round the ship, slow
        const cross = (narrow ? s.narrow.cross : null) ?? s.cross ?? 0;
        const roll = Math.min(way, 2) * 0.007 * Math.sin(t * 0.46 + 0.4);
        const trim = way * (0.0021 * Math.sin(t * 0.58 + 1.2) + 0.0009 * Math.sin(t * 0.97));
        return {
            time: t,
            way: t * SPEED * (scene.speed ?? 1) - cross * p * (m?.L ?? 0),      // what the ship makes through the picture the sea does not make
            surge: (cross || 0.004) * p,
            heave: way * (0.26 * Math.sin(t * 0.72) + 0.12 * Math.sin(t * 1.13 + 1)),
            trim,
            roll,
            tilt: [roll * 1.6, trim * 3.2 * Math.min(way, 1.6)],
            show: (scene.arrive && l.shot === 0 ? smooth(clamp(l.age / 5, 0, 1)) : 1) * (l.here ?? 1),
            flash: scene.lightning ? scene.lightning * flash(t) : 0,
            pan,
            rise: (s.rise ?? 0) * p,
            push: -(s.push ?? 0) * p,
            drift: Math.tan(pan * RAD) * (m?.flip ? -1 : 1),
            ink: l.ink,
        };
    }

    function placeSky(l, v, state) {
        const image = l.sky.firstElementChild;
        if (!image) return;
        const deck = metaOf(l.index, l.shot)?.view === 'deck';
        const [w, h] = [2 * PLATE[0] * v.f * v.k, PLATE[1] * v.f * v.k];
        image.style.width = `${w}px`;
        image.style.height = `${h}px`;
        const [roll, pitch] = deck ? state.tilt : [0, 0];
        image.style.transformOrigin = '50% 100%';
        image.style.transform = `translate3d(${(v.cx - w / 2 - state.drift * v.f).toFixed(2)}px, ${(v.hy - h - pitch * v.f + (deck ? 1 : 0)).toFixed(2)}px, 0) rotate(${(-roll / RAD).toFixed(3)}deg)`;
    }

    function paint(l) {
        if (!l.sea || !l.ready) return;
        const v = view(l);
        const s = l.sea.canvas.width / Math.max(v.W, 1);
        const state = motion(l);
        l.el.style.setProperty('--horizon', `${Math.round(v.top ? 0 : v.hy)}px`);
        l.el.style.setProperty('--flash', state.flash.toFixed(3));
        if (v.top) v.f *= 1 - state.push;                           // straight down the camera climbs instead of driving
        else placeSky(l, v, state);
        const box = v.top && lettering(l, v).map(value => value * s);
        l.sea.draw({ cx: v.cx * s, hy: v.hy * s, f: v.f * s, k: v.k, heading: v.heading, name: box }, state);
        l.name.style.opacity = l.ink.toFixed(3);
        l.name.style.transform = `translate3d(${(-1.6 * (course(l.age / total(l.index)) - 0.5)).toFixed(3)}vw, 0, 0)`;
    }

    function progress() {
        const l = front();
        const line = $('.fleet-stage__pick[aria-selected="true"] i');
        if (line) line.style.transform = `scaleX(${wanted !== l.index ? 0 : auto ? clamp(l.age / total(l.index), 0, 1).toFixed(4) : 1})`;
        const angle = $('.fleet-stage__angle[aria-pressed="true"] i');
        if (angle) angle.style.transform = `scaleX(${fixed ? 1 : clamp(l.time / holdOf(l.shot), 0, 1).toFixed(4)})`;
    }

    function tick(now) {
        frame = 0;
        if (!running()) return;
        frame = requestAnimationFrame(tick);
        const gap = last === null ? 0 : now - last;
        if (last !== null && gap < TICK) return;
        last = now;
        const dt = Math.min(gap / 1000, 0.1);
        clock += dt;
        if (ready && (front().sea || root.classList.contains('is-plain'))) {
            for (const l of turn ? layers : [front()]) { l.time += dt; l.age += dt; }
            if (turn) dissolve(dt);
            else if (!fixed && front().time >= due && wanted === front().index) {      // not while the pictures of a chosen vessel are on their way
                due = Infinity;
                const { index, shot } = front();
                if (shot < sceneOf(index).shots.length - 1) go(index, shot + 1);
                else if (auto && !held) go(index + 1, 0);
                else go(index, 0);
            }
        }
        for (const l of turn ? layers.filter((_, i) => (i ? turn.over < 1 : turn.over > 0)) : [front()]) if (!l.sea?.busy()) paint(l);      // in a dissolve only what can be seen
        progress();
    }

    function sync() {
        if (!root?.firstElementChild) return;
        root.classList.toggle('is-playing', playing);
        const button = $('.fleet-stage__play');
        button.setAttribute('aria-label', words[playing ? 'stage.pause' : 'stage.play']);
        button.title = button.getAttribute('aria-label');
        if (!playing && front().sea && (turn || front().age < 6)) {   // stopped half way: the finished picture, never a sea without ship and name
            if (turn) settle();
            front().age = 6;
            paint(front());
            progress();
        }
        if (!running()) { cancelAnimationFrame(frame); frame = 0; }
        else if (!frame) { last = null; frame = requestAnimationFrame(tick); }
    }

    /* ---------- the dissolve: sea and sky pass over slowly; the ship goes into the haze while the next one begins to come out of it.
       Where the two meet both are haze: there are never two ships in the picture, and the sea is not left empty ---------- */
    const UNSEEN = 0.12;                                            // share of the dissolve before anything of the next picture shows
    function dissolve(dt) {
        turn.rate += ((turn.hurry ? HURRY : 1) - turn.rate) * (1 - Math.exp(-dt / 0.3));
        turn.t += dt * turn.rate;
        const p = clamp(turn.t / turn.length);
        const [next, old] = layers;
        turn.over = smooth(clamp((p - UNSEEN) / 0.66));
        next.el.style.opacity = turn.over.toFixed(4);
        old.here = 1 - smooth(clamp((p - 0.06) / (turn.down ? 0.36 : 0.54)));      // before the water seen from above lies over her
        next.here = smooth(clamp((p - (turn.down ? 0.18 : 0.30)) / 0.60));
        if (turn.names) {                                           // two different words never lie on top of each other
            old.ink = 1 - smooth(clamp(p / 0.44));
            next.ink = smooth(clamp((p - 0.40) / 0.52));
        }
        if (turn.kind === 'vessel') {
            if (p > 0.40 && !turn.marked) { turn.marked = true; facts(); }
            const shown = turn.marked ? smooth(clamp((p - 0.42) / 0.5)) : 1 - smooth(clamp(p / 0.36));
            $('.fleet-stage__facts').style.opacity = $('.fleet-stage__angles').style.opacity = shown.toFixed(3);
        }
        if (p >= 1) settle();
    }

    // End of a dissolve, or a plain cut when nothing moves: only the front layer is left.
    function settle() {
        const done = turn;
        turn = null;
        layers.forEach((l, i) => {
            l.ink = 1;
            l.here = 1;
            l.el.style.opacity = '';
            l.el.style.zIndex = i ? '0' : '1';
            l.el.classList.toggle('is-on', !i);
        });
        if (!done?.marked) facts();
        $('.fleet-stage__facts').style.opacity = $('.fleet-stage__angles').style.opacity = '';
        done?.end();
    }

    /* ---------- choosing vessel and angle ---------- */
    // what answers a click at once
    function markPick() {
        root.querySelectorAll('.fleet-stage__pick').forEach((pick, i) => {
            const on = i === wanted;
            pick.setAttribute('aria-selected', String(on));
            pick.tabIndex = on ? 0 : -1;
            pick.querySelector('i').style.transform = '';
        });
    }
    // the rest as soon as she is on the screen
    function mark() {
        const { index } = front();
        markPick();
        $('.fleet-stage__panel').setAttribute('aria-labelledby', `fleetPick${index}`);
        $('.fleet-stage__film').setAttribute('aria-label', `${vessels[index].name} — ${words[isBulk(vessels[index]) ? 'stage.bulk' : 'stage.car']}`);
        markAngle();
    }
    // particulars and angles of the vessel in front; in the first part of a dissolve still those of the one that is leaving
    function facts() {
        const { index } = turn && !turn.marked ? layers[1] : front();
        const vessel = vessels[index];
        if (root.dataset.vessel === `${index}`) return;
        root.dataset.vessel = index;
        $('.fleet-stage__facts').innerHTML = [
            [words['v.type'], `${vessel.type}<small>${words[isBulk(vessel) ? 'stage.bulk' : 'stage.car']}</small>`],
            [words['v.flag'], vessel.flag],
            [words['v.dwt'], Number(vessel.dwt).toLocaleString('en-US')],
            [words['v.built'], vessel.built],
            [words['v.class'], vessel.class],
        ].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
        $('.fleet-stage__angles').innerHTML = sceneOf(index).shots.map((s, i) => `<button class="fleet-stage__angle" type="button" data-angle="${i}" aria-pressed="false"><i aria-hidden="true"></i>${words[`stage.${s.id}`]}</button>`).join('');
        markAngle();
    }
    function markAngle() {
        if (root.dataset.vessel !== `${front().index}`) return;     // still the buttons of the vessel that is leaving
        root.querySelectorAll('.fleet-stage__angle').forEach((button, i) => {
            button.setAttribute('aria-pressed', String(i === front().shot));
            button.querySelector('i').style.transform = '';
        });
    }

    // The two seas of the page (js/fleet-sea.js) are lent to the section that is on the screen.
    const guest = {
        leave(lost) {
            request += 1;                                           // what was asked for last is looked up again when the seas come back
            if (turn) settle();
            if (!lost) stand(front());
            for (const l of layers) { if (l.sea?.lost()) l.sea.canvas.remove(); l.sea = null; l.ready = false; }
            if (lost) plain();
        },
        again() { arrive(); },
        visible: () => Boolean(front()?.sea) && onScreen(),
    };
    const onScreen = () => { const box = root.getBoundingClientRect(); return box.top < innerHeight && box.bottom > 0; };
    // The seas go to another section: what the stage showed last stays on it as a standing picture.
    function stand(l) {
        if (!l.sea || !l.ready || !l.sea.canvas.width) return;
        paint(l);
        const { canvas } = l.sea;
        const copy = document.createElement('canvas');
        [copy.width, copy.height] = [canvas.width, canvas.height];
        copy.getContext('2d').drawImage(canvas, 0, 0);
        copy.className = 'fleet-stage__sea fleet-stage__copy';
        l.el.append(copy);
    }
    // First the pictures, then the seas, then at once the first frame: the stage is never empty in between.
    async function arrive() {
        if (coming || !near || front().sea) return;
        coming = true;
        const shotNow = () => (wanted === front().index ? front().shot : 0);
        const [first] = await Promise.all([fetchShot(wanted, shotNow()).catch(() => null), window.SeaPool?.ready()]);
        if (first) await window.SeaPool?.bring(0, first[0], first[1]);
        while (near && !onScreen() && !window.SeaPool.free(guest)) await new Promise(next => setTimeout(next, 120));      // the film above is still looked at
        coming = false;
        if (!near || front().sea) return;
        board();
        go(wanted, shotNow(), { settled: true });
    }
    // the finished picture of a vessel instead of sea and ship
    function plain(index = front().index) {
        still(index);
        root.classList.add('is-afloat');
        $('.fleet-stage__still').hidden = false;
        layers.forEach(l => { l.el.hidden = true; });
    }
    function board() {
        if (layers[0].sea) return true;
        const seas = window.SeaPool?.claim(guest);
        layers.forEach((l, i) => {
            l.sea = seas?.[i] ?? null;
            l.ready = false;
            if (!l.sea) return;
            l.sea.canvas.className = 'fleet-stage__sea';
            l.el.append(l.sea.canvas);
        });
        $('.fleet-stage__still').hidden = Boolean(seas);
        root.classList.toggle('is-plain', !seas);                  // one finished picture per vessel: nothing to play, no angles
        layers.forEach(l => { l.el.hidden = !seas; });
        for (const l of layers) { fit(l); fitName(l); }
        return Boolean(seas);
    }

    // Puts a shot into a layer that nobody sees yet.
    function fill(l, index, shot, [ship, sky, gap] = []) {
        const vessel = vessels[index];
        Object.assign(l, { index, shot, time: 0, ink: 1, here: 1, ready: Boolean(l.sea) });
        l.name.firstElementChild.textContent = vessel.name;
        l.el.style.setProperty('--sky-low', sceneOf(index).low ?? '#E6EDEC');
        if (l.sea) {
            const scene = sceneOf(index);
            const top = metaOf(index, shot).view === 'top';
            fit(l);                                                 // on slow machines the drawing gets smaller, not the motion slower; here nobody sees the change
            sky.alt = '';
            l.sky.replaceChildren(...(top ? [] : [sky]));           // straight down there is no sky in the picture
            l.sea.setScene({ ...scene, ...scene.shots[shot].scene }, sky, PLATE);
            l.sea.setShip(metaOf(index, shot), ship, gap);
            if (top) drawLetters(l);
        }
        fitName(l);
    }

    async function go(index, shot, { byVisitor = false, settled = false } = {}) {
        index = (index + vessels.length) % vessels.length;
        const mine = ++request;
        if (wanted !== index) { wanted = index; markPick(); }
        const live = Boolean(front().sea);
        if (front().ready && index === front().index && shot === front().shot) {                // she is on the screen already, or just coming up
            if (due === Infinity) due = front().time + 2;
            if (turn) turn.hurry = false;
            markAngle();
            return;
        }
        const loaded = live ? await fetchShot(index, shot).catch(() => null) : [];
        if (live && loaded) await layers[settled || !ready || turn ? 0 : 1].sea?.bring(loaded[0], loaded[1]);
        if (mine !== request) return;
        if (!loaded && ready) { due = front().time + 4; wanted = front().index; markPick(); return; }     // keep the picture, try again later
        if (!loaded) {                                                                       // nothing on the screen yet: the finished picture until it works
            plain(index);
            setTimeout(() => { if (mine === request) go(index, shot, { settled: true }); }, Math.min(30, 4 * 2 ** failed++) * 1000);
            return;
        }
        if (live && layers[0].el.hidden) {
            failed = 0;
            $('.fleet-stage__still').hidden = true;
            layers.forEach(l => { l.el.hidden = false; });
        }
        if (turn && !running()) settle();
        if (turn && turn.t > turn.length * UNSEEN) {                                         // a dissolve that is on its way ends first; of several choices the last one follows
            turn.hurry = true;
            await turn.done;
            if (mine !== request) return;
        }
        const [old, next] = turn ? [layers[1], layers[0]] : layers;                          // nothing of the next picture shows yet: it is changed for this one
        const same = ready && index === old.index;
        const animate = live && old.ready && ready && running() && !settled;
        if (animate) {
            fill(next, index, shot, loaded);
            next.age = same ? old.age : 0;
            if (!turn) layers.reverse();
            const kind = same ? 'angle' : 'vessel';
            const level = l => !['top', 'above', 'bridge'].includes(kindOf(l));
            const steep = l => ['top', 'above'].includes(kindOf(l));
            const before = turn;
            turn = { kind, t: before?.t ?? 0, length: (byVisitor ? PICKED : TURN)[kind], rate: 1, hurry: false, names: !same || !level(old) || !level(next), marked: same, down: steep(next) && !steep(old) };
            turn.done = new Promise(end => { turn.end = end; });
            before?.end();
            next.el.style.opacity = '0';
            next.el.style.zIndex = '1';
            old.el.style.zIndex = '0';
            next.el.classList.add('is-on');
            due = holdOf(shot);
        } else {
            const { time } = old;
            const back = settled && same && shot === old.shot;                               // the seas are back: she goes on where she was
            fill(old, index, shot, loaded);
            old.time = back ? time : playing ? 0 : holdOf(shot) / 2;
            if (!same) old.age = playing && !settled ? 0 : 6;
            due = holdOf(shot);
            settle();
        }
        ready = true;
        mark();
        if (!live) still();
        paint(front());
        if (live) {
            root.querySelectorAll('.fleet-stage__copy').forEach(copy => copy.remove());
            requestAnimationFrame(() => root.classList.add('is-afloat'));                     // css: the picture comes up from the dark, once
        }
        if (turn) dissolve(0);
        progress();
        sync();
        if (live) {                                                 // the next picture is ready before it is needed
            const more = shot + 1 < sceneOf(index).shots.length;
            fetchShot(more ? index : (index + 1) % vessels.length, more ? shot + 1 : 0).then(([ship, sky]) => layers[1].sea?.bring(ship, sky)).catch(() => {});
        }
    }
    function pickVessel(next) {
        auto = false;
        fixed = false;
        go(next, 0, { byVisitor: true });
    }

    function still(index = front().index) { $('.fleet-stage__still').src = `${SHIPS}${slugOf(vessels[index])}-still.webp`; }

    function onKey(event) {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        let next = null;
        if (step) next = wanted + step;
        else if (event.key === 'Home') next = 0;
        else if (event.key === 'End') next = vessels.length - 1;
        if (next === null) return;
        event.preventDefault();
        next = (next + vessels.length) % vessels.length;
        pickVessel(next);
        root.querySelectorAll('.fleet-stage__pick')[next].focus();
    }

    /* ---------- markup ---------- */
    const icon = d => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${d}"/></svg>`;

    function build() {
        root.setAttribute('role', 'region');
        root.setAttribute('aria-label', words['stage.label']);
        root.innerHTML = `
            <div class="fleet-stage__film" role="img">
                ${'<div class="fleet-stage__layer"><div class="fleet-stage__sky"></div><p class="fleet-stage__name"><span></span></p></div>'.repeat(2)}
                <img class="fleet-stage__still" alt="" hidden>
            </div>
            <div class="fleet-stage__panel" id="fleetStagePanel" role="tabpanel">
                <div class="fleet-stage__bar container">
                    <dl class="fleet-stage__facts"></dl>
                    <div class="fleet-stage__side">
                        <div class="fleet-stage__angles" role="group" aria-label="${words['stage.angle']}"></div>
                        <div class="fleet-stage__control">
                            <button class="fleet-stage__step" type="button" data-step="-1" aria-label="${words['stage.prev']}" title="${words['stage.prev']}">${icon('m12 5-5 5 5 5')}</button>
                            <button class="fleet-stage__play" type="button">${icon('M7 5v10M13 5v10')}${icon('m7 4 9 6-9 6Z')}</button>
                            <button class="fleet-stage__step" type="button" data-step="1" aria-label="${words['stage.next']}" title="${words['stage.next']}">${icon('m8 5 5 5-5 5')}</button>
                        </div>
                    </div>
                </div>
            </div>
            <div class="fleet-stage__rail container">
                <div class="fleet-stage__picks" role="tablist" style="--ships:${vessels.length}" aria-label="${words['stage.pick']}">
                    ${vessels.map((vessel, i) => `
                    <button class="fleet-stage__pick" id="fleetPick${i}" type="button" role="tab" aria-controls="fleetStagePanel" data-pick="${i}">
                        <i aria-hidden="true"></i><small aria-hidden="true">${String(i + 1).padStart(2, '0')}</small><span>${vessel.name}</span>
                    </button>`).join('')}
                </div>
            </div>`;

        $('.fleet-stage__play').addEventListener('click', () => {
            playing = !playing;
            if (playing) { auto = true; fixed = false; due = Math.max(due, front().time + 2); }
            sync();
        });
        $('.fleet-stage__control').addEventListener('click', event => {
            const step = event.target.closest('[data-step]');
            if (step) pickVessel(wanted + Number(step.dataset.step));
        });
        $('.fleet-stage__angles').addEventListener('click', event => {
            const button = event.target.closest('[data-angle]');
            if (!button) return;
            auto = false;
            fixed = true;
            go(front().index, Number(button.dataset.angle), { byVisitor: true });
        });
        const picks = $('.fleet-stage__picks');
        picks.addEventListener('click', event => {
            const pick = event.target.closest('[data-pick]');
            if (pick) pickVessel(Number(pick.dataset.pick));
        });
        picks.addEventListener('keydown', onKey);
        for (const part of [picks, $('.fleet-stage__angles')]) {
            part.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') held = true; });
            part.addEventListener('pointerleave', () => { held = false; });
            part.addEventListener('focusin', event => { if (event.target.matches(':focus-visible')) held = true; });
            part.addEventListener('focusout', () => { held = false; });
        }
    }

    function render(list, lang) {
        root = document.getElementById('fleetStage');
        if (!root || !list?.length) return;
        const first = !vessels.length;
        words = window.I18N[lang] || window.I18N.ko;
        vessels = list.filter(vessel => {
            const scene = window.FLEET_SCENES?.[slugOf(vessel)];
            if (scene) {
                scene.all ??= scene.shots;
                scene.shots = scene.all.filter(s => window.FLEET_SHIPS?.[slugOf(vessel)]?.[s.id]);       // only angles whose picture exists
            }
            return scene?.shots.length;
        });
        if (!vessels.length) return;
        held = false;
        const film = root.querySelector('.fleet-stage__film');
        build();
        delete root.dataset.vessel;
        if (!first) {                                               // other words, the same picture: what is running runs on
            $('.fleet-stage__film').replaceWith(film);
            mark();
            facts();
            (turn ? layers : [front()]).forEach(paint);
            progress();
            sync();
            return;
        }
        layers = [...root.querySelectorAll('.fleet-stage__layer')].map(makeLayer);
        settle();
        mark();
        playing = window.CompanyMotion?.isOn() ?? true;
        new IntersectionObserver(([entry], once) => {               // the first pictures are here before the stage is
            if (!entry.isIntersecting) return;
            once.disconnect();
            fetchShot(front().index, front().shot).catch(() => {});
        }, { rootMargin: '150% 0px' }).observe(root);
        new IntersectionObserver(([entry]) => { near = entry.isIntersecting; if (near) arrive(); }, { rootMargin: '400px 0px' }).observe(root);      // also when she comes back after another section had the seas
        new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            if (visible && !seen) { seen = true; front().time = 0; front().age = 0; }      // the first arrival plays in front of the visitor
            sync();
        }, { threshold: 0.12 }).observe(root);
        new ResizeObserver(resize).observe(root);
        document.addEventListener('visibilitychange', sync);
        document.addEventListener('companymotion', () => { playing = window.CompanyMotion.isOn(); sync(); });
        document.fonts?.ready.then(resize);
        sync();
    }

    return { render };
})();

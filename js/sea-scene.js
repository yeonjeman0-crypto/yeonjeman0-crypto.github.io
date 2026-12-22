/**
 * A live sea with one ship behind a section, drawn by js/fleet-sea.js with the pictures of the fleet stage.
 *
 *   const undo = SeaScene.mount(box, {
 *       tools,                             of CompanyMotion.section()
 *       ship: { dir, id, meta },           picture <dir><id>-{l|s}.webp or a shot of the stage: 'young-shin/beam'
 *       sky: 'url', plate: [x, y],         sky picture and its half width and height (tangents)
 *       scene: { … },                      water, light and weather, see js/fleet-scenes.js
 *       view: now => ({ cx, hy, f, k, state })     where horizon and ship stand; now = { t, p, through, W, H, meta } of this moment;
 *                                          null: the sea is covered, nothing is drawn. t and through stand still while the live picture comes up
 *                                          and then run softly up to their own pace: she starts exactly where she lies in the finished picture
 *       meta: { … }, picture: large => 'url'       camera data and picture of a ship that is not in js/fleet-ships.js
 *       delay: seconds                     how softly p follows the page (js/motion.js)
 *   })
 *
 * box holds a finished picture (img.sea-still). It is what the page shows without WebGL2, on machines that would draw the sea in
 * software, and until the live picture is ready; that one then comes up slowly over it - as a rule before the section is on the screen.
 * Two seas exist on the page: they are lent to the sections near the screen, two at a time, and go back to the opening film and the
 * fleet stage when those need them.
 */
window.SeaScene = (() => {
    'use strict';
    const SPEED = 7.2;                              // m/s
    const RAD = Math.PI / 180;
    const AHEAD = '100% 0px';                       // how far below and above the window a section gets its sea ready
    const COMES = 1.6;                              // seconds: the live picture comes up (css: .sea-live)
    const GATHERS = 2.4;                            // seconds: after that she gathers way
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const smooth = t => t * t * (3 - 2 * t);
    const pictures = new Map();
    const mounted = new Set();
    let seas = null;                                // [sea, sea] while they are ours
    let slow = false;

    const guest = {
        leave() { seas = null; for (const s of mounted) drop(s); },
        again() { for (const s of mounted) if (s.near) board(s); },
        visible: () => [...mounted].some(s => s.sea && s.seen),
    };

    function load(url) {
        if (!pictures.has(url)) {
            const image = new Image();
            image.src = url;
            pictures.set(url, image.decode().then(() => image));
            pictures.get(url).catch(() => pictures.delete(url));
        }
        return pictures.get(url);
    }

    // The sea goes to another section: what it showed last stays as a standing picture.
    function drop(s) {
        if (!s.sea) return;
        const { canvas } = s.sea;
        if (s.sea.lost()) s.live.replaceChildren();                         // nothing is left of it
        if (!s.near || s.sea.lost()) s.live.classList.remove('is-on');      // it will come up anew over the finished picture
        else if (canvas.width) {
            paint(s);
            const copy = document.createElement('canvas');
            [copy.width, copy.height] = [canvas.width, canvas.height];
            copy.getContext('2d').drawImage(canvas, 0, 0);
            copy.className = 'sea-live__copy';
            s.live.append(copy);
        }
        s.sea = null;
    }

    async function board(s) {
        if (s.sea || s.waiting || slow || !window.FleetSea) return;
        s.parked = s.tools.isStill();                               // motion is off: the finished picture is enough
        if (s.parked) return;
        s.waiting = true;
        try {
            const large = s.box.clientWidth * Math.min(devicePixelRatio, 2) > 1300;
            const [ship, gap, sky] = await Promise.all([window.FleetSea.picture(s.picture(large)), s.gap && s.meta.grid ? load(s.gap) : null, load(s.sky)]);
            if (!await window.SeaPool.ready()) { slow = true; return; }
            if (!s.near || !s.seen && !window.SeaPool.free(guest)) return;      // not while the ones above are still looked at
            seas ??= window.SeaPool.claim(guest);
            if (!seas) { slow = true; return; }
            const free = () => { const taken = new Set([...mounted].filter(o => o !== s && o.near).map(o => o.sea)); return seas?.find(one => !taken.has(one)); };
            await free()?.bring(ship, sky);
            const sea = free();                                         // in the meantime they may have gone to another section
            if (!sea || !s.near) return;
            for (const o of mounted) if (o.sea === sea) drop(o);
            s.sea = sea;
            sea.canvas.className = 'sea-live__water';
            sky.alt = '';
            const standing = Boolean(s.live.querySelector('.sea-live__copy'));      // she goes on from there
            s.live.replaceChildren(sky, sea.canvas);
            sea.setScene(s.scene, sky, s.plate);
            sea.setShip(s.meta, ship, gap);
            size(s);
            if (!standing) {                                                       // from the place she has in the finished picture
                s.since = performance.now();
                s.view(moment(s, 0));
                s.way = 0.006;
            }
            s.was = s.through;
            s.boarded = s.clock;
            paint(s);
            s.live.classList.add('is-on');
            s.tries = 0;
        } catch (error) {
            console.warn('sea scene', error);
            s.tries += 1;
            s.retry = s.clock + 5 * s.tries;
        } finally { s.waiting = false; }
    }

    const size = (s, always) => Boolean(s.sea && s.box.clientWidth) && window.SeaPool.fit(s.sea.canvas, s.box.clientWidth, s.box.clientHeight, always);

    // 0 while the live picture comes up over the finished one, 1 as soon as she is fully under way
    const headway = s => smooth(clamp(((performance.now() - s.since) / 1000 - COMES) / GATHERS));
    // time and way of the page as view() gets them: what passes while she has no headway does not move her
    function sail(s, dt) {
        const share = headway(s);
        s.run += dt * share;
        const off = s.through < 0.005 || s.through > 0.995;          // nobody sees her: view() may take her back to her first place
        s.way = off ? s.through : clamp(s.way + (s.through - s.was) * share, 0.006, 0.994);
        s.was = s.through;
    }
    const moment = (s, through = s.way) => ({ t: s.run, p: s.p, through, W: s.box.clientWidth, H: s.box.clientHeight, meta: s.meta });

    function paint(s) {
        if (!s.sea || !s.box.clientWidth) return;
        const t = s.clock;
        const now = moment(s);
        const v = s.view(now);
        if (!v) return;
        const way = (s.scene.sway ?? 1) * headway(s);
        const state = {
            time: t, way: t * SPEED * (s.scene.speed ?? 1), surge: 0, heave: way * 0.2 * Math.sin(t * 0.72), trim: way * 0.0018 * Math.sin(t * 0.58 + 1.2), roll: Math.min(way, 2) * 0.006 * Math.sin(t * 0.46),
            show: 1, flash: 0, pan: 0, rise: 0, push: 0, drift: 0, tilt: [0, 0], ink: 1, ...v.state,
        };
        if (state.pan) state.drift = Math.tan(state.pan * RAD) * (s.meta.flip ? -1 : 1);
        state.drift += (v.cx - (v.skyX ?? v.cx)) / v.f;             // the sky stands somewhere else than the ship: reflections and glitter must know
        const k = v.k ?? 1;
        const { sun } = s.scene;
        if (sun) s.sea.tone({ sun: [sun[0] * k - state.drift, sun[1] * k, sun[2], sun[3]] });
        const [w, h] = [2 * s.plate[0] * v.f * k, s.plate[1] * v.f * k];
        const sky = s.live.firstElementChild;
        sky.style.width = `${w}px`;
        sky.style.height = `${h}px`;
        sky.style.transform = `translate3d(${(v.cx - w / 2 - state.drift * v.f).toFixed(2)}px, ${(v.hy - h + 1).toFixed(2)}px, 0)`;
        const share = s.sea.canvas.width / now.W;
        s.sea.draw({ cx: v.cx * share, hy: v.hy * share, f: v.f * share, k }, state);
    }

    // A section that is set up anew in the same moment (change of language) keeps the sea that is running in it.
    function mount(box, options) {
        const running = [...mounted].find(s => s.box === box && s.leaving);
        if (running) {
            Object.assign(running, { leaving: false, tools: options.tools, delay: options.delay, onFrame: options.onFrame }, options.track && { view: options.view });      // her place in the picture comes from the page there, else from the way she has made
            box.append(running.live);
            return connect(running);
        }
        const s = { clock: 8, run: 8, since: 0, way: 0, was: 0, p: 0, through: 0.5, near: false, seen: false, leaving: false, sea: null, waiting: false, tries: 0, retry: 0, pace: 16, plate: [0.70, 0.42], scene: {}, ...options, box };
        const [slug, shot] = options.ship.split('/');
        s.meta = options.meta ?? window.FLEET_SHIPS?.[slug]?.[shot];
        if (!s.meta) return () => {};
        const own = window.FLEET_SCENES?.[slug];
        s.scene = { ...own, ...own?.shots.find(one => one.id === shot)?.scene, ...options.scene };
        s.sky ??= `images/fleet/skies/${slug}-${shot}.webp`;
        s.picture ??= large => `images/fleet/vessels/${slug}-${shot}-${large ? 2200 : 1200}.webp`;
        s.gap ??= `images/fleet/vessels/${slug}-${shot}-gap.png`;
        s.live = document.createElement('div');
        s.live.className = 'sea-live';
        s.live.setAttribute('aria-hidden', 'true');
        box.append(s.live);
        mounted.add(s);
        return connect(s);
    }
    function connect(s) {
        const area = s.track ?? s.box;
        const sizes = new ResizeObserver(() => { size(s, true); paint(s); });
        sizes.observe(s.box);
        const early = new IntersectionObserver(([entry]) => {
            s.near = entry.isIntersecting;
            if (s.near) { s.tries = 0; board(s); }
        }, { rootMargin: AHEAD });
        early.observe(area);
        const stop = s.tools.scene(area, {                          // drawn only while it is on the screen
            delay: s.delay,
            enter() { s.seen = true; board(s); },
            leave() { s.seen = false; },
            rest(now) { Object.assign(s, { p: now.p, through: now.through }); paint(s); },
            frame(now) {
                Object.assign(s, { p: now.p, through: now.through });
                s.clock += now.dt;
                sail(s, now.dt);
                s.onFrame?.(now);
                if (!s.sea) { if (!s.waiting && (s.tries ? s.tries < 5 && s.clock >= s.retry : seas || s.parked)) board(s); return; }
                if (!s.fitted && s.clock > s.boarded + 3 && window.SeaPool.calm()) { s.fitted = true; if (size(s)) paint(s); }      // the first sea of a visit: only now it is known how large it may be
                if (!s.sea.busy()) paint(s);
                s.pace = s.pace * 0.95 + now.dt * 50;
                if (s.pace > 95 || window.SeaPool.slow()) { slow = true; for (const one of mounted) { one.sea = null; one.live.classList.remove('is-on'); } }      // drawn in software: the finished pictures instead
            },
        });
        return () => {
            stop();
            early.disconnect();
            sizes.disconnect();
            s.leaving = true;
            queueMicrotask(() => { if (s.leaving) { s.near = false; mounted.delete(s); s.live.remove(); } });
        };
    }

    return { mount };
})();

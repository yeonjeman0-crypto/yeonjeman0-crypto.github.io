/**
 * Motion of the page: one switch, one frame loop, one quiet way to appear. Anime.js 4.5.0 (MIT), served locally.
 *
 *   CompanyMotion.section(id, setup)   effect of one section, js/sections.js. setup(element, tools) runs after every
 *                                      rendering of the page (start, language change) and returns the function that undoes it
 *   tools.scene(element, handlers)     runs while the element is on the screen; handlers:
 *       frame({ t, dt, p, through, box, W, H })   t, dt seconds; p 0…1 while a tall section with a sticky stage is scrolled,
 *                                      through 0…1 from the first line on the screen to the last; both follow the page with a short delay
 *       rest({ p, through, box, W, H })   the finished picture: motion is off, or the page is printed
 *       enter(), leave()
 *   tools.once(element, action, hide)  action when the element comes on the screen for the first time; hide() puts it into its start
 *                                      state and returns the function that takes it back. Never runs for what is already on the screen
 *   tools.play(targets, parameters)    Anime.js animation that obeys the switch
 *   tools.rise(elements, delay)        the page's own entrance, for groups that come one after the other
 *   tools.isOn()                       the document event 'companymotion' tells about a change
 *   CompanyMotion.entered              promise: the words of the first screen have come in (js/fleet-sea.js makes its seas until then)
 *   CompanyMotion.land()               after a jump (js/main.js): what is on the screen now or above it stands there without an entrance
 *
 * Nothing is hidden by the stylesheet: without this file, without Anime.js, with motion off and on paper the page is complete.
 */
(() => {
    'use strict';
    const page = document.documentElement;
    const body = document.body;
    const STORE = 'samjoo-motion';
    const { animate, createTimeline, stagger } = window.anime ?? {};
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

    // index.html sets data-motion before the first paint: the visitor's saved choice, else on
    let on = page.dataset.motion !== 'off' && Boolean(animate);
    let printing = false;
    let ready = false;
    let started = false;
    let selector = '';
    const still = () => !on || printing;

    // How everything on this page comes in: light first, the way up is short, nobody waits longer than a second and a half for a group.
    const COME = { opacity: { from: 0, to: 1, duration: 1000, ease: 'inOut(1.7)' }, y: { from: 14, to: 0, duration: 1200, ease: 'out(3)' } };
    const STEP = 80;                                        // ms between two elements of a group
    const SPREAD = 400;                                     // ms between the first and the last one, however many there are
    const TICK = 9.5;                                       // ms: screens up to 100 Hz draw every frame, faster ones every other

    /* ---------- animations that run once ---------- */
    const jobs = new Set();
    function play(targets, params) {
        if (!animate) return null;
        const job = animate(targets, { ease: 'out(4)', duration: 900, ...params, onComplete: self => { jobs.delete(self); params.onComplete?.(self); } });
        jobs.add(job);
        if (still()) job.complete();
        else if (document.hidden) job.pause();
        return job;
    }

    const waiting = new Map();
    const seen = new WeakSet();
    const arrivals = new IntersectionObserver(entries => {
        for (const { isIntersecting, target } of entries) if (isIntersecting) arrive(target);
    }, { threshold: 0.01, rootMargin: '99999px 0px 0px 0px' });      // above the window counts as well: nothing the page flew over stays hidden
    function show(element) {
        const job = waiting.get(element);
        arrivals.unobserve(element);
        waiting.delete(element);
        seen.add(element);
        job?.release?.();
        return job;
    }
    function arrive(element) {
        const job = show(element);
        if (!still() && element.getBoundingClientRect().bottom > 0) job?.action();      // already passed: it simply stands there
    }
    function land() { for (const element of [...waiting.keys()]) if (element.getBoundingClientRect().top < innerHeight) show(element); }
    // Only what is still below the window waits in its start state; nothing on the screen is ever hidden again.
    function once(element, action, hide) {
        if (!element || seen.has(element) || waiting.has(element)) return;
        if (still() || element.getBoundingClientRect().top < innerHeight) { seen.add(element); return; }
        waiting.set(element, { action, release: hide?.() });
        arrivals.observe(element);
    }
    const releaseAll = () => { for (const job of waiting.values()) job.release?.(); waiting.clear(); arrivals.disconnect(); };

    function hold(elements, property, value) {
        const held = [...elements].map(element => [element, element.style.getPropertyValue(property)]);
        held.forEach(([element]) => element.style.setProperty(property, value));
        return () => held.forEach(([element, before]) => { if (before) element.style.setProperty(property, before); else element.style.removeProperty(property); });
    }
    function rise(elements, delay = STEP) {
        const group = [...elements].filter(element => element.getClientRects().length);       // the small line above a heading is not there in English
        if (!group.length) return;
        const step = Math.min(delay, STEP, SPREAD / Math.max(group.length - 1, 1));
        once(group[0], () => play(group, { ...COME, delay: stagger(step) }), () => hold(group, 'opacity', '0'));
    }

    /* ---------- effects that run with the page ---------- */
    const scenes = new Set();
    let frame = 0;
    let last = null;                                        // null: the first frame after a pause takes no time
    const nearby = new IntersectionObserver(entries => {
        for (const { isIntersecting, target } of entries) for (const s of scenes) if (s.element === target && s.visible !== isIntersecting) {
            s.visible = isIntersecting;
            if (isIntersecting) { read(s, 1); s.enter?.(); } else s.leave?.();
        }
        wake();
    }, { rootMargin: '8% 0px' });

    function read(s, share) {
        const box = s.element.getBoundingClientRect();
        const H = innerHeight;
        const p = clamp(-box.top / Math.max(box.height - H, 1));
        const through = clamp((H - box.top) / (box.height + H));
        s.p += (p - s.p) * share;
        s.through += (through - s.through) * share;
        return { box, W: innerWidth, H, p: s.p, through: s.through };
    }
    function settle(s) { const now = read(s, 1); if (s.rest) s.rest(now); else s.frame?.({ t: 0, dt: 0, ...now }); }
    function tick(now) {
        frame = 0;
        if (still() || document.hidden) return;
        if (![...scenes].some(s => s.visible)) return;
        frame = requestAnimationFrame(tick);
        const gap = last === null ? 0 : now - last;
        if (last !== null && gap < TICK) return;
        const dt = Math.min(gap / 1000, 0.1);
        last = now;
        if (body.classList.contains('is-nav-open')) return;
        for (const s of scenes) if (s.visible && s.frame) { s.t += dt; s.frame({ t: s.t, dt, ...read(s, 1 - Math.exp(-dt / (s.delay ?? 0.14))) }); }
    }
    function wake() { if (!frame && !still() && !document.hidden) { last = null; frame = requestAnimationFrame(tick); } }
    function rest() { cancelAnimationFrame(frame); frame = 0; }
    function scene(element, handlers) {
        const s = { ...handlers, element, t: 0, p: 0, through: 0, visible: false };
        scenes.add(s);
        nearby.observe(element);
        if (still()) settle(s); else read(s, 1);
        return () => { if (s.visible) s.leave?.(); scenes.delete(s); nearby.unobserve(element); };
    }

    /* ---------- sections ---------- */
    const setups = new Map();
    const undo = new Map();
    const tools = { play, once, hold, rise, scene, stagger, createTimeline, isOn: () => on, isStill: still, clamp };
    function arrange(id) {
        undo.get(id)?.();
        undo.delete(id);
        const element = document.getElementById(id);
        if (element) undo.set(id, setups.get(id)(element, tools));
    }
    function section(id, setup) { setups.set(id, setup); if (started) arrange(id); }

    function refresh(names = selector) {
        selector = names;
        if (!started) start();
        labels();
        releaseAll();
        for (const id of setups.keys()) arrange(id);
        document.querySelectorAll('.section__head').forEach(head => rise(head.querySelectorAll('.eyebrow, h2, .lead'), 110));
        if (selector) document.querySelectorAll(selector).forEach(element => rise([element]));
    }

    /* ---------- the switch ---------- */
    function labels() {
        const en = body.classList.contains('lang-en');
        const word = en ? (on ? 'Pause motion' : 'Resume motion') : (on ? '모션 일시정지' : '모션 재생');
        document.querySelectorAll('[data-motion-toggle]').forEach(button => {      // the name says what pressing does
            button.setAttribute('aria-label', word);
            button.title = word;
            button.classList.toggle('is-paused', !on);
            const text = button.querySelector('.nav__motion-word');
            if (text) text.textContent = word;
        });
    }
    function sync() {
        body.classList.toggle('motion-paused', still());
        if (still() || document.hidden) rest();
        if (still()) {
            releaseAll();
            jobs.forEach(job => job.complete());
            scenes.forEach(settle);
        } else {
            jobs.forEach(job => (document.hidden ? job.pause() : job.play()));
            wake();
        }
        labels();
    }
    function start() {
        started = true;
        body.classList.add('has-company-motion');
        document.querySelectorAll('[data-motion-toggle]').forEach(button => button.addEventListener('click', () => {
            on = !on && Boolean(animate);
            page.dataset.motion = on ? 'on' : 'off';
            try { localStorage.setItem(STORE, on ? 'on' : 'off'); } catch { /* the choice lasts for this visit */ }
            sync();
            document.dispatchEvent(new CustomEvent('companymotion'));
        }));
        document.addEventListener('visibilitychange', sync);
        addEventListener('resize', () => { if (still()) scenes.forEach(settle); });
        addEventListener('scroll', () => { if (still()) for (const s of scenes) if (s.visible) settle(s); }, { passive: true });
        addEventListener('beforeprint', () => { printing = true; sync(); });
        addEventListener('afterprint', () => { printing = false; sync(); });
    }

    // The first screen comes in when the loading screen lifts.
    let come;
    const entered = new Promise(done => { come = done; });
    function intro() {
        if (ready) return;
        ready = true;
        if (!started) start();
        if (still()) return come();
        if (location.hash) come();                          // the page opens further down: nobody sees the first screen
        const line = createTimeline({ onComplete: self => { jobs.delete(self); come(); } });
        line.set('.hero__eyebrow, .hero__title > span, .hero__lead, .hero__cta, .hero__dock > a', { opacity: 0 }, 0)
            .add('.hero__eyebrow, .hero__title > span', { ...COME, delay: stagger(90) }, 240)
            .add('.hero__lead, .hero__cta', { ...COME, delay: stagger(90) }, 560)
            .add('.hero__dock > a', { opacity: COME.opacity, delay: stagger(70) }, 800);
        jobs.add(line);
    }

    window.CompanyMotion = { refresh, ready: intro, entered, land, section, isOn: () => on };
})();

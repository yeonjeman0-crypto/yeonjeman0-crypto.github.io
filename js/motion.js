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
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    function arrive(element) {
        const job = waiting.get(element);
        arrivals.unobserve(element);
        waiting.delete(element);
        seen.add(element);
        job?.release?.();
        if (!still()) job?.action();
    }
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
    function rise(elements, delay = 90) {
        const group = [...elements].filter(element => element.getClientRects().length);       // the small line above a heading is not there in English
        if (!group.length) return;
        once(group[0], () => play(group, { opacity: [0, 1], y: [18, 0], duration: 1000, delay: stagger(delay) }), () => hold(group, 'opacity', '0'));
    }

    /* ---------- effects that run with the page ---------- */
    const scenes = new Set();
    let frame = 0;
    let last = 0;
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
        if (now - last < 12) return;                        // 120 Hz and faster screens: every other frame is enough
        const dt = Math.min((now - last) / 1000, 0.1);
        last = now;
        if (body.classList.contains('is-nav-open')) return;
        for (const s of scenes) if (s.visible && s.frame) { s.t += dt; s.frame({ t: s.t, dt, ...read(s, 1 - Math.exp(-dt / (s.delay ?? 0.14))) }); }
    }
    function wake() { if (!frame && !still() && !document.hidden) { last = performance.now(); frame = requestAnimationFrame(tick); } }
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
    function intro() {
        if (ready) return;
        ready = true;
        if (!started) start();
        if (still()) return;
        const line = createTimeline({ defaults: { ease: 'out(4)' }, onComplete: self => jobs.delete(self) });
        line.set('.hero__eyebrow, .hero__title > span, .hero__lead, .hero__cta, .hero__dock > a', { opacity: 0 }, 0)
            .add('.hero__eyebrow', { opacity: [0, 1], duration: 900 }, 100)
            .add('.hero__title > span', { opacity: [0, 1], y: [30, 0], duration: 1300, delay: stagger(140) }, 180)
            .add('.hero__lead, .hero__cta', { opacity: [0, 1], y: [16, 0], duration: 1100, delay: stagger(110) }, 620)
            .add('.hero__dock > a', { opacity: [0, 1], duration: 1000, delay: stagger(90) }, 900);
        jobs.add(line);
    }

    window.CompanyMotion = { refresh, ready: intro, section, isOn: () => on };
})();

/**
 * Core strengths: one picture that stays in its place while the page moves on. The four strengths follow each other in it.
 *
 * Every picture has a companion, the same sea and sky without the ship (images/sections/why-<n>-sea.webp). When the reader has passed
 * a point the ship goes, her sea passes over into the next one, the next ship comes out of that: never two ships at once, and all four
 * horizons lie at the same height. The change runs on its own clock, so it is never left half done; it can turn back at any moment.
 * While the page flies past nothing changes, after that the picture goes straight to the right one.
 *
 * Without motion, in a low window and on paper the four strengths are plain cards, one below the other (css/sections.css).
 */
let strengthsRun = null;                                        // a change of language finds the frame as it is and only changes its words
CompanyMotion.section('why', (section, tools) => {
    if (strengthsRun?.leaving) return strengthsRun.goOn();
    const track = section.querySelector('.why');
    const stage = track.querySelector('.why__stage');
    const frame = stage.querySelector('.why__frame');
    const cards = [...frame.querySelectorAll('.why__item')];
    const words = cards.map(card => card.querySelector('.why__words'));
    const ships = cards.map(card => ({ picture: card.querySelector('.why__pic'), q: 0 }));

    const WAY = 0.9;                                            // screen heights of the page for each strength
    const BACK = 0.06;                                          // of that way: so much further back lies the point where it turns back
    const SPOT = [0.24, 0.3, 0.3, 0.3];                         // where on its way a link leads
    const FAST = 2;                                             // screen heights per second: the page is flying past
    // seconds: the ship goes, one sea passes over into the next, the ship comes; 1.7 from the first to the last change
    const GO = 0.75;
    const PASS = 1;
    const COME = 0.95;
    const PASSES = 0.45;                                        // the next sea begins when the ship has gone this far
    const CLEAR = 0.3;                                          // the next ship begins when the one before has gone and her own sea has come this far
    const dissolve = q => (q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) * (1 - q));      // cubic-bezier(.45, 0, .55, 1)

    let undoStage = null, seas = [], index = null, links = [], spots = [];
    let at = 0;                                                 // the strength the reader is at
    let pile = [];                                              // seas from the lowest to the highest; the one of this strength comes up, what lies above it goes
    let nav = 0, pin = 0, step = 1, size = '';                  // height of the header, where the frame stands, way per strength (px)
    let place = 0, speed = 0, line = 0, inside = false;         // of the page, in strengths; line follows it softly; inside: the frame is what the reader sees
    const top = element => element.getBoundingClientRect().top;

    /* ---------- pictures ---------- */
    const ready = cards.map(() => false);                       // loaded and decoded, or not to be had
    function prepare(n) {
        if (!cards[n]) return;
        Promise.allSettled([ships[n].picture.decode(), seas[n].picture.decode()]).then(() => { ready[n] = true; });
    }
    function turn(n) {
        at = n;
        [n, n - 1, n + 1].forEach(prepare);
        words.forEach((one, i) => one.classList.toggle('is-on', i === n));
        links.forEach((link, i) => {
            link.classList.toggle('is-on', i === n);
            if (i === n) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
        });
    }
    function pass(dt) {
        if (!ready[at]) return;
        const own = ships[at];
        let gone = 1;                                           // how far the other ships have gone
        for (const ship of ships) if (ship !== own && ship.q) { ship.q = Math.max(0, ship.q - dt / GO); gone = Math.min(gone, 1 - ship.q); }
        if (!pile.includes(at) && gone >= PASSES) { pile.push(at); seas[at].q = 0; }
        const level = pile.indexOf(at);
        if (level < 0) return;
        for (const n of pile.slice(level + 1)) seas[n].q = Math.max(0, seas[n].q - dt / PASS);
        seas[at].q = Math.min(1, seas[at].q + dt / PASS);
        pile = pile.filter((n, i) => (i < level ? seas[at].q < 1 : i === level || seas[n].q > 0));
        const above = Math.max(0, ...pile.slice(pile.indexOf(at) + 1).map(n => seas[n].q));
        if (gone === 1 && Math.min(seas[at].q, 1 - above) >= CLEAR) own.q = Math.min(1, own.q + dt / COME);
    }
    // The next one is laid ready, too faint to be seen: it is on the graphics card before it is needed.
    const FAINT = 0.002;
    function paint() {
        const put = (layer, q, next) => {
            const light = next ? Math.max(FAINT, dissolve(q)) : dissolve(q);
            const text = light >= 1 ? '1' : light.toFixed(3);
            if (layer.shown === text) return;
            layer.shown = text;
            layer.picture.style.opacity = text;
            layer.picture.style.visibility = light ? '' : 'hidden';
        };
        seas.forEach((sea, n) => {
            const level = pile.indexOf(n);
            put(sea, level < 0 ? 0 : sea.q, n === at);
            const z = String(level < 0 ? 5 : level + 1);
            if (sea.z !== z) sea.picture.style.zIndex = sea.z = z;
        });
        ships.forEach((ship, n) => put(ship, ship.q, n === at));
        frame.classList.toggle('is-filled', seas[pile[0]].q === 1);
    }
    // All at once at the right place, without the slow changes: when the frame is built, when the page has jumped here.
    let calmDown = 0;
    function settle(n) {
        track.classList.add('is-fresh');
        turn(n);
        const q = ready[n] ? 1 : 0;                             // still on its way: it comes up when it is there
        ships.forEach((ship, i) => { ship.q = i === n ? q : 0; });
        seas.forEach((sea, i) => { sea.q = i === n ? q : 0; });
        pile = [n];
        paint();
        cancelAnimationFrame(calmDown);
        calmDown = requestAnimationFrame(() => { calmDown = requestAnimationFrame(() => track.classList.remove('is-fresh')); });
    }

    /* ---------- the way of the page ---------- */
    const way = () => (pin - top(track)) / step;
    const strengthAt = s => { const n = tools.clamp(Math.floor(s), 0, 3); return n === at - 1 && s > at - BACK ? at : n; };
    function fill() {                                           // the line above each name fills while the page belongs to it
        links.forEach((link, i) => {
            const done = tools.clamp(line - i).toFixed(3);
            if (link.done !== done) { link.done = done; link.style.setProperty('--done', done); }
        });
    }
    const look = box => { inside = box.top <= pin && box.bottom > innerHeight * 0.5; };
    function arrive() {
        place = line = way();
        look(track.getBoundingClientRect());
        speed = 0;
        settle(strengthAt(place));
        fill();
    }
    function follow(dt, now) {
        if (dt) {
            const pace = Math.abs(now - place) * WAY / dt;
            speed += (pace - speed) * (1 - Math.exp(-dt / 0.12));
            line += (now - line) * (1 - Math.exp(-dt / 0.25));
        }
        place = now;
        const next = strengthAt(now);
        if (next !== at && speed < FAST) turn(next);
        pass(dt);
        paint();
        fill();
    }

    /* ---------- the frame and the plain cards ---------- */
    // Measured in svh: the address bar of a phone, which comes and goes, must not change the layout.
    function lowest() {
        const rod = document.createElement('i');
        rod.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden';
        document.body.append(rod);
        const high = rod.offsetHeight;
        rod.remove();
        return high || innerHeight;
    }
    const header = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
    const wanted = () => tools.isOn() && lowest() >= 600;
    const sizeNow = () => `${track.clientWidth} ${stage.offsetHeight} ${lowest()}`;
    function measure() {                                        // false: the frame does not fit into this window
        const high = stage.offsetHeight, screen = lowest();
        nav = header();
        const air = screen - nav - high;
        pin = Math.round(nav + Math.max(air, 0) / 2);
        step = Math.round(WAY * screen);
        size = sizeNow();
        stage.style.top = `${pin}px`;
        track.style.height = `${high + step * cards.length}px`;
        spots.forEach((spot, i) => { spot.style.top = `${Math.round((i + SPOT[i]) * step)}px`; spot.style.scrollMarginTop = `${pin - nav - 16}px`; });
        return air >= 16;
    }
    // The row of names: the headings, without what is the same in all of them or stands in brackets.
    function label() {
        links.forEach((link, i) => {
            const name = link.firstElementChild;
            name.textContent = name.dataset.name = words[i].querySelector('h3').textContent.trim().replace(/\s*(\(.*\)|Management)$/, '');
        });
        index.setAttribute('aria-label', section.querySelector('h2').textContent.trim());
    }
    function lead(event) {
        const link = event.target.closest('a');
        if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        const n = links.indexOf(link);
        const still = Math.abs(top(stage) - pin) < 2 && section.querySelector('.section__head').getBoundingClientRect().bottom < nav;
        history.replaceState(history.state, '', link.hash);
        // the frame stands still and only the picture changes; from above or below the page travels there
        scrollTo({ top: scrollY + (n + SPOT[n] - way()) * step, behavior: still ? 'instant' : 'smooth' });
        if (still) { place = way(); if (n !== at) turn(n); }
    }

    function build() {
        track.classList.add('is-in-turn');
        seas = cards.map((card, i) => {
            const picture = new Image();
            Object.assign(picture, { className: 'why__sea', alt: '', loading: 'lazy', decoding: 'async', sizes: ships[i].picture.sizes, srcset: `images/sections/why-${i + 1}-sea-s.webp 800w, images/sections/why-${i + 1}-sea.webp 1600w`, src: `images/sections/why-${i + 1}-sea.webp` });
            return { picture, q: 0 };
        });
        frame.prepend(...seas.map(sea => sea.picture));
        // links to a strength lead to its place on the way instead of to the card, which lies in the frame
        spots = cards.map(card => {
            const spot = document.createElement('span');
            spot.className = 'why__spot';
            spot.id = card.id;
            card.removeAttribute('id');
            return spot;
        });
        track.append(...spots);
        index = document.createElement('nav');
        index.className = 'why__index';
        links = spots.map(spot => {
            const link = document.createElement('a');
            link.href = `#${spot.id}`;
            link.append(document.createElement('span'));
            return link;
        });
        index.append(...links);
        label();
        stage.append(index);
        index.addEventListener('click', lead);
        const fits = measure();
        arrive();
        const sizes = new ResizeObserver(sized);
        sizes.observe(stage);
        const stop = tools.scene(track, {
            enter: arrive,
            leave() { inside = false; },
            frame({ dt, box }) { look(box); follow(dt, (pin - box.top) / step); },
            rest: arrive,
        });
        undoStage = () => {
            cancelAnimationFrame(calmDown);
            stop();
            sizes.disconnect();
            seas.forEach(sea => sea.picture.remove());
            index.remove();
            spots.forEach((spot, i) => { spot.remove(); cards[i].id = spot.id; });
            ships.forEach(ship => { ship.shown = undefined; ship.picture.style.removeProperty('opacity'); ship.picture.style.removeProperty('visibility'); });
            words.forEach(one => one.classList.remove('is-on'));
            track.classList.remove('is-in-turn', 'is-fresh');
            frame.classList.remove('is-filled');
            track.style.removeProperty('height');
            stage.style.removeProperty('top');
            ready.fill(false);
            links = [];
            undoStage = null;
        };
        if (!fits) undoStage();
    }

    /* ---------- another window, motion switched, another language: the reader stays at the same strength ---------- */
    let settling = 0;
    let put = null;                                             // where the last change to the plain cards has left the reader
    function keep(go) {                                         // go: the way that is missing (px)
        const page = document.documentElement;
        page.style.overflowAnchor = 'none';                     // the browser's own correction would come on top of this one
        const move = () => { const more = go(); if (Math.abs(more) > 1) scrollTo({ top: scrollY + more, behavior: 'instant' }); };
        move();
        if (undoStage) arrive();
        clearTimeout(settling);
        settling = setTimeout(() => { page.style.overflowAnchor = ''; }, 300);
        requestAnimationFrame(move);
    }
    function where() {
        if (undoStage && inside) return at;                     // as it was before the window changed
        if (!undoStage && put && Math.abs(scrollY - put.y) < innerHeight * 0.3) return put.spot;
        const box = track.getBoundingClientRect();
        if (box.bottom < innerHeight * 0.4) return 'above';
        if (box.top > (undoStage ? pin : innerHeight * 0.3)) return null;      // the heading or something further up: nothing moves there
        return undoStage ? at : Math.max(0, cards.findLastIndex(card => top(card) < innerHeight * 0.5));
    }
    function change(act) {
        const next = section.nextElementSibling, before = next ? top(next) : 0, spot = where(), s = place, was = Boolean(undoStage);
        act();
        keep(() => {
            if (spot === null) return 0;
            if (spot === 'above') return next ? top(next) - before : 0;
            if (undoStage) return ((was ? s : spot + SPOT[spot]) - way()) * step;
            return top(cards[spot]) - header() - 24;
        });
        put = undoStage || typeof spot !== 'number' ? null : { spot, y: scrollY };
    }
    function sized() { if (undoStage && sizeNow() !== size) change(() => { if (!measure()) undoStage(); }); }
    function arrange() {
        if (wanted() === Boolean(undoStage)) sized();
        else change(() => { if (undoStage) undoStage(); else build(); });
    }

    if (wanted()) build();                                      // nothing is measured before: the page must not move when it is rendered anew
    let over = false;
    document.fonts?.ready.then(() => { if (!over && !undoStage) arrange(); });      // the words may be lower with their own typeface
    document.addEventListener('companymotion', arrange);
    addEventListener('resize', arrange);
    const undo = () => {
        self.leaving = true;
        queueMicrotask(() => {                                  // set up again in the same moment: see goOn
            if (!self.leaving) return;
            over = true;
            document.removeEventListener('companymotion', arrange);
            removeEventListener('resize', arrange);
            undoStage?.();
        });
    };
    const self = strengthsRun = { leaving: false, goOn() { self.leaving = false; if (undoStage) label(); arrange(); return undo; } };
    return undo;
});

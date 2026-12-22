/**
 * Core strengths: one frame, the four strengths in it one after the other. The frame lies in the page like any other block and moves
 * with it; scrolling is never held up here. While the frame is on the screen the strengths follow each other by themselves, the line
 * above each name fills until the next one comes. A name, or a swipe to the side, leads straight to one, which then stays longer.
 *
 * Every picture has a companion, the same sea and sky without the ship (images/sections/why-<name>-sea.webp). The ship goes, her sea
 * passes over into the next one, the next ship comes out of that: never two ships at once, and all four horizons lie at the same height.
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

    // seconds
    const ROUND = 7;                                            // from one strength to the next, the change included
    const LONGER = 14;                                          // the same for one the reader has called
    const GO = 1.1;                                             // the ship goes, one sea passes over into the next, the ship comes:
    const PASS = 1.6;                                           // 2.7 from the first to the last change
    const COME = 1.4;
    const HASTE = 1.5;                                          // so much faster for a reader who has called one
    const PASSES = 0.45;                                        // the next sea begins when the ship has gone this far
    const CLEAR = 0.5;                                          // the next ship begins when the one before has gone and her own sea has come this far
    const SEEN = 0.55;                                          // the time runs while so much of the frame is to be seen
    const SWIPE = 44;                                           // px to the side
    const AIR = 16;                                             // px above and below the frame together, at least
    const LOW = 148;                                            // px: the picture above the words may become this low in a small window
    const dissolve = q => (q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) * (1 - q));      // cubic-bezier(.45, 0, .55, 1)

    let undoStage = null, seas = [], index = null, links = [], spots = [];
    let at = 0;                                                 // the strength that is shown, or on its way
    let time = 0;                                               // since it was its turn
    let called = false;                                         // by the reader
    let pile = [];                                              // seas from the lowest to the highest; the one of this strength comes up, what lies above it goes
    let size = '';
    const top = element => element.getBoundingClientRect().top;
    const header = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;

    /* ---------- pictures ---------- */
    const ready = cards.map(() => false);                       // loaded and decoded, or not to be had
    function prepare(n) {
        Promise.allSettled([ships[n].picture.decode(), seas[n].picture.decode()]).then(() => { ready[n] = true; });
    }
    const after = (n, by = 1) => (n + by + cards.length) % cards.length;
    function turn(n, byReader = false) {
        at = n;
        time = 0;
        called = byReader;
        [n, after(n), after(n, -1)].forEach(prepare);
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
    // All at once, without the slow changes: when the frame is built.
    let calmDown = 0;
    function settle(n) {
        track.classList.add('is-fresh');
        turn(n);
        const q = ready[n] ? 1 : 0;                             // still on its way: it comes up when it is there
        ships.forEach((ship, i) => { ship.q = i === n ? q : 0; });
        seas.forEach((sea, i) => { sea.q = i === n ? q : 0; });
        pile = [n];
        paint();
        fill(0);
        cancelAnimationFrame(calmDown);
        calmDown = requestAnimationFrame(() => { calmDown = requestAnimationFrame(() => track.classList.remove('is-fresh')); });
    }

    /* ---------- one after the other ---------- */
    const round = () => (called ? LONGER : ROUND);
    function fill(dt) {                                         // the line above the name: how much of its time has gone
        links.forEach((link, i) => {
            const due = i === at ? tools.clamp(time / (round() - 0.5)) : 0;
            link.line = dt ? link.line + (due - link.line) * (1 - Math.exp(-dt / 0.2)) : due;
            const done = link.line.toFixed(3);
            if (link.done !== done) { link.done = done; link.style.setProperty('--done', done); }
        });
    }
    function isSeen(box) {
        const nav = header(), shown = Math.min(box.bottom, innerHeight) - Math.max(box.top, nav);
        return shown > SEEN * Math.min(box.height, innerHeight - nav);
    }
    function follow(dt, box) {
        if (ready[at] && isSeen(box)) time += dt;
        if (time >= round() && ships[at].q === 1 && ready[after(at)]) turn(after(at));
        pass(called ? dt * HASTE : dt);
        paint();
        fill(dt);
    }

    /* ---------- the reader calls one ---------- */
    function choose(event) {
        const link = event.target.closest('a');
        if (!link || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();                                 // the frame is there already: only the picture changes
        history.replaceState(history.state, '', link.hash);
        turn(links.indexOf(link), true);
    }
    const named = () => spots.findIndex(spot => `#${spot.id}` === location.hash);
    function arrive() { const n = named(); if (n >= 0) turn(n, true); }      // a link to one of them from elsewhere
    let finger = null;
    function touch({ touches }) { finger = touches.length === 1 ? { x: touches[0].clientX, y: touches[0].clientY } : null; }
    function swipe({ changedTouches: [end] }) {
        if (!finger) return;
        const x = end.clientX - finger.x, y = end.clientY - finger.y;
        finger = null;
        if (Math.abs(x) > SWIPE && Math.abs(x) > 1.5 * Math.abs(y)) turn(after(at, x < 0 ? 1 : -1), true);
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
    const upright = matchMedia('(max-aspect-ratio: 1/1)');      // the picture above the words (css/sections.css): that fits into lower windows
    const wanted = () => tools.isOn() && lowest() >= (upright.matches ? 540 : 600);
    const sizeNow = () => `${track.clientWidth} ${stage.offsetHeight} ${lowest()}`;
    function measure() {                                        // frame and names fit into the window together; false: they do not
        track.style.removeProperty('--picture');
        const room = lowest() - header(), picture = parseFloat(getComputedStyle(frame).paddingTop);      // 0 where it lies behind the words
        const over = stage.offsetHeight + AIR - room;
        if (over > 0 && picture - over >= LOW) track.style.setProperty('--picture', `${Math.floor(picture - over)}px`);
        size = sizeNow();
        const air = room - stage.offsetHeight;
        spots.forEach(spot => { spot.style.scrollMarginTop = `${Math.round(Math.max(air, 0) / 2) - 16}px`; });      // a link leads to the frame in the middle of the window
        return air >= AIR;
    }
    // The row of names: the headings, without what is the same in all of them or stands in brackets.
    function label() {
        links.forEach((link, i) => {
            const name = link.firstElementChild;
            name.textContent = name.dataset.name = words[i].querySelector('h3').textContent.trim().replace(/\s*(\(.*\)|Management)$/, '');
        });
        index.setAttribute('aria-label', section.querySelector('h2').textContent.trim());
    }

    function build(n = 0) {
        track.classList.add('is-in-turn');
        seas = cards.map((card, i) => {
            const picture = new Image();
            const name = ships[i].picture.getAttribute('src').replace(/\.webp$/, '-sea');
            Object.assign(picture, { className: 'why__sea', alt: '', loading: 'lazy', decoding: 'async', sizes: ships[i].picture.sizes, srcset: `${name}-s.webp 800w, ${name}.webp 1600w`, src: `${name}.webp` });
            return { picture, q: 0 };
        });
        frame.prepend(...seas.map(sea => sea.picture));
        // links to a strength lead to the frame instead of to the card, which lies in it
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
        const fits = measure();
        const asked = named();
        settle(asked < 0 ? n : asked);
        called = asked >= 0;
        const listening = new AbortController(), { signal } = listening;
        index.addEventListener('click', choose, { signal });
        frame.addEventListener('touchstart', touch, { signal, passive: true });
        frame.addEventListener('touchend', swipe, { signal, passive: true });
        addEventListener('hashchange', arrive, { signal });
        const sizes = new ResizeObserver(sized);
        sizes.observe(stage);
        const stop = tools.scene(track, {
            leave() { time = 0; called = false; },              // whoever comes back has all the time again
            frame({ dt, box }) { follow(dt, box); },
            rest() { settle(at); },
        });
        undoStage = () => {
            cancelAnimationFrame(calmDown);
            stop();
            sizes.disconnect();
            listening.abort();
            seas.forEach(sea => sea.picture.remove());
            index.remove();
            spots.forEach((spot, i) => { spot.remove(); cards[i].id = spot.id; });
            ships.forEach(ship => { ship.shown = undefined; ship.picture.style.removeProperty('opacity'); ship.picture.style.removeProperty('visibility'); });
            words.forEach(one => one.classList.remove('is-on'));
            track.classList.remove('is-in-turn', 'is-fresh');
            frame.classList.remove('is-filled');
            track.style.removeProperty('--picture');
            ready.fill(false);
            links = [];
            undoStage = null;
        };
        if (!fits) undoStage();
    }

    /* ---------- another window, motion switched, another language: the reader stays at the same strength ---------- */
    let settling = 0;
    function keep(go) {                                         // go: the way that is missing (px)
        const page = document.documentElement;
        page.style.overflowAnchor = 'none';                     // the browser's own correction would come on top of this one
        const move = () => { const more = go(); if (Math.abs(more) > 1) scrollTo({ top: scrollY + more, behavior: 'instant' }); };
        move();
        clearTimeout(settling);
        settling = setTimeout(() => { page.style.overflowAnchor = ''; }, 300);
        requestAnimationFrame(move);
    }
    const heading = section.querySelector('.section__head');
    function where() {
        if (heading.getBoundingClientRect().bottom > header()) return null;      // the heading or something further up: nothing moves there
        if (track.getBoundingClientRect().bottom < innerHeight * 0.4) return 'above';
        return undoStage ? at : Math.max(0, cards.findLastIndex(card => top(card) < innerHeight * 0.5));
    }
    function change() {                                         // from the frame to the cards or back
        const next = section.nextElementSibling, before = next ? top(next) : 0, spot = where(), n = typeof spot === 'number' ? spot : at;
        if (undoStage) undoStage(); else build(n);
        keep(() => {
            if (spot === null) return 0;
            if (spot === 'above') return next ? top(next) - before : 0;
            if (undoStage) return top(spots[0]) - header() - 16 - parseFloat(spots[0].style.scrollMarginTop);
            return top(cards[spot]) - header() - 24;
        });
    }
    function sized() { if (undoStage && sizeNow() !== size && !measure()) change(); }
    function arrange() { if (wanted() === Boolean(undoStage)) sized(); else change(); }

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

/**
 * The sections of the page, in the order of the page. Every part registers itself with CompanyMotion.section (js/motion.js):
 * it is set up when motion is on and undone when the visitor stops it. Without it the page is complete and still.
 */

// ==================== ceo ====================
/* CEO message: while the sentence comes up the screen its words turn from grey to ink, one after the other. */
CompanyMotion.section('ceo', (section, tools) => {
    const quote = section.querySelector('.ceo__quote');
    const text = quote?.textContent.trim().replace(/\s+/g, ' ');
    if (!text) return undefined;

    const GREY = [98, 110, 120];                            // 4.7:1 on the pale ground
    const INK = [15, 36, 41];                               // --ink
    const SOFT = 3.5;                                       // so many words are on their way at the same time
    const words = text.split(' ').map(word => {
        const span = document.createElement('span');
        span.textContent = word;
        return span;
    });
    quote.replaceChildren(...words.flatMap((span, i) => (i ? [' ', span] : [span])));

    let shown = [];
    const paint = share => words.forEach((span, i) => {
        const x = tools.clamp((share * (words.length + SOFT) - i) / SOFT);
        const ink = Math.round(x * x * (3 - 2 * x) * 100) / 100;
        if (shown[i] === ink) return;
        shown[i] = ink;
        span.style.color = ink === 1 ? '' : `rgb(${GREY.map((g, k) => Math.round(g + (INK[k] - g) * ink)).join(' ')})`;
    });

    // finished before the sentence reaches the place where it is read when the menu leads here
    const stop = tools.scene(quote, {
        delay: 0.3,
        frame: ({ through }) => paint(tools.clamp((through - 0.13) / 0.34)),
        rest: () => paint(1),
    });
    return () => {
        stop();
        if (quote.contains(words[0])) quote.textContent = text;     // after a language change the new sentence is already there
    };
});

// ==================== fleet ====================
// Fleet, below the stage: the bar grows, the two category ships sail to their place, a name in the register calls that vessel on the stage.
CompanyMotion.section('fleet', (element, { once, play, hold, rise }) => {
    const bar = element.querySelector('.fleet-bar');
    if (bar) {
        const parts = [...bar.children];
        once(bar, () => {
            play(parts[0], { scaleX: [0, 1], duration: 1100, ease: 'inOut(2)' });
            play(parts[1], { scaleX: [0, 1], duration: 1500, delay: 900, ease: 'out(3)' });
        }, () => hold(parts, 'transform', 'scaleX(0)'));
    }

    // ahead, the way her bow points (both to the right), and she loses way
    element.querySelectorAll('.fleet__cat').forEach((panel, i) => {
        const ship = panel.querySelector('.fleet__cat-media img');
        const run = () => play(ship, { x: [-panel.offsetWidth * 0.075, 0], opacity: { from: 0, to: 1, duration: 1000, ease: 'out(2)' }, duration: 1600, delay: i * 260, ease: 'out(3)' });
        once(panel.querySelector('.fleet__cat-media'), run, () => hold([ship], 'opacity', '0'));
    });

    rise(element.querySelectorAll('.fleet__table-wrap > *'), 120);
    rise(element.querySelectorAll('.nb'));
    rise(element.querySelectorAll('.owner'), 110);

    const register = element.querySelector('#vesselBody');
    const show = event => {
        const name = event.target.closest('button.vessel-ship__name')?.textContent;
        if (!name) return;
        const pick = [...element.querySelectorAll('.fleet-stage__pick')].find(button => button.querySelector('span').textContent === name);
        if (!pick) return;
        pick.click();
        pick.focus({ preventScroll: true });
        const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 0;
        scrollTo({ top: element.querySelector('#fleetStage').getBoundingClientRect().top + scrollY - nav });
    };
    register?.addEventListener('click', show);
    return () => register?.removeEventListener('click', show);
});

// ==================== commitment ====================
/* Operation framework: the ship on her night watch under northern lights. She only ever moves ahead, a little with time and a
   little with the page. The finished picture has the same framing: both are laid over the box like object-fit: cover around the
   ship's place (css: object-position). */
CompanyMotion.section('commitment', (section, tools) => {
    const upright = matchMedia('(max-aspect-ratio: 1/1)');
    // place of the ship and the horizon (shares of the box), her length (share of the picture's width), shape of the picture, size of the sky picture
    const WIDE = { x: 0.53, y: 0.44, length: 0.62, ratio: 16 / 9, k: 1 };
    const TALL = { x: 0.47, y: 0.34, length: 0.68, ratio: 780 / 1200, k: 1.62 };
    const RANGE = 0.1;                                      // of the picture's width: the most she sails ahead
    let ahead = 0, clock = 0, seen = null;
    function sail({ t, through }) {
        if (seen === null || through < 0.005 || through > 0.995) ahead = 0;          // off the screen: back to her first place
        else ahead += (1 - ahead) * (1 - Math.exp(-Math.max(t - clock, 0) / 70 - Math.max(through - seen, 0) * 1.2));
        [clock, seen] = [t, through];
        return ahead * RANGE;
    }
    const undo = window.SeaScene.mount(section.querySelector('.sea-box'), {
        tools,
        ship: 'young-shin/beam',
        scene: { light: [1.2, 1.2, 1.17], aurora: 0.7 },    // a little more light on her and less in the sky than on the fleet stage: here the words come first
        view(now) {
            const { W, H, meta } = now;
            const place = upright.matches ? TALL : WIDE;
            const width = Math.max(W, H * place.ratio);
            const x = W * place.x;
            return { cx: x + sail(now) * width, skyX: x + (0.5 - place.x) * width, hy: H * place.y, f: place.length * width / (meta.rect[2] - meta.rect[0]), k: place.k };
        },
    });

    tools.rise(section.querySelectorAll('.stats-dark__card'));
    return undo;
});

// ==================== services ====================
/**
 * Services: SJ COLOMBO passes by. The page moves her from the left to the right through a sticky stage; she stops four times, and at
 * every stop the words of one service stand in the free sky and one part of her is marked. In the end the sea turns into paper and
 * her drawing remains. The names of the four services stay at the lower edge all the way: they show how far the page is and lead there.
 *
 * The section above is a night watch. Its night lies over the stage while that comes up the screen, and lifts; the last of it goes up
 * with the page.
 *
 * The sea is live (js/sea-scene.js); below it lie a picture of the same sea and the same ship at the same place, for the time until
 * it is ready and for machines without WebGL2. Motion off, a low window or words that do not fit: the plain layout of sections.css.
 */
let servicesRun = null;                                         // a change of language finds the stage as it is and only changes its words
CompanyMotion.section('services', (section, tools) => {
    if (servicesRun?.leaving) return servicesRun.goOn();
    const stage = section.querySelector('.services__stage');
    const box = stage.querySelector('.sea-box');
    const blocks = () => [stage.querySelector('.section__head'), ...stage.querySelectorAll('.service')];
    let words = blocks();
    const index = stage.querySelector('.services__index');
    const links = [...index.children];
    if (words.length < 5) return;

    // The ship as seen from the side, in ship lengths around the middle of the picture (tangents, camera one ship length away).
    const RECT = [-0.5158, -0.1830, 0.5201, 0.0330];
    const WATER = 0.0202;                                       // waterline below the horizon
    const HIGH = 0.203;                                         // top of the mast above the waterline
    const at = share => share * 1.0026 - 0.5026;                // 0 stern … 1 bow
    const PARTS = [null, { u: 0.1323, v: -0.0835, item: 0 }, { u: -0.3968, v: -0.0530 }, { u: -0.4855, v: -0.0420 }];      // crane, accommodation, free-fall lifeboat
    const SMALL = [null, { u: 0.1323, v: -0.0835 }, { u: -0.3680, v: -0.0865 }, { u: -0.4855, v: -0.0420 }];

    // What stands up from her deck: from, to, top. No words are in the sky where one of these is.
    const MASTS = [[0.460, 0.482, -0.086], [0.122, 0.324, -0.1135], [-0.206, -0.004, -0.1135], [-0.406, -0.364, -0.172], [-0.448, -0.342, -0.1503], [-0.502, -0.448, -0.062]];      // foremast, two pairs of cranes, mast, accommodation, lifeboat

    // Way of the page in screen heights: she lies at a stop from a to b.
    const STOPS = [[-0.3, 0.34], [1.2, 1.9], [3.3, 4], [4.35, 4.9]];
    const GONE = 5.45;                                          // her stern has left the picture: she and her drawing are never seen together
    const PAPER = [5.35, 5.92];
    const DRAWN = 5.5;
    const TRAVEL = 8.3;                                         // way enough for the pen to finish while the paper stands
    const PALE = PAPER[0] + 0.1;                                // the sky grows pale: the white words go
    const TURN = (PAPER[0] + PAPER[1]) / 2;                     // the sea is half paper: the words of the last service come
    const EARLY = 0.4;                                          // seconds: words that go are gone when a crane or the mast comes
    const SPOT = [0.22, 1.5, 3.6, 4.6, 6.5];                    // the way to each block, for links and for a change of the layout
    section.style.setProperty('--screens', TRAVEL + 1);

    let W = 1, H = 1, f = 1, water = 0, keys = [], lines = [], small = false;
    let undoStage = null, shown = -1, lit = -1, paper = 0, veil = 0, night = 0, liveFor = 0, clock = 0, place = 0, speed = 0, inside = false;      // clock: of the live sea; place: p of this moment; speed: screens per second
    let full = [], name = [];                                   // the way on which each block, and at least its name, stands in the sky
    const NIGHT = [[10, 0.55], [38, 0.8], [40, 1.15]];          // red, green, blue of the veil at night; how early in the morning each of them fades
    const soft = x => { const y = tools.clamp(x); return y * y * (3 - 2 * y); };

    /* ---------- the plain layout and the stage ---------- */
    // The stage is measured in svh: the address bar of a phone, which comes and goes, must not change the layout.
    const lowest = () => {
        const rod = document.createElement('i');
        rod.style.cssText = 'position:fixed;top:0;height:100svh;visibility:hidden';
        document.body.append(rod);
        const high = rod.offsetHeight;
        rod.remove();
        return high || innerHeight;
    };
    const wanted = () => tools.isOn() && lowest() >= 600;
    function fits() {                                           // words must end above the deck
        const low = Math.max(...words.slice(0, 4).map(one => one.offsetTop + one.offsetHeight));
        const high = stage.clientHeight;
        return low < high * (innerWidth < 1000 ? 0.8 : high < 700 ? 0.77 : 0.72);
    }

    function measure() {
        W = stage.clientWidth;
        H = stage.clientHeight;
        small = W < 1000;
        const pad = parseFloat(getComputedStyle(section.querySelector('.container')).paddingLeft);
        const left = Math.max(0, W / 2 - 760) + pad;
        section.style.setProperty('--air', `${Math.round(small ? Math.min(22, H * 0.026) : H * 0.045)}px`);
        section.style.setProperty('--gap', `${Math.round(small ? 10 : Math.min(18, H * 0.016))}px`);
        const [head, technical, crew, shqe] = words;
        if (small) {
            const low = Math.max(...words.slice(1, 4).map(one => one.offsetTop + one.offsetHeight));
            water = H * 0.9;
            f = tools.clamp((water - low - 14) / HIGH, 1.9 * W, 4.2 * W);
        } else {
            water = H * 0.86;
            f = Math.min(2.5 * W, 4 * H);
            technical.style.setProperty('--wide', `${Math.min(440, 0.126 * f - 56)}px`);        // the sky between two cranes
            crew.style.setProperty('--wide', `${Math.min(500, 0.4 * W)}px`);
            shqe.style.setProperty('--wide', `${Math.min(500, 0.5 * W - left - 40)}px`);
        }
        const put = (share, x) => x - at(share) * f;            // middle of the ship when this part stands at x
        const middle = part => W / 2 - part.u * f;
        const places = small
            ? [put(1, 0.72 * W), ...SMALL.slice(1).map(middle)]
            : [put(0.81, 0.03 * W), put(0.497, left - (W < 1200 ? 18 : 32)), put(0, left + crew.offsetWidth + 24), put(0, 0.5 * W)];
        section.style.setProperty('--low', `${Math.max(...words.slice(0, 4).map(one => one.offsetTop + one.offsetHeight))}px`);      // the deeper blue of the sky reaches down to here (css: --azure)
        const slip = 0.022 * W;                                  // she never lies quite still
        keys = STOPS.flatMap(([a, b], i) => [[a, places[i] - slip / 2, slip / (b - a)], [b, places[i] + slip / 2, slip / (b - a)]]);
        const last = put(0, W * 1.04);
        keys.push([GONE, last, (last - keys.at(-1)[1]) / (GONE - keys.at(-1)[0])]);

        // where the leader may start: the right ends of the lines of the list
        const base = stage.getBoundingClientRect();
        lines = words.map((one, i) => {
            if (!PARTS[i]) return [];
            const range = document.createRange(), found = [];
            one.querySelectorAll('.service__features li').forEach((li, item) => {
                range.selectNodeContents(li);
                for (const r of range.getClientRects()) if (r.width > 4) {
                    const x = r.right - base.left, y = (r.top + r.bottom) / 2 - base.top, same = found.find(o => Math.abs(o.y - y) < 6);
                    if (same) same.x = Math.max(same.x, x); else found.push({ x, y, item });
                }
            });
            return found;
        });
        for (const i of [1, 2, 3]) lead(marks[i], i);
        plan();
        const { ship, shade, calm } = picture;
        ship.style.width = shade.style.width = `${((RECT[2] - RECT[0]) * f).toFixed(1)}px`;
        shade.style.height = `${(0.03 * f).toFixed(1)}px`;
        calm.style.height = `${Math.max(H, (water - WATER * f) / (small ? 0.895 : 0.779)).toFixed(1)}px`;       // horizon of the picture on the horizon of the sea
        sign(base);
    }
    // The company's logo stands between the words and the cranes, over the middle of the ship.
    function sign(base) {
        const { logo, drawing } = picture, ship = drawing.getBoundingClientRect(), range = document.createRange(), SHAPE = 149 / 1200;
        const low = Math.max(...[...words[4].querySelectorAll('h3, p, li')].flatMap(one => { range.selectNodeContents(one); return [...range.getClientRects()].map(r => r.bottom); }));
        const deck = ship.top + 0.34 * ship.height, room = deck - low;              // tops of the cranes
        const wide = Math.min(500, (small ? 0.64 : 0.36) * ship.width, (room - 32) / SHAPE), high = wide * SHAPE;
        logo.style.cssText = `width: ${wide.toFixed(1)}px; height: ${high.toFixed(1)}px; transform: translate(${(ship.left + (ship.width - wide) / 2 - base.left).toFixed(1)}px, ${(deck - high - Math.min(90, (room - high) * 0.42) - base.top).toFixed(1)}px); visibility: ${wide > 140 ? '' : 'hidden'}`;
    }
    // from the line that names the part straight to the ring; where other words are in the way, from the nearest line
    function lead(mark, i) {
        const part = (small ? SMALL : PARTS)[i];
        const y = water - WATER * f + part.v * f;
        const near = lines[i].reduce((best, one) => (Math.abs(one.y - y) < Math.abs(best.y - y) ? one : best), lines[i][0]);
        const named = lines[i].findLast(one => one.item === part.item), end = middleAt(STOPS[i][0]) + part.u * f;
        const free = named && lines[i].every(one => one.y <= named.y || one.x < named.x + 12 || named.y + (y - named.y) * (one.x + 6 - named.x - 18) / (end - named.x - 18) < one.y - 14);
        const line = free ? named : near;
        mark.part = part;
        mark.from = small || !line ? null : { x: line.x + 18, y: line.y };
        mark.up = small ? Math.min(56, y - 13 - (words[i].offsetTop + words[i].offsetHeight) - 10) : 0;
    }

    // Words stay as long as the sky behind them is free. When a crane or her mast comes, the list goes first; the name is small and stays
    // longer. Where two blocks have the same free sky, one gives way to the other half way between the two stops.
    function plan() {
        const base = stage.getBoundingClientRect(), hy = water - WATER * f, range = document.createRange();
        const sky = (one, inner, i) => {
            const found = [...one.querySelectorAll(inner)].flatMap(part => { range.selectNodeContents(part); return [...range.getClientRects()]; }).filter(r => r.width > 4);
            const left = Math.min(...found.map(r => r.left)) - base.left - 6, right = Math.max(...found.map(r => r.right)) - base.left + 10, low = Math.max(...found.map(r => r.bottom)) - base.top + 8;
            const free = s => MASTS.every(([a, b, top]) => hy + top * f > low || middleAt(s) + b * f < left || middleAt(s) + a * f > right);
            const first = i ? STOPS[i - 1][1] : -1, last = i < 3 ? STOPS[i + 1][0] : TURN;
            let from = STOPS[i][0] - 0.06, to = STOPS[i][1] + 0.06;
            while (from > first && free(from - 0.02)) from -= 0.02;
            while (to < last && free(to + 0.02)) to += 0.02;
            return [from, to];
        };
        full = words.slice(0, 4).map((one, i) => sky(one, '.eyebrow, h2, h3, p, li', i));
        name = words.slice(0, 4).map((one, i) => sky(one, '.eyebrow, h2, h3', i));
        for (const i of [1, 2, 3]) {
            const [last, next] = [full[i - 1], full[i]], half = (STOPS[i - 1][1] + STOPS[i][0]) / 2;
            if (last[1] >= next[0]) last[1] = next[0] = name[i - 1][1] = name[i][0] = tools.clamp(half, next[0], last[1]);
            else {
                name[i - 1][1] = tools.clamp(name[i - 1][1], last[1], next[0]);
                name[i][0] = tools.clamp(name[i][0], last[1], next[0]);
                if (name[i - 1][1] > name[i][0]) name[i - 1][1] = name[i][0] = tools.clamp(half, name[i][0], name[i - 1][1]);
            }
        }
        full[0][0] = name[0][0] = -Infinity;
        full[3][1] = name[3][1] = PALE;
        full[4] = name[4] = [TURN, Infinity];
    }
    const reading = s => Math.max(0, name.findLastIndex(([from]) => s >= from));      // the block the page belongs to

    /* ---------- where she is ---------- */
    function middleAt(s) {                                      // soft curve through the stops (cubic Hermite)
        if (s <= keys[0][0]) return keys[0][1];
        const k = keys.findIndex(key => key[0] > s);
        if (k < 0) { const end = keys.at(-1); return end[1] + (s - end[0]) * end[2]; }
        const [[a, x, v], [b, z, w]] = [keys[k - 1], keys[k]];
        const d = b - a, t = (s - a) / d, q = t * t, c = q * t;
        return x * (2 * c - 3 * q + 1) + v * d * (c - 2 * q + t) + z * (3 * q - 2 * c) + w * d * (c - q);
    }
    function pose(p, t) {
        const s = p * TRAVEL;
        return { s, x: middleAt(s), heave: 0.16 * Math.sin(t * 0.72), hy: water - WATER * f };
    }

    /* ---------- drawing ---------- */
    const L = 188.4;
    const make = html => { const holder = document.createElement('div'); holder.innerHTML = html; return holder.firstElementChild; };
    let picture = null, marks = [], done = [];
    function show(p, t) {
        const { s, x, heave, hy } = pose(p, t);
        const ahead = s + tools.clamp(speed * EARLY, -0.5, 0.5), low = Math.min(s, ahead), high = Math.max(s, ahead);
        const now = night > 0.5 && s < 0.4 ? -1 : name.findIndex(([a, b]) => low >= a && high < b);      // at night the rim of the section above lies over them
        if (now !== shown) {
            shown = now;
            words.forEach((one, i) => one.classList.toggle('is-on', i === now));
        }
        if (now >= 0) words[now].classList.toggle('is-name', low < full[now][0] || high >= full[now][1]);
        const part = now > 0 && now < 4 && s > STOPS[now][0] - 0.12 && s < STOPS[now][1] + 0.05 ? now : -1;
        if (part !== lit) {
            lit = part;
            marks.forEach((mark, i) => { mark?.ring.classList.toggle('is-on', i === lit); mark?.leader.classList.toggle('is-on', i === lit); });
        }
        links.forEach((link, i) => {
            const [from, to] = [name[i + 1][0], name[i + 2]?.[0] ?? TRAVEL];
            const part = tools.clamp((s - from) / (to - from)).toFixed(3);
            if (part === done[i]) return;
            done[i] = part;
            link.style.setProperty('--done', part);
            const here = part > 0 && (part < 1 || i === 3);
            link.classList.toggle('is-on', here);
            if (here) link.setAttribute('aria-current', 'true'); else link.removeAttribute('aria-current');
        });
        paper = tools.clamp((s - PAPER[0]) / (PAPER[1] - PAPER[0]));
        paper *= paper * (3 - 2 * paper);
        picture.sheet.style.opacity = paper.toFixed(3);
        // the row of names goes with the sea and comes back in ink on the paper
        const ink = paper > 0.48;
        index.classList.toggle('is-ink', ink);
        index.style.opacity = (ink ? soft((paper - 0.52) / 0.44) : 1 - soft(paper / 0.44)).toFixed(3);
        // the pen draws it (js/pen.js); without the pen it is uncovered from the stern to the bow
        const penned = window.ShipPen?.follow(picture.drawing, { s, from: DRAWN, to: TRAVEL - 0.15, paper, words: words[4] });
        picture.drawing.classList.toggle('is-drawn', !penned && (s > DRAWN || (paper > 0.02 && picture.drawing.classList.contains('is-drawn'))));
        const lift = heave / L * f;
        marks.forEach((mark, i) => {
            if (!mark || Math.abs(i - (now < 0 ? i : now)) > 1) return;
            const mx = x + mark.part.u * f, my = hy + mark.part.v * f - lift;
            mark.ring.style.transform = `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0)`;
            const from = mark.from ?? { x: mx, y: my - 13 - Math.max(mark.up, 0) };
            const turn = Math.atan2(my - from.y, mx - from.x), long = Math.max(0, Math.hypot(my - from.y, mx - from.x) - 13);
            mark.leader.style.transform = `translate3d(${from.x.toFixed(2)}px, ${from.y.toFixed(2)}px, 0) rotate(${turn.toFixed(5)}rad) scaleX(${(long / 100).toFixed(5)})`;
        });
        if (!picture.calm.classList.contains('is-covered')) {
            picture.ship.style.transform = `translate3d(${(x + RECT[0] * f).toFixed(2)}px, ${(hy + RECT[1] * f).toFixed(2)}px, 0)`;
            picture.shade.style.transform = `translate3d(${(x + RECT[0] * f).toFixed(2)}px, ${(hy + WATER * f - 1).toFixed(2)}px, 0)`;
        }
    }

    // The night of the section above. The veil takes the light from the whole stage, first the warm colours; the rim goes up with the page.
    function dawn(dt) {
        const a = -section.getBoundingClientRect().top / H, goal = 1 - soft((a + 0.85) / 0.85);
        veil = dt ? veil + (goal - veil) * (1 - Math.exp(-dt / 0.2)) : goal;
        veil = veil < 0.002 ? 0 : veil;
        const rim = 1 - soft((a + 0.1) / 0.32);
        night = Math.max(veil, rim);
        const { dusk, rise } = picture;
        dusk.style.visibility = veil ? '' : 'hidden';
        dusk.style.backgroundColor = `rgb(${NIGHT.map(([dark, bend]) => Math.round(255 + (dark - 255) * veil ** bend)).join(' ')})`;
        rise.style.opacity = rim.toFixed(3);
    }

    // All at once at the right place, without the slow changes: when the stage is built, when its words are in another language.
    let calmDown = 0;
    function settle() {
        const area = section.getBoundingClientRect();
        section.classList.add('is-fresh');
        place = tools.clamp(-area.top / Math.max(area.height - innerHeight, 1));
        speed = 0;
        dawn(0);
        show(place, clock);
        cancelAnimationFrame(calmDown);
        calmDown = requestAnimationFrame(() => { calmDown = requestAnimationFrame(() => section.classList.remove('is-fresh')); });
    }

    function build() {
        section.classList.add('is-voyage', 'is-fresh');
        // links to a service lead to its place on the way instead of to the block, which lies on the stage
        const spots = words.slice(1).map((one, i) => {
            const spot = make('<span class="services__spot"></span>');
            spot.id = one.id;
            spot.style.top = `${SPOT[i + 1] * 100}svh`;
            one.removeAttribute('id');
            return spot;
        });
        section.append(...spots);
        done = [];
        const calm = make(`<div class="services__calm" aria-hidden="true"><picture><source media="(max-width: 999px)" srcset="images/sections/services-sea-s.webp"><img src="images/sections/services-sea.webp" alt="" loading="lazy" decoding="async"></picture>
            <i></i><img class="services__ship" src="images/sections/ship-side${innerWidth < 1000 ? '-s' : ''}.webp" width="4800" height="1001" alt="" loading="lazy" decoding="async"></div>`);
        const dusk = make('<div class="services__night" aria-hidden="true"></div>');
        const sheet = make(`<div class="services__paper" aria-hidden="true"><div class="services__drawing"><img src="images/sections/ship-lines.webp" width="3000" height="577" alt="" loading="lazy" decoding="async"><div class="services__colour"><img src="images/sections/ship-side${innerWidth < 1000 ? '-s' : ''}.webp" width="4800" height="1001" alt="" loading="lazy" decoding="async"></div></div>
            <div class="services__logo"><i></i><img src="images/brand/samjoo-logo.webp" width="1200" height="149" alt="" loading="lazy" decoding="async"></div></div>`);
        sheet.querySelector('.services__colour img').addEventListener('error', event => { event.target.remove(); sheet.firstElementChild.classList.add('is-plain'); });
        sheet.querySelector('.services__logo > img').addEventListener('error', event => event.target.remove());
        box.append(calm);
        box.after(sheet, dusk);
        marks = PARTS.map(part => {
            if (!part) return null;
            const mark = { ring: make('<i class="services__ring" aria-hidden="true"></i>'), leader: make('<i class="services__leader" aria-hidden="true"></i>') };
            sheet.before(mark.leader, mark.ring);
            return mark;
        });
        const rise = make('<div class="services__rim" aria-hidden="true"></div>');
        stage.after(rise);
        picture = { calm, sheet, dusk, rise, drawing: sheet.firstElementChild, logo: sheet.lastElementChild, ship: calm.querySelector('.services__ship'), shade: calm.querySelector('i') };
        measure();
        measure();                                              // the first pass sets the widths of the words
        shown = lit = -1;
        settle();
        const sizes = new ResizeObserver(() => { measure(); show(place, clock); });
        sizes.observe(stage);
        document.fonts?.ready.then(() => { if (picture?.calm === calm) measure(); });

        const beam = window.FLEET_SHIPS?.['sj-colombo']?.beam;
        const sea = beam && window.SeaScene?.mount(box, {
            tools, ship: 'sj-colombo/beam', track: section, delay: 0.3,
            meta: { ...beam, psi: 90, flip: 0, dist: 1, hc: WATER, rect: RECT, wx: [-0.5026, 0.5], wy: Array(72).fill(WATER), grid: undefined },
            picture: large => `images/sections/ship-side${large ? '' : '-s'}.webp`,
            sky: 'images/sections/sky-day.webp',
            scene: { low: '#DCEAF0', deep: '#0A5468', body: '#2B9CAA', high: '#A9CBDD', foam: '#E4EFF1', wake: 0.5, wave: 0.55, caps: 0.2, sight: 30, wind: 5, speed: 0.6, sway: 0.6, spray: 0.3 },
            view({ t, p, W: w }) {
                clock = t;
                if (paper > 0.999) return null;
                const { x, heave, hy } = pose(p, t);
                // the camera stands still, the ship goes past it; what is moved is her near side
                return { cx: w / 2, hy, f, k: Math.max(hy / (0.42 * f), w * 1.02 / (1.4 * f)) * 1.01, state: { surge: (x - w / 2) / f * (1 - beam.B / beam.L), heave, trim: 0, roll: 0 } };
            },
        });
        const stop = tools.scene(section, {
            delay: 0.3,
            enter() { dawn(0); },
            leave() { inside = false; },
            frame({ dt, t, p, box: area }) {
                inside = area.top <= 0 && area.bottom > H * 0.5;
                dawn(dt);
                const live = box.querySelector('.sea-live');
                liveFor = live?.classList.contains('is-on') ? liveFor + dt : 0;
                picture.calm.classList.toggle('is-covered', liveFor > 2);
                if (dt) speed += ((p - place) * TRAVEL / dt - speed) * (1 - Math.exp(-dt / 0.08));
                place = p;
                show(p, live ? clock : t);
            },
            rest({ p }) {                                       // on paper and when motion stops: full daylight
                place = p;
                speed = 0;
                veil = night = 0;
                dusk.style.visibility = 'hidden';
                rise.style.opacity = '0';
                show(p, 0);
            },
        });
        return () => {
            cancelAnimationFrame(calmDown);
            stop();
            sea?.();
            sizes.disconnect();
            calm.remove();
            sheet.remove();
            dusk.remove();
            rise.remove();
            marks.forEach(mark => { mark?.ring.remove(); mark?.leader.remove(); });
            words.forEach(one => { one.classList.remove('is-on', 'is-name'); one.style.removeProperty('--wide'); });
            spots.forEach((spot, i) => { spot.remove(); words[i + 1].id = spot.id; });
            section.classList.remove('is-voyage', 'is-fresh');
            index.classList.remove('is-ink');
            index.style.removeProperty('opacity');
            picture = null;
            inside = false;
        };
    }

    /* ---------- changing the layout: the visitor stays at the same service ---------- */
    let put = null;                                             // the block to which the last change of the layout has brought him
    const away = spot => (spot ? top(words[spot]) - 120 : top(box));      // of a block from its place in the window, plain layout
    let seen = null;                                            // what he reads in the plain layout, noted while he scrolls
    const same = () => seen.W === innerWidth && seen.H === innerHeight;
    function where() {                                          // at a resize the page has already moved: the place he saw last counts
        if (undoStage && inside) return reading(place * TRAVEL);
        return undoStage || !seen || same() ? look() : seen.spot;
    }
    function look() {                                           // number of the block he reads; null: the section is not on the screen
        const area = section.getBoundingClientRect();
        if (area.bottom < innerHeight * 0.4) return 'above';
        if (area.top > innerHeight * 0.6) return null;
        if (undoStage) return 0;
        if (put !== null && Math.abs(away(put)) < innerHeight * 0.3) return put;
        let best = 0, line = -Infinity;                         // of two side by side the first one
        words.forEach((one, i) => { const { top } = one.getBoundingClientRect(); if (top < innerHeight * 0.55 && top > line + 4) [best, line] = [i, top]; });
        return best;
    }
    function change(on) {
        if (on) undoStage = build(); else { undoStage?.(); undoStage = null; }
        if (undoStage && !fits()) { undoStage(); undoStage = null; }
    }
    const note = () => { if (!undoStage) seen = { W: innerWidth, H: innerHeight, spot: look() }; };
    let settling = 0;
    const top = element => element.getBoundingClientRect().top;
    function keep(go) {                                         // go: brings the page to where it belongs
        const page = document.documentElement;
        page.style.overflowAnchor = 'none';                     // the browser's own correction would come on top of this one
        const move = () => {
            const way = go();
            if (Math.abs(way) > 1) scrollTo({ top: scrollY + way, behavior: 'instant' });
        };
        move();
        if (undoStage) settle();
        clearTimeout(settling);
        settling = setTimeout(() => { page.style.overflowAnchor = ''; }, 300);
        requestAnimationFrame(move);
    }
    function arrange() {
        const on = wanted();
        if (on === Boolean(undoStage)) return sized();
        const next = section.nextElementSibling;
        const spot = where(), before = next ? top(next) : 0;
        change(on);
        keep(() => (spot === null ? 0 : spot === 'above' ? (next ? top(next) - before : 0)
            : undoStage ? top(section) + SPOT[spot] * stage.offsetHeight
            : away(spot)));
        put = undoStage || typeof spot !== 'number' ? null : spot;
    }
    function sized() {                                          // another size of the window, the same stage: the same place on her way
        if (!undoStage || !inside || (stage.clientWidth === W && stage.clientHeight === H)) return;
        const way = place;
        measure();
        keep(() => top(section) + way * (section.offsetHeight - innerHeight));
    }
    function reword() {                                         // the same stage in another language
        words = blocks();
        if (!undoStage) return change(wanted());
        words.slice(1).forEach(one => one.removeAttribute('id'));
        measure();
        measure();
        if (!fits()) { undoStage(); undoStage = null; return; }
        shown = -1;
        settle();
    }
    change(wanted());                                           // nothing is measured before: the page must not move when it is rendered anew
    let gone = false;
    document.fonts?.ready.then(() => { if (!gone && !undoStage) arrange(); });      // the words may be lower with their own typeface
    document.addEventListener('companymotion', arrange);
    addEventListener('resize', arrange);
    addEventListener('scroll', note, { passive: true });
    const undo = () => {
        run.leaving = true;
        queueMicrotask(() => {                                  // set up again in the same moment: see goOn
            if (!run.leaving) return;
            gone = true;
            document.removeEventListener('companymotion', arrange);
            removeEventListener('resize', arrange);
            removeEventListener('scroll', note);
            undoStage?.();
            undoStage = null;
        });
    };
    const run = servicesRun = { leaving: false, goOn() { run.leaving = false; reword(); return undo; } };
    return undo;
});

// ==================== esg ====================
/* ESG: one picture runs on behind the three letters and drifts sideways while the page is scrolled. */
CompanyMotion.section('esg', (section, tools) => {
    const grid = section.querySelector('.esg__grid');
    const letters = [...section.querySelectorAll('.esg-col__mark')];
    const PICTURE = 2.33;           // width : height of images/sections/sea-sky.webp
    const DRIFT = 0.16;             // how far the picture moves, as a share of the row of letters
    const UPRIGHT = 0.48;           // which part of its height stands in the letters: 0 upper edge, 1 lower edge
    let places = [];
    let slack = 0;
    let at = 0.5;                   // how far it has moved

    function measure() {
        const left = grid.getBoundingClientRect().left;
        const boxes = letters.map(letter => letter.getBoundingClientRect());
        const stacked = boxes[2].left - left < 40;                                  // phones: the letters stand one below the other
        const row = stacked ? boxes[0].width * 2.2 : boxes[2].right - left;
        const width = Math.max(row * (1 + DRIFT), boxes[0].height * PICTURE);
        slack = row * DRIFT;
        places = boxes.map((box, i) => (stacked ? i * box.width * 0.6 : box.left - left));
        letters.forEach((letter, i) => {
            letter.style.backgroundSize = `${width.toFixed(1)}px auto`;
            letter.style.backgroundPositionY = `${UPRIGHT * 100}%`;
        });
    }
    const draw = share => { at = share; letters.forEach((letter, i) => { letter.style.backgroundPositionX = `${(-places[i] - slack * share).toFixed(2)}px`; }); };

    measure();
    const watch = new ResizeObserver(() => { measure(); draw(at); });
    watch.observe(grid);
    const stop = tools.scene(grid, {
        frame: ({ through, t }) => draw(0.1 + through * 0.8 + Math.sin(t * 0.11) * 0.08),
        rest: () => draw(0.5)
    });

    const columns = [...section.querySelectorAll('.esg-col')];
    if (columns[2].getBoundingClientRect().top > columns[0].getBoundingClientRect().top + 40) columns.forEach(column => tools.rise([column]));
    else tools.rise(columns, 160);

    return () => {
        stop();
        watch.disconnect();
        letters.forEach(letter => ['background-size', 'background-position'].forEach(name => letter.style.removeProperty(name)));
    };
});

// ==================== safety ====================
/* Safety: a marker goes round the ISM ring, one round in 14 seconds; the step it reaches stands in ink. */
CompanyMotion.section('safety', (section, tools) => {
    const cycle = section.querySelector('.safety-cycle');
    const ring = cycle.querySelector('.safety-ring');
    const steps = [...cycle.querySelectorAll('.safety-cycle__step')];
    const marks = [...ring.querySelectorAll('.safety-ring__mark')];
    const track = ring.querySelector('.safety-ring__track');
    const ROUND = 14;                                       // seconds
    const TRAIL = 0.24;                                     // length of the trail, as a share of the ring
    const LAYERS = 16;                                      // arcs on top of each other: the trail fades out towards its end
    const radius = track.r.baseVal.value;
    const length = 2 * Math.PI * radius;
    const make = (name, attributes) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', name);
        for (const key in attributes) node.setAttribute(key, attributes[key]);
        return node;
    };

    const turning = make('g', { display: 'none' });
    const trail = Array.from({ length: LAYERS }, (_, i) => {
        const part = length * TRAIL * (i + 1) / LAYERS;
        const arc = make('circle', { class: 'safety-ring__trail', r: radius, transform: 'rotate(-90)', 'stroke-dasharray': `${part} ${length - part}` });
        turning.append(arc);
        return { arc, part };
    });
    const head = make('circle', { class: 'safety-ring__head', r: 9 });
    turning.append(head);
    ring.append(turning);

    let active = -1;
    function mark(step) {
        if (step === active) return;
        active = step;
        [steps, marks].forEach(list => list.forEach((node, i) => node.classList.toggle('is-active', i === step)));
    }
    const stop = tools.scene(cycle, {
        frame: ({ t }) => {
            const turn = (t / ROUND) % 1;
            const angle = turn * 2 * Math.PI;
            if (active < 0) { cycle.classList.add('is-turning'); turning.removeAttribute('display'); }
            // the first round starts at the top without a trail behind it
            for (const { arc, part } of trail) arc.style.strokeDashoffset = part - turn * length;
            trail.forEach(({ arc, part }) => { arc.style.visibility = t / ROUND * length < part ? 'hidden' : ''; });
            head.setAttribute('transform', `translate(${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)})`);
            mark(Math.floor(turn * 4 + 0.06) % 4);
        },
        rest: () => {
            cycle.classList.remove('is-turning');
            turning.setAttribute('display', 'none');
            mark(-1);
        }
    });

    tools.rise(section.querySelectorAll('.safety-col'), 140);
    tools.rise([cycle]);

    return () => {
        stop();
        turning.remove();
        cycle.classList.remove('is-turning');
        mark(-1);
    };
});

// ==================== organization ====================
/**
 * Organisation: the lines of the tree. They are measured from box to box, grow from the CEO down to the teams when the chart
 * comes on the screen, and the way from a division or team up to the CEO stands out under the pointer or the keyboard.
 */
CompanyMotion.section('organization', (section, tools) => {
    const chart = section.querySelector('.org');
    const ceo = chart?.querySelector('.org__box--ceo');
    if (!ceo) return;
    const SVG = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'org__lines');
    svg.setAttribute('aria-hidden', 'true');
    chart.prepend(svg);

    // one line per box below the CEO, drawn from the upper box to the lower one
    const links = [];
    const link = (from, to, up) => {
        const [line, strong] = ['', 'is-up'].map(name => {
            const path = document.createElementNS(SVG, 'path');
            path.setAttribute('pathLength', '1');
            if (name) path.setAttribute('class', name);
            return path;
        });
        const entry = { from, to, up, line, strong };
        links.push(entry);
        return entry;
    };
    chart.querySelectorAll('.org__branch').forEach(branch => {
        const division = branch.querySelector('.org__box--division');
        const upper = link(ceo, division, null);
        branch.querySelectorAll('.org__box--team').forEach(team => link(division, team, upper));
    });
    svg.append(...links.map(l => l.line), ...links.map(l => l.strong));

    const place = box => {
        let x = 0, y = 0;
        for (let e = box; e && e !== chart; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
        return { x, y, w: box.offsetWidth, h: box.offsetHeight };
    };
    function measure() {
        const upright = innerWidth <= 900;
        for (const { from, to, line, strong } of links) {
            const a = place(from), b = place(to);
            let d;
            if (upright) {
                const x = Math.round((a.x + b.x) / 2), y = b.y + b.h / 2, r = Math.min(10, b.x - x);
                d = `M${x} ${a.y + a.h}V${y - r}Q${x} ${y} ${x + r} ${y}H${b.x}`;
            } else {
                const x = a.x + a.w / 2, end = b.x + b.w / 2, y0 = a.y + a.h, y = Math.round((y0 + b.y) / 2), side = Math.sign(Math.round(end - x)), r = 12;
                d = side ? `M${x} ${y0}V${y - r}Q${x} ${y} ${x + side * r} ${y}H${end - side * r}Q${end} ${y} ${end} ${y + r}V${b.y}` : `M${x} ${y0}V${b.y}`;
            }
            line.setAttribute('d', d);
            strong.setAttribute('d', d);
        }
    }
    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(chart);

    // entrance: CEO, first lines, divisions, second lines, teams
    const first = links.filter(l => !l.up), second = links.filter(l => l.up);
    const boxes = [ceo, ...links.map(l => l.to)];
    const lines = links.map(l => l.line);
    const grow = (group, delay) => tools.play(group.map(l => l.line), { strokeDashoffset: [1, 0], duration: 460, delay, ease: 'inOut(1.7)' });
    const show = (group, delay) => tools.play(group, { opacity: [0, 1], duration: 520, delay, ease: 'inOut(1.7)' });
    tools.once(ceo, () => {
        lines.forEach(line => { line.style.strokeDasharray = '1 1'; });
        show([ceo], 0);
        grow(first, 60);
        show(first.map(l => l.to), 240);
        grow(second, 300);
        show(second.map(l => l.to), 480);
    }, () => {
        const undo = [tools.hold(boxes, 'opacity', '0'), tools.hold(lines, 'opacity', '0')];
        return () => undo.forEach(f => f());
    });

    // the way up to the CEO
    const listeners = new AbortController();
    const mark = target => { for (const l of links) l.strong.classList.toggle('is-strong', l === target || l === target?.up); };
    const focused = () => links.find(l => l.to === document.activeElement);
    for (const l of links) {
        l.to.tabIndex = 0;
        l.to.setAttribute('role', 'group');
        l.to.setAttribute('aria-label', l.to.querySelector('p').textContent);
        l.to.addEventListener('pointerenter', () => mark(l), { signal: listeners.signal });
        l.to.addEventListener('pointerleave', () => mark(focused()), { signal: listeners.signal });
        l.to.addEventListener('focus', () => mark(l), { signal: listeners.signal });
        l.to.addEventListener('blur', () => mark(null), { signal: listeners.signal });
    }
    return () => { listeners.abort(); sizes.disconnect(); svg.remove(); };
});

// ==================== history ====================
/**
 * History: SJ COLOMBO, seen from straight above, sails down the years with the page. Her line is drawn from the first year to her
 * stern; the years her bow has reached are in ink. Motion off: she lies beside the first row, the whole line is drawn.
 */
CompanyMotion.section('history', (section, tools) => {
    const list = section.querySelector('.timeline');
    const rows = [...(list?.querySelectorAll('.tl__row') ?? [])];
    if (!rows.length) return;
    const way = document.createElement('div');
    way.className = 'tl__way';
    way.setAttribute('aria-hidden', 'true');
    way.innerHTML = `<i class="tl__course"></i><i class="tl__track"></i>${'<i class="tl__mark"></i>'.repeat(rows.length)}
        <div class="tl__ship"><canvas class="tl__wake"></canvas><img src="images/sections/ship-from-above.webp" width="210" height="1216" alt="" loading="lazy" decoding="async"></div>`;
    list.append(way);
    const track = way.querySelector('.tl__track');
    const ship = way.querySelector('.tl__ship');
    const hull = ship.querySelector('img');
    const wake = way.querySelector('.tl__wake');
    const marks = [...way.querySelectorAll('.tl__mark')];
    let water = null, drawn = null, scale = 1;
    let height = 1, length = 1, first = 0, last = 0, years = [];      // years: where each row's year stands, px from the top
    let stern = null, speed = 0;

    // Water beside and behind her: a pale trail (sea), foam that lies still on the water (tile), bow waves that go with her (sea).
    const layer = (w, h) => {
        const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil(w * scale), height: Math.ceil(h * scale) });
        const pen = canvas.getContext('2d');
        pen.scale(scale, scale);
        pen.lineCap = 'round';
        return { canvas, pen };
    };
    function prepareWake(W, beam) {
        const m = W / 2, b = beam / 2, unit = beam / 70;
        const trail = Math.round(length * 1.3), H = Math.round(trail + length + 14 * unit);      // stern at y = trail
        const mix = (from, to, k) => from + (to - from) * tools.clamp(k);
        let seed = 7;
        const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        scale = Math.min(devicePixelRatio || 1, 2);

        const sea = layer(W, H);
        for (let y = 0; y < H; y++) {
            const back = (trail - y) / trail, bow = (trail + length - y) / (20 * unit);          // back: 0 at the stern, 1 at the end of the trail
            const half = back > 0 ? mix(b * .8, b * 1.4, back) : Math.min(mix(b * .8, b + 2 * unit, (y - trail) / (length * .16)), b * Math.sqrt(tools.clamp((bow + 1) / 3)) + 2 * unit);
            const soft = Math.min(half, (back > 0 ? mix(6, 20, back) : 6) * unit);
            const depth = back > 0 ? .34 * (1 - back) ** 1.25 : mix(.34, .22, (y - trail) / (length * .12)) * tools.clamp(bow + 1);
            const across = sea.pen.createLinearGradient(m - half - soft, 0, m + half + soft, 0);
            [0, soft / (half + soft), 1 - soft / (half + soft), 1].forEach((at, i) => across.addColorStop(at, `rgb(43 168 181 / ${i === 1 || i === 2 ? depth : 0})`));
            sea.pen.fillStyle = across;
            sea.pen.fillRect(0, y, W, 1);
        }
        for (let i = 0; i < 40; i++) for (const side of [-1, 1]) {
            const k = (i + random() * .8) / 40, y = trail + length - 20 * unit - k * length * 1.75;
            const x = m + side * (b * .9 + (m - b * .9 - 8 * unit) * k ** .8);
            const reach = (24 + 34 * k + 14 * random()) * unit;
            sea.pen.strokeStyle = `rgb(43 168 181 / ${(.2 * (1 - k) ** .7 * (.5 + .5 * random())).toFixed(3)})`;
            sea.pen.lineWidth = (1.5 + 3 * random()) * unit;
            sea.pen.beginPath();
            sea.pen.moveTo(x - side * 1.5 * unit, y + reach * .7);
            sea.pen.quadraticCurveTo(x + side * 1.5 * unit, y + reach * .1, x + side * 6 * unit, y - reach * .5);
            sea.pen.stroke();
        }

        const size = Math.round(520 * unit), tile = layer(W, size);
        for (let i = 0; i < 420; i++) {
            const x = m + (random() + random() - 1) * b * 1.5, y = random() * size, long = (3 + 15 * random() ** 2) * unit, wide = (.6 + 1.9 * random() ** 2) * unit;
            tile.pen.strokeStyle = random() < .8 ? `rgb(255 255 255 / ${(.35 + .6 * random()).toFixed(2)})` : 'rgb(22 123 133 / .22)';
            tile.pen.lineWidth = wide;
            for (const turn of [-size, 0, size]) {
                tile.pen.beginPath();
                tile.pen.moveTo(x, y + turn);
                tile.pen.quadraticCurveTo(x + (random() - .5) * 7 * unit, y + turn + long / 2, x + (random() - .5) * 5 * unit, y + turn + long);
                tile.pen.stroke();
            }
        }
        wake.width = sea.canvas.width;
        wake.height = sea.canvas.height;
        Object.assign(wake.style, { width: `${W}px`, height: `${H}px`, top: `${-trail}px` });
        water = { sea: sea.canvas, tile: tile.canvas, size: tile.canvas.height, trail };
        drawn = null;
    }
    function drawWake(y) {
        if (y === drawn) return;
        drawn = y;
        const { sea, tile, size, trail } = water;
        const pen = wake.getContext('2d');
        if (!pen) return;
        pen.globalCompositeOperation = 'copy';
        pen.drawImage(sea, 0, 0);
        pen.globalCompositeOperation = 'source-atop';                                             // foam only where there is water
        for (let at = -((((y - trail) * scale) % size + size) % size); at < wake.height; at += size) pen.drawImage(tile, 0, at);
    }
    function measure() {
        height = list.offsetHeight;
        const beam = hull.offsetWidth;
        length = beam * 1216 / 210;
        first = 5;
        last = Math.max(first, height - length - 5);
        years = rows.map(row => { const year = row.querySelector('.tl__year'); return row.offsetTop + year.offsetTop - (year.offsetParent === row ? 0 : row.offsetTop) + year.offsetHeight / 2; });
        marks.forEach((mark, i) => { mark.style.top = `${years[i]}px`; });
        prepareWake(way.offsetWidth, beam);
    }
    function sail(y, turn, strength, all) {
        const bow = y + length;
        ship.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
        hull.style.transform = `rotate(${turn.toFixed(3)}deg)`;
        track.style.transform = `scaleY(${all ? 1 : ((y + length * .1) / height).toFixed(5)})`;
        wake.style.opacity = strength.toFixed(3);
        rows.forEach((row, i) => {
            const ahead = !all && years[i] > bow;
            row.classList.toggle('is-ahead', ahead);
            marks[i].classList.toggle('is-ahead', ahead);
        });
    }
    // Her middle is in the middle of the screen. She gathers way at the upper end and loses it at the lower one, on this share of the screen.
    const GATHERS = 0.2;
    const bend = (y, k) => (y <= -k ? 0 : y >= k ? y : (y + k) ** 2 / (4 * k));
    function target(through, H) {
        const y = through * (height + H) - H / 2 - length / 2, k = Math.min(H * GATHERS, (last - first) / 2 + 1);
        return tools.clamp(first + bend(y - first, k) - bend(y - last, k), first, last);
    }

    measure();
    const sizes = new ResizeObserver(measure);
    sizes.observe(list);
    if (!tools.isStill()) sail(first, 0, 0, false);
    const stop = tools.scene(list, {
        delay: .26,
        enter() { stern = null; speed = 0; },
        frame({ t, dt, through, H }) {
            const y = target(through, H);
            const now = stern === null || !dt ? 0 : Math.abs(y - stern) / dt;
            speed += (now - speed) * (1 - Math.exp(-dt / .7));
            drawWake(y);
            stern = y;
            sail(y, Math.sin(t * .55) * .7, Math.min(1, (y - first) / length) * (.7 + .3 * Math.min(1, speed / 260)), false);
        },
        rest() { sail(first, 0, 0, true); }
    });
    return () => { stop(); sizes.disconnect(); way.remove(); rows.forEach(row => row.classList.remove('is-ahead')); };
});

// ==================== contact ====================
/**
 * Contact: the three mail buttons lean a few pixels towards the mouse. Wide screens with a mouse only;
 * touch, keyboard and motion off leave them where they are. Idea: codrops/MagneticButtons (MIT), written anew on Anime.js.
 */
window.CompanyMotion?.section('contact', (section, tools) => {
    'use strict';
    const REACH = 36;       // px around a button in which it notices the mouse
    const MOST = 6;         // px it may move
    const mouse = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1025px)');
    const { createAnimatable } = window.anime ?? {};
    if (!createAnimatable) return () => {};

    const cards = [...section.querySelectorAll('.mailpick__card')].map(element => ({
        element, near: false, move: createAnimatable(element, { x: 700, y: 700, ease: 'out(4)' })
    }));
    const lean = (card, x, y) => { card.near = Boolean(x || y); card.move.x(x); card.move.y(y); };
    const rest = () => cards.forEach(card => { if (card.near) lean(card, 0, 0); });

    function follow(event) {
        if (event.pointerType !== 'mouse' || !mouse.matches || !tools.isOn()) return rest();
        for (const card of cards) {
            const box = card.element.getBoundingClientRect();
            const x = (event.clientX - box.left) / box.width * 2 - 1;       // -1…1 from edge to edge
            const y = (event.clientY - box.top) / box.height * 2 - 1;
            const inside = Math.abs(x) < 1 + REACH / box.width * 2 && Math.abs(y) < 1 + REACH / box.height * 2;
            if (inside) lean(card, tools.clamp(x, -1, 1) * MOST, tools.clamp(y, -1, 1) * MOST * .6);
            else if (card.near) lean(card, 0, 0);
        }
    }
    section.addEventListener('pointermove', follow, { passive: true });
    section.addEventListener('pointerleave', rest);
    document.addEventListener('companymotion', rest);
    return () => {
        section.removeEventListener('pointermove', follow);
        section.removeEventListener('pointerleave', rest);
        document.removeEventListener('companymotion', rest);
        cards.forEach(card => { card.move.revert(); card.element.style.removeProperty('transform'); });
    };
});

// ==================== directions ====================
/**
 * Directions: a position fix on each map. A line of latitude and a line of longitude run in from the sides over the map, cross at
 * the pin, a small ring closes there, then lines and ring go and the map is left alone. Once per map.
 *
 * The page scrolls over a map as over a picture: else Google covers the map with a dark sheet and a notice at every turn of the wheel.
 * A click takes the map in hand, until the page goes on or the mouse leaves it.
 */
(() => {
    'use strict';
    const TRAVEL = 1400;
    const RING = 2 * Math.PI * 26;
    const done = new Set();         // also remembered when the language changes

    function build() {
        const fix = document.createElement('div');
        fix.className = 'direction__fix';
        fix.setAttribute('aria-hidden', 'true');
        fix.innerHTML = `<i class="direction__lat"></i><i class="direction__lon"></i>
            <svg class="direction__ring" viewBox="0 0 56 56"><circle cx="28" cy="28" r="26" stroke-dasharray="${RING}" stroke-dashoffset="${RING}" transform="rotate(-90 28 28)"/></svg>`;
        return fix;
    }
    function idle(map) {
        const take = () => map.classList.remove('is-idle'), leave = () => map.classList.add('is-idle');
        const out = event => { if (event.pointerType === 'mouse') leave(); };
        leave();
        map.addEventListener('click', take);
        map.addEventListener('pointerleave', out);
        addEventListener('scroll', leave, { passive: true });
        return () => {
            map.classList.remove('is-idle');
            map.removeEventListener('click', take);
            map.removeEventListener('pointerleave', out);
            removeEventListener('scroll', leave);
        };
    }

    window.CompanyMotion?.section('directions', (section, tools) => {
        const undo = [];
        section.querySelectorAll('.direction').forEach((office, index) => {
            tools.rise([office.querySelector('.direction__info')]);

            const map = office.querySelector('.direction__map');
            undo.push(idle(map));
            if (done.has(index) || tools.isStill() || map.getBoundingClientRect().top < innerHeight) return;
            const fix = build();
            const part = name => fix.querySelector(`.direction__${name}`);
            const lines = [part('lat'), part('lon')];
            const jobs = [];
            const remove = () => fix.remove();
            lines.forEach(line => { line.style.opacity = '0'; });
            map.append(fix);

            // the ring sits in the middle of the map: the fix begins when that point is on the screen
            tools.once(part('ring'), () => {
                done.add(index);
                const start = { lat: -map.clientHeight / 2, lon: (index % 2 ? 1 : -1) * map.clientWidth / 2 };
                jobs.push(
                    tools.play(lines, { opacity: [0, 1], duration: 500, ease: 'inOut(1.7)' }),
                    tools.play(lines[0], { y: [start.lat, 0], duration: TRAVEL, ease: 'inOut(3)' }),
                    tools.play(lines[1], { x: [start.lon, 0], duration: TRAVEL, ease: 'inOut(3)' }),
                    tools.play(part('ring').firstElementChild, { strokeDashoffset: [RING, 0], duration: 700, delay: TRAVEL - 100, ease: 'inOut(2)' }),
                    tools.play(fix, { opacity: [1, 0], duration: 1100, delay: TRAVEL + 1000, ease: 'inOut(1.7)', onComplete: remove })
                );
            }, () => () => queueMicrotask(() => { if (!jobs.length) remove(); }));      // the page flew over it, or motion was stopped before
            undo.push(() => { jobs.forEach(job => job?.complete()); remove(); });
        });
        return () => undo.forEach(action => action());
    });
})();

// ==================== footer ====================
/* Footer: we see the ship from right astern, sailing away into the sunset. Horizon, sky and sea stay; only her distance grows,
   mostly with the page, a little with time. The finished picture has the same framing (css: object-position). */
CompanyMotion.section('footer', (footer, tools) => {
    const upright = matchMedia('(max-aspect-ratio: 1/1)');
    // place of the ship and the horizon (shares of the box), her breadth (share of the picture's width), shape of the picture
    const WIDE = { x: 0.54, y: 0.39, breadth: 0.18, ratio: 16 / 9 };
    const TALL = { x: 0.5, y: 0.26, breadth: 0.32, ratio: 780 / 1200 };
    const RANGE = 0.17;                                     // of her distance; 12 % smaller at the end of the page
    let away = 0, clock = 0, seen = null;
    function sail({ t, through }) {
        if (seen === null || through < 0.005) away = 0;     // off the screen: back to her first place
        else away += (1 - away) * (1 - Math.exp(-Math.max(t - clock, 0) / 90 - Math.max(through - seen, 0) * 3));
        [clock, seen] = [t, through];
        return away * RANGE;
    }
    return window.SeaScene.mount(footer.querySelector('.sea-box'), {
        tools,
        ship: 'hae-shin/astern',
        view(now) {
            const { W, H, meta } = now;
            const place = upright.matches ? TALL : WIDE;
            const f = place.breadth * Math.max(W, H * place.ratio) / (meta.rect[2] - meta.rect[0]);
            return { cx: W * place.x, hy: H * place.y, f, state: { push: sail(now) } };
        },
    });
});

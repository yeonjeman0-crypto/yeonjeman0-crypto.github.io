/**
 * Fountain pen: draws the ship on the paper at the end of the services (js/sections.js).
 *
 *   ShipPen.follow(drawing, { s, from, to, paper, words })   once per frame. s: place on the way of the page; the pen starts at from and is
 *       done before to; paper 0…1: how much of the paper is there; words: element the pen keeps clear of.
 *       true: the pen looks after the drawing. false: something is missing, the stylesheet uncovers the drawing on its own
 *
 * images/sections/ship-lines.webp is the drawing and stays what is seen in the end. pen-strokes.json holds the way of the nib in
 * coordinates of that picture (ms since the last point, x, y) and which part of it each stroke is; pen-strokes.webp tells which
 * stroke draws which pixel. Every pixel gets the moment at which the nib is nearest to it; a frame paints only what has become due.
 */
(() => {
    'use strict';
    const FOLDER = 'images/sections/';
    // tip and length in pixels of the file, angle of the barrel above the horizontal; cm: length of the pen in the measure of the shadows
    const PEN = { file: 'pen.webp', size: [900, 900], tip: [77.6, 822.4], long: 1104, angle: 45.2, cm: 14.23 };
    const SHADOW = { file: 'pen-shadow.webp', size: [420, 300], tip: [30, 250], cm: 21 };                 // writing: only the nib touches the paper
    const LYING = { file: 'pen-shadow-rest.webp', size: [420, 420], tip: [43.4, 376.6], cm: 13.5 };       // lying on it
    const COME = 1, GO = 1.5;                   // seconds before the first and after the last stroke
    const WET = [0.16, 0.45];                   // the ink dries in two steps
    const STEP = 0.05;                          // of the table of angles, seconds
    const HURRY = [2.2, 1.2];                    // how much quicker at most while the page moves on; the same on the way to the paper and in a line along the whole ship
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
    const soft = v => { const t = clamp(v); return t * t * t * (t * (6 * t - 15) + 10); };
    const mix = (a, b, t) => a + (b - a) * t;

    /* ---------- files, loaded when the page comes near ---------- */
    let kit = null, files = null, broken = false, late = 0, given = false;
    async function file(name) {
        const answer = await fetch(FOLDER + name);
        if (!answer.ok) throw new Error(answer.status);
        return answer;
    }
    // to be read pixel by pixel. Not through an Image: the browser would keep it and scale the same picture in the page differently
    const pixels = async name => createImageBitmap(await (await file(name)).blob());
    async function picture(name) {
        const image = new Image();
        image.src = FOLDER + name;
        await image.decode();
    }
    function load() {
        kit ??= Promise.all([
            file('pen-strokes.json').then(answer => answer.json()),
            ...['pen-strokes.webp', 'ship-lines.webp'].map(pixels), ...[PEN.file, SHADOW.file, LYING.file].map(picture),
        ]).then(([plan, map, lines]) => { files = { ...read(plan), map, lines }; }).catch(() => { broken = true; });
    }
    function read({ size, base, strokes, way }) {
        const n = way.length / 3, t = new Float32Array(n), x = new Float32Array(n), y = new Float32Array(n), air = new Float32Array(n);
        for (let i = 0, ms = 0; i < n; i++) { ms += way[i * 3]; t[i] = ms / 1000; x[i] = way[i * 3 + 1]; y[i] = way[i * 3 + 2]; }
        // between two strokes the pen is lifted, the higher the wider the jump
        for (let i = 1; i < strokes.length; i++) {
            const a = strokes[i - 1][1], b = strokes[i][0], high = Math.min(1, 0.3 + Math.hypot(x[b] - x[a], y[b] - y[a]) / 500);
            for (let k = a + 1; k < b; k++) air[k] = high * Math.sin(Math.PI * (t[k] - t[a]) / (t[b] - t[a]));
        }
        const long = strokes.filter(([a, b]) => Math.abs(x[b] - x[a]) > size[0] * 0.8).map(([a, b]) => [t[a], t[b]]);
        return { size, base, strokes, long, t, x, y, air, last: n - 1, time: t[n - 1] };
    }

    /* ---------- one drawing ---------- */
    let job = null;
    // who goes on down the page in the middle of the drawing finds it finished on the way back
    const leaves = new IntersectionObserver(entries => { for (const { target, isIntersecting, boundingClientRect: box } of entries) if (job?.drawing === target && !isIntersecting && box.bottom < 1) job.behind = true; });
    const make = (name, html = '') => { const element = document.createElement('div'); element.className = name; element.innerHTML = html; return element; };
    const image = ({ file }) => `<img src="${FOLDER}${file}" alt="">`;

    function start(drawing, words) {
        const canvas = document.createElement('canvas');
        canvas.className = 'services__ink';
        const line = make('services__line');
        const pen = make('services__pen', image(SHADOW) + image(LYING) + image(PEN));
        pen.style.visibility = 'hidden';
        pen.setAttribute('aria-hidden', 'true');
        drawing.append(canvas, line);
        drawing.after(pen);
        leaves.disconnect();
        leaves.observe(drawing);
        const [shadow, lying, body] = pen.children;
        return { drawing, words, canvas, line, pen, shadow, lying, body, ink: canvas.getContext('2d'), now: -COME, state: 'waiting', rate: 1, speed: 0, still: 0 };
    }

    // The ink: the drawing in the size of the screen and its pixels in the order in which they are drawn. In portions: the sea goes on meanwhile.
    function* soak(j) {
        const { size: [W, H], map, lines, strokes, base, t, x, y } = files;
        const w = j.canvas.width = Math.round(j.w * j.dots), h = j.canvas.height = Math.round(w * H / W);
        const sheet = document.createElement('canvas');
        const paper = sheet.getContext('2d', { willReadFrequently: true });
        sheet.width = map.width; sheet.height = map.height;
        paper.drawImage(map, 0, 0);
        const owner = paper.getImageData(0, 0, map.width, map.height).data;
        yield;
        sheet.width = w; sheet.height = h;
        paper.imageSmoothingQuality = 'high';
        paper.drawImage(lines, 0, 0, w, h);
        yield;
        const full = paper.getImageData(0, 0, w, h);
        yield;
        const inked = [], due = [], kx = W / w, ky = H / h, cell = map.width / w, near = cell > 1.5 ? [0, -cell / 3, cell / 3] : [0];
        for (let i = 0; i < w * h; i++) {
            const px = i % w, py = (i - px) / w;
            if (!px && !(py % 4)) yield;
            if (!full.data[i * 4 + 3]) continue;
            const ux = (px + 0.5) * kx, uy = (py + 0.5) * ky;
            let who = strokes.length - 1;                   // several strokes in one pixel: the first of them
            for (const oy of near) for (const ox of near) {
                const at = clamp(uy / H * map.height + oy, 0, map.height - 1) | 0, line = clamp(ux / W * map.width + ox, 0, map.width - 1) | 0;
                who = Math.min(who, Math.max(0, Math.round(owner[(at * map.width + line) * 4] / 7) - 1));
            }
            const [a, b] = strokes[who];
            let best = Infinity, when = 0;
            for (let k = a; k < b; k++) {                   // the nearest point of the stroke
                const dx = x[k + 1] - x[k], dy = y[k + 1] - y[k], q = clamp(((ux - x[k]) * dx + (uy - y[k]) * dy) / (dx * dx + dy * dy || 1));
                const ex = ux - x[k] - q * dx, ey = uy - y[k] - q * dy, far = ex * ex + ey * ey;
                if (far < best) { best = far; when = t[k] + (t[k + 1] - t[k]) * q; }
            }
            inked.push(i); due.push(when * 1000 | 0);
        }
        yield;
        // sorted by the millisecond
        const starts = new Uint32Array(Math.ceil(files.time * 1000) + 2);
        for (const ms of due) starts[ms + 1]++;
        for (let i = 1; i < starts.length; i++) starts[i] += starts[i - 1];
        const free = starts.slice(), order = new Uint32Array(inked.length);
        due.forEach((ms, i) => { order[free[ms]++] = inked[i]; });
        Object.assign(j, { full: full.data, order, until: starts, shown: j.ink.createImageData(w, h), done: [0, 0, 0] });
        j.base = [t[strokes[base][0]], strokes[base]];
    }
    // done: how many pixels are wet, half dry and dry. Only the part of the canvas that changed is written.
    function paint(j) {
        const { full, order, until, shown, done } = j, w = j.canvas.width;
        const upto = seconds => until[clamp(Math.floor(seconds * 1000) + 1, 0, until.length - 1)];
        let x0 = w, y0 = Infinity, x1 = -1, y1 = -1;
        [0, ...WET].forEach((age, k) => {
            const end = j.now - age < 0 ? 0 : upto(j.now - age);
            const more = [1.3, 1.12, 1][k], dark = [0.55, 0.8, 1][k];
            for (let i = done[k]; i < end; i++) {
                const p = order[i], c = p * 4, px = p % w, py = (p - px) / w;
                shown.data[c] = full[c] * dark; shown.data[c + 1] = full[c + 1] * dark; shown.data[c + 2] = full[c + 2] * dark; shown.data[c + 3] = full[c + 3] * more;
                if (px < x0) x0 = px; if (px > x1) x1 = px; if (py < y0) y0 = py; if (py > y1) y1 = py;
            }
            done[k] = Math.max(done[k], end);
        });
        if (x1 >= 0) j.ink.putImageData(shown, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    }

    /* ---------- the way of the pen on this screen ---------- */
    function nib(j, now) {                                      // in pixels of the paper, with the height above it
        const { t, x, y, air, last, time } = files;
        const on = (px, py, up) => ({ x: j.left + px * j.k, y: j.top + py * j.k, up });
        if (now <= 0) {
            const q = soft(1 + now / COME), a = on(x[0], y[0], 0);
            return { x: a.x + j.come.x * (1 - q), y: a.y + j.come.y * (1 - q), up: 1.7 * (1 - soft((1 + now / COME - 0.45) / 0.55)) };
        }
        if (now >= time) {
            const q = soft((now - time) / GO), a = on(x[last], y[last], 0);
            return { x: mix(a.x, j.rest.x, q), y: mix(a.y, j.rest.y, q) - Math.sin(Math.PI * q) * j.long * 0.06, up: 1.6 * Math.sin(Math.PI * Math.min(1, (now - time) / GO * 0.94)) };
        }
        let k = j.key ?? 0;
        if (t[k] > now) k = 0;
        while (k < last - 1 && t[k + 1] <= now) k++;
        j.key = k;
        const q = (now - t[k]) / (t[k + 1] - t[k] || 1);
        return on(mix(x[k], x[k + 1], q), mix(y[k], y[k + 1], q), mix(air[k], air[k + 1], q));
    }

    function* measure(j) {
        const { drawing, words } = j, sheet = drawing.parentElement;
        const zero = sheet.getBoundingClientRect(), box = drawing.getBoundingClientRect(), index = sheet.parentElement.querySelector('.services__index').getBoundingClientRect();
        const wide = sheet.clientWidth;
        Object.assign(j, { w: drawing.clientWidth, left: box.left - zero.left, top: box.top - zero.top, dots: Math.min(devicePixelRatio || 1, 3), wide, high: sheet.clientHeight });
        j.k = j.w / files.size[0];
        const L = j.long = clamp(120 + 0.25 * j.w, 205, 480);
        const put = (element, { size, tip }, scale) => {        // the tip lies on 0, 0 and is what the picture turns on
            element.style.width = `${(size[0] * scale).toFixed(1)}px`;
            element.style.height = `${(size[1] * scale).toFixed(1)}px`;
            element.style.margin = `${(-tip[1] * scale).toFixed(2)}px 0 0 ${(-tip[0] * scale).toFixed(2)}px`;
            element.style.transformOrigin = `${(tip[0] * scale).toFixed(2)}px ${(tip[1] * scale).toFixed(2)}px`;
        };
        put(j.body, PEN, L / PEN.long);
        for (const [element, what] of [[j.shadow, SHADOW], [j.lying, LYING]]) put(element, what, L / PEN.cm * what.cm / what.size[0]);

        // the lines of the words, to keep clear of
        const range = document.createRange(), lines = [];
        words.querySelectorAll('h3, p, li').forEach(one => {
            range.selectNodeContents(one);
            for (const r of range.getClientRects()) if (r.width > 4) lines.push([r.left - zero.left, r.top - zero.top, r.right - zero.left, r.bottom - zero.top]);
        });

        // where the pen comes to rest: below the drawing, else between the words and the drawing, else outside the picture
        const foot = j.top + drawing.offsetHeight, below = index.top - zero.top - foot, low = Math.max(...lines.map(r => r[3])), above = j.top - low;
        const needs = a => L * (Math.sin(a * Math.PI / 180) + 0.125);
        const flat = [8, 6, 4, 3].find(a => needs(a) + 30 < below);
        const place = (a, middle) => { const r = a * Math.PI / 180; return { a, x: j.left + j.w - L * Math.cos(r) - 0.04 * L, y: middle + L * Math.sin(r) / 2 }; };
        j.rest = flat ? place(flat, foot + below / 2) : above > needs(20) + 60 ? place(20, low + above * 0.56) : { a: 40, x: wide + 40, y: foot, gone: true };
        j.come = { x: Math.min(0.26 * j.w, wide * 0.3), y: -0.05 * j.w - 20 };

        // angle of the barrel, every STEP seconds: about 43 degrees, turned away in time where it would cover words
        const wanted = 43, count = Math.ceil((COME + files.time) / STEP) + 1, choice = Array.from({ length: 24 }, (_, i) => 16 + i * 2);
        const hits = [], free = [];
        for (let i = 0; i < count; i++) {
            if (!(i % 12)) yield;
            const p = nib(j, i * STEP - COME);
            hits.push(choice.map(a => {
                const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180);
                let sum = 0;
                for (let l = 0.06; l <= 1.03; l += 0.06) {
                    const px = p.x + c * l * L, py = p.y - s * l * L, room = (l < 0.3 ? 0.04 : 0.062) * L + 8 + l * L * 0.04;
                    if (lines.some(r => px > r[0] - room && px < r[2] + room && py > r[1] - room && py < r[3] + room)) sum++;
                }
                return sum;
            }));
        }
        for (let i = 0; i < count; i++) free.push(choice.map((a, n) => {       // in good time before the words and until they are passed
            let most = 0;
            for (let m = Math.max(0, i - 6); m <= Math.min(count - 1, i + 6); m++) most = Math.max(most, hits[m][n]);
            return most * 60 + ((a - wanted) / 10) ** 2;
        }));
        let cost = free[0].slice();
        const from = [];
        for (let i = 1; i < count; i++) {
            const next = [], back = [];
            choice.forEach((_, n) => {
                let best = Infinity, who = 0;
                for (let m = Math.max(0, n - 5); m <= Math.min(choice.length - 1, n + 5); m++) { const v = cost[m] + (m - n) ** 2 * 1.2; if (v < best) { best = v; who = m; } }
                next.push(best + free[i][n]); back.push(who);
            });
            cost = next; from.push(back);
        }
        let n = cost.indexOf(Math.min(...cost));
        const angles = new Float32Array(count);
        for (let i = count - 1; i >= 0; i--) { angles[i] = choice[n]; if (i) n = from[i - 1][n]; }
        for (let pass = 0; pass < 2; pass++) {
            const raw = angles.slice();
            for (let i = 0; i < count; i++) { let sum = 0; for (let m = -3; m <= 3; m++) sum += raw[clamp(i + m, 0, count - 1)]; angles[i] = sum / 7; }
        }
        // the hand moves the nib more than the far end of the barrel: it stays behind a little and swings after
        const rate = 120, lean = new Float32Array(Math.ceil((COME + files.time) * rate) + 2);
        let hx = null, hy = 0, swing = 0;
        for (let i = 0; i < lean.length; i++) {
            const now = i / rate - COME, p = nib(j, now), r = angleAt(angles, now) * Math.PI / 180, share = 1 - Math.exp(-1 / rate / 0.055);
            if (hx === null) [hx, hy] = [p.x, p.y];
            hx += (p.x - hx) * share; hy += (p.y - hy) * share;
            const off = (-(hx - p.x) * Math.sin(r) - (hy - p.y) * Math.cos(r)) / L * 57.3;
            swing += (5.5 * Math.tanh(off / 9) - swing) * (1 - Math.exp(-1 / rate / 0.03));
            lean[i] = angleAt(angles, now) + swing;
        }
        j.lean = lean; j.rateOfLean = rate;
        yield* soak(j);
    }
    const angleAt = (angles, now) => { const i = clamp((now + COME) / STEP, 0, angles.length - 1.001), k = i | 0; return mix(angles[k], angles[k + 1], i - k); };
    function leanAt(j, now) {
        const i = clamp((now + COME) * j.rateOfLean, 0, j.lean.length - 1.001), k = i | 0;
        return mix(j.lean[k], j.lean[k + 1], i - k);
    }

    /* ---------- a moment ---------- */
    function pose(j) {
        const { now } = j, after = clamp((now - files.time) / GO);
        const p = nib(j, now);
        const a = after ? mix(leanAt(j, files.time), j.rest.a, soft(after * 1.05)) : leanAt(j, now);
        const turn = `rotate(${(PEN.angle - a).toFixed(3)}deg)`, size = 1 + 0.018 * p.up, off = p.up * j.long * 0.032;
        const lies = soft((after - 0.5) / 0.5);
        j.body.style.transform = `translate3d(${p.x.toFixed(2)}px, ${(p.y - p.up * j.long * 0.008).toFixed(2)}px, 0) ${turn} scale(${size.toFixed(4)})`;
        j.shadow.style.transform = j.lying.style.transform = `translate3d(${(p.x + off).toFixed(2)}px, ${(p.y + off * 0.9).toFixed(2)}px, 0) ${turn}`;
        j.shadow.style.opacity = (0.3 * (1 - 0.3 * Math.min(1, p.up)) * (1 - lies)).toFixed(3);
        j.lying.style.opacity = (0.42 * lies).toFixed(3);
        j.pen.style.opacity = soft((now + COME) / 0.55).toFixed(3);
        const [begin, [a0, b0]] = j.base, { t, x, size: [W] } = files;
        let drawn = now >= t[b0] ? 1 : 0;
        if (!drawn && now > begin) drawn = 1 - ((p.x - j.left) / j.k) / W;
        if (drawn !== j.drawn) { j.drawn = drawn; j.line.style.transform = `scaleX(${clamp(drawn).toFixed(4)})`; }
    }
    function finish(j) {                                        // the picture itself takes over from the canvas
        j.state = 'done';
        j.now = files.time + GO;
        paint(j);
        pose(j);
        j.drawing.classList.add('is-inked');
        j.pen.style.visibility = j.rest.gone ? 'hidden' : '';
        j.pen.classList.add('is-lying');
        return true;
    }
    function reset(j) {
        j.state = 'waiting';
        Object.assign(j, { now: -COME, rate: 1, speed: 0, still: 0, drawn: -1, key: 0, behind: false });
        j.drawing.classList.remove('is-penned', 'is-inked');
        j.pen.classList.remove('is-lying');
        j.pen.style.visibility = 'hidden';
        if (j.done) { j.done.fill(0); j.shown.data.fill(0); j.ink.clearRect(0, 0, j.canvas.width, j.canvas.height); }
    }
    function fit(j, clock) {                                    // a new size: once it has come to rest
        const sheet = j.drawing.parentElement, now = `${j.drawing.clientWidth} ${sheet.clientWidth} ${sheet.clientHeight} ${devicePixelRatio}`;
        if (now === j.fitted) return;
        if (j.fitted && now !== j.seen) { j.seen = now; j.since = clock; return; }
        if (j.fitted && clock - j.since < 0.2) return;
        j.fitted = j.seen = now;
        j.work = measure(j);
    }
    function work(j, all) {
        for (const end = performance.now() + 3; j.work && (all || performance.now() < end);) if (j.work.next().done) { j.work = null; j.drawn = -1; }
    }

    function follow(drawing, { s, from, to, paper, words }) {
        if (broken || !words) return false;
        if (job?.drawing !== drawing) job = null;
        if (s > from - 3) load();
        if (!files) {                                           // late: the drawing does not wait long for the pen
            if (s <= from) { late = 0; return false; }
            late ||= performance.now();
            given = performance.now() - late > 1500;
            return !given;
        }
        if (given) { if (paper > 0.02) return false; given = false; }
        job ??= start(drawing, words);
        const j = job, clock = performance.now() / 1000, dt = Math.min(clock - (j.clock ?? clock), 0.1);
        const way = (s - (j.s ?? s)) / (dt || 1);
        j.clock = clock; j.s = s;
        if (paper < 0.02 && s < from) { if (j.state !== 'waiting') reset(j); fit(j, clock); work(j); return true; }
        fit(j, clock);
        if (j.work && s > from) { work(j, true); if (j.state !== 'waiting') { paint(j); pose(j); } } else work(j);
        if (j.state === 'waiting') {
            if (s <= from) return true;
            drawing.classList.add('is-penned');
            j.pen.style.visibility = '';
            j.state = 'drawing';
            if (s > to) return finish(j);                   // the reader comes from below
        }
        if (j.state === 'done') return true;
        if (j.behind) return finish(j);
        // Its own pace; quicker only while the page moves on and would leave before the drawing is done, never when it stands.
        j.speed += (way - j.speed) * (1 - Math.exp(-dt / 0.25));
        j.still = scrollY === j.y ? j.still + dt : 0;
        j.y = scrollY;
        const moves = j.still < 0.12;
        if (!moves) j.speed = 0;
        const left = files.time - j.now, stay = moves && (s > to || j.speed > 0.12) ? Math.max(to - s, 0.01) / Math.max(j.speed, 0.12) : Infinity;
        const most = HURRY[Number(j.now < 0 || files.long.some(([a, b]) => j.now > a - 0.25 && j.now < b))], goal = clamp(left / stay, 1, most);
        j.rate += (goal - j.rate) * (1 - Math.exp(-dt / (goal < j.rate ? 0.1 : 0.2)));
        j.now += dt * (j.now < files.time ? j.rate : 1);
        paint(j);
        if (!drawing.classList.contains('is-inked') && j.now > files.time + WET[1] + 0.02) drawing.classList.add('is-inked');
        if (j.now >= files.time + GO) return finish(j);
        pose(j);
        return true;
    }

    window.ShipPen = { follow };
})();

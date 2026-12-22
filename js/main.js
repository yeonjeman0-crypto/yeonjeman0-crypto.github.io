/**
 * SAMJOO SM CO., LTD. — Main script
 */

const state = {
    lang: 'ko',
    company: null,
    fleet: null,
    services: null,
    history: null,
    org: null,
    certs: null
};

// ============================================================
// Language toggle
// ============================================================
// 페이지 길이가 달라져도 보고 있던 구역을 그 자리에 유지 — 바뀌기 전에 호출, 돌려받은 함수를 바뀐 뒤에 호출
function holdPlace() {
    const here = [...document.querySelectorAll('section[id], footer')].filter(el => el.getBoundingClientRect().top <= window.innerHeight * 0.4).pop();
    const was = here?.getBoundingClientRect();
    return () => {
        if (!here) return;
        const now = here.getBoundingClientRect();
        const top = was.top > 0 ? was.top : was.top * now.height / was.height;
        if (Math.abs(now.top - top) > 1) window.scrollTo({ top: window.scrollY + now.top - top, behavior: 'instant' });
    };
}

function setLanguage(lang) {
    const page = document.documentElement;
    const back = holdPlace();                                       // 언어가 바뀌면 글 길이가 달라짐
    page.style.overflowAnchor = 'none';
    state.lang = lang;
    try { localStorage.setItem('samjoo-lang', lang); } catch { /* storage blocked: the choice lasts for this visit */ }
    applyI18n(lang);
    renderAllI18nDependent();
    const keep = () => { if (document.body.classList.contains('is-ready')) back(); };
    keep();
    requestAnimationFrame(() => { keep(); page.style.overflowAnchor = ''; });
}
// 글만 바뀌는 짧은 화면 교체: 감추는 구간 없이 이전 글 위로 새 글이 올라옴
function toggleLang() {
    const change = () => setLanguage(state.lang === 'ko' ? 'en' : 'ko');
    if (typeof document.startViewTransition !== 'function' || !movesOn()) { change(); return; }
    const page = document.documentElement;
    page.classList.add('is-in-other-words');
    const run = document.startViewTransition(change);
    run.ready.catch(() => {});                                      // 바로 이어 누르면 앞의 교체는 생략됨
    run.finished.finally(() => page.classList.remove('is-in-other-words'));
}

// ============================================================
// From one place of the page to another
// ============================================================
// 먼 구역으로 이동: 도착할 곳의 바탕색 막이 화면을 덮은 동안 이동하고, 새 자리가 그려진 뒤 막이 걷힘 (css/style.css 7).
// 떠나는 화면과 도착한 화면은 겹쳐 보이지 않음. 가까운 구역과 모션 정지는 브라우저의 이동 그대로
const FAR = 1.5;                                                    // 화면 높이의 배수
const COMES = 450, GOES = 800;                                      // ms
const HOLDS = 550;                                                  // ms: 바다 장면의 큰 그림이 화면에 오르는 시간
const DEEP = 'var(--sea-deep)';
const SEAS = '#home, .kpi, .about__visual, .fleet-top, #commitment, #services, #certifications, .footer';
const movesOn = () => Boolean(window.CompanyMotion?.isOn()) && !document.hidden;
function atOnce(move) {                                             // 부드러운 스크롤 없이
    const page = document.documentElement;
    page.style.scrollBehavior = 'auto';
    move();
    page.style.scrollBehavior = '';
}
// 짧은 프레임 셋이 이어지면 실행 (늦어도 1초 뒤): 바쁜 순간에 시작한 전환은 한 번에 건너뜀
function whenCalm(action) {
    let last = 0, short = 0, done = false;
    const run = () => { if (!done) { done = true; action(); } };
    const step = now => {
        short = last && now - last < 34 ? short + 1 : 0;
        last = now;
        if (short >= 3) run();
        if (!done) requestAnimationFrame(step);
    };
    setTimeout(run, 1000);
    requestAnimationFrame(step);
}
// 도착할 화면 한가운데의 바탕색. top: 도착할 화면의 윗변, 지금 화면 기준
function groundAt(top) {
    const middle = top + window.innerHeight / 2;
    const covers = el => { const box = el.getBoundingClientRect(); return box.top <= middle && box.bottom > middle; };
    const lies = names => [...document.querySelectorAll(names)].some(covers);
    return lies(SEAS) ? DEEP : lies('.section--alt, .section--plate') ? 'var(--bg-alt)' : 'var(--bg)';
}
let veil = null, fade = null, passage = 0;
let wish = null;                                                    // 막이 덮이는 동안 정해진 다음 자리: 마지막 선택이 유효
// true: 끝까지 진행됨. 진행 중에 다시 부르면 그 밝기에서 이어짐
function fadeVeil(to, time) {
    const from = Number(getComputedStyle(veil).opacity);
    fade?.cancel();
    fade = veil.animate({ opacity: [from, to] }, { duration: time * Math.abs(to - from), easing: 'cubic-bezier(.45, 0, .55, 1)', fill: 'forwards' });
    return fade.finished.then(() => true, () => false);
}
async function passTo(move, top, isReturn = false) {
    stopSail();
    closeNav();
    if (!veil) {
        veil = document.createElement('div');
        veil.className = 'passage';
        document.body.append(veil);
    }
    const ground = groundAt(top);
    veil.style.backgroundColor = ground;
    veil.hidden = false;
    const underWay = Boolean(wish);
    wish = { move, isReturn, holds: ground === DEEP ? HOLDS : 0 };
    if (underWay) return;
    const turn = ++passage;
    await fadeVeil(1, COMES);
    const last = wish;
    wish = null;
    atOnce(last.move);
    window.CompanyMotion.land();
    window.Voyage?.land();
    await new Promise(done => setTimeout(done, last.holds));
    await new Promise(whenCalm);
    if (turn === passage && await fadeVeil(0, GOES)) veil.hidden = true;
}
// 주요 서비스 화면 안의 가까운 항목(화면 3개 이내): 같은 배를 따라가는 길이므로 막 없이 천천히 항해
let stopSail = () => {};
function sailTo(move) {
    closeNav();                                                     // 메뉴가 열린 동안에는 페이지가 고정됨
    const from = window.scrollY;
    atOnce(move);
    const way = window.scrollY - from;
    window.scrollTo({ top: from, behavior: 'instant' });
    const time = 1400 + 950 * Math.abs(way) / window.innerHeight;
    const stop = new AbortController();
    stopSail = () => stop.abort();
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, stopSail, { passive: true, signal: stop.signal });
    let begin = null;
    const step = now => {
        if (stop.signal.aborted) return;
        begin ??= now;
        const t = Math.min((now - begin) / time, 1);
        window.scrollTo({ top: from + way * (0.5 - Math.cos(Math.PI * t) / 2), behavior: 'instant' });
        if (t < 1) requestAnimationFrame(step); else stop.abort();
    };
    requestAnimationFrame(step);
}
// true: 이동을 맡음
function goTo(hash) {
    const target = hash?.length > 1 && document.getElementById(hash.slice(1));
    if (!target || !movesOn()) return false;
    const H = window.innerHeight;
    const { top } = target.getBoundingClientRect();
    const way = Math.abs(top);
    if (way < H * FAR && !wish) return false;
    const move = () => { location.hash = hash; target.scrollIntoView({ behavior: 'instant', block: 'start' }); };
    const services = target.closest('#services.is-voyage')?.getBoundingClientRect();
    if (services && services.top <= 1 && services.bottom >= H - 1 && way <= H * 3 && !wish) sailTo(move);
    else passTo(move, top);
    return true;
}
function goToHeight(y, isReturn) {
    if (!movesOn() || Math.abs(y - window.scrollY) < window.innerHeight * FAR && !wish) return false;
    passTo(() => window.scrollTo({ top: y, behavior: 'instant' }), y - window.scrollY, isReturn);
    return true;
}
// 뒤로·앞으로: 떠난 자리로 복귀. 자리는 스크롤이 끝날 때마다 방문 기록에 저장: 구역과 그 안의 거리 (그 사이 방침을 펼치면 페이지 길이가 달라짐).
// 이때 주소의 구역 표시(#)도 지움: 다음 접속이 첫 화면에서 시작
function setupHistory() {
    let late = 0;
    const mark = () => {
        if (wish?.isReturn) return;
        const here = [...document.querySelectorAll('section[id], footer')].filter(el => el.getBoundingClientRect().top <= window.innerHeight * 0.4).pop();
        history.replaceState({ id: here?.id, y: window.scrollY - (here ? here.getBoundingClientRect().top + window.scrollY : 0) }, '', location.pathname + location.search);
    };
    mark();
    if ('onscrollend' in window) window.addEventListener('scrollend', mark);
    else window.addEventListener('scroll', () => { clearTimeout(late); late = setTimeout(mark, 150); }, { passive: true });
    window.addEventListener('popstate', e => {
        clearTimeout(late);
        if (typeof e.state?.y !== 'number') return;
        const here = e.state.id && document.getElementById(e.state.id);
        const y = e.state.y + (here ? here.getBoundingClientRect().top + window.scrollY : 0);
        if (goToHeight(y, true)) return;
        closeNav();
        window.scrollTo(0, y);
    });
}
function setupPageLinks() {
    document.addEventListener('click', e => {
        if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const link = e.target.closest('a[href^="#"]:not(.skip)');
        if (!link) return;
        if (goTo(link.getAttribute('href'))) e.preventDefault();
        else if (link.closest('.nav__menu')) closeNav();
    });
}
// Home·End 키도 먼 거리는 같은 방식으로 이동
function setupHomeEnd() {
    document.addEventListener('keydown', e => {
        if (e.key !== 'Home' && e.key !== 'End' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        if (e.target.closest?.('input, textarea, select, [contenteditable], .nav.is-open')) return;
        const page = document.documentElement;
        if (goToHeight(e.key === 'Home' ? 0 : page.scrollHeight - page.clientHeight)) e.preventDefault();
    });
}

// ============================================================
// Helpers
// ============================================================
function L(obj) {
    if (!obj) return '';
    if (typeof obj === 'string') return obj;
    return obj[state.lang] || obj.ko || obj.en || '';
}

// Bind data-d attributes (deep path into state, e.g. company.tagline)
function bindStaticData() {
    document.querySelectorAll('[data-d]').forEach(el => {
        const path = el.getAttribute('data-d').split('.');
        let v = state;
        for (const p of path) v = v?.[p];
        if (Array.isArray(v)) v = v.join(' ');
        if (typeof v === 'object') v = L(v);
        if (!v) return;
        el.innerHTML = window._inPhrases(v);
    });
}

// js/sections.js gives every word of the CEO's sentence a box of its own and takes them away again: the phrases are put back
function keepPhrases() {
    const quote = document.querySelector('.ceo__quote');
    new MutationObserver((_, observer) => {
        const text = L(state.company?.ceo?.pullquote);
        if (!text || quote.querySelector('.phrase')) return;
        const words = [...quote.children];
        if (!words.length) quote.innerHTML = window._inPhrases(text);
        else quote.replaceChildren(...text.split('\u2063').flatMap(part => {
            const phrase = document.createElement('span');
            phrase.className = 'phrase';
            phrase.append(...words.splice(0, part.trim().split(/\s+/).length).flatMap((word, i) => (i ? [' ', word] : [word])));
            return [phrase, ' '];
        }));
        observer.takeRecords();      // its own change is no reason to run again
    }).observe(quote, { childList: true });
}

// ============================================================
// Renderers
// ============================================================
// 선대 데이터에서 집계 — 어디서든 재사용
function fleetFacts() {
    const vs = state.fleet?.vessels || [];
    const tally = (key) => vs.reduce((m, v) => (m[v[key]] = (m[v[key]] || 0) + 1, m), {});
    const isBulk = (v) => /BULK/i.test(v.type);
    const sum = (list) => list.reduce((n, v) => n + (Number(v.dwt) || 0), 0);
    const rank = (obj) => Object.entries(obj).sort((a, b) => b[1] - a[1]);
    return {
        count: vs.length,
        dwtTotal: sum(vs),
        dwtBulk: sum(vs.filter(isBulk)),
        dwtCar: sum(vs.filter(v => !isBulk(v))),
        owners: rank(tally('owner')),
        classes: rank(tally('class')),
        flags: rank(tally('flag')),
    };
}

// 짧은 선주사 표기 — CO., LTD. 등 법인 접미어 제거
function shortOwner(name) {
    return String(name).replace(/\s*CO\.,?\s*LTD\.?/i, '').replace(/\s+/g, ' ').trim();
}

function renderKPI() {
    const grid = document.getElementById('kpiGrid');
    if (!grid || !state.fleet?.vessels) return;
    const f = fleetFacts();
    const ko = state.lang === 'ko';
    const n = (x) => x.toLocaleString('en-US');

    // 등폭 숫자 자리에는 숫자만 — ISM/ISO/DOC 같은 약어는 11 인증 섹션이 담당
    const cards = [
        {
            value: n(f.dwtTotal),
            label: ko ? '총 재화중량(DWT)' : 'Total Deadweight (DWT)',
            desc: ko
                ? `벌크선 ${n(f.dwtBulk)} · 자동차운반선 ${n(f.dwtCar)}`
                : `Bulk ${n(f.dwtBulk)} · PCC/PCTC ${n(f.dwtCar)}`,
        },
        {
            value: String(f.owners.length),
            label: ko ? '선주사' : 'Shipowners',
            desc: f.owners.map(([o, c]) => `${shortOwner(o)} ${c}`).join(' · '),
        },
        {
            value: String(f.classes.length),
            label: ko ? '선급' : 'Classification Societies',
            desc: f.classes.map(([c, k]) => `${c} ${k}`).join(' · '),
        },
        {
            value: '3',
            label: ko ? '신조 벌크선' : 'Newbuildings',
            desc: ko ? '2027년 인도 예정 · 신조선 감리' : 'Delivery due in 2027 · Newbuilding supervision',
        },
    ];

    // 값은 그대로 표시: 뒤의 배와 바다가 움직이는 화면이라 숫자가 도는 효과는 쓰지 않음
    grid.innerHTML = cards.map(k => `
        <div class="kpi__card">
            <div class="kpi__num">${k.value}</div>
            <div class="kpi__label">${window._inPhrases(k.label)}</div>
            <div class="kpi__desc">${window._inPhrases(k.desc)}</div>
        </div>`).join('');
}

// 선박 명부 티커 — 실제 관리 선박 데이터로 채움
function renderTicker() {
    const track = document.getElementById('vesselTicker');
    if (!track || !state.fleet?.vessels) return;
    const items = state.fleet.vessels.map(v =>
        `<span class="ticker__item"><b>${v.name}</b><em>${v.type}</em><i>${v.dwt.toLocaleString()} DWT</i></span>`
    ).join('<span class="ticker__sep">•</span>');
    // 무한 스크롤을 위해 2회 반복
    track.innerHTML = `<span class="ticker__group">${items}<span class="ticker__sep">•</span></span><span class="ticker__group" aria-hidden="true">${items}<span class="ticker__sep">•</span></span>`;
}

function renderCeoMessage() {
    if (!state.company?.ceo?.message) return;
    const paragraphs = state.company.ceo.message[state.lang] || state.company.ceo.message.ko;
    const target = document.getElementById('ceoMessage');
    target.innerHTML = paragraphs.map(p => `<p>${window._escAndProtectBrand(p)}</p>`).join('');
    syncCeoToggle(target.classList.contains('expanded'));

    const stamp = document.getElementById('ceoStampFleet');
    if (stamp && state.fleet?.vessels) {
        const f = fleetFacts();
        stamp.textContent = `${f.count}${state.lang === 'ko' ? '척' : ' VESSELS'} · ${f.dwtTotal.toLocaleString('en-US')} DWT`;
    }
}

function renderFleet() {
    if (!state.fleet) return;
    window.FleetStage?.render(state.fleet.vessels, state.lang);
    const s = state.fleet.summary;
    const ko = state.lang === 'ko';
    document.querySelector('meta[name="description"]').content = window.I18N[state.lang]['meta.desc'].replace('{n}', s.total);
    // 선대 구성: 숫자 셋과 막대 하나 (움직임은 js/sections.js)
    document.getElementById('fleetSummary').innerHTML = `
        <ul class="fleet-sum" aria-label="${ko ? '선대 구성' : 'Fleet composition'}">
            <li><strong>${s.total}</strong><span>${ko ? '총 관리 선박' : 'Total Vessels'}</span></li>
            <li class="fleet-sum__bulk"><strong>${s.bulk}</strong><span><em>${ko ? '벌크선' : 'Bulk Carriers'} ·</em> <em>${s.ratioBulk}%</em></span></li>
            <li class="fleet-sum__pctc"><strong>${s.pctc}</strong><span><em>${ko ? '자동차운반선' : 'Car Carriers'} ·</em> <em>${s.ratioPctc}%</em></span></li>
        </ul>
        <div class="fleet-bar" style="grid-template-columns:${s.bulk}fr ${s.pctc}fr" aria-hidden="true"><i></i><i></i></div>`;

    const text = value => window._inPhrases(L(value));
    const operatorByCat = { bulk: 'SAMJOO SM', pctc: 'DORIKO' };
    document.getElementById('fleetCats').innerHTML = state.fleet.categories.map(c => {
        const op = operatorByCat[c.id];
        return `
        <article class="fleet__cat">
            <div class="fleet__cat-media">
                ${op ? `<span class="fleet__cat-op">${op}</span>` : ''}
                <img src="images/${c.image}" alt="${L(c.imageAlt)}" loading="lazy" decoding="async">
            </div>
            <h3>${text(c.name)}</h3>
            <p>${text(c.description)}</p>
            <ul>${L(c.features).map(f => `<li>${text(f)}</li>`).join('')}</ul>
        </article>`;
    }).join('');

    const flagCode = { PANAMA: 'pa', KOREA: 'kr', LIBERIA: 'lr', SINGAPORE: 'sg', MARSHALL: 'mh', 'MARSHALL ISLANDS': 'mh', HONGKONG: 'hk', 'HONG KONG': 'hk' };
    const flagImg = (f) => {
        const code = flagCode[f.toUpperCase()];
        return code ? `<img src="https://flagcdn.com/24x18/${code}.png" srcset="https://flagcdn.com/48x36/${code}.png 2x" alt="" class="flag-icon">` : '';
    };
    // 선박 정측면 그림: 가장 긴 배를 100 % 로 한 같은 축척 (전장은 js/fleet-ships.js, 항해 화면에 없는 선박은 여기). 전장이 없는 선박은 글자만 표시
    const LIST_ONLY = { 'bt-trevia': 199.9, 'sj-busan': 186.48 };   // m
    const slugOf = v => v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const lengthOf = v => window.FLEET_SHIPS?.[slugOf(v)]?.beam?.L || LIST_ONLY[slugOf(v)] || 0;
    const longest = Math.max(...state.fleet.vessels.map(lengthOf)) || 1;
    const onStage = new Set([...document.querySelectorAll('.fleet-stage__pick span')].map(el => el.textContent));
    const words = window.I18N[state.lang];
    const label = (key, shown) => `<span class="vessel-k${shown ? ' vessel-k--shown' : ''}">${words[key]}</span>`;
    document.getElementById('vesselBody').innerHTML = state.fleet.vessels.map(v => `
        <tr role="row">
            <th scope="row" role="rowheader">
                <div class="vessel-ship">
                    <span class="vessel-ship__pic">${lengthOf(v) ? `<img src="images/fleet/profiles/${slugOf(v)}.webp" alt="" loading="lazy" decoding="async" style="--m:${(lengthOf(v) / longest).toFixed(4)}">` : ''}</span>
                    ${onStage.has(v.name) ? `<button class="vessel-ship__name" type="button" aria-controls="fleetStage">${v.name}</button>` : `<span class="vessel-ship__name">${v.name}</span>`}
                </div>
            </th>
            <td role="cell">${label('v.owner')}${v.owner}</td>
            <td role="cell">${label('v.type')}${v.type}</td>
            <td role="cell">${label('v.flag')}<span class="flag-cell">${flagImg(v.flag)}<span>${v.flag}</span></span></td>
            <td role="cell">${label('v.dwt', true)}${v.dwt.toLocaleString()}</td>
            <td role="cell">${label('v.built')}${v.built}</td>
            <td role="cell">${label('v.class')}${v.class}</td>
        </tr>
    `).join('');

    // Owners — 워드마크 스트립 (아이콘 카드 대신 텍스트 마크)
    const ownersEl = document.getElementById('ownersGrid');
    if (ownersEl && state.fleet.owners) {
        ownersEl.innerHTML = state.fleet.owners.map(o => `
            <div class="owner"><h4>${o}</h4></div>
        `).join('');
    }

    renderTicker();
}

function renderServices() {
    if (!state.services) return;
    const text = value => window._inPhrases(L(value));
    document.getElementById('servicesGrid').innerHTML = state.services.map(s => `
        <article class="service service--${s.id}" id="service-${s.id}">
            <h3>${text(s.name)}</h3>
            <p class="service__team">${text(s.team)}</p>
            <p class="service__desc">${text(s.description)}</p>
            <ul class="service__features">${L(s.features).map(f => `<li>${text(f)}</li>`).join('')}</ul>
        </article>`).join('');
}

function renderOrg() {
    if (!state.org) return;
    const root = document.getElementById('orgChart');
    const text = value => window._inPhrases(L(value));
    // h4 (eyebrow) — 항상 영문 고정 (디자인: 작은 대문자 태그)
    const divLabelEn = { smd: 'Ship Management Division', bsd: 'Business Support Department' };

    // 본부별 소속 팀으로 가지 분기 (SMD 3팀 / BSD 1팀)
    const branches = state.org.divisions.map(d => ({
        div: d,
        teams: state.org.teams.filter(t => t.division === d.id)
    }));
    // 팀 하나가 한 칸. 본부는 소속 팀의 가운데, 대표이사는 첫 본부와 끝 본부의 가운데에 놓인다 (선은 js/sections.js)
    const sizes = branches.map(b => Math.max(b.teams.length, 1));
    const total = sizes.reduce((a, n) => a + n, 0);
    const shift = (sizes[0] - sizes[sizes.length - 1]) / 4 / total;

    const branchHtml = branches.map(b => {
        return `
        <div class="org__branch" style="--org-n:${Math.max(b.teams.length, 1)}">
            <div class="org__box org__box--division">
                <h4 aria-level="3">${divLabelEn[b.div.id]}</h4>
                <p>${text(b.div.name)}</p>
            </div>
            <div class="org__teams">
                ${b.teams.map(t => `
                <div class="org__box org__box--team">
                    <span class="org__code">${t.id}</span>
                    <p>${text(t.name)}</p>
                    <span class="org__loc">${L(t.location)}</span>
                </div>`).join('')}
            </div>
        </div>`;
    }).join('');

    root.innerHTML = `
        <div class="org__row org__row--ceo" style="--org-n:${total};--org-shift:${shift}">
            <div class="org__box org__box--ceo">
                <h4 aria-level="3">Chief Executive Officer</h4>
                <p>${text(state.org.ceo.title)}</p>
            </div>
        </div>
        <div class="org__branches" style="--org-n:${total}">
            ${branchHtml}
        </div>
    `;
}

function renderHistory() {
    if (!state.history) return;
    const text = value => window._inPhrases(L(value));
    const ko = state.lang === 'ko';
    // 연대 그룹으로 묶어 시대 단위로 읽히게
    const decadeOf = (y) => Math.floor(parseInt(String(y).slice(0, 4), 10) / 10) * 10;
    let lastDecade = null;
    const rows = state.history.map(h => {
        const year = L(h.year);
        const d = decadeOf(year);
        const marker = Number.isFinite(d) && d !== lastDecade
            ? `<div class="tl__era"><span>${d}s</span></div>`
            : '';
        if (Number.isFinite(d)) lastDecade = d;
        const tag = h.planned
            ? `<span class="tl__planned">${ko ? '예정' : 'PLANNED'}</span>`
            : h.highlight
                ? `<span class="tl__now">${ko ? '현재' : 'PRESENT'}</span>`
                : '';
        const standards = h.standards?.length ? `
            <ul class="tl__standards">${h.standards.map(s => `
                <li><span class="tl__standard-code">${text(s.code)}</span><span>${text(s.name)}</span></li>
            `).join('')}</ul>` : '';
        return marker + `
        <article class="tl__row${h.planned ? ' is-planned' : h.highlight ? ' is-now' : ''}">
            <div class="tl__year">${year}</div>
            <div class="tl__body">
                <h3>${text(h.title)}</h3>
                <p>${text(h.desc)}</p>
                ${standards}
            </div>
            ${tag && `<div class="tl__tag">${tag}</div>`}
        </article>`;
    }).join('');
    document.getElementById('timeline').innerHTML = rows;
}

function renderCerts() {
    if (!state.certs) return;
    // 증서 기록부 — 증서 한 건이 한 행 (열 구성: css/sections.css)
    const ko = state.lang === 'ko';
    const text = window._inPhrases;
    document.getElementById('certGrid').innerHTML = state.certs.map(c => {
        // 증서번호·발행일·만료일은 채워졌을 때만 노출 (미기입 필드는 조용히 생략)
        const facts = [
            ['issuer', ko ? '발행기관' : 'Issued by', c.issuer],
            ['no', ko ? '증서번호' : 'No.', c.certNo],
            ['issued', ko ? '발행일' : 'Issued', c.issued],
            ['expires', ko ? '만료일' : 'Valid to', c.expires],
        ].filter(([, , value]) => value);
        const status = L(c.status);
        return `
        <div class="cert cert--${c.category}">
            <h3>${c.name}</h3>
            <div class="cert__what">
                <p>${text(ko ? c.labelKo : c.labelEn)}</p>
                ${status ? `<span class="cert__status">${text(status)}</span>` : ''}
            </div>
            <div class="cert__scope">${L(c.scope).split(' · ').map(one => `<span>${text(one)}</span>`).join(' ')}</div>
            <dl class="cert__facts">${facts.map(([id, label, value]) => `<div class="cert__fact cert__fact--${id}"><dt>${label}</dt> <dd>${text(value)}</dd></div>`).join(' ')}</dl>
        </div>`;
    }).join('');
}

// 핵심 역량 4칸의 근거 원장 — 전부 실제 선대/인증 데이터에서 도출
function renderWhyEvidence() {
    if (!state.fleet?.vessels) return;
    const f = fleetFacts();
    const ko = state.lang === 'ko';
    const rows = {
        'evi-1': ko ? 'ISM Code DOC · 도리코(DNV) · 삼주에스엠(KR)' : 'ISM Code DOC · DORIKO (DNV) · SAMJOO SM (KR)',
        'evi-2': (ko ? '선급 ' : 'Class ') + f.classes.map(([name, count]) => `${name} ${count}`).join(' · '),
        'evi-3': ko ? '해상인사팀 · 부산사무소 · STCW / MLC' : 'Crew Management Team · Busan Office · STCW / MLC',
        'evi-4': ko ? 'ISO 통합인증 · 삼주에스엠(KR)' : 'Integrated ISO certification · SAMJOO SM (KR)',
    };
    Object.entries(rows).forEach(([id, text]) => {
        const el = document.getElementById(id);
        if (el) el.innerHTML = window._inPhrases(text);
    });
}

function renderDirections() {
    if (!state.company?.offices) return;
    const grid = document.getElementById('directionsGrid');
    if (!grid) return;
    const dict = window.I18N?.[state.lang] || {};
    const openLabel  = dict['directions.openMap']  || 'Google 지도';
    const routeLabel = dict['directions.route']    || '네이버 지도';
    // 사무소별 좌표 — 지도 프레임 라벨 (해도 주기 스타일)
    const coords = {
        seoul: `37°33'N 126°58'E`,
        busan: `35°06'N 129°02'E`
    };
    grid.innerHTML = state.company.offices.map(o => {
        const addr = L(o.address);
        // mapQuery(도로명+건물명) 우선 — 서울/부산 지도 핀 정확도
        const q = encodeURIComponent(o.mapQuery || addr);
        const embed = `https://www.google.com/maps?q=${q}&hl=${state.lang}&z=17&output=embed`;
        const link  = `https://www.google.com/maps/search/?api=1&query=${q}`;
        const emails = o.emails || (o.email ? [o.email] : []);
        const emailLinks = emails.map(e => `<a href="mailto:${e}">${e}</a>`).join('');
        return `
        <article class="direction">
            <div class="direction__place">
                <div class="direction__map">
                    <iframe src="${embed}" loading="lazy" referrerpolicy="no-referrer-when-downgrade"
                        allowfullscreen title="${L(o.name)} ${state.lang === 'ko' ? '지도' : 'map'}"></iframe>
                </div>
                <p class="direction__coord">${coords[o.id] || ''}</p>
            </div>
            <div class="direction__info">
                <h3>${L(o.name)}</h3>
                <p class="direction__addr">${window._inPhrases(addr)}</p>
                <dl class="direction__lines">
                    <div><dt>TEL</dt><dd><a href="tel:${o.tel}">${o.tel}</a></dd></div>
                    <div><dt>FAX</dt><dd>${o.fax}</dd></div>
                    <div><dt>EMAIL</dt><dd>${emailLinks}</dd></div>
                </dl>
                <p class="direction__hours">${window._inPhrases(L(o.hours))}</p>
                <div class="direction__actions">
                    <a class="btn direction__route-btn"
                       href="https://map.naver.com/p/search/${q}"
                       target="_blank" rel="noopener"
                       aria-label="${routeLabel} - ${L(o.name)}">
                        <span>${routeLabel}</span>
                        ${window.icon('arrow-up-right')}
                    </a>
                    <a class="btn btn--ghost direction__open" href="${link}" target="_blank" rel="noopener" aria-label="${openLabel} - ${L(o.name)}">
                        ${openLabel}${window.icon('arrow-up-right')}
                    </a>
                </div>
            </div>
        </article>`;
    }).join('');
}

// 방침만 인쇄 — 본문 외 섹션을 숨기는 클래스를 인쇄 동안만 붙인다
function setupPolicyPrint() {
    // 방침 원문과 강조 태그를 유지하면서 인증명·규약명·숫자와 단위, 가운뎃점 앞뒤의 줄바꿈만 막는다.
    document.querySelectorAll('#policy .pol-ko, #policy .pol-en, #policy .pol-lead').forEach(root => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(node => {
            const template = document.createElement('template');
            template.innerHTML = window._escAndProtectBrand(node.textContent);
            node.replaceWith(template.content);
        });
    });
    const btn = document.getElementById('policyPrint');
    if (!btn) return;
    btn.addEventListener('click', () => {
        document.body.classList.add('print-policy');
        const clear = () => document.body.classList.remove('print-policy');
        window.addEventListener('afterprint', clear, { once: true });
        setTimeout(clear, 3000); // afterprint 미지원 브라우저 대비
        window.print();
    });
}

// 방침 전문은 접어 두고 제목을 누르면 펼침. 인쇄 때와 스크립트가 없을 때는 전문이 그대로 보임 (css/sections.css policy)
function setupPolicyFold(entryHash) {
    const docs = [...document.querySelectorAll('#policy .pol-doc')].map(doc => {
        const text = doc.querySelector('.pol-doc__body'), title = doc.querySelector('.pol-doc__title');
        text.id = `${doc.id}-text`;
        title.id = `${doc.id}-title`;
        const [upper, lower] = ['upper', 'lower'].map(place => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.id = `${doc.id}-${place}`;
            btn.className = 'link-btn pol-doc__fold';
            btn.innerHTML = `<span></span>${window.icon('chevron-down')}`;
            btn.setAttribute('aria-controls', text.id);
            btn.setAttribute('aria-labelledby', `${btn.id} ${title.id}`);
            return btn;
        });
        doc.querySelector('.pol-doc__head').append(upper);
        text.append(lower);
        const fold = open => {
            // 본문 검색(Ctrl+F)에는 접힌 글도 걸림. 이 기능이 없는 브라우저는 일반 숨김
            if (open) text.removeAttribute('hidden');
            else text.setAttribute('hidden', 'onbeforematch' in document.body ? 'until-found' : '');
            doc.classList.toggle('is-folded', !open);
            for (const btn of [upper, lower]) {
                btn.setAttribute('aria-expanded', String(open));
                const label = btn.querySelector('span');
                label.dataset.i18n = open ? 'policy.less' : 'policy.more';
                label.textContent = window.I18N[state.lang][label.dataset.i18n];
            }
        };
        const unfold = () => {
            fold(true);
            if (movesOn()) text.animate({ opacity: [0, 1] }, { duration: 600, easing: 'cubic-bezier(.45, 0, .55, 1)' });
        };
        // 제목 줄 전체가 단추 (글자를 끌어 고르는 동안은 제외)
        doc.addEventListener('click', e => {
            if (text.contains(e.target) || !upper.contains(e.target) && String(window.getSelection())) return;
            if (text.hasAttribute('hidden')) unfold(); else if (e.target.closest('.pol-doc__head')) fold(false);
        });
        lower.addEventListener('click', () => {
            fold(false);
            doc.scrollIntoView({ behavior: 'instant', block: 'start' });
            upper.focus({ preventScroll: true });
        });
        text.addEventListener('beforematch', () => fold(true));
        fold(false);
        return { doc, fold };
    });
    // 방침 주소(#shqe, #drug, #ethics)로 들어오면 그 방침은 펼친 상태
    const ask = hash => docs.find(({ doc }) => `#${doc.id}` === hash)?.fold(true);
    ask(entryHash);
    window.addEventListener('hashchange', e => ask(new URL(e.newURL).hash));
}

function setupMailpick() {
    const root = document.getElementById('mailpick');
    if (!root) return;
    const office = state.company?.offices?.[0] || {};
    const emails = office.emails || (office.email ? [office.email] : ['samjoosm@samjoosm.com']);
    const TO = emails.join(',');
    const TO_ENC = encodeURIComponent(TO);
    const refresh = () => {
        const dict = window.I18N?.[state.lang] || {};
        const subj = encodeURIComponent(dict['contact.subject.default'] || '문의');
        const body = encodeURIComponent(dict['contact.body.default']    || '');
        const urls = {
            gmail:   `https://mail.google.com/mail/?view=cm&fs=1&to=${TO_ENC}&su=${subj}&body=${body}`,
            outlook: `https://outlook.live.com/mail/0/deeplink/compose?to=${TO_ENC}&subject=${subj}&body=${body}`,
            naver:   `https://mail.naver.com/write/popup/?to=${TO_ENC}&subject=${subj}&body=${body}`
        };
        root.querySelectorAll('[data-mail]').forEach(a => {
            a.setAttribute('href', urls[a.dataset.mail] || `mailto:${TO}`);
        });
        // Update visible emails under the picker
        const toEl = document.getElementById('mailpickTo');
        if (toEl) {
            toEl.innerHTML = emails.map(e => `<a href="mailto:${e}">${e}</a>`).join('');
        }
    };
    refresh();
    window.refreshMailpick = refresh;
}

function renderAllI18nDependent() {
    bindStaticData();
    renderKPI();
    renderCeoMessage();
    renderFleet();
    renderServices();
    renderOrg();
    renderHistory();
    renderCerts();
    renderWhyEvidence();
    renderDirections();
    if (typeof window.refreshMailpick === 'function') window.refreshMailpick();
    // 재렌더된 노드들을 reveal 관찰자에 다시 등록 (언어 전환 시 사라짐 방지)
    setupReveal();
}

// ============================================================
// Interactions
// ============================================================
// setupNav 내부에서 채워짐 — 다른 핸들러가 메뉴를 닫을 때 사용
let closeNav = () => {};

function setupNav() {
    const nav = document.getElementById('nav');
    const isMobileNav = () => window.matchMedia('(max-width: 1024px)').matches;
    document.getElementById('langToggle').addEventListener('click', toggleLang);

    // 메뉴 열린 동안 뒤 페이지 스크롤 잠금: 화면에 고정된 장면이 그대로 남도록 페이지는 제자리에 둠.
    // iOS 사파리는 overflow: hidden만으로 안 잠기므로 메뉴 밖의 터치 이동도 막음
    let back = null, held = 0;
    const burger = document.getElementById('burger');
    const menu = document.getElementById('navMenu');
    const holdTouch = e => { if (!menu.contains(e.target) || menu.scrollHeight <= menu.clientHeight) e.preventDefault(); };
    function setNavOpen(open) {
        const body = document.body;
        burger.setAttribute('aria-expanded', String(open));
        for (const el of body.children) if (el !== nav) el.inert = open;       // 키보드·화면 낭독기도 메뉴 안에만 머묾
        if (open) { back = holdPlace(); held = window.scrollY; }   // 메뉴 안에서 언어·동작 버튼을 누르면 페이지 길이가 달라짐
        nav.classList.toggle('is-open', open);
        body.classList.toggle('is-nav-open', open);
        document.documentElement.classList.toggle('is-held', open);
        if (open) {
            document.addEventListener('touchmove', holdTouch, { passive: false });
            nav.querySelector('.nav__top').focus({ preventScroll: true });
        } else {
            document.removeEventListener('touchmove', holdTouch);
            if (Math.abs(window.scrollY - held) < 1) back?.();     // 그 사이 구역이 스스로 자리를 맞췄으면 그대로 둠
        }
        window.dispatchEvent(new Event('scroll'));                 // 스크롤을 따르는 장면이 새 상태를 읽음
    }
    closeNav = () => { if (nav.classList.contains('is-open')) setNavOpen(false); };

    burger.addEventListener('click', () => {
        setNavOpen(!nav.classList.contains('is-open'));
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !nav.classList.contains('is-open')) return;
        closeNav();
        burger.focus({ preventScroll: true });
    });
    window.matchMedia('(max-width: 1024px)').addEventListener('change', () => closeNav());
    const foldItems = () => document.querySelectorAll('.nav__item.is-expanded').forEach(item => {
        item.classList.remove('is-expanded');
        item.querySelector('[data-nav-toggle]')?.setAttribute('aria-expanded', 'false');
    });

    document.querySelectorAll('[data-nav-toggle]').forEach(btn => {
        btn.addEventListener('click', () => {
            const item = btn.closest('.nav__item');
            // 데스크톱: 클릭 = 그룹 대표 섹션으로 이동 (드롭다운은 호버로 열림)
            if (!isMobileNav()) {
                const first = item.querySelector('.nav__mega-col.is-focus a[href^="#"]') || item.querySelector('.nav__dropdown a[href^="#"]');
                btn.blur();
                const hash = first?.getAttribute('href');
                if (hash && !goTo(hash)) location.hash = hash;
                return;
            }
            const isOpen = item.classList.contains('is-expanded');
            foldItems();
            item.classList.toggle('is-expanded', !isOpen);
            btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
        });
    });

    // 메뉴 닫기는 setupPageLinks (화면 이동과 함께), 펼친 목록은 메뉴가 사라진 뒤에 접음
    document.querySelectorAll('.nav__menu a').forEach(a => a.addEventListener('click', () => setTimeout(foldItems, 300)));

    document.addEventListener('click', (e) => {
        if (!nav.contains(e.target)) foldItems();
    });
}

function setupCeoToggle() {
    const btn = document.getElementById('ceoToggle');
    btn.addEventListener('click', () => {
        const target = document.getElementById('ceoMessage');
        const expanded = target.classList.toggle('expanded');
        syncCeoToggle(expanded);
    });
}

function syncCeoToggle(expanded) {
    const btn = document.getElementById('ceoToggle');
    if (!btn) return;
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
    btn.querySelector('span').textContent = expanded
        ? (state.lang === 'ko' ? '인사말 접기' : 'Close message')
        : (state.lang === 'ko' ? '인사말 전문' : 'Full message');
}

function setupTickerPause() {
    // 터치 사용자용 — 탭으로 티커 일시정지/재개 (hover 미지원 기기 대응)
    const tick = document.querySelector('.ticker');
    if (!tick) return;
    tick.addEventListener('click', () => tick.classList.toggle('is-paused'));
}

// 티커 구동 — CSS 애니메이션 대신 JS 직접 구동.
// 감속모션 OS설정과 무관하게 움직인다(2026-07-11 결정). 화면 밖·백그라운드 탭·모션 일시정지 버튼에서만 멈춘다.
function setupTickerMotion() {
    const ticker = document.querySelector('.ticker');
    const track = document.getElementById('vesselTicker');
    if (!ticker || !track) return;
    track.style.animation = 'none'; // 캐시된 구버전 CSS의 keyframe까지 무력화
    let x = 0;
    let last = null;
    let hover = false;
    let visible = true;
    let id = 0;
    // 화면 밖이거나 모션이 멈춘 동안에는 계산도 멈춤
    const wake = () => { if (!id && visible && !document.hidden && (window.CompanyMotion?.isOn() ?? true)) { last = null; id = requestAnimationFrame(frame); } };
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); }).observe(ticker);
    document.addEventListener('visibilitychange', wake);
    document.addEventListener('companymotion', wake);
    const SPEED = 60; // px/s
    ticker.addEventListener('mouseenter', () => { hover = true; });
    ticker.addEventListener('mouseleave', () => { hover = false; });
    function frame(now) {
        id = 0;
        if (last === null) last = now;
        if (!visible || document.hidden || !(window.CompanyMotion?.isOn() ?? true)) return;
        if (!hover && !ticker.classList.contains('is-paused')) {
            x -= SPEED * (now - last) / 1000;
            const half = track.scrollWidth / 2;
            if (half > 0 && -x >= half) x += half; // 절반(1세트) 지나면 이어붙여 무한루프
            track.style.transform = 'translateX(' + x + 'px)';
        }
        last = now;
        id = requestAnimationFrame(frame);
    }
    wake();
}

function setupBackTop() {
    const btn = document.getElementById('backTop');
    // 첫 화면 필름이 끝난 뒤부터 표시
    const film = document.getElementById('voyage');
    // 손가락으로 쓰는 화면에서는 내용을 가리지 않도록 위로 올릴 때만 표시
    const mouse = window.matchMedia('(hover: hover)');
    let was = window.scrollY;
    // 선박 전환 버튼이나 화면 아래의 항목 이름과 같은 자리에 놓이는 동안에는 숨김
    const covers = () => {
        return [...document.querySelectorAll('.fleet-stage__side, .is-voyage .services__index, .is-in-turn .why__index')].some(one => {
            const other = one.getBoundingClientRect();
            return other.bottom > window.innerHeight - 84 && other.top < window.innerHeight && other.right > window.innerWidth - 96;
        });
    };
    window.addEventListener('scroll', () => {
        const y = window.scrollY;
        const past = y > (film ? film.offsetTop + film.offsetHeight - window.innerHeight * 0.6 : 600) && !covers();
        if (!past || mouse.matches) btn.classList.toggle('visible', past);
        else if (Math.abs(y - was) > 4) btn.classList.toggle('visible', y < was);
        was = y;
    }, { passive: true });
    btn.addEventListener('click', () => {
        if (!goToHeight(0)) window.scrollTo({ top: 0, behavior: 'smooth' });
    });
}

// 선박 목록 위에서 스크롤하는 동안에는 행 강조 없음 (css/style.css 7)
function setupRegister() {
    const rows = document.getElementById('vesselBody');
    if (!rows) return;
    let id = 0;
    window.addEventListener('scroll', () => {
        rows.classList.add('is-passing');
        clearTimeout(id);
        id = setTimeout(() => rows.classList.remove('is-passing'), 160);
    }, { passive: true });
}

let curtain = null;
function hideLoading() {
    const loading = curtain;
    curtain = null;                                                 // 한 번만
    if (loading) whenCalm(() => {
        // 히어로 연출은 커튼이 걷히는 순간부터 — 그 전엔 아무도 못 봄
        document.body.classList.add('is-ready');
        window.CompanyMotion?.ready();
        const gone = () => { loading.style.display = 'none'; };
        loading.addEventListener('transitionend', e => { if (e.target === loading) gone(); });
        setTimeout(gone, 1600);                                     // 전환 종료 알림이 오지 않는 경우
        loading.id = 'loading';
        loading.classList.add('hidden');
    });
}
function setupLoading() {
    curtain = document.querySelector('#loading:not(.hidden)');      // .hidden: index.html 의 시간 제한이 먼저 걷음
    curtain?.removeAttribute('id');                                 // 이제부터는 그 제한이 닿지 않음
    // 강력 폴백 — 무조건 1.2초 안에 사라짐 (네트워크 에러 무관)
    setTimeout(hideLoading, 1200);
    // 추가 안전망 — window.load 시점에도 강제
    window.addEventListener('load', () => setTimeout(hideLoading, 400));
}

function setupScrollProgress() {
    const bar = document.getElementById('scrollProgress');
    const film = document.getElementById('voyage');
    if (!bar) return;
    window.addEventListener('scroll', () => {
        const h = document.documentElement;
        const p = h.scrollTop / (h.scrollHeight - h.clientHeight || 1);
        bar.style.transform = 'scaleX(' + Math.min(Math.max(p, 0), 1) + ')';
        bar.classList.toggle('is-off', Boolean(film) && h.scrollTop < film.offsetTop + film.offsetHeight - 80);
    }, { passive: true });
}

function setupNavScrollShadow() {
    const nav = document.getElementById('nav');
    window.addEventListener('scroll', () => {
        nav.classList.toggle('is-scrolled', window.scrollY > 30);
    }, { passive: true });
}


const REVEAL_SELECTOR = '.mv, .cert, .careers-portal';
function setupReveal() {
    window.CompanyMotion?.refresh(REVEAL_SELECTOR);
}

async function init() {
    // 접속은 항상 첫 화면. 해시가 남아 있으면 사이트 안의 링크로 온 경우 (index.html 첫 스크립트)
    const entryHash = location.hash;
    if (!entryHash) window.scrollTo(0, 0);

    setupLoading();
    setupScrollProgress();
    setupNavScrollShadow();
    setupNav();
    setupCeoToggle();
    setupPageLinks();
    setupHistory();
    setupHomeEnd();
    setupRegister();
    setupBackTop();
    setupTickerPause();
    setupTickerMotion();

    let savedLang = null;
    try { savedLang = localStorage.getItem('samjoo-lang'); } catch { /* storage blocked */ }
    const askedLang = new URLSearchParams(location.search).get('lang');      // 영문 화면 바로 열기: ?lang=en
    state.lang = (askedLang || savedLang) === 'en' ? 'en' : 'ko';

    try {
        const [company, fleet, services, history, org, certs] = await Promise.all([
            API.company(), API.fleet(), API.services(),
            API.history(), API.organization(), API.certifications()
        ]);
        state.company = company;
        state.fleet = fleet;
        state.services = services;
        state.history = history;
        state.org = org;
        state.certs = certs;
    } catch (err) {
        console.error('[INIT] data load failed:', err);
    }

    keepPhrases();
    setLanguage(state.lang);
    setupPolicyPrint();
    setupPolicyFold(entryHash);
    setupMailpick();
    window.Voyage?.start();
    setupReveal();
    // 첫 화면 그림이 준비된 뒤에 커튼을 걷음 (늦으면 setupLoading 이 먼저)
    Promise.resolve(document.querySelector('.voyage__still--first')?.decode?.()).catch(() => {}).then(hideLoading);

    if (entryHash) {
        // 렌더가 끝난 뒤에 해시 섹션으로 — 13,000px 스무스 스크롤은 부적절하므로 instant
        const land = () => {
            const el = document.querySelector(entryHash);
            if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
        };
        requestAnimationFrame(land);
        window.addEventListener('load', () => requestAnimationFrame(land), { once: true });
    } else {
        // 데이터 렌더 + 로딩 오버레이 종료 후에도 한 번 더 최상단 강제 (이미지/폰트 reflow 대응)
        requestAnimationFrame(() => window.scrollTo(0, 0));
        window.addEventListener('load', () => window.scrollTo(0, 0), { once: true });
    }
}

document.addEventListener('DOMContentLoaded', init);

/**
 * Live sea for the fleet stage (WebGL2, no library).
 *
 * A ship picture is a cut-out made with a level camera whose angle, height and distance are known (js/fleet-ships.js,
 * lengths in ship lengths, horizon at y = 0). The water, bow wave, wake, reflection and weather are computed here with
 * the same camera, so ship and sea stay locked together from every side: bow, beam, stern or from above.
 * The camera may leave the place of the picture: with the distances of its parts (setShip, gap) the picture is carried
 * over to the camera of this moment, so bow, bridge and funnel shift against each other as they do on the water.
 * Without them an upright plane along the hull carries it, which is good for a small drift only.
 * Besides the level camera there are two more views: straight down (the ship in plan, its name floating on the water)
 * and from the bridge (the ship stands still, horizon and sea move).
 *
 *   setScene(scene, skyPicture)   colours, waves, weather of js/fleet-scenes.js; the sky picture also feeds the reflections
 *   setShip(meta, picture, gap)   one camera angle of one ship; gap = distance of every part from the camera (small PNG), so that the camera can really move
 *   FleetSea.picture(url)         promise of a picture for setShip() and keep(), unpacked beside the page: it is on the graphics card in a few ms then
 *   keep(id, meta, picture, gap)  several pictures of one ship; use(id, other) shows one, state.blend lets the other take over
 *   setName(canvas)               lettering that floats on the water in the view from above
 *   bring(picture, sky)           promise: both go over to the graphics unit in strips, at most one per frame; setScene() and setShip() then find them there.
 *                                 A picture that has not been brought goes over at once, and the page waits for it
 *   draw(view, state)             one frame
 *   busy()                        true: the graphics unit is still at work on the last frame, or the other sea is first. Whoever draws in a
 *                                 loop leaves this sea out then; the page scrolls on, and the next frame is drawn for its own moment
 */
/* Parts of the shaders are adapted from open source (full licence texts in THIRD-PARTY-LICENSES.txt):
 *   waves that fold, Fresnel and sun on a rough sea   jdupuy/whitecaps, (c) 2009 INRIA, Eric Bruneton, Jonathan Dupuy, BSD-3-Clause
 *   choppy step, foam history, net foam, crest light, lightning, rain   Token-Gremlin/natural-disasters, (c) 2026 Davi, MIT
 *   spreading of the foam   squall01337/abyssal-ocean, (c) 2026 Sacha, MIT      spray, drift   directed-games/directed-ocean, (c) 2026 Directed Games and contributors, MIT
 *   crest tint   2Retr0/GodotOceanWaves, (c) 2024 Ethan Truong, MIT             ship waves   gokayfem/glsl-studies, (c) 2026 Gokay Aydogan, MIT
 *   collar and wash of the hull   vipi-n/the-last-voyage, (c) 2026 The Last Voyage Contributors, MIT      tiles without repeats   mmikk/hextile-demo, (c) 2022 mmikk, MIT
 *   rain, snow, rings   MonsterOne1/seasons-lake, (c) 2026 MonsterOne1, MIT     aurora, height fog   OzcanOrhanDemirci/stress_test, (c) 2026 Ozcan Orhan Demirci, MIT
 *   rolling of the fog   zotoio/zoto-viz, (c) 2026 zoto-viz contributors, MIT   bolt   fabioscarparo/cielo-weather-card, (c) 2026 Fabio Scarparo; r3dg0d/ghostfx, (c) 2026 GhostFX Contributors, MIT
 *   random numbers   David Hoskins, Hash without Sine, (c) 2014, MIT */
(function () {
    'use strict';

    const N = 72;   // samples along the waterline, same as in js/fleet-ships.js
    const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

    // Pass 1: tileable waves. 40 sines with deep-water dispersion; rg = slope, b = height.
    const WAVES = `#version 300 es
precision highp float;
#define STEPS 1
uniform vec4 uW[40];
uniform float uRes, uChop;
out vec4 o;
void main() {
    vec2 p = gl_FragCoord.xy / uRes * 6.2831853, q = p;
    for (int j = 0; j < STEPS; j++) {
        vec2 d = vec2(0.);
        for (int i = 0; i < 40; i++) { vec4 w = uW[i]; d += w.xy * (w.z * inversesqrt(dot(w.xy, w.xy)) * cos(dot(w.xy, q) + w.w)); }
        q = p - uChop * d;
    }
    vec3 s = vec3(0.), m = vec3(0.);
    for (int i = 0; i < 40; i++) {
        vec4 w = uW[i]; float a = dot(w.xy, q) + w.w, sn = sin(a), cs = cos(a), l = inversesqrt(dot(w.xy, w.xy));
        s += vec3(w.xy * cs, sn) * w.z;
        m += vec3(w.x * w.x, w.y * w.y, w.x * w.y) * (w.z * l * sn);
    }
    m *= uChop;
    float J = (1. - m.x) * (1. - m.y) - m.z * m.z;
    s.xy = mat2(1. - m.y, m.z, m.z, 1. - m.x) * s.xy / max(J, .35);
    o = vec4(clamp(s, -2., 2.) + .5, clamp(J * .5, 0., 1.));
}`;
    const RIPPLES = WAVES.replace('#define STEPS 1', '#define STEPS 0');
    const FOAM = `#version 300 es
precision highp float;
uniform sampler2D uWaves, uPrev;
uniform vec2 uDrift;
uniform float uDt, uTexel, uBreak;
out vec4 o;
void main() {
    vec2 uv = gl_FragCoord.xy * uTexel, b = uv - uDrift * uDt; vec2 e = vec2(uTexel * 1.5, 0.);
    vec4 c = textureLod(uPrev, b, 0.);
    vec4 n = (textureLod(uPrev, b + e.xy, 0.) + textureLod(uPrev, b - e.xy, 0.) + textureLod(uPrev, b + e.yx, 0.) + textureLod(uPrev, b - e.yx, 0.)) * .25;
    vec2 p = mix(c.rg, n.rg, 1. - exp(-uDt * vec2(1.6, .7)));
    float J = textureLod(uWaves, uv, 0.).a * 2., fold = smoothstep(uBreak, uBreak - .28, J);
    float fresh = max(max(p.r * exp(-uDt * .85) - uDt * .02, 0.), fold);
    float old = max(p.g * exp(-uDt * .16) - uDt * .012, 0.);
    old = min(old + fresh * uDt * .9, 1.);
    o = vec4(fresh, old, max(c.b * exp(-uDt * 6.), smoothstep(.55, .95, fold)), 1.);
}`;          // white water that stays where a crest broke
    const LACE = `#version 300 es
precision highp float;
uniform float uRes; out vec4 o;
vec3 h(vec2 p, vec2 n) { vec3 q = fract(mod(p, n).xyx * vec3(.1031, .1030, .0973) + .071); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float vn(vec2 p, vec2 n) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(h(i, n).x, h(i + vec2(1, 0), n).x, f.x), mix(h(i + vec2(0, 1), n).x, h(i + 1., n).x, f.x), f.y); }
float fbm(vec2 u, vec2 n, float g) { float a = 1., t = 0., m = 0.; for (int i = 0; i < 6; i++) { t += a * vn(u * n, n); m += a; n *= 2.; a *= g; u += .137; } return t / m; }
float wall(vec2 p, vec2 n) {
    vec2 i = floor(p), f = fract(p), d = vec2(8.);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), r = g + .14 + .72 * h(i + g, n).yz - f; float l = length(r); d = l < d.x ? vec2(l, d.x) : vec2(d.x, min(d.y, l)); }
    return 1. - clamp((d.y - d.x) * 1.25, 0., 1.);
}
float even(float x, vec4 q, float p95) {
    return clamp(x < q.x ? .05 + (x - q.x) * .15 / (q.y - q.x) : x < q.y ? mix(.05, .20, (x - q.x) / (q.y - q.x)) : x < q.z ? mix(.20, .50, (x - q.y) / (q.z - q.y)) : x < q.w ? mix(.50, .80, (x - q.z) / (q.w - q.z)) : .80 + (x - q.w) * .15 / (p95 - q.w), 0., 1.);
}
void main() {
    vec2 u = gl_FragCoord.xy / uRes, w = vec2(fbm(u, vec2(5.), .5), fbm(u + .37, vec2(5.), .5)) - .5; float n = fbm(u + .61, vec2(9.), .62);
    float big = wall(u * 7. + w * 2.6, vec2(7.)), mid = wall(u * 19. + w * 4.2, vec2(19.)), small = wall(u * 47. + w * 5., vec2(47.)), lane = wall(u * vec2(3., 17.) + w * vec2(1.3, 5.), vec2(3., 17.));
    vec4 v = vec4(big * .56 + mid * .20 + small * .07 + n * .55, mid * .60 + small * .26 + n * .45, fbm(u + .23, vec2(4.), .5), lane * .55 + mid * .16 + small * .08 + n * .62);
    o = vec4(even(v.r, vec4(.489, .640, .816, .958), 1.062), even(v.g, vec4(.458, .621, .797, .939), 1.038),
             even(v.b, vec4(.322, .392, .519, .638), .715), even(v.a, vec4(.523, .683, .837, .973), 1.073));
}`;          // once at start: foam patterns with even histograms
    const KELVIN = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uK0;
out vec4 o;
void main() {
    vec2 u = gl_FragCoord.xy / uSize; float d = u.x * 640., y = u.y * (.5 * d + 24.), wl = 6.2831853 / uK0; vec3 w = vec3(0.);
    for (int i = 0; i < 160; i++) {
        float s = (float(i) + .5) * .0125, r2 = 1. + s * s, k = uK0 * sqrt(r2), a = k * (d - y * s), b = k * (d + y * s);
        float g = exp(-.32 * r2 * r2) * (.55 + 2.6 * s * s);
        w += g * vec3(s * (cos(b) - cos(a)), -cos(a) - cos(b), (sin(a) + sin(b)) / k);
    }
    w *= .0125 * smoothstep(0., .45 * wl, d) * (1. - smoothstep(.36 * d + .17 * wl, .50 * d + .60 * wl, y)) * (1. - smoothstep(380., 640., d));
    o = vec4(w * uK0 * 1.3, 1.);
}`;        // once at start: ship waves for the speed of the stage
    const AURORA = `#version 300 es
precision highp float;
uniform vec2 uSize, uPl; uniform float uTime; out vec4 o;
vec3 au_aurora(vec2 T, float zoom, float px, float time) {
    if (T.y <= .004) return vec3(0.);
    const vec3 north = vec3(8200., 13500., 21000.), fold = vec3(900., 1500., 2300.), span = vec3(1.3, 1.9, 2.8), thick = vec3(110., 170., 250.), bright = vec3(.95, 1., .8), violet = vec3(.45, .15, .5);
    vec3 rd = normalize(vec3(T.x * zoom, 1., T.y * zoom)), sum = vec3(0.); float t0 = max(2000. / rd.z, 6600. / rd.y), t1 = min(9000. / rd.z, 24500. / rd.y); if (t0 >= t1) return sum;
    float L = (t1 - t0) / 40.;
    for (int i = 0; i < 40; i++) {
        float m = t0 + (float(i) + .5) * L; vec3 p = rd * m;
        for (int k = 0; k < 3; k++) {
            float kf = float(k), s = .001 / span[k], x = p.x * s, a = x + kf * 1.7 + time * .045, b = x * 2.3 + kf * .9 - time * .07, c = x * 5.1 + kf * 2.3 + time * .11, e = x * 11.3 + kf * 4.1 - time * .17;
            float z = north[k] + fold[k] * (.5 * sin(a) + .3 * sin(b) + .22 * sin(c) + .09 * sin(e)), sl = fold[k] * s * (.5 * cos(a) + .69 * cos(b) + 1.122 * cos(c) + 1.017 * cos(e));
            float n = inversesqrt(1. + sl * sl), d = (p.y - z) * n, r = (rd.y - sl * rd.x) * n, w = max(thick[k], 1.2 * m * px * zoom); if (abs(d) - abs(r) * .5 * L > 3. * w) continue;
            float light = abs(r) * L > .01 * w ? .886227 * w / abs(r) * abs(tanh(1.2025 * (d + .5 * r * L) / w) - tanh(1.2025 * (d - .5 * r * L) / w)) : L * exp(-d * d / (w * w));
            light = min(light * thick[k] / w, 12. * thick[k]);
            vec3 q = p + rd * (abs(r) > 1e-4 ? clamp(-d / r, -.5 * L, .5 * L) : 0.);
            float h = q.z - 2350. - 260. * sin(q.x * s / 1.7 + kf * 2.1), foot = m * px * zoom, u = q.x + .05 * h - time * (14. + 5. * kf);
            float ray = 0., per = 190., amp = .56;
            for (int j = 0; j < 3; j++) { float v = u / per, f = fract(v), g = floor(v) + kf * 37. + float(j) * 11.; f = f * f * (3. - 2. * f);
                ray += amp * mix(.5, mix(fract(sin(g * 12.9898) * 43758.5453), fract(sin((g + 1.) * 12.9898) * 43758.5453), f), smoothstep(1.5, 4., per / foot)); per *= .42; amp *= .55; }
            float wave = .5 + .5 * sin(q.x * s / .9 - time * .32 + kf * 2.), quiet = smoothstep(-.55, .35, sin(q.x * s * .55 + time * .021 + kf * 2.6) + .4 * sin(q.x * s * 1.3 - time * .013));
            float up = clamp(smoothstep(700., 3300., h) + violet[k] * smoothstep(200., 1700., h), 0., 1.), hp = max(h, 0.);
            vec3 col = mix(vec3(.16, 1., .48), vec3(.42, .20, 1.), up); col = mix(col, vec3(1., .32, .62), .38 * smoothstep(-45., 25., h) * exp(-max(h + 40., 0.) / 70.));
            sum += col * (light * smoothstep(-45., 25., h) * (exp(-hp / 1300.) * (1. + .6 * up) + 1.9 * exp(-hp / 190.)) * (.22 + 1.5 * ray * ray) * (.35 + .65 * wave * wave) * quiet * bright[k]);
        }
    }
    return sum * .0011 * smoothstep(.004, .05, T.y);
}
void main(){ vec2 u = gl_FragCoord.xy / uSize; o = vec4(au_aurora(vec2((u.x - .5) * 2. * uPl.x, u.y * uPl.y), 2.4, 2. * uPl.x / uSize.x, uTime), 1.); }`;
    const SPRAY = [`#version 300 es
precision highp float;
uniform vec3 uView; uniform float uFlip, uTime, uPulse; uniform vec4 uCam, uShip, uBow; uniform vec2 uRes, uSide;
out vec3 vUv; out float vA;
vec4 h4(float n) { vec4 p = fract(vec4(n) * vec4(.1031, .1030, .0973, .1099)); p += dot(p, p.wzxy + 33.33); return fract((p.xxyz + p.yzzw) * p.zywx); }
void main() {
    int i = gl_VertexID / 6, c = gl_VertexID % 6; vec2 q = vec2(c == 1 || c == 2 || c == 4 ? 1. : 0., c == 2 || c == 4 || c == 5 ? 1. : 0.);
    float n = float(i), life = 1.05 + .8 * h4(n + 3.).x, s = uTime / life + h4(n).x, u = fract(s), T = u * life; vec4 r = h4(n * 1.37 + floor(s) * 7.1), e = h4(n * 2.11 + floor(s) * 3.7);
    float port = r.x < .5 ? -1. : 1., seen = port < 0. ? uSide.x : uSide.y, aft = 13. * r.y * r.y, drag = 1. - exp(-1.1 * T);
    float push = (.55 + .45 * e.x) * (1. - aft / 22.) * sqrt(clamp(uPulse, .05, 1.6)), hb = uBow.y * sqrt(clamp(aft / 9., 0., 1.6));
    vec3 v = vec3(-uBow.z * (.35 + .35 * e.y), port * (3.4 + 6.4 * e.z), 2.6 + 5.2 * e.w * e.w) * push;
    vec3 p = vec3(uBow.x - aft, port * (hb + .3), uBow.w * exp(-aft / 7.)) + vec3(v.x * T - uBow.z * .5 * T * drag * .6, v.y * drag / 1.1, v.z * T - 4.905 * T * T);
    vec2 fwd = vec2(-uCam.y, uCam.x), rgt = vec2(uCam.x, uCam.y), g = p.xy / uShip.x + uCam.w * fwd; float z = dot(g, fwd), size = (.35 + 1.5 * sqrt(u)) * (.7 + .6 * r.z);
    vec2 at = uView.xy + uView.z / z * vec2(uFlip * dot(g, rgt), p.z / uShip.x - uCam.z), px = (q * 2. - 1.) * size / uShip.x * uView.z / z;
    float a = r.w * 6.2832; vUv = vec3(mat2(cos(a), sin(a), -sin(a), cos(a)) * (q * 2. - 1.), n);
    vA = seen * smoothstep(0., .10, u) * (1. - smoothstep(.30, 1., u)) * step(-.2, p.z) * clamp(uPulse, 0., 1.) * .62;
    gl_Position = vA < .004 || z < .05 ? vec4(2., 2., 2., 1.) : vec4((at + px) / uRes * 2. - 1., 0., 1.);
}`, `#version 300 es
precision highp float;
uniform sampler2D uNo; uniform vec3 uColor;
in vec3 vUv; in float vA; out vec4 o;
void main() {
    float r = length(vUv.xy); vec4 n = texture(uNo, vUv.xy * .055 + fract(vUv.z * vec2(.37, .73)));
    float body = smoothstep(1., .15, r), a = body * smoothstep(.30, .75, n.r * .55 + n.g * .45 + body * .22) * vA;
    o = vec4(uColor * (.86 + .14 * n.g), 1.) * a;
}`], RAIN = [`#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uFocal, uTime, uAmount, uWind;
out vec2 vUv; out float vA;
void main() {
    int i = gl_VertexID / 6, c = gl_VertexID % 6; vec2 q = vec2(c == 1 || c == 2 || c == 4 ? 1. : -1., c == 2 || c == 4 || c == 5 ? 1. : -1.);
    vec4 r = fract(vec4(float(i)) * vec4(.1031, .1030, .0973, .1099)); r += dot(r, r.wzxy + 33.33); r = fract((r.xxyz + r.yzzw) * r.zywx);
    float z = 5. + 46. * pow(r.z, 1.2), v = 7.2 + 2.2 * r.w, H = uRes.y / uFocal * z + 1.2, W = uRes.x / uFocal * z + 1.2;
    float gust = .55 + .45 * sin(uTime * .35 + r.x * 3. + z * .11);
    vec2 p = vec2(mod(r.x * W + (uWind * gust + .5 * sin(r.y * 40.)) * uTime, W) - .5 * W, .5 * H - mod(r.y * H + v * uTime, H));
    vec2 dir = normalize(vec2(uWind * gust, -v)), side = vec2(-dir.y, dir.x);
    float len = .5 * v / 60. / z * uFocal, w = .0022 / z * uFocal, wide = max(w, .58);
    vec2 at = p / z * uFocal + dir * q.y * (len + 1.) + side * q.x * (wide + .6);
    vUv = vec2(q.x * (wide + .6) / wide, q.y); vA = step(r.w * .999, uAmount) * min(w / wide, 1.) * (.16 + .20 * smoothstep(30., 5., z));
    gl_Position = vA < .002 ? vec4(2., 2., 2., 1.) : vec4(at / uRes * 2., 0., 1.);
}`, `#version 300 es
precision mediump float;
uniform vec3 uColor; in vec2 vUv; in float vA; out vec4 o;
void main() { float a = vA * smoothstep(1.15, .35, abs(vUv.x)) * smoothstep(1., .55, abs(vUv.y)); o = vec4(uColor, 1.) * a; }`], SNOW = [`#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uFocal, uTime, uAmount, uWind, uFocus;
out vec2 vP; flat out vec3 vA;
void main() {
    int i = gl_VertexID / 6, c = gl_VertexID % 6; vec2 q = vec2(c == 1 || c == 2 || c == 4 ? 1. : -1., c == 2 || c == 4 || c == 5 ? 1. : -1.);
    vec4 r = fract(vec4(float(i)) * vec4(.1031, .1030, .0973, .1099)); r += dot(r, r.wzxy + 33.33); r = fract((r.xxyz + r.yzzw) * r.zywx);
    float z = 2.2 + 38. * r.z * sqrt(r.z), H = uRes.y / uFocal * z + .5, W = uRes.x / uFocal * z + .5, fall = .8 + .5 * r.w, s = uTime * (.8 + r.w) + r.x * 40., gust = .7 + .6 * r.w;
    vec2 p = vec2(mod(r.x * W + uWind * uTime * gust + .28 * sin(s) + .11 * sin(s * 2.7), W) - .5 * W, .5 * H - mod(r.y * H + fall * uTime + .08 * sin(s * 1.3), H));
    vec2 v = vec2(uWind * gust + .28 * (.8 + r.w) * cos(s), -fall); float speed = length(v), k = uFocal / z;
    float flake = (.0016 + .0026 * r.w * r.w) * k, blur = .0105 * abs(1. / z - 1. / uFocus) * uFocal, R = max(sqrt(flake * flake + blur * blur), .75), L = .5 * speed / 120. * k;
    float a = 3.4 * flake * flake / (R * R) * R / (R + L);
    vA = vec3(R, L, clamp(a, 0., .92) * step(r.w * .999, uAmount) * smoothstep(2.2, 3.2, z) * smoothstep(40., 24., z)); vP = q * vec2(R * 1.5 + 1., R * 1.5 + L + 1.);
    vec2 d = v / speed; gl_Position = vA.z < .012 ? vec4(2., 2., 2., 1.) : vec4((p * k + vP.x * vec2(d.y, -d.x) + vP.y * d) / uRes * 2., 0., 1.);
}`, `#version 300 es
precision mediump float;
uniform vec3 uColor; in vec2 vP; flat in vec3 vA; out vec4 o;
void main() { vec2 d = vec2(vP.x, max(abs(vP.y) - vA.y, 0.)) / (vA.x + .5); float a = vA.z * (exp(-dot(d, d) * 2.2) - .007); o = vec4(uColor, 1.) * a; }`];

    // Once at start: foam and mist patterns.
    const NOISE = `#version 300 es
precision highp float;
uniform float uRes; out vec4 o;
float h(vec2 p, vec2 n, float s){ p = mod(p, n); return fract(sin(dot(p, vec2(127.1, 311.7)) + s * 17.3) * 43758.5453); }
float v(vec2 p, vec2 n, float s){ vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(h(i, n, s), h(i + vec2(1, 0), n, s), f.x), mix(h(i + vec2(0, 1), n, s), h(i + vec2(1, 1), n, s), f.x), f.y); }
float fbm(vec2 p, vec2 n, float s, float g){ float a = 1., t = 0., m = 0.; for (int i = 0; i < 6; i++) { t += a * v(p, n, s + float(i)); m += a; p *= 2.; n *= 2.; a *= g; } return t / m; }
void main(){
    vec2 u = gl_FragCoord.xy / uRes;
    vec2 q = u * 8. + vec2(fbm(u * 6., vec2(6.), 5., .55), fbm(u * 6., vec2(6.), 9., .55)) * 1.6;
    float cell = 1. - abs(2. * fbm(q, vec2(8.), 1., .62) - 1.);
    o = vec4(fbm(u * 10., vec2(10.), 2., .7), cell, fbm(u * vec2(3., 20.), vec2(3., 20.), 3., .6), fbm(u * 4., vec2(4.), 4., .5));
}`;

    const MAIN = `#version 300 es
precision highp float;
uniform vec3 uView;              // view centre x, horizon y, focal length (px)
uniform float uFlip;             // -1: port side, the whole scene is mirrored
uniform vec4 uCam, uPcam;        // sin, cos of the view angle, height, distance: camera now, camera of the picture
uniform vec2 uEye;               // where the camera stands now (ship lengths from midship)
uniform vec4 uMode;              // x: 0 level camera, 1 straight down (yz = heading on the screen, w = height), 2 on board (yz = sin, cos of the roll, w = pitch)
uniform vec4 uName;              // box of the floating name (px from the top left)
uniform vec3 uShade;             // straight down: shadow of the ship on the water (m); canvas height (px)
uniform float uInk;              // how much of the floating name is there (0..1)
uniform float uFill;             // light into the dark parts of the ship
uniform vec4 uProxy;             // upright plane that carries the picture: point, direction
uniform vec4 uShip;              // length, half breadth, midship station, distance run (m)
uniform vec4 uMove;              // surge (ship lengths), heave (m), pitch, roll (rad)
uniform vec4 uRect;              // bounds of the ship picture
uniform vec2 uWx; uniform float uWy[${N}];
uniform vec2 uHx; uniform float uHb[${N}];
uniform float uShow, uTime, uTile, uReal; uniform vec2 uLean; uniform vec3 uLamp;     // uReal 1: the picture has been carried to the camera of this moment (CARRY)
uniform vec4 uSea;               // wave height (m), ripples, whitecaps, visibility (ship lengths)
uniform vec4 uAir;               // drifting mist, rain, aurora, lightning now
uniform vec3 uDeep, uBody, uHigh, uFoam, uLight;
uniform vec4 uSun; uniform vec3 uSunCol;   // x, y above the horizon, strength, sharpness
uniform vec3 uPlate;             // half width and height of the sky picture, camera drift (tangents)
uniform sampler2D uPic, uWa, uWb, uNo, uSky, uText;
uniform sampler2D uFo, uFm, uKe, uAu;    // foam history, foam patterns, ship waves, aurora
uniform vec4 uSet;               // swell: rms slope, shortest and longest wave (m), rms height (m)
uniform vec4 uGust;              // wind (m/s), strength of the wake, pixels of the sky picture per tangent, fog on the water
uniform vec2 uBlow;              // direction of the wind on the water
uniform vec4 uBolt;              // lightning: foot (tangents x, y), seed; w = light wrap of the ship
uniform float uWater;            // 0: this part of the picture is above the horizon, nothing of the water is computed
uniform float uOver;             // 1: northern lights and lightning are drawn here, over the name; 0: another canvas draws them behind the name
out vec4 o;
vec2 rl_foot(float z, float H, float f, float L) { float a = z * L / f, b = a * max(z / H, 1.); return vec2(max(a, b * .125), b); }
vec2 rl_lost(vec2 foot, float rms, float lo, float hi) { vec2 x = clamp(log2(foot * 2.4 / lo) / log2(hi / lo), 0., 1.); return .5 * rms * rms * x * (1.6 - .6 * x); }
float rl_capillary(float wind) { return .0005 + .00085 * wind; }
float rl_fresnel(float nv, float along) {
    float s = sqrt(along); return .02 + .98 * pow(clamp(1. - nv, 0., 1.), 5. * exp(-2.69 * s)) / (1. + 22.7 * s * sqrt(s));
}
float rl_lift(vec2 var) { return 1.2 * sqrt(var.y); }
float rl_sun(vec3 V, vec3 S, vec2 slope, vec2 var, vec2 fwd, vec2 rgt) {
    vec3 h = normalize(V + S); float hz = max(h.z, .05); vec2 d = -h.xy / hz - slope; d = vec2(dot(d, rgt), dot(d, fwd));
    float p = exp(-.5 * (d.x * d.x / var.x + d.y * d.y / var.y)) / (6.28318 * sqrt(var.x * var.y)), hv = 1. - max(dot(V, h), 0.), hv2 = hv * hv, sg = .6 * sqrt(var.y);
    float shade = 1. / (1. + sg / max(V.z, .015) + sg / max(S.z, .015));
    return (.02 + .98 * hv2 * hv2 * hv) * p * shade / (4. * max(V.z, .05) * hz * hz * hz * hz);
}
float rl_sparkle(vec2 Q, float t, vec2 foot) {
    float near = exp(-foot.x * foot.x * 18.); if (near < .02) return 1.;
    vec2 g = Q * vec2(1.3, 1.3), c = floor(g), f = g - c - .5; vec3 r = fract(c.xyx * vec3(.1031, .1030, .0973)); r += dot(r, r.yzx + 33.33); r = fract((r.xxy + r.yzz) * r.zyx);
    float life = fract(t * (.7 + r.x) + r.y), on = smoothstep(0., .12, life) * smoothstep(.45, .15, life) * step(.45, r.z); vec2 e = f - (r.xy - .5) * .5;
    return mix(1., .30 + on * exp(-dot(e, e) * 22.) * 38., near);
}
float rl_skyLod(vec2 var, float skyPx) { return clamp(log2(sqrt(var.x) * .8 * skyPx + 1.), 0., 7.); }
vec2 rl_smear(vec2 var, float below) { return vec2(.7, 2.) * sqrt(var) * below; }
vec3 cs_glow(vec3 V, vec3 S, vec2 slope, float crest, vec3 body, vec3 sunCol, vec3 sky) {
    vec3 N = normalize(vec3(-slope, 1.)); float thin = crest * crest * (3. - 2. * crest), back = max(dot(-V, S), 0.), away = .5 - .5 * dot(S, N);
    float sun = thin * back * back * back * back * away * away * away * 6.8, nv = max(dot(N, V), 0.);
    vec3 tint = body * vec3(.90, 1.15, .85);
    return tint * (sunCol * sun + sky * (.10 * thin + .35 * nv * nv));
}
vec2 wc_lane(vec2 Q, vec2 wind) { return vec2(dot(Q, wind), dot(Q, vec2(-wind.y, wind.x))) / vec2(61., 43.); }
vec3 wc_foam(vec2 h, vec4 lane, vec4 net, vec2 foot, float amount) {
    float here = .25 + 1.5 * lane.b * lane.b, c = 1. - exp(-(h.r * 1.45 + h.g * .42 * here) * amount), any = smoothstep(.004, .06, c); if (any <= 0.) return vec3(0., 0., .5);
    float young = smoothstep(.35, .9, h.r), v = .5 + (mix(net.r * .5 + lane.a * .5, net.g * .55 + net.r * .45, young) - .5) * 1.35, blur = smoothstep(.8, 5., foot.y), soft = .15 + .10 * young + .24 * smoothstep(.1, 1.6, foot.y);
    float white = mix(smoothstep(1. - c - soft, 1. - c + soft, v) * any, c, blur), d = min(c * 2.2, 1.);
    return vec3(white * (.58 + .22 * young + .20 * smoothstep(.55, .95, v)), mix(smoothstep(.75 - d, 1.25 - d, v) * any, d, blur) * .8, v);
}
vec3 wc_shade(vec3 foam, vec3 sky, vec3 sunCol, float sunUp, vec2 slope, vec2 sunDir, float relief) {
    float side = clamp(.5 - dot(slope, sunDir) * 1.8, 0., 1.);
    return foam * (sky * (.55 + .30 * relief) + sunCol * (.20 + .55 * side) * (.35 + .65 * sunUp));
}
vec4 bw_wash(sampler2D fm, vec4 net, vec4 fine, float along, float t, float dist, float bk, float y, float B, vec2 foot, float power, float over_) {
    float tp = max(t, 0.), k = max(bk, 0.), out_ = max(mix(dist, y - B * .9, smoothstep(-3., 3., bk)), 0.), hw = B * (.62 + .30 * (1. - exp(-k / 80.))) + .035 * k;
    if (t < -1.5 || (out_ > 18.6 + .11 * tp && (bk < -5. || y > hw * (1.6 + .0013 * k) + 4.5))) return vec4(0.);
    vec4 slow = textureLod(fm, vec2(along / 210., .31), 1.);
    float here = net.b, side = smoothstep(-1.5, 2.5, t), on = smoothstep(-5., 4., bk);
    float mid = 13.5 * (1. - exp(-tp / 47.)) - 3.5 * (1. - exp(-k / 45.)) + (here - .5) * min(tp * .07, 4.), w = 1.0 + .042 * tp, x = (out_ - mid) / w, g = exp(-x * x);
    float roll = g * .985 * exp(-pow(tp / (38. * power), 1.6)), line = g * .46 * exp(-tp / 170.) * (.4 + 1.2 * here), in_ = smoothstep(mid + w * .4, mid - w, out_);
    float sheet = in_ * (.86 * exp(-tp / (21. * power)) + .30 * exp(-tp / 190.) * here), rub = (1. - on) * exp(-out_ / (.9 + .016 * tp)) * (.5 + .45 * exp(-tp / 25.));
    float v = abs(y - (slow.b - .5) * min(k * .07, 9.)) / hw, flat_ = exp(-v * v * v * v);
    float core = on * flat_ * (.93 * exp(-pow(k / (40. * power), 1.1)) + .36 * exp(-k / 240.) * (.3 + 1.2 * here)), e = (v - .97) / (.17 + .0005 * k), edge = on * exp(-e * e) * (.50 * exp(-k / 130.) + .20 * exp(-k / 520.));
    float c = 1. - (1. - side * roll * min(power, 1.)) * (1. - side * line) * (1. - side * sheet) * (1. - side * rub) * (1. - core) * (1. - edge), old = max(1. - exp(-tp / 60.), on * (1. - exp(-k / 70.)));
    float p = .5 + (mix(fine.g * .55 + net.g * .45, net.a * .55 + fine.r * .45, old) - .5) * 1.35, blur = smoothstep(.8, 5., foot.y), soft = .11 + .22 * smoothstep(.1, 1.6, foot.y);
    float white = mix(smoothstep(1. - c - soft, 1. - c + soft, p) * smoothstep(0., .05, c), c, blur);
    float veil = max(side * in_ * exp(-tp / 130.), on * flat_ * exp(-k / 330.)) * (.55 + .6 * here), calm = max(on * exp(-pow(v / 1.12, 6.)) * exp(-k / 900.), side * in_ * .45);
    white *= .66 + .31 * smoothstep(-.1, .9, fine.r * .6 + net.b * .4);
    if (over_ > 0.) {                                                       // seen from above: thin and thick froth, drawn out along the ship, no cut edges
        vec4 far_ = textureLod(fm, vec2(along / 88., y / 15. + here * .15), max(log2(sqrt(foot.x * foot.y) * 5.), 0.)), near_ = textureLod(fm, vec2(along / 23., y / 6.5 + .37), max(log2(sqrt(foot.x * foot.y) * 20.), 0.));
        float streak = far_.r * .5 + near_.g * .5, thick = max(c * 1.85 - .05 - (1. - streak) * (.98 - .5 * c), 0.), froth = 1. - exp(-thick * 2.9);
        froth *= .70 + .30 * smoothstep(.15, .75, near_.g * .5 + fine.g * .5); white = mix(white, froth * .95, over_);
    }
    return vec4(white, clamp(veil, 0., 1.), calm, side * 1.1 * roll * exp(-tp / 26.) + .3 * core);
}
float bw_lap(sampler2D fm, vec2 W, float h, float t) {
    vec4 n = texture(fm, vec2(W.x / 31., W.y / 31. + h * .030)), m = texture(fm, vec2(W.x / 12., h * .16 + .3)); float e = (t - 4.) / 9., reach = .04 + .75 * n.b * n.b + 1.5 * exp(-e * e);
    return smoothstep(.30, .80, exp(-max(h, 0.) / reach) * (.62 + .38 * m.r)) * (.45 + .50 * n.r);
}
vec3 kw_wake(sampler2D bake, vec2 P, float source) {
    float d = source - P.x, y = abs(P.y); vec3 w = texture(bake, vec2(clamp(d, 0., 640.) / 640., y / (.5 * max(d, 0.) + 24.))).rgb;
    return vec3(w.g, w.r * sign(P.y), w.b) * step(0., d);
}
vec4 rs_rain(sampler2D no, vec2 Q, float foot, float amount, vec2 wind, float time) {
    vec2 g = vec2(dot(Q, wind), dot(Q, vec2(-wind.y, wind.x))) * vec2(.0085, .0031) - vec2(time * .055, 0.);
    float sheet = smoothstep(.36, .70, texture(no, g).a), near = 1. - smoothstep(.03, .12, foot); vec2 s = vec2(0.);
    if (near > 0.) {
        vec2 p = Q * 2.6, c = floor(p), f = p - c - .5; vec3 r = fract(c.xyx * vec3(.1031, .1030, .0973)); r += dot(r, r.yzx + 33.33); r = fract((r.xxy + r.yzz) * r.zyx);
        float ph = fract(time * (.9 + .6 * r.x) + r.y), d = length(f - (r.xy - .5) * .3), x = (d - ph * .42) * 24.; s = f / max(d, .02) * cos(x * 1.6) * exp(-x * x) * (1. - ph) * (1. - ph) * step(r.z, amount * .85) * .32 * near;
    }
    return vec4(s, amount * (.010 + .022 * sheet), amount * (.05 + .24 * sheet));
}
float fb_path(float h0, float h1, float dist, float top) {
    float d = h1 - h0; return abs(d) < .05 ? dist * exp(-h0 / top) : dist * top * (exp(-h0 / top) - exp(-h1 / top)) / d;
}
float fb_fog(sampler2D no, vec2 C, vec2 P, float h0, float h1, float dist, float thick, float top, vec2 drift, float time) {
    vec2 m = mix(C, P, .64); float a = texture(no, P * .0019 + drift * time).a, b = texture(no, m * .0033 + drift * time * 1.8 + .4).a;
    float bank = mix(.18, 1.9, smoothstep(.34, .68, a * .58 + b * .42)); top *= .65 + .9 * b;
    return 1. - exp(-thick * .01 * bank * fb_path(h0, h1, dist, top));
}
float fb_sky(sampler2D no, vec2 T, float h0, float thick, float top, vec2 drift, float time) {
    float n = texture(no, vec2(T.x * 1.1, T.y * 5.) + drift * time * 9.).a; top *= .55 + 1.1 * n;
    return 1. - exp(-thick * .01 * min(top * exp(-h0 / top) / max(T.y, .0015), 2600.) * mix(.4, 1.6, smoothstep(.35, .66, n)));
}
vec3 lw_air(vec3 p, float a, vec3 skyAround, vec3 seaColour, float up, float amount) {
    vec3 amb = mix(seaColour, skyAround, .35 + .65 * up); amb /= max(dot(amb, vec3(.2126, .7152, .0722)), .02); return p * mix(vec3(1.), clamp(amb, .6, 1.5), amount);
}
vec3 lw_wrap(sampler2D pic, vec2 uv, vec3 p, float a, vec3 skyHere, float amount) {
    float soft = textureLod(pic, uv, 3.5).a, rim = a * clamp((1. - soft) * 1.6, 0., 1.); return p + skyHere * rim * rim * amount * (1. - clamp(p, 0., 1.));
}
vec3 lw_sun(sampler2D pic, vec2 uv, vec3 p, float a, float sunX, vec3 sunCol, float amount) {
    float side = textureLod(pic, uv + vec2(sunX * .006, -.004), 2.).a; return p + sunCol * a * clamp(a - side, 0., 1.) * amount * (.25 + dot(p, vec3(.3, .6, .1)));
}
float lb_n(float x, float s) { float i = floor(x), f = x - i; f = f * f * (3. - 2. * f); return mix(fract(sin(i * 12.9898 + s) * 43758.5453), fract(sin((i + 1.) * 12.9898 + s) * 43758.5453), f) - .5; }
float lb_x(float y, float s) { return lb_n(y * 11., s) * .058 + lb_n(y * 41., s + 3.) * .021 + lb_n(y * 150., s + 7.) * .0075 + lb_n(y * 420., s + 11.) * .0026; }
vec3 lb_bolt(vec2 T, vec3 at, float seed, float px, float power) {
    if (power <= .02 || T.y > at.y + .03 || T.y < at.z) return vec3(0.);
    float e = .0012, x = at.x + lb_x(T.y, seed), sl = (lb_x(T.y + e, seed) - lb_x(T.y - e, seed)) / (2. * e), d = abs(T.x - x) * inversesqrt(1. + sl * sl) / px, top = 1. - smoothstep(at.y - .02, at.y + .03, T.y);
    float sum = exp(-d * d * .80) * 2.6 + exp(-d * .22) * .20 + .05 * exp(-d * .016);
    for (int i = 0; i < 5; i++) {
        float f = float(i), r = fract(sin(seed * 1.7 + f * 41.3) * 9341.7), yb = mix(at.y * .96, at.y * .30, (f + r) / 5.), k = yb - T.y, len = at.y * (.12 + .30 * r); if (k < 0. || k > len) continue;
        float bx = at.x + lb_x(yb, seed) + k * (r > .5 ? 1. : -1.) * (.35 + .75 * fract(r * 7.)) + (lb_x(T.y, seed + 20. + f) - lb_x(yb, seed + 20. + f)) * .8, b = abs(T.x - bx) * .86 / px;
        sum += (exp(-b * b * 1.6) * .85 + exp(-b * .35) * .07) * (1. - k / len);
    }
    return vec3(.80, .86, 1.) * sum * power * top;
}
vec3 lb_cloud(sampler2D no, vec2 T, vec3 at, float power) {
    vec2 d = (T - vec2(at.x, at.y * 1.05)) / vec2(.30, .13); float n = texture(no, T * vec2(1.1, 2.3) + at.x).a;
    return vec3(.55, .62, .80) * power * (.05 + exp(-dot(d, d)) * smoothstep(.30, .72, n) * .85);
}
float ss_lit(sampler2D pic, vec2 p, vec3 S, vec4 plane, vec4 cam, vec4 rect) {
    float den = S.x * plane.w - S.y * plane.z; if (abs(den) < 1e-4) return 1.;
    vec2 a = plane.xy - p; float k = (a.x * plane.w - a.y * plane.z) / den; if (k <= 0.) return 1.;
    vec2 f = vec2(-cam.y, cam.x), q = p + k * S.xy + cam.w * f; float z = dot(q, f); if (z < .05) return 1.;
    vec2 m = (vec2(dot(q, vec2(cam.x, cam.y)), cam.z - k * S.z) / z - rect.xy) / (rect.zw - rect.xy);
    if (m.x < 0. || m.x > 1. || m.y < 0. || m.y > 1.) return 1.;
    return 1. - textureLod(pic, m, 3.).a;
}
vec4 ht_texture(sampler2D tex, vec2 st) {
    vec2 dx = dFdx(st), dy = dFdy(st), k = mat2(1., 0., -.57735027, 1.15470054) * st * 3.4641016, b = floor(k), f = fract(k);
    float z = 1. - f.x - f.y, s = step(0., -z), e = 2. * s - 1.;
    vec3 w = vec3(-z * e, s - f.y * e, s - f.x * e); w = w * w * w; w *= w; w /= w.x + w.y + w.z;
    vec2 v1 = b + s, v2 = b + vec2(s, 1. - s), v3 = b + vec2(1. - s, s); const mat2 h = mat2(127.1, 269.5, 311.7, 183.3);
    vec4 c = vec4(0.); float n = 0.;
    if (w.x > .02) { c += w.x * textureGrad(tex, st + fract(sin(h * v1) * 43758.5453), dx, dy); n += w.x; }
    if (w.y > .02) { c += w.y * textureGrad(tex, st + fract(sin(h * v2) * 43758.5453), dx, dy); n += w.y; }
    if (w.z > .02) { c += w.z * textureGrad(tex, st + fract(sin(h * v3) * 43758.5453), dx, dy); n += w.z; }
    return c / n;
}
vec4 ht_level(sampler2D tex, vec2 st, float lod) {
    vec2 k = mat2(1., 0., -.57735027, 1.15470054) * st * 3.4641016, b = floor(k), f = fract(k);
    float z = 1. - f.x - f.y, s = step(0., -z), e = 2. * s - 1.;
    vec3 w = vec3(-z * e, s - f.y * e, s - f.x * e); w = w * w * w; w *= w; w /= w.x + w.y + w.z;
    vec2 v1 = b + s, v2 = b + vec2(s, 1. - s), v3 = b + vec2(1. - s, s); const mat2 h = mat2(127.1, 269.5, 311.7, 183.3);
    vec4 c = vec4(0.); float n = 0.;
    if (w.x > .02) { c += w.x * textureLod(tex, st + fract(sin(h * v1) * 43758.5453), lod); n += w.x; }
    if (w.y > .02) { c += w.y * textureLod(tex, st + fract(sin(h * v2) * 43758.5453), lod); n += w.y; }
    if (w.z > .02) { c += w.z * textureLod(tex, st + fract(sin(h * v3) * 43758.5453), lod); n += w.z; }
    return c / n;
}

vec3 lit(vec3 p, float a){ float y = dot(p, vec3(.3, .6, .1)); return min((p + mix(p, vec3(y), .5) * uFill * exp(-3. * y / max(a, .01))) * uLight, vec3(a)); }     // the darker, the more; half of it without colour: black stays black
float arr(float u, int k){ float f = clamp(u, 0., 1.) * float(${N} - 1); int i = int(min(floor(f), float(${N} - 2))); float t = f - float(i);
    return k == 0 ? mix(uWy[i], uWy[i + 1], t) : mix(uHb[i], uHb[i + 1], t); }
float half_(float x){ return arr((x - uHx.x) / (uHx.y - uHx.x), 1); }
float g2(float x){ return exp(-x * x); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 plate(vec2 t, float lod){ return textureLod(uSky, vec2(.5 + (t.x * uFlip + uPlate.z) / (2. * uPlate.x), 1. - clamp(t.y / uPlate.y, .02, .98)), lod).rgb; }
vec3 aurora(vec2 p, float lod){ return textureLod(uAu, vec2(.5 + (p.x * uFlip + uPlate.z) / (2. * uPlate.x), clamp(p.y / uPlate.y, .004, .996)), lod).rgb * smoothstep(0., .01, p.y) * smoothstep(1.02, .90, p.y / uPlate.y); }

// heavy weather: the bow digs in every few seconds and throws up spray; q = metres beside and above the foot of the stem
float spray(vec2 q, float t){
    float s = 0.;
    for (int i = 0; i < 2; i++) {
        float k = float(i), u = t / 5.6 + k * .47, n = floor(u), p = fract(u), v = hash(vec2(n, k)), life = smoothstep(0., .05, p) * (1. - smoothstep(.18, .62, p));
        float top = (9. + 9. * v) * sqrt(min(p / .16, 1.)) * (1. - .55 * smoothstep(.2, .6, p)), wide = 7. + 34. * p + 5. * v; vec2 m = q - vec2((v - .5) * 5., 0.);
        float a = textureLod(uNo, m / vec2(34., 26.) + vec2(v + p * .10, p * .55 + k * .3), 1.).a, b = textureLod(uNo, m / vec2(9., 7.) + vec2(v * 3., p * 1.5), 2.).r;
        float edge = top * (.55 + .9 * a) * exp(-m.x * m.x / (wide * wide)); if (edge < .4) continue;
        s += life * (1. - smoothstep(edge * .25, edge, m.y)) * smoothstep(.4, 2., edge) * exp(-m.x * m.x / (wide * wide)) * smoothstep(-2.5, 1., m.y) * smoothstep(.30, .74, a * .55 + b * .62) * (.55 + .5 * v);
    }
    return s;
}

vec2 plan(vec2 P){ vec2 h = P / uShip.x - vec2(uMove.x, 0.); return (vec2(h.x, -h.y) - uRect.xy) / (uRect.zw - uRect.xy); }
float inside(vec2 m){ vec2 a = step(vec2(0.), m) * step(m, vec2(1.)); return a.x * a.y; }

void main(){
    vec2 f = gl_FragCoord.xy; float X = (f.x - uView.x) / uView.z * uFlip, Y = (uView.y - f.y) / uView.z; vec2 scr = vec2(X, Y);
    bool top = uMode.x > .5 && uMode.x < 1.5, deck = uMode.x > 1.5;
    if (deck) { X = uMode.z * scr.x - uMode.y * scr.y; Y = uMode.y * scr.x + uMode.z * scr.y + uMode.w; }
    float H = uCam.z, L = uShip.x; vec2 fwd = vec2(-uCam.y, uCam.x), rgt = vec2(uCam.x, uCam.y); float ahead = 1.; if (uLean.y > 0.) { ahead = uLean.x - scr.y * uLean.y; Y = uLean.y + scr.y * uLean.x; } vec2 dir = ahead * fwd + X * rgt, C0 = uEye; X /= max(ahead, .25);
    vec3 far = plate(vec2(X, .004), 5.5); far += uAir.w * vec3(.30, .34, .42);

    // ---- ship: from this pixel to the carrying plane, from there into the picture
    vec2 pf = vec2(-uPcam.y, uPcam.x), pr = vec2(uPcam.x, uPcam.y), e = uProxy.xy - C0; float den = dir.x * uProxy.w - dir.y * uProxy.z;
    float zs = (e.x * uProxy.w - e.y * uProxy.z) / (abs(den) < .02 ? .02 : den); vec2 Q0 = C0 + zs * dir - vec2(uMove.x, 0.), rel = Q0 + uPcam.w * pf;
    float zp = max(dot(rel, pf), .02), Xp = dot(rel, pr) / zp, Yp = (uPcam.z - H + Y * zs + (uMove.y + uMove.z * Q0.x * L) / L) / zp;
    if (uReal > .5) { Xp = scr.x; Yp = scr.y; zp = zs = 1.; }
    float wu = (Xp - uWx.x) / (uWx.y - uWx.x), yw = arr(wu, 0), zw = uPcam.z / (uLean.y + yw * uLean.x), on = step(.02, zs) * step(uRect.x, Xp) * step(Xp, uRect.z);
    float hAbove = (yw - Yp) * zw * L / max(uLean.x, .25); vec2 Ws = ((uReal > .5 ? C0 - vec2(uMove.x, 0.) : -uPcam.w * pf) + zw * ((uLean.x - yw * uLean.y) * pf + Xp * pr)) * L;       // height above still water, foot of the hull (m)
    if (uReal < .5) Xp -= uMove.w * hAbove / L / zp * pr.y;                                                         // roll
    if (deck) { Xp = scr.x; Yp = scr.y; hAbove = 99.; zw = 0.; on = step(uRect.x, Xp) * step(Xp, uRect.z); }
    if (top) on = 0.;

    float adv = uShip.w, xm = uShip.z, bow = uHx.y; vec4 outc = vec4(0.); vec2 P = vec2(0.);
    if (uWater > .5) {
    // ---- water: follow the ray through the waves
    float z0 = H / max(Y, 1e-4), relief = uSea.x * clamp(1.5 - z0 * .22, .0, 1.), zz = z0; P = (C0 + z0 * dir) * L;
    if (relief > .02 && Y > 0.) {
        float top_ = 3. * uSet.w * relief / (H * L), za = z0 * max(1. - top_, .15), zb = z0 * (1. + top_), st = (zb - za) / 7., pz = za, pd = 1.;
        for (int i = 0; i < 8; i++) {
            float z = za + st * float(i), hh = (textureLod(uWa, ((C0 + z * dir) * L + vec2(adv, 0.)) / uTile, 0.).z - .5) * uTile / 6.2831853 * relief / max(uSea.x, .01), d = (H - Y * z) * L - hh;
            if (d < 0.) { zz = mix(pz, z, pd / (pd - d)); break; } pz = z; pd = d; zz = z;
        }
        P = (C0 + zz * dir) * L;
    }
    if (top) { vec2 q = vec2(X, -Y); P = (vec2(dot(q, uMode.yz), dot(q, vec2(-uMode.z, uMode.y))) + uEye) * L; zz = uMode.w; }
    vec2 Q = P + vec2(adv, 0.);                                            // fixed to the water, so it streams past the hull
    vec4 a = texture(uWa, Q / uTile), b = top ? ht_level(uWb, mat2(.86, -.5, .5, .86) * Q / 27., log2(L / uView.z * 256. / 27.)) : texture(uWb, mat2(.86, -.5, .5, .86) * Q / 27.), c = top ? ht_level(uWb, mat2(.6, .8, -.8, .6) * Q / 7.3, log2(L / uView.z * 256. / 7.3)) : texture(uWb, mat2(.6, .8, -.8, .6) * Q / 7.3), d2 = texture(uWb, mat2(.28, -.96, .96, .28) * Q / 2.3);
    vec3 wa = a.xyz - .5, wb = b.xyz - .5, wc = c.xyz - .5, wd = d2.xyz - .5; float z = zz;
    wb.xy = mat2(.86, .5, -.5, .86) * wb.xy; wc.xy = mat2(.6, -.8, .8, .6) * wc.xy; wd.xy = mat2(.28, .96, -.96, .28) * wd.xy;
    vec2 s = wa.xy * .86 + (wb.xy * .56 + wc.xy * .34 + wd.xy * .30 * exp(-z * 3.)) * uSea.y;

    // ---- bow wave, foam along the side, wake
    float xi = P.x - uMove.x * L + xm, st = uHx.x, ay = abs(P.y), t = bow - xi;
    float hb = half_(xi), hs = (half_(xi + 1.5) - half_(xi - 1.5)) / 3., dist = (ay - hb) / sqrt(1. + hs * hs);
    if (xi > bow) dist = length(vec2(xi - bow, ay)); if (xi < st) dist = length(vec2(st - xi, max(ay - hb, 0.)));
    float over_ = top ? 1. : smoothstep(.12, .36, Y / length(vec3(dir, Y))), outside = smoothstep(-2.6, -.4, dist); vec2 foot = top ? vec2(L / uView.z) : rl_foot(z, H, uView.z, L);
    vec3 ks = (kw_wake(uKe, vec2(xi, P.y), bow - 5.) * .55 - kw_wake(uKe, vec2(xi, P.y), st + 6.) * .35) * uShow * outside * uGust.y;
    vec4 n34, n13, lane; vec2 q34 = Q / vec2(34., 19.), q13 = Q / vec2(13., 8.) + .41, ql = wc_lane(Q, uBlow); if (top) { float ll = log2(foot.x * 512.); n34 = textureLod(uFm, q34, ll - 4.6); n13 = textureLod(uFm, q13, ll - 3.3); lane = textureLod(uFm, ql, ll - 5.6); } else { n34 = texture(uFm, q34); n13 = texture(uFm, q13); lane = texture(uFm, ql); }
    vec4 bw = bw_wash(uFm, n34, n13, Q.x, t, dist, st - xi, ay, uShip.y, foot, uGust.y, over_) * uShow; bw.xy *= outside; s *= 1. - .6 * bw.z; s += ks.xy;
    vec3 wf = wc_foam(texture(uFo, Q / uTile).rg, lane, n13, top ? foot * 4. : foot, uSea.z * 1.6); float lift = bw.w + ks.z, fa = max(bw.x, wf.x), aer = max(bw.y, wf.y * .55), hgt = wa.z * uTile / 6.2831853;
    vec4 rs = vec4(0.); if (uAir.y > 0. && !top) { rs = rs_rain(uNo, Q, foot.x, uAir.y, uBlow, uTime); s += rs.xy; }

    // ---- water colour: mirrored sky, body colour, sun on the waves, mirrored hull
    vec3 V = top ? normalize(vec3(uEye - P / L, uMode.w * 1.6)) : normalize(vec3(-dir, H / z)), S = top ? normalize(vec3(uSun.xy, 1.)) : normalize(vec3(fwd + (uSun.x * uFlip) * rgt, max(uSun.y, .015))), sunC = uSunCol * uSun.z; if (uSun.z > 0. && !top && !deck) sunC *= mix(1., ss_lit(uPic, P / L - vec2(uMove.x * (1. - uReal), 0.), S, uProxy, uPcam, uRect), uShow);
    vec2 var = rl_lost(foot, uSet.x, uSet.y, uSet.z) + rl_lost(foot, .056 * uSea.y, 1.1, 11.) + rl_lost(foot, .034 * uSea.y, .30, 3.) + rl_lost(foot, .030 * uSea.y, .09, .94) + rl_capillary(uGust.x) * (1. - .7 * bw.z) + rs.z;
    vec3 Nn = normalize(vec3(-s, 1.)); float nv = max(dot(Nn, V), 0.), F = rl_fresnel(nv, var.y), up1 = clamp(.5 + hgt / uSet.w * .25, 0., 1.);
    vec3 R = reflect(-V, Nn); R.z = abs(R.z) + rl_lift(var); R = normalize(R); float rf_ = max(dot(R.xy, fwd), .08); vec2 T = vec2(dot(R.xy, rgt), R.z) / rf_;
    vec3 mirror = mix(plate(T, max(rl_skyLod(var, uGust.z), 2.)), uHigh, smoothstep(.34, 1.1, T.y)); if (uAir.z > 0.) mirror += aurora(T, 1.5) * uAir.z; mirror += uAir.w * vec3(.22, .25, .32);
    vec3 col = mix(mix(mix(uDeep, uBody, clamp(.26 + .64 * up1 + lift * .22, 0., 1.)), mix(uBody * .55 + far * .38, uBody * 1.35 + vec3(.03, .10, .10), over_), aer * mix(.62, .80, over_)), mirror, F);
    if (uSun.z > 0.) col += (sunC * rl_sun(V, S, s, var * vec2(3., 1.), fwd, rgt) * .24 * rl_sparkle(Q, uTime, foot) + (1. - F) * cs_glow(V, S, s, up1, uBody, sunC, top ? uHigh : far)) * (1. - fa);
    else col += (1. - F) * cs_glow(V, vec3(0., 0., 1.), s, up1, uBody, vec3(0.), top ? uHigh : far) * (1. - fa);
    float dr = max(Yp - yw, 0.); vec2 rf = vec2(Xp + dot(s, vec2(uCam.x, uCam.y)) * (.03 + dr * .9), 2. * yw - Yp + dot(s, fwd) * (.04 + dr * 1.5) * -1.); vec4 mir = vec4(0.);
    for (int i = 0; i < 4; i++) { vec2 m = (vec2(rf.x, rf.y - float(i) * (.004 + dr * .10) + .003) - uRect.xy) / (uRect.zw - uRect.xy); if (m.x > 0. && m.x < 1. && m.y > 0. && m.y < 1.) mir += textureLod(uPic, m, 2.6 + dr * 22.) * .25; }
    if (top || deck) mir = vec4(0.);
    if (uLamp.z > 0.) col *= 1. + uLamp.z * clamp(dot(s, uLamp.xy) * 1.9, -.45, .8);      // seen from above the waves show by light and shade, not by the mirrored sky
    mir *= step(.02, zs) * uShow * (.18 + .82 * exp(-dr / .05)) * clamp(1.3 - dr * 7., 0., 1.); col = mix(col, lit(mir.rgb / max(mir.a, .001), 1.) * .62, mir.a * clamp(F * 1.25 + .10, 0., .72));
    col *= 1. - .38 * uShow * exp(-max(dist, 0.) / 5.) * step(st, xi) * step(xi, bow + 2.) * outside;
    col = mix(col, uFoam * mix(uLight, vec3(1.), .35) * (.70 + .30 * max(wf.z, step(.5, bw.x))) * (.84 + .35 * up1), fa); col = mix(col, far, rs.w);
    if (uName.z > 0.) {                                                     // lettering on the water, moved by the waves, broken by the wake
        vec2 q = (vec2(f.x, uShade.z - f.y) - uName.xy) / uName.zw + (wa.xy * vec2(1., -1.) * 2.6 + s * vec2(1., -1.) * .35) * uView.z / L / uName.zw;
        float a = texture(uText, clamp(q, 0., 1.)).a * inside(q) * (1. - .5 * fa); col = mix(col, vec3(.95, .98, .98) * clamp(1. + dot(s, uLamp.xy) * .8, .78, 1.08), a * .95 * uInk);
    }
    if (top) { float sh = 0.; vec2 m0 = plan(P), m1 = plan(P - uShade.xy), lo = min(m0, m1), hi = max(m0, m1); if (hi.x > -.1 && hi.y > -.1 && lo.x < 1.1 && lo.y < 1.1) for (int i = 1; i < 11; i++) { float k = float(i) / 10.; vec2 m = plan(P - uShade.xy * k); vec2 rim = smoothstep(vec2(-.005 - vec2(.015, .08) * k), vec2(.005 + vec2(.015, .08) * k), .5 - abs(m - .5)); sh = max(sh, rim.x * rim.y * textureLod(uPic, m, 2. + 3.2 * k).a * (1.05 - .35 * k)); } col *= 1. - .60 * sh * uShow; }
    float hz = top ? 0. : (1. - exp(-pow(z / uSea.w, 1.5))) * uLean.x; col = mix(col, far, clamp(hz, 0., 1.)); if (uGust.w > 0. && !top) col = mix(col, far, fb_fog(uNo, C0 * L + vec2(adv, 0.), Q, H * L, 0., z * L, uGust.w, 11., vec2(.0016, .0007), uTime));
    float alpha = top ? 1. : clamp(Y * uView.z + 1.5, 0., 1.);        // one pixel over the horizon, so that nothing shines through between sky and sea
    outc = vec4(col, 1.) * alpha;
    }

    float sa = 0.;
    if (top) { vec2 m = plan(P); vec4 p = texture(uPic, m) * inside(m); p.rgb = lit(p.rgb, p.a); p *= uShow; sa = p.a; outc = p + outc * (1. - p.a); }
    // ---- ship picture above a waterline that laps with the waves
    if (on > .5) {
        float tb = bow - (Ws.x + xm); vec2 Wq = Ws + vec2(uMove.x * L + adv, 0.);
        float zeta = (texture(uWa, Wq / uTile).z - .5) * uTile / 6.2831853 * min(uSea.x, 1.4) * .6 + (texture(uWb, Wq / 27.).z - .5) * .5 + 1.15 * g2((tb - 1.5) / 8.) - .4 * g2((tb - 27.) / 15.);
        float hw2 = hAbove - zeta; vec2 uv = (vec2(Xp, Yp) - uRect.xy) / (uRect.zw - uRect.xy);
        if (uv.y > 0. && uv.y < 1. && uv.x > 0. && uv.x < 1. && (deck || Yp < yw + .02)) {
            vec4 p = texture(uPic, uv); float edge = smoothstep(-.06, .10, hw2); p.rgb = lit(p.rgb, p.a) * (1. + uAir.w * .9);
            float wet = exp(-max(hw2, 0.) / .9); p.rgb *= 1. - .42 * wet;
            float sp = bw_lap(uFm, Wq, hw2, tb); p.rgb = mix(p.rgb, uFoam * uLight * p.a, sp * step(.5, p.a));
            float veil = clamp(1. - exp(-pow(max(zw, 0.) / uSea.w, 1.5)) + (1. - uShow) * .85, 0., 1.); p.rgb = mix(p.rgb, far * p.a, veil);
            if (uBolt.w > 0. && !deck) { vec2 sk0 = vec2(X, max(-Y, .02)); vec3 near = plate(sk0, 4.5); p.rgb = lw_air(p.rgb, p.a, mix(far, near, .5), uBody, clamp(hAbove / 30., 0., 1.), uBolt.w * .6); p.rgb = lw_wrap(uPic, uv, p.rgb, p.a, near, uBolt.w); if (uSun.z > 0.) p.rgb = lw_sun(uPic, uv, p.rgb, p.a, sign(uSun.x) * uFlip, uSunCol * uSun.z, .32); }
            if (uGust.w > 0. && !deck) p.rgb = mix(p.rgb, far * p.a, fb_fog(uNo, C0 * L + vec2(adv, 0.), Ws + vec2(adv, 0.), H * L, max(hAbove, 0.), zw * L, uGust.w, 11., vec2(.0016, .0007), uTime));
            p *= edge * smoothstep(0., .75, uShow); sa = p.a; outc = p + outc * (1. - p.a);
        }
    }
    // ---- air: drifting mist, northern lights and lightning behind the ship, rain in front
    if (uAir.x > 0. && uGust.w <= 0. && !top) {
        float m = texture(uNo, vec2(X * .55 + uTime * .0035 + adv * .00012, Y * 2.2 + .2)).a * .6 + texture(uNo, vec2(X * 1.3 + uTime * .006 + adv * .0002, Y * 4. + .6)).a * .4;
        float ma = clamp((g2((Y - .004) / .022) * .75 + g2((Y - .03) / .05) * .22) * smoothstep(.36, .72, m) * uAir.x, 0., 1.) * mix(1., .30, sa * smoothstep(.0, .5, wu)); outc = vec4(far, 1.) * ma + outc * (1. - ma);
    }
    if (uAir.y > .3 && !top && !deck) {
        vec2 eb = vec2((uHx.y - uShip.z) / L + uMove.x, 0.) - C0; float zb = dot(eb, fwd);
        vec2 sq = (vec2(X, H / max(zb, .05)) - vec2(dot(eb, rgt) / max(zb, .05), Y)) * zb * L; if (zb > .05 && abs(sq.x) < 72. && sq.y > -2.6 && sq.y < 27.) { float g = clamp(spray(sq, uTime) * uAir.y * uShow, 0., .92) * smoothstep(0., .25, 1. - abs(uCam.x) * .6); outc = vec4(mix(far, vec3(.93, .96, .97), .72) * g, g) + outc * (1. - g); }
    }
    vec2 sk = vec2(X, -Y);
    if (uAir.z > 0. && Y < 0. && uOver > 0.) outc.rgb += aurora(sk, 0.) * uAir.z * (1. - sa);
    if (uAir.w > 0. && Y < 0. && uOver > 0.) outc.rgb += (lb_cloud(uNo, sk, uBolt.xyz * vec3(1., 1., 0.), uAir.w * 1.6) + lb_bolt(sk, vec3(uBolt.xy, 0.), uBolt.z, 1. / uView.z, uAir.w * 1.6)) * (1. - sa);
    outc.rgb += (hash(f + uTime) - .5) * .012 * outc.a;
    o = outc;
}`;

    // The ship picture in space: a grid of points, each at its own distance from the camera (small picture made with the ship),
    // seen by the camera of this moment. Bow, bridge and funnel shift against each other as they do on the water.
    const CARRY = [`#version 300 es
precision highp float; precision highp int;
uniform sampler2D uGap; uniform ivec2 uGrid; uniform vec2 uQ;      // 1/distance of every point, 16 bits between uQ.x and uQ.y
uniform vec4 uFrom, uBox, uCam, uTo, uMove, uLean; uniform vec2 uEye; uniform float uLen;      // uLean = cos, sin of the downward look: now, in the picture
out vec3 vT;
void main(){
    int cell = gl_VertexID / 6, k = gl_VertexID % 6;
    ivec2 v = ivec2(cell % (uGrid.x - 1), cell / (uGrid.x - 1)) + ivec2(k == 1 || k == 3 || k == 4 ? 1 : 0, k == 2 || k == 4 || k == 5 ? 1 : 0);
    vec2 g = vec2(v) / vec2(uGrid - 1); vec4 t = floor(texelFetch(uGap, v, 0) * 255. + .5); float z = 1. / mix(uQ.x, uQ.y, (t.r * 256. + t.g) / 65535.);
    vec2 s = mix(uBox.xy, uBox.zw, g), pf = vec2(-uFrom.y, uFrom.x), q = z * ((uLean.z - s.y * uLean.w) * pf + s.x * vec2(uFrom.x, uFrom.y)) - uFrom.w * pf; float h = uFrom.z - (uLean.w + s.y * uLean.z) * z;     // place on the ship (ship lengths)
    float side = q.y; h += uMove.y / uLen + uMove.z * q.x; q += vec2(uMove.x, uMove.w * h); h -= uMove.w * side;                                                  // surge, heave, pitch, roll
    vec2 e = q - uEye; float a = dot(e, vec2(-uCam.y, uCam.x)), v_ = uCam.z - h, d = max(a * uLean.x + v_ * uLean.y, .01); vec2 at = (vec2(dot(e, vec2(uCam.x, uCam.y)), v_ * uLean.x - a * uLean.y) / d - uTo.xy) / (uTo.zw - uTo.xy);
    vT = vec3(g, 1.) * z; gl_Position = vec4((at * 2. - 1.) * d, (8.02 * d - .32) / 7.98, d);
}`, `#version 300 es
precision highp float;
uniform sampler2D uPic; in vec3 vT; out vec4 o;
void main(){ o = texture(uPic, vT.xy / vT.z, -.4); if (o.a < .004) discard; }`];

    const LAY = `#version 300 es
precision highp float; uniform sampler2D uPic; out vec4 o; void main(){ o = texelFetch(uPic, ivec2(gl_FragCoord.xy), 0); }`;
    const STRIP = 3e5;                               // points of a picture that go over in one frame
    const LONG = 500;                                // ms after which a picture counts as drawn, whatever the graphics unit says
    const STORE = 6;                                 // pictures a sea keeps: the ones on the screen and the ones that may come next
    const frame = () => new Promise(next => requestAnimationFrame(next));
    const clamp01 = x => Math.min(1, Math.max(0, x));
    const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

    // The programs of one sea: [fragment shader, vertex shader]. FIRST is what every scene needs, LATER what only some of them need.
    const PROGRAMS = { main: [MAIN], carry: [CARRY[1], CARRY[0]], waves: [WAVES], ripples: [RIPPLES], foam: [FOAM], spray: [SPRAY[1], SPRAY[0]], noise: [NOISE], lace: [LACE], kelvin: [KELVIN],
        lay: [LAY], aurora: [AURORA], snow: [SNOW[1], SNOW[0]], rain: [RAIN[1], RAIN[0]] };
    const FIRST = ['main', 'carry', 'waves', 'ripples', 'foam', 'spray', 'noise', 'lace', 'kelvin'];
    const LATER = ['lay', 'aurora', 'snow', 'rain'];

    // The browser compiles beside the page as long as nobody asks for the result: send() hands a program over, done() looks whether
    // it is ready, get() takes it - and waits for it, page and all, when it is not.
    function programs(gl) {
        const beside = gl.getExtension('KHR_parallel_shader_compile'), sent = {}, made = {};
        function send(name) {
            if (sent[name]) return;
            const [frag, vert = VERT] = PROGRAMS[name], p = gl.createProgram();
            const shaders = [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]].map(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
            gl.linkProgram(p); sent[name] = { p, shaders };
        }
        const done = name => Boolean(made[name]) || !beside || gl.isContextLost() || Boolean(gl.getProgramParameter(sent[name].p, beside.COMPLETION_STATUS_KHR));
        function get(name) {
            if (made[name]) return made[name];
            send(name); const { p, shaders } = sent[name];
            if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([...shaders.map(s => gl.getShaderInfoLog(s)), gl.getProgramInfoLog(p)].filter(Boolean).join('\n'));
            const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
            for (let i = 0; i < n; i++) { const one = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[one] = gl.getUniformLocation(p, one); }
            return (made[name] = { p, u });
        }
        return { beside: Boolean(beside), send, done, get };
    }

    // Random sines within a band of wavelengths; whole wave numbers keep the tile seamless.
    function waveSet(size, lo, hi, dir, spread, rms, seed) {
        let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; const list = [];
        while (list.length < 40) {
            const len = lo * Math.pow(hi / lo, rnd()), ang = dir + (rnd() + rnd() + rnd() - 1.5) * spread, k = size / len;
            const m = Math.round(k * Math.cos(ang)), n = Math.round(k * Math.sin(ang)); if (!m && !n) continue;
            const kk = Math.hypot(m, n), w = Math.sqrt(9.81 * kk * 2 * Math.PI / size);
            list.push({ m, n, kk, w, a: Math.pow(kk, -.35), ph: rnd() * 6.2831853 });
        }
        const e = Math.sqrt(list.reduce((s, q) => s + (q.a * q.kk) ** 2 / 2, 0)); list.forEach(q => { q.a *= rms / e; }); return list;
    }

    // How much the seas may ask of the graphics unit, which has the page to draw as well. rate = ms for a million points, measured while
    // they run; crowd = share of pictures that were not done by the next frame, 0..1; late = pictures in a row that were long in coming;
    // owed = ms of work given to it that it has not had the time for yet, at a share of the time that is smaller while the page moves.
    const SHARE = { still: 0.6, moves: 0.35 };
    const ROOM = 10;                                 // ms: two seas in the same frame only when both together stay below it
    const USUAL = 2.2;                               // rate of a small graphics unit
    const PICTURE = 9;                               // ms: what one picture may take; the canvas is made that large (fit)
    const load = { rate: USUAL, crowd: 0, late: 0, owed: 0, at: 0, next: null, asked: 0 };
    let moved = -1e9;                                // when the page was scrolled last
    addEventListener('scroll', () => { moved = performance.now(); }, { passive: true });
    function mayDraw(sea, cost) {
        const now = performance.now();
        load.owed = Math.max(0, load.owed - (now - load.at) * (now - moved < 200 ? SHARE.moves : SHARE.still));
        load.at = now;
        if (load.next && load.next !== sea && now - load.asked < 60) return false;      // the other one has been waiting
        if (load.owed > 0.5 && load.owed + cost > ROOM) { load.next = sea; load.asked = now; return false; }
        if (load.next === sea) load.next = null;
        return true;
    }

    // Everything a scene may set; js/fleet-scenes.js only names what differs.
    const CALM = { deep: '#0A2329', body: '#1C4C52', high: '#5F7F88', foam: '#E6EDEC', light: [1, 1, 1], wave: .8, ripple: 1, caps: .5, sight: 14, mist: 0, rain: 0, aurora: 0, sun: null, sunColor: '#FFF1D6', swell: { tile: 170, lo: 8, hi: 78, slope: .10, dir: 3.7, spread: 1.7 },
        chop: 2, breaking: .62, wind: 8, wake: 1, spray: .5, fog: 0, snow: 0, wrap: .5, fill: 0 };     // sharpness of the crests, how easily they break, wind (m/s), strength of bow wave and wake, spray, fog on the water, snowfall, light of the sky on the ship, light into her dark parts

    // A sea in two steps: the programs are on their way at once, open() makes the sea of them.
    function prepare(canvas, sky2) {
        const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false });
        if (!gl) return null;
        const kit = programs(gl); FIRST.forEach(kit.send);
        let sea = null;
        return { ...kit, open: () => (sea ??= build(canvas, gl, kit.get, sky2)) };
    }
    function build(canvas, gl, get, sky2 = false) {      // sky2: the page draws the lights of the sky itself
        const waves = [get('waves'), get('ripples')], foam = get('foam'), spray = get('spray'), main = get('main');
        const hf = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
        const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
        const sharp = aniso && Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));      // asked once: every question to the graphics card waits for it
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        const tile = (n, float, h = n, reach = 8) => {        // reach: how far off the pattern stays sharp; the waves need it most
            const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(n, h))) + 1, float ? gl.RGBA16F : gl.RGBA8, n, h);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(reach, sharp));
            const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
            return { t, f, n, h };
        };
        const soften = t => {                                // the smaller sizes of a picture that has just gone over
            gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
            return t;
        };
        const store = new Map();                             // pictures that have been brought, the last used one at the end
        const drop = t => { if (t && ![...store.values()].includes(t)) gl.deleteTexture(t); };
        const upload = (old, image) => {
            let t = store.get(image);
            if (t !== old) drop(old);
            if (t) { store.delete(image); store.set(image, t); return t; }
            t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            return soften(t);
        };
        async function arrived() {                           // the next frame in which the graphics unit has done all it was given; more than that would make the page wait
            const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), since = performance.now();
            do await frame(); while (!gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - since < LONG);
            gl.deleteSync(mark);
        }
        async function bring(...pictures) {
            for (const image of pictures) if (image && !store.has(image) && !gl.isContextLost()) try {
                // unpacked beside the page; an <img> would be unpacked again by the page itself
                const points = image.src ? await createImageBitmap(await (await fetch(image.src)).blob(), { premultiplyAlpha: 'premultiply' }) : image;
                const { width: w, height: h } = points, rows = Math.ceil(STRIP / w), t = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
                for (let y = 0; y < h; y += rows) {
                    await arrived(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y);
                    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, Math.min(rows, h - y), gl.RGBA, gl.UNSIGNED_BYTE, points); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
                }
                await arrived(); soften(t); if (points !== image) points.close();
                if (store.has(image)) gl.deleteTexture(t); else store.set(image, t);      // asked for twice
                for (const [old, one] of store) { if (store.size <= STORE) break; if (one !== t && one !== sky && ![...kept.values()].some(k => k.t === one)) { store.delete(old); gl.deleteTexture(one); } }
            } catch (error) { console.warn('fleet sea', error); }
        }
        const WN = 256, ripples = waveSet(27, 1.1, 11, 4.0, 2.4, .10, 23);
        const ta = tile(WN, hf), tb = tile(WN, hf), tn = tile(512, false, 512, 2);
        const pass = (p, target, set, raw) => { gl.bindFramebuffer(gl.FRAMEBUFFER, target.f); gl.viewport(0, 0, target.n, target.h); gl.useProgram(p.p); set(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); if (raw) return; gl.bindTexture(gl.TEXTURE_2D, target.t); gl.generateMipmap(gl.TEXTURE_2D); };
        const fix = t => { gl.bindTexture(gl.TEXTURE_2D, t.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
        const tm = tile(512, false, 512, 4), tk = fix(tile(512, hf, 256, 2)), tu = fix(tile(960, false, 288)), old = [tile(WN, hf, WN, 4), tile(WN, hf, WN, 4)];
        pass(get('noise'), tn, u => gl.uniform1f(u.uRes, 512)); pass(get('lace'), tm, u => gl.uniform1f(u.uRes, 512)); if (hf) pass(get('kelvin'), tk, u => { gl.uniform2f(u.uSize, 512, 256); gl.uniform1f(u.uK0, 9.81 / 7.7 / 7.7); });
        const buf = new Float32Array(160); let ship = null, mate = null, scene = null, sky = null, name = null, sets = [ripples, ripples], before = null, odd = 0, wide = 2048;

        function setScene(values, image, plate) {
            const w = { ...CALM.swell, ...(values.swell || {}) }; scene = { ...CALM, ...values, swell: w, plate };
            for (const k of ['deep', 'body', 'high', 'foam', 'sunColor']) scene[k] = hex(scene[k]);
            sets = [waveSet(w.tile, w.lo, w.hi, w.dir, w.spread, w.slope, 7), ripples]; sky = upload(sky, image); wide = image.naturalWidth || image.width; before = null; odd = 0;
            scene.rms = Math.sqrt(sets[0].reduce((sum, q) => sum + q.a * q.a / 2, 0)) * w.tile / 6.2831853;
        }

        // other colours or light in the running scene: no new sea, no new sky
        function tone(values) { for (const [k, v] of Object.entries(values)) scene[k] = typeof v === 'string' ? hex(v) : v; }

        const setName = picture => { name = upload(name, picture); };

        const plain = image => {                             // numbers, not a picture: no filtering, no colour management
            const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.BROWSER_DEFAULT_WEBGL);
            for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
            for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            return t;
        };
        const screens = [];                                  // canvas-sized pictures that take the carried ship
        function screen(i) {
            const [w, h] = [canvas.width, canvas.height], old = screens[i]; if (old && old.w === w && old.h === h) return old;
            if (old) { gl.deleteTexture(old.t); gl.deleteRenderbuffer(old.d); gl.deleteFramebuffer(old.f); }
            const t = gl.createTexture(), d = gl.createRenderbuffer(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
            gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
            gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
            return (screens[i] = { t, d, f, w, h });
        }

        // Where the hull meets the water, seen from the camera of this moment: rows wy over the columns wx (tangents).
        const rows = new Float32Array(N), seen = [];
        function waterline(m, sin, cos, eye, height, surge, [lc, ls]) {
            const L = m.L, side = s => { for (let i = 0; i < N; i++) { const j = s < 0 ? i : N - 1 - i, x = (m.hx[0] + (m.hx[1] - m.hx[0]) * j / (N - 1) - m.xm) / L + surge - eye[0], y = s * m.hb[j] / L - eye[1], a = -x * cos + y * sin, z = Math.max(a * lc + height * ls, .01); seen.push([(x * sin + y * cos) / z, (height * lc - a * ls) / z]); } };
            seen.length = 0; side(-1); side(1); let a = Infinity, b = -Infinity; for (const [x] of seen) { a = Math.min(a, x); b = Math.max(b, x); }
            rows.fill(0); const n = seen.length;
            for (let i = 0; i < n; i++) {
                const p = seen[i], q = seen[(i + 1) % n], [l, r] = p[0] < q[0] ? [p, q] : [q, p], u = (l[0] - a) / (b - a) * (N - 1), v = (r[0] - a) / (b - a) * (N - 1);
                for (let k = Math.ceil(u - 1e-6); k <= v + 1e-6; k++) if (k >= 0 && k < N) rows[k] = Math.max(rows[k], v - u < 1e-6 ? Math.max(l[1], r[1]) : l[1] + (r[1] - l[1]) * clamp01((k - u) / (v - u)));
            }
            for (let k = 1; k < N; k++) if (!rows[k]) rows[k] = rows[k - 1]; for (let k = N - 2; k >= 0; k--) if (!rows[k]) rows[k] = rows[k + 1];
            return [a, b];
        }

        const kept = new Map();                              // pictures of the ship by name; the film at the top of the page has several
        function keep(id, meta, image, gap) {
            const old = kept.get(id); if (old) { kept.delete(id); if (old.gap) gl.deleteTexture(old.gap); }
            const top = meta.view === 'top', r = (meta.psi || 0) * Math.PI / 180, front = meta.psi < 22 || meta.psi > 164, lead = meta.psi < 90 ? .36 : -.40;
            kept.set(id, { t: upload(old?.t, image), meta: top ? { psi: 180, hc: 1, dist: 0, wx: [0, 1], ...meta } : meta, gap: !top && gap && meta.grid ? plain(gap) : null,
                wy: top ? new Float32Array(N).fill(1) : new Float32Array(meta.wy), hb: new Float32Array(meta.hb), proxy: top ? [0, 0, 1, 0] : front ? [lead, 0, Math.sin(r), Math.cos(r)] : [0, -meta.B / meta.L, 1, 0] });
            if (ship === old) ship = kept.get(id);
        }
        // which picture is shown; the second one takes over by the share state.blend (both need the distances of their parts)
        function use(id, other) { ship = kept.get(id); mate = other && other !== id ? kept.get(other) : null; }
        function setShip(meta, image, gap) { keep('', meta, image, gap); use(''); }

        // view {cx, hy, f} in canvas px, k = scale of the sky picture; from above f = px per ship length, hy = centre, heading (deg) on the screen;
        // name [x, y, width, height] px; state {time, way, surge, heave, trim, roll, show, flash, pan, rise, push, drift, shift [x, y], tilt [roll, pitch] on board,
        // at {psi, hc, dist, lean}: camera given outright instead of the one of the picture; lean = degrees it looks down}
        function draw(v, s) {
            if (!ship || !scene || gl.isContextLost()) return;
            const ask = clock && !timer && before !== null && frames++ % 6 === 0;      // not the first picture of a scene, which has the sea of the last seconds to make
            if (ask) { timer = { query: gl.createQuery(), points: canvas.width * canvas.height / 1e6 }; gl.beginQuery(clock.TIME_ELAPSED_EXT, timer.query); }
            compose(v, s);
            if (ask) gl.endQuery(clock.TIME_ELAPSED_EXT);
            if (fence) gl.deleteSync(fence.sync);
            fence = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), since: performance.now(), looks: 0 };
            load.owed += cost();
        }
        // The time a picture takes: from the clock of the graphics unit, else from the moment it is seen to be finished. Never waited for.
        const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        const cost = () => load.rate * canvas.width * canvas.height / 1e6;
        const learn = ms => { if (ms > 0) load.rate += (Math.min(ms, load.rate * 4) - load.rate) * 0.12; };
        let fence = null, timer = null, frames = 0;
        function busy() {
            if (gl.isContextLost()) return false;
            if (timer && gl.getQueryParameter(timer.query, gl.QUERY_RESULT_AVAILABLE)) {
                if (!gl.getParameter(clock.GPU_DISJOINT_EXT)) learn(gl.getQueryParameter(timer.query, gl.QUERY_RESULT) / 1e6 / timer.points);
                gl.deleteQuery(timer.query);
                timer = null;
            }
            if (fence) {
                const took = performance.now() - fence.since;
                fence.looks += 1;
                if (gl.getSyncParameter(fence.sync, gl.SYNC_STATUS) !== gl.SIGNALED && took < LONG) return true;
                load.crowd += ((fence.looks > 1) - load.crowd) * 0.05;
                load.late = took > 200 ? load.late + 1 : 0;
                if (!clock) learn(fence.looks > 1 ? took / canvas.width / canvas.height * 1e6 : Math.min(load.rate, USUAL));
                gl.deleteSync(fence.sync);
                fence = null;
            }
            return !mayDraw(canvas, cost());
        }
        function compose(v, s) {
            gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
            const wave = (i, time, raw) => pass(waves[i], [ta, tb][i], u => {
                sets[i].forEach((w, j) => { buf[j * 4] = w.m; buf[j * 4 + 1] = w.n; buf[j * 4 + 2] = w.a; buf[j * 4 + 3] = (w.ph - w.w * time) % 6.2831853; });
                gl.uniform4fv(u.uW, buf); gl.uniform1f(u.uRes, WN); gl.uniform1f(u.uChop, i ? 0 : scene.chop);
            }, raw);
            const wx = Math.cos(scene.swell.dir), wy = Math.sin(scene.swell.dir), froth = (dt, raw) => { old.reverse(); pass(foam, old[0], u => {
                gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, old[1].t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ta.t); gl.uniform1i(u.uWaves, 0); gl.uniform1i(u.uPrev, 1);
                gl.uniform2f(u.uDrift, wx * .4 / scene.swell.tile, wy * .4 / scene.swell.tile); gl.uniform1f(u.uDt, dt); gl.uniform1f(u.uTexel, 1 / WN); gl.uniform1f(u.uBreak, scene.breaking); }, raw); };
            if (before === null) {                                              // a new scene: the sea has been breaking for a while already
                old.forEach(t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); });
                for (let i = 20; i > 0; i--) { wave(0, s.time - i * .3, true); froth(.3, true); }      // nobody looks at these: no smaller sizes of them
                before = s.time - .016;
            }
            wave(0, s.time); wave(1, s.time); if (s.time !== before) froth(Math.min(Math.abs(s.time - before), .1)); before = s.time;
            const px = c => [c.plate[0] * (v.k || 1), c.plate[1] * (v.k || 1)];
            if (scene.aurora) {                                  // the curtains drift slowly: after the first picture a sixth of it is enough per frame
                gl.enable(gl.SCISSOR_TEST); gl.scissor(odd ? odd % 6 * 160 : 0, 0, odd ? 160 : 960, 288); odd++;
                pass(get('aurora'), tu, u => { gl.uniform2f(u.uSize, 960, 288); gl.uniform2fv(u.uPl, px(scene)); gl.uniform1f(u.uTime, s.time); });
                gl.disable(gl.SCISSOR_TEST);
            }
            const m = ship.meta, mode = m.view === 'top' ? 1 : m.view === 'deck' ? 2 : 0, u = main.u, c = scene, rad = Math.PI / 180, r = m.psi * rad, now = ((s.at ? s.at.psi : m.psi) + (s.pan || 0)) * rad, W = canvas.width, H = canvas.height;
            const far = (s.at ? s.at.dist : m.dist) * (1 + (s.push || 0)), shift = s.shift || [0, 0], cam = [Math.sin(now), Math.cos(now), (s.at ? s.at.hc : m.hc) + (s.rise || 0), far], eye = [far * cam[1] + shift[0], -far * cam[0] + shift[1]], down = (s.at?.lean || 0) * rad, lean = [Math.cos(down), Math.sin(down)];
            const carried = mode === 0 && ship.gap, to = carried && (m.flip ? [(v.cx - W) / v.f, -v.hy / v.f, v.cx / v.f, (H - v.hy) / v.f] : [-v.cx / v.f, -v.hy / v.f, (W - v.cx) / v.f, (H - v.hy) / v.f]);
            let ends = m.wx, line = ship.wy;
            if (carried) {
                const p = get('carry'), q = p.u, two = mate?.gap && s.blend > 0;
                for (const [i, one] of two ? [[0, ship], [1, mate]] : [[0, ship]]) {
                    const g = one.meta, a = g.psi * rad, out = screen(i); gl.bindFramebuffer(gl.FRAMEBUFFER, out.f); gl.viewport(0, 0, W, H); gl.useProgram(p.p);
                    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
                    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, one.gap); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, one.t); gl.uniform1i(q.uPic, 0); gl.uniform1i(q.uGap, 1);
                    gl.uniform2i(q.uGrid, g.grid[0], g.grid[1]); gl.uniform2fv(q.uQ, g.q); gl.uniform4f(q.uFrom, Math.sin(a), Math.cos(a), g.hc, g.dist); gl.uniform4fv(q.uBox, g.rect); gl.uniform4fv(q.uCam, cam); gl.uniform4fv(q.uTo, to); gl.uniform4f(q.uLean, lean[0], lean[1], Math.cos((g.lean || 0) * rad), Math.sin((g.lean || 0) * rad));
                    gl.uniform4f(q.uMove, s.surge, s.heave, s.trim, s.roll); gl.uniform2fv(q.uEye, eye); gl.uniform1f(q.uLen, g.L); gl.drawArrays(gl.TRIANGLES, 0, 6 * (g.grid[0] - 1) * (g.grid[1] - 1)); gl.disable(gl.DEPTH_TEST);
                }
                if (two) {                                                      // the second picture over the first one, by its share
                    const c = get('lay'); gl.bindFramebuffer(gl.FRAMEBUFFER, screens[0].f); gl.useProgram(c.p); gl.bindTexture(gl.TEXTURE_2D, screens[1].t); gl.uniform1i(c.u.uPic, 0);
                    gl.blendColor(0, 0, 0, Math.min(s.blend, 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.drawArrays(gl.TRIANGLES, 0, 3);
                }
                gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, screens[0].t); gl.generateMipmap(gl.TEXTURE_2D); ends = waterline(m, cam[0], cam[1], eye, cam[2], s.surge, lean); line = rows;
            }
            gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(main.p); gl.uniform1f(u.uReal, carried ? 1 : 0);
            [carried ? screens[0].t : ship.t, ta.t, tb.t, tn.t, sky, name || tn.t, old[0].t, tm.t, tk.t, tu.t].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
            gl.uniform1i(u.uPic, 0); gl.uniform1i(u.uWa, 1); gl.uniform1i(u.uWb, 2); gl.uniform1i(u.uNo, 3); gl.uniform1i(u.uSky, 4); gl.uniform1i(u.uText, 5); gl.uniform1i(u.uFo, 6); gl.uniform1i(u.uFm, 7); gl.uniform1i(u.uKe, 8); gl.uniform1i(u.uAu, 9);
            const strike = Math.floor((s.time + .5) / 7.3), at = [Math.sin(strike * 12.9) * .30, .17 + .05 * Math.sin(strike * 7.7), strike % 97];
            gl.uniform4f(u.uSet, c.swell.slope, c.swell.lo, c.swell.hi, c.rms); gl.uniform4f(u.uGust, c.wind, c.wake * (hf ? 1 : .001), wide / (2 * c.plate[0] * (v.k || 1)), c.fog); gl.uniform2f(u.uBlow, wx, wy); gl.uniform1f(u.uOver, sky2 ? 0 : 1); gl.uniform4f(u.uBolt, at[0], at[1], at[2], c.wrap);
            gl.uniform3f(u.uView, v.cx, H - v.hy, v.f); gl.uniform1f(u.uFlip, m.flip ? -1 : 1);
            gl.uniform4fv(u.uCam, cam); if (carried) gl.uniform4fv(u.uPcam, cam); else gl.uniform4f(u.uPcam, Math.sin(r), Math.cos(r), m.hc, m.dist);
            const turn = (v.heading || 0) * rad, tilt = s.tilt || [0, 0], box = mode === 1 && name && v.name, shade = c.shade || [0, 0];
            gl.uniform2fv(u.uEye, eye); gl.uniform2fv(u.uLean, lean); const lamp = c.lamp || (mode === 1 && c.sun ? [c.sun[0], c.sun[1], 1] : [0, 0, 0]); gl.uniform3fv(u.uLamp, lamp);
            if (mode === 1) gl.uniform4f(u.uMode, 1, Math.cos(turn), Math.sin(turn), 1.3); else if (mode === 2) gl.uniform4f(u.uMode, 2, Math.sin(tilt[0]), Math.cos(tilt[0]), tilt[1]); else gl.uniform4f(u.uMode, 0, 0, 1, 0);
            gl.uniform4fv(u.uName, box || [0, 0, 0, 1]); gl.uniform1f(u.uInk, s.ink ?? 1); gl.uniform1f(u.uFill, c.fill); gl.uniform3f(u.uShade, shade[0], shade[1], H);
            gl.uniform4fv(u.uProxy, ship.proxy);
            gl.uniform4f(u.uShip, m.L, m.B, m.xm, s.way); gl.uniform4f(u.uMove, s.surge, s.heave, s.trim, s.roll); gl.uniform4fv(u.uRect, carried ? to : m.rect);
            gl.uniform2fv(u.uWx, ends); gl.uniform1fv(u.uWy, line); gl.uniform2fv(u.uHx, m.hx); gl.uniform1fv(u.uHb, ship.hb);
            gl.uniform1f(u.uShow, s.show); gl.uniform1f(u.uTime, s.time); gl.uniform1f(u.uTile, c.swell.tile);
            gl.uniform4f(u.uSea, c.wave, c.ripple, c.caps, c.sight); gl.uniform4f(u.uAir, c.mist, c.rain, c.aurora, s.flash || 0);
            gl.uniform3fv(u.uDeep, c.deep); gl.uniform3fv(u.uBody, c.body); gl.uniform3fv(u.uHigh, c.high); gl.uniform3fv(u.uFoam, c.foam); gl.uniform3fv(u.uLight, c.light);
            gl.uniform4fv(u.uSun, c.sun || [0, .1, 0, 200]); gl.uniform3fv(u.uSunCol, c.sunColor); gl.uniform3f(u.uPlate, c.plate[0] * (v.k || 1), c.plate[1] * (v.k || 1), s.drift || 0);
            // the water is the dear part: nothing of it is computed above the horizon
            const edge = mode === 1 ? H : Math.min(H, Math.max(0, Math.ceil(mode === 2 ? H - v.hy + (Math.abs(Math.sin(tilt[0])) * Math.max(v.cx, W - v.cx) + tilt[1] * v.f + 2) / Math.cos(tilt[0]) : H - v.hy + (2 + lean[1] * v.f) / lean[0]) + 1));
            gl.enable(gl.SCISSOR_TEST);
            for (const [water, from, to] of [[1, 0, edge], [0, edge, H]]) if (to > from) { gl.uniform1f(u.uWater, water); gl.scissor(0, from, W, to - from); gl.drawArrays(gl.TRIANGLES, 0, 3); }
            gl.disable(gl.SCISSOR_TEST);
            // ---- particles: spray at the bow, rain, snow (positions come from the vertex number, nothing is stored)
            gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); const light = c.foam.map((x, i) => x * c.light[i]);
            if (mode === 0 && c.spray && m.psi < 100 && s.show > .5 && lean[1] < .3) {
                const q = spray.u, lean = m.psi < 15 ? 1 : m.psi < 60 ? .3 : 0, back = (m.hx[1] - 9 - m.hx[0]) / (m.hx[1] - m.hx[0]) * (N - 1);
                gl.useProgram(spray.p); gl.uniform1i(q.uNo, 7); gl.uniform3f(q.uView, v.cx, H - v.hy, v.f); gl.uniform1f(q.uFlip, m.flip ? -1 : 1); gl.uniform1f(q.uTime, s.time);
                gl.uniform1f(q.uPulse, c.spray * Math.min(1, s.show * 2 - 1) * (1 - lean[1] * 3.3) * (.7 + .6 * Math.max(0, Math.sin(s.time * .9)))); gl.uniform4fv(q.uCam, cam); gl.uniform4f(q.uShip, m.L, m.B, m.xm, s.way);
                gl.uniform4f(q.uBow, m.hx[1] - m.xm + s.surge * m.L, m.hb[Math.max(0, Math.round(back))], 7.7, 1.2 * c.wake); gl.uniform2f(q.uRes, W, H); gl.uniform2f(q.uSide, 1, lean); gl.uniform3fv(q.uColor, light); gl.drawArrays(gl.TRIANGLES, 0, 6 * 360);
            }
            for (const [on, kind, count, wind, sharp, colour] of [[c.rain, 'rain', 1500, -5, 0, [.80, .85, .87]], [c.snow, 'snow', 1600, -.9, 14, [.95, .97, .98]]]) if (on && mode !== 1) {
                const p = get(kind), q = p.u; gl.useProgram(p.p); gl.uniform2f(q.uRes, W, H); gl.uniform1f(q.uFocal, v.f); gl.uniform1f(q.uTime, s.time);
                gl.uniform1f(q.uAmount, on); gl.uniform1f(q.uWind, wind); if (q.uFocus) gl.uniform1f(q.uFocus, sharp); gl.uniform3fv(q.uColor, colour); gl.drawArrays(gl.TRIANGLES, 0, 6 * count);
            }
            gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE0);
        }
        return { canvas, setScene, tone, setShip, keep, use, has: id => kept.has(id), setName, bring, draw, busy, lost: () => gl.isContextLost(), release: () => gl.getExtension('WEBGL_lose_context')?.loseContext() };
    }
    // null when the browser cannot run it; the stage then shows a still picture.
    const attempt = action => { try { return action(); } catch (error) { console.warn('fleet sea', error); return null; } };
    // The last few pictures stay unpacked. A browser that cannot do it beside the page gets the image as it is.
    const KEEP = 5, unpacked = new Map();
    const unpack = async url => {
        try {
            const answer = await fetch(url);
            if (answer.ok) return await createImageBitmap(await answer.blob(), { premultiplyAlpha: 'premultiply' });
        } catch { /* as an image */ }
        const image = new Image(); image.src = url; await image.decode(); return image;
    };
    function picture(url) {
        const own = unpacked.get(url) ?? unpack(url);
        unpacked.delete(url); unpacked.set(url, own);
        own.catch(() => { if (unpacked.get(url) === own) unpacked.delete(url); });
        if (unpacked.size > KEEP) unpacked.delete(unpacked.keys().next().value);
        return own;
    }
    window.FleetSea = { create: (canvas, sky2) => attempt(() => prepare(canvas, sky2)?.open() ?? null), picture };

    /* The page has two seas. The section on the screen holds them; when another one takes them over, its leave() is called.
     *   SeaPool.ready()       promise: both seas are made and the first words of the page have come in (false: this browser has none).
     *                         Who waits for it before claim() never makes the page stand still
     *   SeaPool.claim(guest)  the two seas, or null; at once, whether they are ready or not. guest: leave(lost), again(), and visible(),
     *                         true while its picture is on the screen
     *   SeaPool.free(guest)   false while another section that is still on the screen holds them
     *   SeaPool.holds(guest)
     *   SeaPool.bring(i, …)   promise: pictures for the sea with this number, also while another section still holds it (see bring above)
     *   SeaPool.fit(canvas, W, H, always)   size of a canvas for a box of W x H px: as fine as the screen, as far as the graphics unit has the time for it.
     *                         Asked for when a picture is changed or comes back, not while somebody looks at it; small differences are left alone,
     *                         except always. true: the size is another one now, and the canvas is empty
     *   SeaPool.calm()        true: the page has not been moved for a moment
     *   SeaPool.slow()        true: the pictures are drawn in software or nearly so; the finished ones are better then
     */
    let seas = null, holder = null, losses = 0, coming = null, prepared = null;

    const idle = () => new Promise(next => (window.requestIdleCallback ? requestIdleCallback(next, { timeout: 2000 }) : setTimeout(next, 80)));
    const start = () => (coming ??= [0, 1].map(() => attempt(() => prepare(document.createElement('canvas')))));
    async function warm() {
        const made = start();
        if (!made.every(Boolean)) return;
        if (!made.every(one => one.beside)) await window.CompanyMotion?.entered;      // here the page stands still for it: not while the first words come in
        while (made === coming && !made.every(one => FIRST.every(one.done))) await frame();
        for (const one of made) { if (made !== coming) return; attempt(one.open); await frame(); }
        if (made === coming && !seas) take();
        later(made);
    }
    // northern lights, snow, rain: before the page gets there
    async function later(made) {
        for (const name of LATER) {
            await idle();
            made.forEach(one => one.send(name));
            while (made === coming && !made.every(one => one.done(name))) await frame();
            if (made !== coming) return;
            attempt(() => made.forEach(one => one.get(name)));
        }
    }
    function take() {
        const own = seas = start().map(one => one && attempt(one.open));
        for (const sea of own) sea?.canvas.addEventListener('webglcontextlost', () => { if (seas === own) lost(); }, { once: true });
    }

    // Driver reset, or a phone short of memory: the section shows its finished picture and gets new seas a moment later.
    // When it happens again and again, the finished pictures stay.
    function lost() {
        const was = holder, own = seas;
        seas = holder = coming = prepared = null;
        for (const sea of own) if (sea && !sea.lost()) sea.release();            // the other one goes with it: new ones are made in pairs
        losses += 1;
        was?.leave(true);
        const again = () => (document.hidden ? document.addEventListener('visibilitychange', again, { once: true }) : was?.again());
        setTimeout(again, 800);
    }
    window.SeaPool = {
        ready() {
            if (losses > 3) return Promise.resolve(false);
            return (prepared ??= Promise.all([warm(), window.CompanyMotion?.entered]).then(() => Boolean(seas?.every(Boolean))));
        },
        claim(next) {
            if (holder && holder !== next) holder.leave();
            holder = next;
            if (losses > 3) return null;
            if (!seas || seas.some(sea => !sea || sea.lost())) { if (seas) coming = null; take(); }
            return seas.every(Boolean) ? seas : null;
        },
        free: next => !holder || holder === next || !holder.visible?.(),
        holds: next => holder === next,
        bring: async (i, ...pictures) => seas?.[i]?.bring(...pictures),
        fit(canvas, W, H, always) {
            const full = Math.min(devicePixelRatio, 1.5, 2200 / W), able = Math.sqrt(PICTURE / load.rate / (1 + 2 * load.crowd) * 1e6 / (W * H));
            const scale = Math.max(Math.min(full, able), full * 0.55, 0.35), [w, h] = [Math.round(W * scale), Math.round(H * scale)];
            const like = Math.abs(canvas.width / canvas.height * H / W - 1) < 0.01 && canvas.width / w;      // the same picture in another size
            if (canvas.width === w && canvas.height === h || !always && like > 0.87 && like < 1.15) return false;
            [canvas.width, canvas.height] = [w, h];
            return true;
        },
        calm: () => performance.now() - moved > 800,
        slow: () => load.late > 24,
    };
    requestAnimationFrame(() => setTimeout(() => window.SeaPool.ready()));       // the loading screen first
})();

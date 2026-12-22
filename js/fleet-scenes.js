/**
 * One scene per vessel: every ship sails in its own weather, light and water, and is filmed in its own way.
 *
 * shots   in playing order; id = picture name and kind of shot (js/fleet-stage.js, SHOTS):
 *         beam (she crosses the picture), front (head on), astern (following her), bow and stern (quarter views),
 *         close (low, near the bow), above, top (straight down), bridge (on board, looking ahead)
 *         scene = values that differ in this shot, for example the sun: [x, y] tangents from the picture centre, strength, sharpness
 * water   deep, body, high (sky overhead in the reflection), foam; wave (m), ripple, caps (whitecaps), sight (ship lengths)
 * wind    m/s: finest ripples; chop: sharpness of the crests; breaking: how easily they break (.5 calm, .62 fresh, .7 gale)
 * wake    strength of bow wave and wake; spray at the bow; fog lying on the water; mist drifting over the horizon; rain, aurora
 * light   colour of the light on the ship, 1 = as in her picture; fill: more of it in her dark parts, so that a dark hull or a night scene stays readable
 * shade   shadow of the ship on the water in the view straight down (m: forward, to port)
 * sway    ship motion, 1 = moderate sea
 *
 * The skies are pictures of real skies (Poly Haven, CC0) or generated; they do not show the vessel's actual position.
 */
window.FLEET_SCENES = {
    // clear noon, cumulus
    'ah-shin': {
        low: '#C9DCE8', deep: '#04334F', body: '#12688A', high: '#6FA3CB', foam: '#F6FAFA', wave: 0.9, caps: 0.55, sight: 26, sway: 1,
        shots: [
            { id: 'beam' },
            { id: 'top', scene: { shade: [-7, -13], sun: [0.5, 0.6, 0.35, 90] } },
            { id: 'astern' },
        ],
    },
    // blue hour, the first stars and the Milky Way
    'gmt-astro': {
        tone: 'night', low: '#A9CAD8', deep: '#0A2436', body: '#1F5670', high: '#3A6690', foam: '#D3E6EC', light: [1.3, 1.25, 1.08], fill: 1.5, wave: 0.6, caps: 0.1, sight: 20, wind: 5, chop: 1.6, breaking: 0.52, spray: 0.3, sway: 0.8,
        shots: [{ id: 'front' }, { id: 'beam' }, { id: 'bow' }],
    },
    // burning sunset
    'hae-shin': {
        tone: 'dusk', low: '#E08A52', deep: '#0C1420', body: '#2A3340', high: '#5B4A5C', foam: '#F3D3BC', fill: 0.7, sunColor: '#FFB070', wave: 0.7, caps: 0.25, sight: 24, wind: 2.5, chop: 1.8, breaking: 0.56, spray: 0.35, sway: 0.9,
        shots: [
            { id: 'beam', scene: { sun: [-0.14, 0.087, 1.5, 260] } },
            { id: 'bow', scene: { sun: [-0.325, 0.087, 1.5, 260] } },
            { id: 'astern', scene: { sun: [0.194, 0.087, 1.6, 260] } },
        ],
    },
    // sea fog: she comes out of it
    'sang-shin': {
        tone: 'mist', low: '#DCE6E5', deep: '#1D3A40', body: '#3F666C', high: '#8FA9AF', foam: '#EDF3F2', wave: 0.35, ripple: 0.7, caps: 0, sight: 9, fog: 0.9, wind: 3, chop: 1.2, breaking: 0.5, wake: 0.6, spray: 0.1, sway: 0.6, speed: 0.6, arrive: true,
        shots: [{ id: 'front', push: 0.16 }, { id: 'close' }, { id: 'beam', scene: { fog: 0.3 } }],
    },
    // pink dawn
    'soo-shin': {
        tone: 'dusk', low: '#F1C3C4', deep: '#1B1F3E', body: '#4A4A78', high: '#8D83B4', foam: '#FBE6E6', sunColor: '#FFC9BE', wave: 0.8, caps: 0.3, sight: 24, wind: 5, chop: 1.8, breaking: 0.58, spray: 0.3, sway: 0.8,
        shots: [
            { id: 'top', scene: { shade: [-9, -17], sun: [0.45, 0.8, 0.5, 60] } },
            { id: 'bow', scene: { sun: [-0.55, 0.23, 0.6, 120] } },
            { id: 'beam', scene: { sun: [-1.07, 0.23, 0.5, 120] } },
        ],
    },
    // northern lights
    'young-shin': {
        tone: 'night', low: '#5FA3A6', deep: '#062430', body: '#17525C', high: '#1E4C60', foam: '#CDE8E2', light: [1.25, 1.2, 1.08], fill: 1.3, wave: 0.6, caps: 0.1, sight: 20, aurora: 1.2, wind: 5, chop: 1.6, breaking: 0.52, spray: 0.3, sway: 0.8,
        shots: [{ id: 'astern' }, { id: 'beam' }, { id: 'close' }],
    },
    // gale: high waves, a shower with lightning, the sky is breaking up
    'g-poseidon': {
        tone: 'storm', low: '#B9C6CA', deep: '#12303A', body: '#34616A', high: '#7B8F99', foam: '#EDF4F4', light: [1.02, 1.05, 1.06], fill: 0.7, wave: 1.15, ripple: 1.35, caps: 1.3, sight: 7.5, mist: 0.3, rain: 0.35, lightning: true, wind: 17, chop: 1.5, breaking: 0.66, spray: 1.3, wake: 1.4, sway: 2.7, speed: 0.75,
        swell: { tile: 260, lo: 9, hi: 130, slope: 0.17, dir: 3.5, spread: 1.4 },
        shots: [{ id: 'front' }, { id: 'beam' }, { id: 'bow' }],
    },
    // snow over a grey winter sea
    'sj-asia': {
        tone: 'snow', low: '#DCE2E5', deep: '#1B3843', body: '#4A6B78', high: '#B4C0C7', foam: '#F7FAFA', light: [1.16, 1.13, 1.1], fill: 2.2, wave: 0.85, ripple: 0.9, caps: 0.4, sight: 11, mist: 0.35, snow: 0.8, wind: 7, chop: 1.7, breaking: 0.58, spray: 0.5, wake: 0.9, sway: 1.1,
        shots: [{ id: 'front' }, { id: 'beam' }, { id: 'above' }],
    },
    // turquoise water in the tropics
    'sj-colombo': {
        low: '#C4E4E6', deep: '#005060', body: '#15A0A4', high: '#74BBD6', foam: '#FAFEFD', fill: 0.7, wave: 0.6, caps: 0.25, sight: 26, wind: 6, chop: 1.6, breaking: 0.56, spray: 0.4, sway: 0.8,
        shots: [
            { id: 'top', scene: { shade: [-6, -11], sun: [0.4, 0.7, 0.5, 80] } },
            { id: 'bow' },
            { id: 'beam' },
        ],
    },
    // shafts of light between the clouds
    'sj-glory': {
        tone: 'dusk', low: '#CDB895', deep: '#13222A', body: '#384E57', high: '#7B8790', foam: '#F2ECDF', sunColor: '#FFE2AE', fill: 1.4, wave: 0.9, caps: 0.5, sight: 24, wind: 8, chop: 1.7, breaking: 0.6, spray: 0.6, sway: 1.1,
        shots: [
            { id: 'astern', scene: { sun: [-0.07, 0.14, 1.3, 160] } },
            { id: 'beam', scene: { sun: [0.404, 0.14, 1.2, 160] } },
            { id: 'bridge', scene: { sun: [-0.325, 0.14, 1.2, 160] } },
        ],
    },
};

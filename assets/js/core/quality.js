/**
 * Picks a rendering tier once at boot so every scene can scale its cost.
 */
const coarse = window.matchMedia('(pointer: coarse)').matches;
const small = Math.min(window.innerWidth, window.innerHeight) < 700;
const cores = navigator.hardwareConcurrency || 4;
const memory = navigator.deviceMemory || 8;

const low = (coarse && (cores <= 4 || memory <= 4));
const mobile = coarse || small;

export const quality = {
    tier: low ? 'low' : mobile ? 'medium' : 'high',
    mobile,
    dpr: Math.min(window.devicePixelRatio || 1, low ? 1.25 : mobile ? 1.6 : 2),
    antialias: !low,
    shadowMapSize: low ? 512 : mobile ? 1024 : 2048,
    shadows: true,
    segments: low ? 28 : mobile ? 40 : 64,
    shelfDensity: low ? 0.5 : mobile ? 0.75 : 1,
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
};

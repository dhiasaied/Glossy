import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mat } from './materials.js';
import { printTexture, petalBump, shadowTexture } from '../core/textures.js';
import { quality } from '../core/quality.js';

/*
 * Procedural 3D packaging for the Glossy line-up.
 * Every model stands on y = 0, faces +Z and is roughly 1–1.3 units tall.
 *
 * Meshes whose colour is the product's shade (lipstick bullet, foundation
 * liquid, blush pans) carry material.userData.shade = 0 | 1 so a chosen
 * shade can be applied live with applyShade().
 */

const SEG = quality.segments;
const FRONT = -Math.PI; // lathe/cylinder start angle so that texture u = 0.5 faces +Z
const V = (x, y) => new THREE.Vector2(x, y);

/* ------------------------------------------------------------- geometry */

function bottleProfile({ r, h, shoulder = 0.15, neckR = 0.1, neckH = 0.06, base = 0.04, steps = 10 }) {
    const pts = [V(0, 0)];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        pts.push(V(r - base + Math.sin(a) * base, base - Math.cos(a) * base));
    }
    pts.push(V(r, h - shoulder));
    for (let i = 1; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        pts.push(V(neckR + (r - neckR) * Math.cos(a), h - shoulder + shoulder * Math.sin(a)));
    }
    pts.push(V(neckR, h + neckH), V(neckR * 0.85, h + neckH), V(0, h + neckH));
    return pts;
}

/** Cylinder with rounded bottom/top edges (radii rb / rt). */
function puckProfile(r, h, rb = 0.03, rt = rb, steps = 8) {
    const pts = [V(0, 0)];
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        pts.push(V(r - rb + Math.sin(a) * rb, rb - Math.cos(a) * rb));
    }
    for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * (Math.PI / 2);
        pts.push(V(r - rt + Math.cos(a) * rt, h - rt + Math.sin(a) * rt));
    }
    pts.push(V(0, h));
    return pts;
}

const lathe = (pts) => new THREE.LatheGeometry(pts, SEG, FRONT, Math.PI * 2);

function mesh(geo, material, { x = 0, y = 0, z = 0, shadow = true } = {}) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    return m;
}

/** Printed wrap around a cylinder; the canvas keeps the band's true aspect. */
function band(radius, y0, y1, spec) {
    const h = y1 - y0;
    const circ = Math.PI * 2 * radius;
    // keep the band's true aspect, with at least ~256px across its height
    const width = Math.round(Math.min(4096, Math.max(1024, (256 * circ) / h)));
    const height = Math.max(64, Math.round((width * h) / circ));
    const tex = printTexture({ ...spec, width, height });
    const geo = new THREE.CylinderGeometry(radius, radius, h, SEG, 1, true, FRONT, Math.PI * 2);
    const m = mesh(geo, mat.printed(tex), { y: (y0 + y1) / 2, shadow: false });
    m.renderOrder = 3;
    return m;
}

/** Printed flat panel (box fronts, lids). */
function panel(w, h, spec, opts = {}) {
    const width = 1024;
    const tex = printTexture({ ...spec, width, height: Math.round((width * h) / w) });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat.printed(tex, opts));
    m.renderOrder = 3;
    return m;
}

const shadeMat = (material, slot) => {
    material.userData.shade = slot;
    return material;
};

/** Glossy front print: wordmark, line name, sub line and a short rule. */
function glossyPrint(m, { brandY = 0.36, lineY = 0.56, scale = 1, rule = true } = {}) {
    const runs = [
        { text: 'glossy', y: brandY, size: 0.16 * scale, weight: 400, font: 'serif', italic: true, spacing: 1, color: m.ink },
        { text: m.line || '', y: lineY, size: 0.1 * scale, weight: 400, spacing: 2, color: m.ink },
    ];
    if (m.sub) runs.push({ text: m.sub, y: lineY + 0.12 * scale, size: 0.06 * scale, weight: 400, spacing: 1, color: m.ink });
    const rules = rule ? [{ y: lineY + (m.sub ? 0.2 : 0.11) * scale, w: 0.11, h: 0.012, color: m.accent || m.ink }] : [];
    return { runs, rules, ink: m.ink };
}

/* ------------------------------------------------------------- packaging */

const builders = {
    /** Pill-shaped bottle — Bright C Glow Serum (orange), Peptide Bounce Serum (lilac). */
    capsule(p, m) {
        const g = new THREE.Group();
        const r = 0.27;
        const split = 0.8;
        g.add(mesh(lathe(puckProfile(r, split, 0.09, 0.004)), mat.plastic(m.body, 0.22)));
        g.add(mesh(lathe(puckProfile(r * 0.985, 0.47, 0.004, 0.11)), mat.plastic(m.cap, 0.3), { y: split + 0.008 }));
        g.add(mesh(new THREE.CylinderGeometry(r * 0.99, r * 0.99, 0.012, SEG), mat.metal('#d8d8d8', 0.3), { y: split + 0.002 }));
        g.add(band(r + 0.002, 0.14, 0.74, { ...glossyPrint(m, { brandY: 0.26, lineY: 0.47, scale: 1.45 }), cx: 0.5 }));
        g.userData.height = 1.28;
        return g;
    },

    /** Frosted white dropper — Lumière Brightening Drops. */
    dropper(p, m) {
        const g = new THREE.Group();
        g.add(mesh(lathe(bottleProfile({ r: 0.31, h: 0.74, shoulder: 0.14, neckR: 0.12, neckH: 0.05, base: 0.05 })), mat.frosted(m.body)));
        g.add(band(0.313, 0.12, 0.6, glossyPrint(m, { brandY: 0.27, lineY: 0.5, scale: 1.3 })));
        g.add(mesh(lathe(puckProfile(0.155, 0.15, 0.015)), mat.metal(m.cap, 0.18), { y: 0.77 }));
        const bulb = [[0.11, 0], [0.105, 0.06], [0.095, 0.12], [0.1, 0.2], [0.1, 0.26], [0.085, 0.3], [0.05, 0.33], [0, 0.34]].map(([x, y]) => V(x, y));
        g.add(mesh(lathe(bulb), mat.rubber('#f8f8f6'), { y: 0.92 }));
        g.userData.height = 1.26;
        return g;
    },

    /** Rose-gold metallic airless bottle — Golden Hour Night Elixir. */
    elixir(p, m) {
        const g = new THREE.Group();
        const rose = new THREE.MeshPhysicalMaterial({ color: m.body, metalness: 0.85, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.5 });
        g.add(mesh(lathe(puckProfile(0.18, 0.86, 0.02, 0.01)), rose));
        g.add(band(0.182, 0.18, 0.66, { ...glossyPrint({ ...m, sub: m.sub }, { brandY: 0.18, lineY: 0.55, scale: 1.0, rule: false }) }));
        g.add(mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.05, SEG), rose, { y: 0.885 }));
        g.add(mesh(lathe(puckProfile(0.115, 0.3, 0.01, 0.035)), new THREE.MeshPhysicalMaterial({ color: m.cap, metalness: 0.9, roughness: 0.18, clearcoat: 1 }), { y: 0.91 }));
        g.userData.height = 1.21;
        return g;
    },

    /** Turquoise jar with white lid — Aqua Cloud Cream. */
    jar(p, m) {
        const g = new THREE.Group();
        const body = [[0, 0], [0.42, 0], [0.46, 0.02], [0.49, 0.07], [0.5, 0.36], [0.47, 0.38], [0, 0.38]].map(([x, y]) => V(x, y));
        g.add(mesh(lathe(body), new THREE.MeshPhysicalMaterial({ color: m.body, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.15, transmission: 0, sheen: 0.3 })));
        g.add(band(0.502, 0.07, 0.35, { ...glossyPrint(m, { brandY: 0.2, lineY: 0.47, scale: 1.75 }) }));
        g.add(mesh(lathe(puckProfile(0.51, 0.22, 0.02, 0.05)), mat.plastic(m.cap, 0.18), { y: 0.375 }));
        g.userData.height = 0.6;
        return g;
    },

    /** Wide low jar with champagne lid — Melt Away Cleansing Balm. */
    balm(p, m) {
        const g = new THREE.Group();
        g.add(mesh(lathe(puckProfile(0.64, 0.2, 0.05, 0.01)), mat.plastic(m.body, 0.25)));
        g.add(band(0.642, 0.03, 0.19, glossyPrint(m, { brandY: 0.22, lineY: 0.52, scale: 2.6, rule: false })));
        g.add(mesh(lathe(puckProfile(0.655, 0.16, 0.01, 0.05)), new THREE.MeshPhysicalMaterial({ color: m.cap, roughness: 0.28, clearcoat: 0.9, metalness: 0.15 }), { y: 0.2 }));
        g.userData.height = 0.36;
        return g;
    },

    /** Tall white bottle with disc-top cap — Tea Leaf Clarifying Toner. */
    toner(p, m) {
        const g = new THREE.Group();
        g.add(mesh(lathe(bottleProfile({ r: 0.26, h: 1.0, shoulder: 0.1, neckR: 0.13, neckH: 0.03, base: 0.05 })), mat.frosted(m.body)));
        g.add(band(0.262, 0.2, 0.88, glossyPrint(m, { brandY: 0.22, lineY: 0.42, scale: 1.15 })));
        g.add(mesh(lathe(puckProfile(0.15, 0.2, 0.01, 0.03)), mat.plastic(m.cap, 0.3), { y: 1.02 }));
        g.add(mesh(new THREE.TorusGeometry(0.15, 0.006, 6, SEG), mat.plastic('#e2e2e0', 0.3), { y: 1.12 }).rotateX(Math.PI / 2));
        g.userData.height = 1.22;
        return g;
    },

    /** Square glass bottle with tall cream cap — Second Skin Foundation. Shade = liquid. */
    foundation(p, m) {
        const g = new THREE.Group();
        const glass = mesh(new RoundedBoxGeometry(0.6, 0.66, 0.36, 4, 0.07), mat.glass('#ffffff', 0.13), { y: 0.33 });
        glass.renderOrder = 2;
        const liquid = mesh(new RoundedBoxGeometry(0.54, 0.6, 0.3, 4, 0.05), shadeMat(new THREE.MeshPhysicalMaterial({ color: m.shade || m.body, roughness: 0.45, clearcoat: 0.2, envMapIntensity: 0.5 }), 0), { y: 0.33, shadow: false });
        g.add(liquid, glass);
        const front = panel(0.56, 0.6, {
            ink: m.ink,
            runs: [
                { text: 'glossy', y: 0.13, size: 0.09, weight: 400, font: 'serif', italic: true, spacing: 1, color: 'rgba(255,255,255,0.9)' },
                { text: m.line || 'SKIN', y: 0.45, size: 0.26, weight: 200, spacing: 4, color: 'rgba(255,255,255,0.9)' },
                { text: (m.sub || '').toUpperCase(), y: 0.64, size: 0.06, weight: 400, spacing: 6, color: 'rgba(255,255,255,0.9)' },
                { text: 'FOUNDATION', y: 0.86, size: 0.05, weight: 600, spacing: 4, color: 'rgba(80,50,30,0.75)' },
            ],
        });
        front.position.set(0, 0.33, 0.181);
        g.add(front);
        g.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 24), mat.plastic('#e9e2d4', 0.3), { y: 0.68 }));
        g.add(mesh(new RoundedBoxGeometry(0.5, 0.44, 0.32, 4, 0.12), mat.plastic(m.cap, 0.32), { y: 0.92 }));
        g.userData.height = 1.15;
        return g;
    },

    /** Ivory bullet case with vertical GLOSSY print — Velvet Cream Lipstick. Shade = bullet. */
    lipstick(p, m) {
        const g = new THREE.Group();
        const ivory = mat.plastic(m.body, 0.28);
        const stick = new THREE.Group();
        stick.add(mesh(lathe(puckProfile(0.15, 0.46, 0.02, 0.01)), ivory));
        stick.add(band(0.152, 0.04, 0.42, { rotate: true, runs: [{ text: 'GLOSSY', y: 0.5, size: 0.045, weight: 400, spacing: 12, color: m.ink }], ink: m.ink }));
        stick.add(mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.16, SEG), mat.metal('#d9dadc', 0.15), { y: 0.54 }));
        const bh = 0.3;
        const bullet = new THREE.CylinderGeometry(0.105, 0.105, bh, SEG, 6);
        const pos = bullet.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const y = pos.getY(i);
            if (y > bh / 2 - 1e-4) pos.setY(i, y - ((pos.getX(i) + 0.105) / 0.21) * 0.16);
        }
        bullet.computeVertexNormals();
        stick.add(mesh(bullet, shadeMat(new THREE.MeshPhysicalMaterial({ color: m.shade || '#c9607a', roughness: 0.38, clearcoat: 0.35, clearcoatRoughness: 0.3, envMapIntensity: 0.6 }), 0), { y: 0.62 + bh / 2 }));
        stick.position.x = -0.18;
        g.add(stick);
        const cap = mesh(lathe(puckProfile(0.162, 0.5, 0.012, 0.03)), ivory);
        cap.position.set(0.22, 0, -0.05);
        g.add(cap);
        g.userData.height = 0.92;
        return g;
    },

    /** Black tube, frosted white cap, big vertical print — Flutter Lash Mascara. */
    mascara(p, m) {
        const g = new THREE.Group();
        g.add(mesh(lathe(puckProfile(0.13, 0.7, 0.02, 0.005)), mat.plastic(m.body, 0.2)));
        g.add(band(0.132, 0.06, 0.68, {
            rotate: true,
            ink: m.ink,
            runs: [
                { text: m.line || 'LASH', y: 0.5, size: 0.17, weight: 800, spacing: 2, color: m.ink, x: 0.5 },
                { text: 'GLOSSY', y: 0.66, size: 0.05, weight: 700, spacing: 6, color: m.ink, x: 0.38 },
                { text: 'MASCARA', y: 0.345, size: 0.04, weight: 600, spacing: 8, color: m.ink, x: 0.66 },
            ],
        }));
        g.add(mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.02, SEG), mat.metal('#bfc3c7', 0.25), { y: 0.71 }));
        const capMat = new THREE.MeshPhysicalMaterial({ color: m.cap, roughness: 0.45, clearcoat: 0.6, transparent: true, opacity: 0.93 });
        g.add(mesh(lathe(puckProfile(0.13, 0.55, 0.005, 0.04)), capMat, { y: 0.72 }));
        g.userData.height = 1.27;
        return g;
    },

    /** Open coral palette with two pans — Cheek Duo. Shades = pans. */
    blushduo(p, m) {
        const g = new THREE.Group();
        const W = 1.15;
        const D = 0.8;
        const boxMat = new THREE.MeshPhysicalMaterial({ color: m.body, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#ffd6da') });
        g.add(mesh(new RoundedBoxGeometry(W, 0.12, D, 3, 0.03), boxMat, { y: 0.06 }));
        const bump = petalBump();
        [-1, 1].forEach((side, i) => {
            const pan = mesh(new RoundedBoxGeometry(0.46, 0.02, 0.58, 3, 0.01), shadeMat(new THREE.MeshPhysicalMaterial({
                color: (i ? m.shade2 : m.shade) || m.body, roughness: 0.85, bumpMap: bump, bumpScale: 0.6, envMapIntensity: 0.6,
            }), i), { x: side * 0.255, y: 0.122, shadow: false });
            g.add(pan);
        });
        const hinge = new THREE.Group();
        hinge.position.set(0, 0.12, -D / 2);
        const lid = new THREE.Group();
        lid.add(mesh(new RoundedBoxGeometry(W, 0.05, D, 3, 0.02), mat.plastic(m.cap, 0.5), { y: 0.025, z: D / 2 }));
        const print = panel(W * 0.92, D * 0.9, {
            runs: [
                { text: 'CHEEK DUO', y: 0.2, size: 0.07, weight: 500, spacing: 6, color: m.ink, x: 0.24 },
                { text: 'glossy', y: 0.2, size: 0.11, weight: 400, font: 'serif', italic: true, spacing: 1, color: m.ink, x: 0.8 },
            ],
        });
        print.rotation.x = Math.PI / 2;
        print.position.set(0, -0.002, D / 2);
        print.material.side = THREE.DoubleSide;
        lid.add(print);
        hinge.add(lid);
        hinge.rotation.x = -1.9;
        g.add(hinge);
        g.userData.lid = hinge;
        g.position.z = 0.12;
        g.userData.height = 0.95;
        return g;
    },

    /** Upright foundation brush — cream handle, silver ferrule, flat-top bristles. */
    brush(p, m) {
        const g = new THREE.Group();
        const handle = [[0, 0], [0.07, 0], [0.078, 0.02], [0.072, 0.3], [0.058, 0.62], [0.056, 0.7], [0, 0.7]].map(([x, y]) => V(x, y));
        g.add(mesh(lathe(handle), mat.plastic(m.body, 0.3)));
        g.add(band(0.071, 0.12, 0.42, { rotate: true, runs: [{ text: 'GLOSSY', y: 0.5, size: 0.09, weight: 400, spacing: 10, color: m.ink }], ink: m.ink }));
        const ferrule = [[0.056, 0], [0.06, 0.05], [0.075, 0.2], [0.082, 0.28], [0, 0.28]].map(([x, y]) => V(x, y));
        const f = mesh(lathe(ferrule), mat.metal(m.cap, 0.18), { y: 0.69 });
        f.scale.z = 0.62;
        g.add(f);
        const bristleProfile = [[0, 0], [0.085, 0], [0.11, 0.08], [0.122, 0.17], [0.118, 0.22], [0.08, 0.25], [0, 0.255]].map(([x, y]) => V(x, y));
        const bristles = mesh(lathe(bristleProfile), new THREE.MeshPhysicalMaterial({ color: m.shade || '#e6d6c4', roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#fff6ea'), sheenRoughness: 0.6 }), { y: 0.96 });
        bristles.scale.z = 0.6;
        bristles.rotation.z = 0.12;
        g.add(bristles);
        // stands in a small acrylic block so it sits upright on the tray
        const stand = mesh(new RoundedBoxGeometry(0.32, 0.1, 0.32, 3, 0.03), mat.glass('#ffffff', 0.3), { y: 0.05 });
        stand.renderOrder = 2;
        g.add(stand);
        g.userData.height = 1.24;
        return g;
    },
};

/** Applies a shade (["#hex", "#hex"]) to a built product. */
export function applyShade(object, colors = []) {
    if (!colors?.length) return;
    object.traverse((o) => {
        if (!o.isMesh || o.material?.userData?.shade === undefined) return;
        const c = colors[o.material.userData.shade] ?? colors[0];
        if (c) o.material.color.set(c);
    });
}

/** Builds a fresh product object from catalogue data (optionally in a given shade). */
export function buildProduct(product, colors = null) {
    const make = builders[product.model.kind] ?? builders.dropper;
    const object = make(product, product.model);
    object.userData.slug = product.slug;
    object.traverse((o) => {
        if (o.isMesh) o.userData.slug = product.slug;
    });
    if (colors) applyShade(object, colors);
    return object;
}

let trayGeo;
let trayMat;
/** Polished silver tray the products stand on. */
export function buildTray(radius = 0.78) {
    if (!trayGeo) {
        const pts = [[0, 0], [0.86, 0], [0.93, 0.012], [0.985, 0.045], [1, 0.075], [0.975, 0.08], [0.92, 0.04], [0.86, 0.028], [0, 0.028]].map(([x, y]) => V(x, y));
        trayGeo = new THREE.LatheGeometry(pts, SEG);
        trayMat = new THREE.MeshStandardMaterial({ color: '#e9e7e4', metalness: 1, roughness: 0.14, envMapIntensity: 1.5 });
    }
    const tray = new THREE.Mesh(trayGeo, trayMat);
    tray.scale.setScalar(radius);
    tray.castShadow = true;
    tray.receiveShadow = true;
    return tray;
}

let blobTex;
/** Soft fake contact shadow (cheap alternative to shadow maps). */
export function buildBlobShadow(size = 1.6, opacity = 0.7) {
    blobTex ??= shadowTexture();
    const m = new THREE.Mesh(
        new THREE.PlaneGeometry(size, size),
        new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity, depthWrite: false, toneMapped: false }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.002;
    m.renderOrder = 1;
    return m;
}

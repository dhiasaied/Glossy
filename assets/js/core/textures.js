import * as THREE from 'three';

/**
 * Procedural canvas textures — no image files needed, everything is drawn.
 */
let anisotropy = 4;
export function setAnisotropy(value) {
    anisotropy = value;
}

function canvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
}

function toTexture(c, { srgb = true, repeat } = {}) {
    const tex = new THREE.CanvasTexture(c);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = anisotropy;
    if (repeat) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(repeat[0], repeat[1]);
    }
    return tex;
}

/** Seeded PRNG so textures look identical on every load. */
export function rng(seed = 1) {
    let s = seed >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Warm oak with long grain lines and soft growth rings. */
export function woodTexture() {
    const [c, g] = canvas(1024, 512);
    const rand = rng(7);
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#b98a5e');
    grad.addColorStop(0.5, '#a77a50');
    grad.addColorStop(1, '#b5865a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 220; i++) {
        const y = rand() * 512;
        const amp = 2 + rand() * 9;
        const freq = 0.002 + rand() * 0.01;
        const phase = rand() * 10;
        g.strokeStyle = `rgba(${rand() > 0.5 ? '80,48,24' : '214,170,120'},${0.05 + rand() * 0.12})`;
        g.lineWidth = 0.6 + rand() * 2.2;
        g.beginPath();
        for (let x = 0; x <= 1024; x += 8) {
            const yy = y + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 3.1) * amp * 0.25;
            if (x === 0) g.moveTo(x, yy);
            else g.lineTo(x, yy);
        }
        g.stroke();
    }
    for (let i = 0; i < 6; i++) {
        const x = rand() * 1024;
        const y = rand() * 512;
        const rg = g.createRadialGradient(x, y, 2, x, y, 30 + rand() * 40);
        rg.addColorStop(0, 'rgba(90,55,28,0.35)');
        rg.addColorStop(1, 'rgba(90,55,28,0)');
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(x, y, 60, 14, 0, 0, Math.PI * 2);
        g.fill();
    }
    return toTexture(c, { repeat: [1, 1] });
}

/** Subtle limewash plaster. */
export function plasterTexture(base = '#eadccb') {
    const [c, g] = canvas(512, 512);
    const rand = rng(3);
    g.fillStyle = base;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) {
        const x = rand() * 512;
        const y = rand() * 512;
        const r = 8 + rand() * 50;
        const light = rand() > 0.5;
        const rg = g.createRadialGradient(x, y, 0, x, y, r);
        rg.addColorStop(0, light ? 'rgba(255,250,242,0.035)' : 'rgba(150,120,95,0.025)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = rg;
        g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    return toTexture(c, { repeat: [0.12, 0.12] });
}

/** Radial blob used as a cheap, soft contact shadow. */
export function shadowTexture() {
    const [c, g] = canvas(256, 256);
    const rg = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    rg.addColorStop(0, 'rgba(40,24,16,0.55)');
    rg.addColorStop(0.45, 'rgba(40,24,16,0.25)');
    rg.addColorStop(1, 'rgba(40,24,16,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, 256, 256);
    return toTexture(c, { srgb: false });
}

/** Vertical warm glow for the lit niches. */
export function glowTexture(top = '#fff1d8', bottom = '#e9c9a0') {
    const [c, g] = canvas(64, 256);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 256);
    return toTexture(c);
}

/**
 * Product label wrapped around a cylinder. The front of the object is u = 0.5.
 */
export function labelTexture({ name, sub = '', bg = null, fg = '#3b2b2b', width = 1024, height = 512, layout = 'center', brandSize = 0.2 }) {
    const [c, g] = canvas(width, height);
    if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, width, height);
    }
    const cx = width / 2;
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    const brandPx = Math.round(height * brandSize);
    const top = layout === 'top' ? height * 0.3 : height * 0.42;
    g.font = `italic 400 ${brandPx}px "Instrument Serif", Georgia, serif`;
    g.fillText('glossy', cx, top);

    g.font = `600 ${Math.round(height * 0.058)}px "Inter Tight", Arial, sans-serif`;
    if ('letterSpacing' in g) g.letterSpacing = `${Math.round(height * 0.012)}px`;
    g.fillText(name.toUpperCase(), cx, top + brandPx * 0.78);
    if (sub) {
        g.globalAlpha = 0.7;
        g.font = `500 ${Math.round(height * 0.045)}px "Inter Tight", Arial, sans-serif`;
        g.fillText(sub.toUpperCase(), cx, top + brandPx * 0.78 + height * 0.1);
        g.globalAlpha = 1;
    }
    return toTexture(c);
}

/** Flat lid / compact top print. */
export function discTexture({ bg, fg, text = 'glossy' }) {
    const [c, g] = canvas(512, 512);
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = fg;
    g.globalAlpha = 0.35;
    g.lineWidth = 3;
    g.beginPath();
    g.arc(256, 256, 200, 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'italic 400 120px "Instrument Serif", Georgia, serif';
    g.fillText(text, 256, 250);
    return toTexture(c);
}

/** Embossed petal pattern for the blush pan (used as a bump map). */
export function petalBump() {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, 512, 512);
    g.translate(256, 256);
    for (let i = 0; i < 8; i++) {
        g.rotate(Math.PI / 4);
        const rg = g.createRadialGradient(0, -110, 10, 0, -110, 110);
        rg.addColorStop(0, '#d0d0d0');
        rg.addColorStop(1, '#808080');
        g.fillStyle = rg;
        g.beginPath();
        g.ellipse(0, -110, 55, 105, 0, 0, Math.PI * 2);
        g.fill();
    }
    return toTexture(c, { srgb: false });
}

/** Live LCD screen for the register. Returns {texture, draw(total, count)}. */
export function registerScreen() {
    const [c, g] = canvas(512, 256);
    const texture = toTexture(c);
    const draw = (total, count, status = 'TOTAL') => {
        const grad = g.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#1d2421');
        grad.addColorStop(1, '#121614');
        g.fillStyle = grad;
        g.fillRect(0, 0, 512, 256);
        g.fillStyle = 'rgba(180,255,220,0.05)';
        for (let y = 0; y < 256; y += 4) g.fillRect(0, y, 512, 1);
        g.fillStyle = '#9fe3c3';
        g.textBaseline = 'alphabetic';
        g.font = '600 30px "Inter Tight", Arial, sans-serif';
        g.textAlign = 'left';
        g.fillText(status, 34, 62);
        g.textAlign = 'right';
        g.fillText(`${count} ITEM${count === 1 ? '' : 'S'}`, 478, 62);
        g.font = '600 108px "Inter Tight", Arial, sans-serif';
        g.fillStyle = '#dcfff0';
        g.shadowColor = 'rgba(140,255,200,0.6)';
        g.shadowBlur = 18;
        g.fillText(`£${(total / 100).toFixed(2)}`, 478, 196);
        g.shadowBlur = 0;
        texture.needsUpdate = true;
    };
    draw(0, 0);
    return { texture, draw };
}

/** Text printed on the 3D receipt strip. */
export function receiptStripTexture() {
    const [c, g] = canvas(256, 512);
    g.fillStyle = '#fbf8f3';
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#3a2d33';
    g.textAlign = 'center';
    g.font = 'italic 52px "Instrument Serif", Georgia, serif';
    g.fillText('glossy', 128, 470);
    g.font = '600 18px "Inter Tight", Arial, sans-serif';
    g.fillText('BEAUTY RECEIPT', 128, 420);
    g.globalAlpha = 0.5;
    for (let i = 0; i < 9; i++) g.fillRect(40, 360 - i * 30, 120 + ((i * 37) % 60), 8);
    g.globalAlpha = 1;
    return toTexture(c);
}

/**
 * Packaging print: a list of text runs laid out on a transparent canvas.
 * Each run: {text, y (0..1 from top), size (fraction of height), weight, font: 'sans'|'serif'|'thin',
 * spacing (px), color, align, x (0..1)}; rules: {y, w (0..1), color, h}.
 * With `rotate` the canvas is drawn rotated 90° (vertical text on tubes).
 */
export function printTexture({ runs = [], rules = [], width = 1024, height = 512, bg = null, ink = '#333', rotate = false, cx = 0.5 }) {
    const [c, g] = canvas(width, height);
    if (bg) {
        g.fillStyle = bg;
        g.fillRect(0, 0, width, height);
    }
    let W = width;
    let H = height;
    if (rotate) {
        // text runs up the object (bottom → top), like the printed tubes
        g.translate(0, height);
        g.rotate(-Math.PI / 2);
        W = height;
        H = width;
    }
    const fonts = {
        sans: '"Inter Tight", Arial, sans-serif',
        serif: '"Instrument Serif", Georgia, serif',
        thin: '"Inter Tight", Arial, sans-serif',
    };
    for (const r of rules) {
        g.fillStyle = r.color || ink;
        const rw = (r.w ?? 0.3) * W;
        g.fillRect((r.x ?? cx) * W - rw / 2, r.y * H, rw, Math.max(2, (r.h ?? 0.008) * H));
    }
    for (const r of runs) {
        const px = Math.round((r.size ?? 0.08) * H);
        g.font = `${r.italic ? 'italic ' : ''}${r.weight ?? (r.font === 'thin' ? 300 : 600)} ${px}px ${fonts[r.font || 'sans']}`;
        if ('letterSpacing' in g) g.letterSpacing = `${r.spacing ?? 0}px`;
        g.fillStyle = r.color || ink;
        g.textAlign = r.align || 'center';
        g.textBaseline = 'middle';
        g.fillText(r.text, (r.x ?? cx) * W, r.y * H);
    }
    if ('letterSpacing' in g) g.letterSpacing = '0px';
    return toTexture(c);
}

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { Stage } from '../core/Stage.js';
import { quality } from '../core/quality.js';
import { registerScreen, receiptStripTexture } from '../core/textures.js';
import { buildProduct, buildBlobShadow } from '../models/ProductFactory.js';

function studioLights(scene, shadowSize = 1024) {
    scene.add(new THREE.HemisphereLight('#fff6ee', '#c9a99a', 1.2));
    const key = new THREE.DirectionalLight('#fff3e6', 2.4);
    key.position.set(3, 6, 4);
    key.castShadow = quality.shadows;
    key.shadow.mapSize.setScalar(Math.min(shadowSize, quality.shadowMapSize));
    Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 15 });
    key.shadow.bias = -0.0005;
    key.shadow.normalBias = 0.02;
    key.shadow.radius = 5;
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffd9e2', 1.0);
    rim.position.set(-4, 3, -3);
    scene.add(rim);
}

function shadowCatcher(size = 10, opacity = 0.16) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.ShadowMaterial({ opacity }));
    m.rotation.x = -Math.PI / 2;
    m.receiveShadow = true;
    return m;
}

/** Closed rounded-rectangle curve in the XZ plane. */
function roundedRect(w, d, r, y) {
    const s = new THREE.Shape();
    const x0 = -w / 2;
    const z0 = -d / 2;
    s.moveTo(x0 + r, z0);
    s.lineTo(x0 + w - r, z0);
    s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r);
    s.lineTo(x0 + w, z0 + d - r);
    s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
    s.lineTo(x0 + r, z0 + d);
    s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r);
    s.lineTo(x0, z0 + r);
    s.quadraticCurveTo(x0, z0, x0 + r, z0);
    const pts = s.getSpacedPoints(80).slice(0, -1).map((p) => new THREE.Vector3(p.x, y, p.y));
    return new THREE.CatmullRomCurve3(pts, true);
}

/* ======================================================================= */

/**
 * A powder-coated wire basket that products fall into as they're added.
 */
export class BasketScene {
    constructor(stage, el, products, { onClick } = {}) {
        this.el = el;
        this.products = new Map(products.map((p) => [p.slug, p]));
        this.scene = new THREE.Scene();
        this.scene.environment = stage.envMap;
        this.scene.environmentIntensity = 0.7;
        this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
        this.camera.position.set(0, 3.4, 5.6);
        this.look = new THREE.Vector3(0, 0.4, 0);
        this.pointer = new THREE.Vector2();
        this.tilt = new THREE.Vector2();
        this.contents = []; // {slug, object}
        this.pool = new Map(); // slug -> spare objects

        studioLights(this.scene);
        this.scene.add(shadowCatcher());
        this.basket = this.buildBasket();
        this.scene.add(this.basket);
        this.inner = new THREE.Group();
        this.basket.add(this.inner);

        el.addEventListener('pointermove', (e) => Stage.ndc(e, el, this.pointer));
        el.addEventListener('pointerleave', () => this.pointer.set(0, 0));
        el.addEventListener('click', () => onClick?.());

        stage.add({ el, scene: this.scene, camera: this.camera, update: (dt, t) => this.update(dt, t), resize: (w, h) => this.fit(w, h) });
    }

    buildBasket() {
        const g = new THREE.Group();
        const wire = new THREE.MeshPhysicalMaterial({ color: '#e7a6b6', metalness: 0.35, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.2 });
        const W = 2.5;
        const D = 1.65;
        const H = 1.05;
        const taper = 0.88;
        const r = 0.035;

        const rim = (k, y, thick) => {
            const tube = new THREE.Mesh(new THREE.TubeGeometry(roundedRect(W * k, D * k, 0.22 * k, y), 160, thick, 8, true), wire);
            tube.castShadow = true;
            g.add(tube);
        };
        rim(1, H, r * 1.5);
        rim(taper, 0.04, r);
        rim(THREE.MathUtils.lerp(taper, 1, 0.4), H * 0.4, r * 0.8);
        rim(THREE.MathUtils.lerp(taper, 1, 0.75), H * 0.75, r * 0.8);

        // vertical wires between the bottom and top rims
        const top = roundedRect(W, D, 0.22, H);
        const bottom = roundedRect(W * taper, D * taper, 0.22 * taper, 0.04);
        const count = 46;
        const unit = new THREE.CylinderGeometry(r * 0.7, r * 0.7, 1, 6);
        unit.translate(0, 0.5, 0);
        const verticals = new THREE.InstancedMesh(unit, wire, count);
        const up = new THREE.Vector3(0, 1, 0);
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        for (let i = 0; i < count; i++) {
            const a = bottom.getPointAt(i / count);
            const b = top.getPointAt(i / count);
            const dir = b.clone().sub(a);
            q.setFromUnitVectors(up, dir.clone().normalize());
            m4.compose(a, q, new THREE.Vector3(1, dir.length(), 1));
            verticals.setMatrixAt(i, m4);
        }
        verticals.castShadow = true;
        g.add(verticals);

        // floor grid
        const floorWires = [];
        const bw = W * taper - 0.1;
        const bd = D * taper - 0.1;
        for (let x = -bw / 2 + 0.12; x < bw / 2; x += 0.2) floorWires.push([new THREE.Vector3(x, 0.04, -bd / 2), new THREE.Vector3(x, 0.04, bd / 2)]);
        for (let z = -bd / 2 + 0.12; z < bd / 2; z += 0.2) floorWires.push([new THREE.Vector3(-bw / 2, 0.04, z), new THREE.Vector3(bw / 2, 0.04, z)]);
        const grid = new THREE.InstancedMesh(unit, wire, floorWires.length);
        floorWires.forEach(([a, b], i) => {
            const dir = b.clone().sub(a);
            q.setFromUnitVectors(up, dir.clone().normalize());
            m4.compose(a, q, new THREE.Vector3(1, dir.length(), 1));
            grid.setMatrixAt(i, m4);
        });
        g.add(grid);

        // folding handles with soft grips
        const grip = new THREE.MeshPhysicalMaterial({ color: '#f6d7de', roughness: 0.5, sheen: 0.6 });
        for (const side of [-1, 1]) {
            const pts = [];
            for (let i = 0; i <= 20; i++) {
                const a = (i / 20) * Math.PI;
                pts.push(new THREE.Vector3(side * (W / 2 - 0.05 + Math.sin(a) * 0.55), H + Math.sin(a) * 0.18, Math.cos(a) * 0.45));
            }
            const handle = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r * 1.1, 8), wire);
            handle.castShadow = true;
            g.add(handle);
            const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 16), grip);
            sleeve.rotation.x = Math.PI / 2;
            sleeve.position.set(side * (W / 2 + 0.5), H + 0.18, 0);
            sleeve.castShadow = true;
            g.add(sleeve);
        }
        this.dims = { W, D, H, taper };
        return g;
    }

    fit(w, h) {
        const aspect = w / h;
        const dist = aspect < 1 ? 7.6 / Math.max(aspect, 0.55) * 0.75 : 6.4;
        this.camera.position.set(0, dist * 0.78, dist * 0.68);
    }

    slot(i) {
        const cols = 4;
        const layer = Math.floor(i / 8);
        const k = i % 8;
        const col = k % cols;
        const row = Math.floor(k / cols);
        return new THREE.Vector3(
            (col - (cols - 1) / 2) * 0.5 + (layer ? 0.25 : 0),
            0.06 + layer * 0.22,
            (row - 0.5) * 0.6 + (layer ? 0.12 : 0),
        );
    }

    /** key = "slug|shadeCode" — each unit is built in its chosen shade. */
    obtain(key) {
        const spare = this.pool.get(key);
        if (spare?.length) return spare.pop();
        const [slug, code] = key.split('|');
        const product = this.products.get(slug);
        const shade = product.variants.find((v) => v.code === code);
        const obj = buildProduct(product, shade?.colors?.length ? shade.colors : null);
        const s = 0.82 / Math.max(0.6, obj.userData.height);
        const wrap = new THREE.Group();
        obj.scale.setScalar(Math.min(0.8, s));
        obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        wrap.add(obj);
        return wrap;
    }

    /**
     * Reconcile the basket with the bag: lines -> list of slugs (capped).
     */
    sync(items, { animate = true } = {}) {
        const wanted = items.slice(0, 14).map((i) => `${i.slug}|${i.variant || ''}`);
        const keep = [];
        const remaining = [...wanted];
        for (const item of this.contents) {
            const idx = remaining.indexOf(item.slug);
            if (idx >= 0) {
                remaining.splice(idx, 1);
                keep.push(item);
            } else {
                gsap.to(item.object.scale, {
                    x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: 'back.in(2)',
                    onComplete: () => {
                        this.inner.remove(item.object);
                        item.object.scale.setScalar(1);
                        if (!this.pool.has(item.slug)) this.pool.set(item.slug, []);
                        this.pool.get(item.slug).push(item.object);
                    },
                });
            }
        }
        this.contents = keep;
        // settle positions for kept items (slots may have shifted)
        this.contents.forEach((item, i) => {
            const t = this.slot(i);
            gsap.to(item.object.position, { x: t.x, z: t.z, y: t.y, duration: 0.5, ease: 'power2.out', overwrite: 'auto' });
        });
        remaining.forEach((slug, k) => {
            const object = this.obtain(slug);
            this.inner.add(object);
            this.contents.push({ slug, object });
            const target = this.slot(this.contents.length - 1);
            object.position.copy(target);
            object.rotation.set((Math.random() - 0.5) * 0.25, Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.25);
            if (animate) {
                const delay = k * 0.12;
                gsap.from(object.position, { y: 3.6, duration: 0.95, delay, ease: 'bounce.out' });
                gsap.from(object.rotation, { x: 1.4, z: -1.1, duration: 0.95, delay, ease: 'power2.out' });
                gsap.fromTo(this.basket.scale, { y: 1 }, { y: 0.94, duration: 0.12, delay: delay + 0.42, yoyo: true, repeat: 1, ease: 'power1.inOut' });
            }
        });
    }

    update(dt, t) {
        this.tilt.lerp(this.pointer, Math.min(1, dt * 3));
        this.basket.rotation.y = Math.sin(t * 0.35) * 0.18 + this.tilt.x * 0.35;
        this.basket.rotation.x = -this.tilt.y * 0.06;
        this.camera.lookAt(this.look);
    }
}

/* ======================================================================= */

/**
 * The register: live LCD total, a pressable checkout key and a printing receipt.
 */
export class RegisterScene {
    constructor(stage, el, { onCheckout } = {}) {
        this.el = el;
        this.onCheckout = onCheckout;
        this.scene = new THREE.Scene();
        this.scene.environment = stage.envMap;
        this.scene.environmentIntensity = 0.85;
        this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
        this.look = new THREE.Vector3(0, 0.62, 0);
        this.pointer = new THREE.Vector2(-9, -9);
        this.tilt = new THREE.Vector2();
        this.raycaster = new THREE.Raycaster();
        this.display = { total: 0, count: 0 };

        studioLights(this.scene);
        this.scene.add(shadowCatcher());
        this.root = this.build();
        this.scene.add(this.root);

        el.addEventListener('pointermove', (e) => Stage.ndc(e, el, this.pointer));
        el.addEventListener('pointerleave', () => this.pointer.set(-9, -9));
        el.addEventListener('click', (e) => {
            Stage.ndc(e, el, this.pointer);
            if (this.hitButton()) this.press();
        });

        stage.add({ el, scene: this.scene, camera: this.camera, update: (dt, t) => this.update(dt, t), resize: (w, h) => this.fit(w, h) });
    }

    build() {
        const g = new THREE.Group();
        const shell = new THREE.MeshPhysicalMaterial({ color: '#ece8e3', metalness: 0.45, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.2 });
        const dark = new THREE.MeshStandardMaterial({ color: '#2b2627', roughness: 0.5 });

        const base = new THREE.Mesh(new RoundedBoxGeometry(2.1, 0.55, 1.45, 4, 0.1), shell);
        base.position.y = 0.275;
        base.castShadow = base.receiveShadow = true;
        g.add(base);

        const drawerLine = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.012, 0.01), dark);
        drawerLine.position.set(0, 0.2, 0.726);
        g.add(drawerLine);
        const pull = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.05, 0.05, 2, 0.02), new THREE.MeshStandardMaterial({ color: '#d8b27c', metalness: 1, roughness: 0.25 }));
        pull.position.set(0, 0.32, 0.74);
        g.add(pull);

        // angled screen tower
        const tower = new THREE.Group();
        tower.position.set(0, 0.55, -0.42);
        tower.rotation.x = -0.32;
        const housing = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.9, 0.22, 4, 0.07), shell);
        housing.position.y = 0.5;
        housing.castShadow = true;
        tower.add(housing);
        const bezel = new THREE.Mesh(new RoundedBoxGeometry(1.5, 0.72, 0.02, 2, 0.01), dark);
        bezel.position.set(0, 0.5, 0.111);
        tower.add(bezel);
        this.lcd = registerScreen();
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.64), new THREE.MeshBasicMaterial({ map: this.lcd.texture, toneMapped: false }));
        screen.position.set(0, 0.5, 0.123);
        tower.add(screen);
        const glassCover = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.66), new THREE.MeshPhysicalMaterial({
            transparent: true, opacity: 0.12, roughness: 0.02, clearcoat: 1, metalness: 0, color: '#ffffff', depthWrite: false,
        }));
        glassCover.position.set(0, 0.5, 0.127);
        tower.add(glassCover);
        g.add(tower);

        // receipt slot on top of the tower + paper strip
        const slot = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.05, 0.12, 2, 0.02), dark);
        slot.position.set(0, 0.97, 0);
        tower.add(slot);
        const stripGeo = new THREE.PlaneGeometry(0.62, 1.1);
        stripGeo.translate(0, 0.55, 0);
        this.strip = new THREE.Mesh(stripGeo, new THREE.MeshStandardMaterial({ map: receiptStripTexture(), roughness: 0.9, side: THREE.DoubleSide }));
        this.strip.position.set(0, 0.99, 0.01);
        this.strip.rotation.x = -0.12;
        this.strip.scale.y = 0.001;
        this.strip.visible = false;
        this.strip.castShadow = true;
        tower.add(this.strip);

        // keypad
        const keyMat = new THREE.MeshPhysicalMaterial({ color: '#f8f5f2', roughness: 0.35, clearcoat: 0.5 });
        const keyGeo = new RoundedBoxGeometry(0.17, 0.05, 0.13, 2, 0.025);
        this.keys = [];
        for (let r = 0; r < 2; r++) {
            for (let c = 0; c < 4; c++) {
                const k = new THREE.Mesh(keyGeo, keyMat);
                k.position.set(-0.82 + c * 0.21, 0.565, 0.1 + r * 0.19);
                k.castShadow = true;
                g.add(k);
                this.keys.push(k);
            }
        }
        // checkout key
        const btnTex = (() => {
            const c = document.createElement('canvas');
            c.width = 512;
            c.height = 192;
            const x = c.getContext('2d');
            x.fillStyle = '#6b3a5a';
            x.fillRect(0, 0, 512, 192);
            x.fillStyle = '#fbeef3';
            x.font = '600 64px "Inter Tight", Arial, sans-serif';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            if ('letterSpacing' in x) x.letterSpacing = '8px';
            x.fillText('CHECKOUT', 256, 100);
            const t = new THREE.CanvasTexture(c);
            t.colorSpace = THREE.SRGBColorSpace;
            return t;
        })();
        const btnMats = new THREE.MeshPhysicalMaterial({ color: '#6b3a5a', roughness: 0.3, clearcoat: 0.8 });
        this.button = new THREE.Mesh(new RoundedBoxGeometry(0.86, 0.08, 0.34, 3, 0.03), btnMats);
        this.button.position.set(0.42, 0.575, 0.28);
        this.button.castShadow = true;
        const label = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.29), new THREE.MeshBasicMaterial({ map: btnTex, toneMapped: false }));
        label.rotation.x = -Math.PI / 2;
        label.position.y = 0.041;
        this.button.add(label);
        g.add(this.button);
        return g;
    }

    fit(w, h) {
        const aspect = w / h;
        const dist = aspect < 1 ? 5.4 / Math.max(aspect, 0.55) * 0.8 : 4.7;
        this.camera.position.set(0.35, dist * 0.5, dist * 0.86);
    }

    hitButton() {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        return this.raycaster.intersectObject(this.button, true).length > 0;
    }

    press() {
        gsap.timeline()
            .to(this.button.position, { y: 0.545, duration: 0.08, ease: 'power2.in' })
            .to(this.button.position, { y: 0.575, duration: 0.3, ease: 'elastic.out(1, 0.4)' });
        this.onCheckout?.();
    }

    tapKeys() {
        this.keys.forEach((k, i) => {
            gsap.fromTo(k.position, { y: 0.565 }, { y: 0.545, duration: 0.07, delay: i * 0.03, yoyo: true, repeat: 1 });
        });
    }

    setTotal(total, count) {
        this.tapKeys();
        gsap.to(this.display, {
            total,
            duration: 0.9,
            ease: 'power2.out',
            overwrite: true,
            onUpdate: () => this.lcd.draw(Math.round(this.display.total), count),
        });
        this.display.count = count;
    }

    /** Prints the paper strip; resolves when it's out. */
    print() {
        this.strip.visible = true;
        this.lcd.draw(Math.round(this.display.total), this.display.count, 'PRINTING…');
        return new Promise((resolve) => {
            gsap.timeline({ onComplete: resolve })
                .fromTo(this.strip.scale, { y: 0.001 }, { y: 1, duration: 1.1, ease: 'steps(14)' })
                .to(this.strip.rotation, { x: -0.45, duration: 0.4, ease: 'power2.out' }, '-=0.2');
        });
    }

    resetPrint() {
        gsap.to(this.strip.scale, { y: 0.001, duration: 0.4, onComplete: () => { this.strip.visible = false; this.strip.rotation.x = -0.12; } });
        this.lcd.draw(Math.round(this.display.total), this.display.count);
    }

    update(dt, t) {
        const over = this.pointer.x > -2 && this.hitButton();
        this.el.style.cursor = over ? 'pointer' : '';
        const p = this.pointer.x > -2 ? this.pointer : new THREE.Vector2();
        this.tilt.lerp(p, Math.min(1, dt * 3));
        this.root.rotation.y = -0.18 + this.tilt.x * 0.25 + Math.sin(t * 0.4) * 0.04;
        this.camera.lookAt(this.look);
    }
}

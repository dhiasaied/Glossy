import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import gsap from 'gsap';
import { Stage } from '../core/Stage.js';
import { quality } from '../core/quality.js';
import { woodTexture, plasterTexture, glowTexture, rng } from '../core/textures.js';
import { buildProduct, buildTray } from '../models/ProductFactory.js';
import { mat } from '../models/materials.js';

const SPACING = 2.05;
const WALL_Z = -5;
const NICHE_DEPTH = 1.1;
const FLOOR_Y = -1.65;

/**
 * Hero: the boutique interior with lit arched niches and the product counter.
 */
export class BoutiqueScene {
    constructor(stage, el, products, { onOpen, onIndex } = {}) {
        this.stage = stage;
        this.el = el;
        this.products = products;
        this.onOpen = onOpen;
        this.onIndex = onIndex;

        this.scene = new THREE.Scene();
        this.scene.environment = stage.envMap;
        this.scene.environmentIntensity = 0.55;
        this.scene.fog = new THREE.Fog('#eadfd2', 16, 34);

        this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 80);
        this.camBase = new THREE.Vector3(0, 2.1, 10);
        this.lookBase = new THREE.Vector3(0, 1.55, 0);
        this.camIntro = new THREE.Vector3(0, 0, 0); // animated intro offset
        this.parallax = new THREE.Vector2();
        this.parallaxTarget = new THREE.Vector2();
        this.scrollP = 0;
        this.zoom = { amount: 0, x: 0 };

        this.offset = 0; // carousel position, in product units
        this.items = [];
        this.hovered = null;
        this.raycaster = new THREE.Raycaster();
        this.pointer = new THREE.Vector2(-10, -10);
        this.labelEls = new Map();
        this.tmp = new THREE.Vector3();
        this.lookTmp = new THREE.Vector3();
        this.zoomCam = new THREE.Vector3(0, 1.15, 4.2);
        this.zoomLook = new THREE.Vector3(0, 0.55, 0.15);

        this.buildLights();
        this.buildRoom();
        this.buildCounter();
        this.buildCarousel();
        this.bindInput();

        this.view = stage.add({
            el,
            scene: this.scene,
            camera: this.camera,
            update: (dt, t) => this.update(dt, t),
            resize: (w, h) => this.fit(w, h),
        });
    }

    /* ---------------------------------------------------------------- build */

    buildLights() {
        const hemi = new THREE.HemisphereLight('#fff4e6', '#b89a7c', 1.1);
        this.scene.add(hemi);

        const key = new THREE.DirectionalLight('#fff1df', 2.6);
        key.position.set(5, 10, 8);
        key.target.position.set(0, 0, 0);
        key.castShadow = quality.shadows;
        key.shadow.mapSize.setScalar(quality.shadowMapSize);
        Object.assign(key.shadow.camera, { left: -9, right: 9, top: 6, bottom: -4, near: 2, far: 30 });
        key.shadow.bias = -0.0004;
        key.shadow.normalBias = 0.025;
        key.shadow.radius = 4;
        this.scene.add(key, key.target);

        const fill = new THREE.DirectionalLight('#ffe2d0', 0.6);
        fill.position.set(-7, 4, 6);
        this.scene.add(fill);
    }

    buildRoom() {
        const plaster = plasterTexture('#eadbc9');
        const wallMat = new THREE.MeshStandardMaterial({ color: '#efe3d4', map: plaster, roughness: 0.92 });

        // Arch definitions: centre x, width, height, bottom
        this.arches = [
            { x: -4.35, w: 2.9, h: 4.3, y: 0.55, shelves: [1.05, 2.15, 3.2] },
            { x: 0, w: 3.5, h: 5.1, y: 0.55, shelves: [1.05, 2.15, 3.25], center: true },
            { x: 4.35, w: 2.9, h: 4.3, y: 0.55, shelves: [1.05, 2.15, 3.2] },
        ];
        const archShape = (a) => {
            const s = new THREE.Shape();
            const r = a.w / 2;
            s.moveTo(a.x - r, a.y);
            s.lineTo(a.x + r, a.y);
            s.lineTo(a.x + r, a.y + a.h - r);
            s.absarc(a.x, a.y + a.h - r, r, 0, Math.PI, false);
            s.lineTo(a.x - r, a.y);
            return s;
        };

        const wall = new THREE.Shape();
        wall.moveTo(-16, FLOOR_Y);
        wall.lineTo(16, FLOOR_Y);
        wall.lineTo(16, 11);
        wall.lineTo(-16, 11);
        wall.lineTo(-16, FLOOR_Y);
        for (const a of this.arches) wall.holes.push(archShape(a));
        const wallMesh = new THREE.Mesh(new THREE.ShapeGeometry(wall, 24), wallMat);
        wallMesh.position.z = WALL_Z;
        wallMesh.receiveShadow = true;
        this.scene.add(wallMesh);

        const glow = glowTexture('#fff6e6', '#f1d6b4');
        const revealMat = new THREE.MeshStandardMaterial({ color: '#f3e6d6', roughness: 0.85, side: THREE.DoubleSide });
        const hidden = new THREE.MeshBasicMaterial({ visible: false });
        const shelfMat = new THREE.MeshStandardMaterial({ color: '#f6ece0', roughness: 0.7 });
        const ledMat = new THREE.MeshBasicMaterial({ color: '#fff1d6', toneMapped: false });
        const rand = rng(11);
        const minis = [];

        for (const a of this.arches) {
            // niche reveal: extrude the arch and keep only its side walls
            const reveal = new THREE.Mesh(
                new THREE.ExtrudeGeometry(archShape(a), { depth: NICHE_DEPTH, bevelEnabled: false, curveSegments: 24 }),
                [hidden, revealMat],
            );
            reveal.position.z = WALL_Z - NICHE_DEPTH;
            this.scene.add(reveal);

            const back = new THREE.Mesh(new THREE.ShapeGeometry(archShape(a), 24), new THREE.MeshBasicMaterial({ map: glow, toneMapped: false }));
            back.position.z = WALL_Z - NICHE_DEPTH + 0.002;
            // remap UVs to the arch bounds so the gradient spans it
            const uv = back.geometry.attributes.uv;
            const p = back.geometry.attributes.position;
            for (let i = 0; i < uv.count; i++) {
                uv.setXY(i, (p.getX(i) - (a.x - a.w / 2)) / a.w, (p.getY(i) - a.y) / a.h);
            }
            this.scene.add(back);

            for (const sy of a.shelves) {
                const y = a.y + sy;
                const shelf = new THREE.Mesh(new THREE.BoxGeometry(a.w - 0.02, 0.07, NICHE_DEPTH - 0.05), shelfMat);
                shelf.position.set(a.x, y, WALL_Z - NICHE_DEPTH / 2);
                shelf.receiveShadow = true;
                this.scene.add(shelf);
                const led = new THREE.Mesh(new THREE.BoxGeometry(a.w - 0.25, 0.012, 0.04), ledMat);
                led.position.set(a.x, y - 0.042, WALL_Z - 0.2);
                this.scene.add(led);

                // miniature stock on each shelf
                const count = Math.round((a.w * 2.2) * quality.shelfDensity);
                let cx = a.x - a.w / 2 + 0.25;
                for (let i = 0; i < count && cx < a.x + a.w / 2 - 0.25; i++) {
                    if (a.center && sy === a.shelves[a.shelves.length - 1] && Math.abs(cx - a.x) < 0.5) {
                        cx += 0.5;
                        continue;
                    }
                    const r = 0.06 + rand() * 0.07;
                    const h = 0.18 + rand() * 0.32;
                    minis.push({ x: cx + r, y: y + 0.035, z: WALL_Z - NICHE_DEPTH / 2 - 0.1 + rand() * 0.2, r, h, c: rand() });
                    cx += r * 2 + 0.05 + rand() * 0.12;
                }
            }

            const light = new THREE.PointLight('#ffdcae', 5, 5.5, 1.6);
            light.position.set(a.x, a.y + a.h * 0.62, WALL_Z - 0.3);
            this.scene.add(light);
        }

        this.buildMinis(minis);
        this.buildBlossom(this.arches[1]);
        this.buildPampas(new THREE.Vector3(-7.9, FLOOR_Y, -3.4));
        this.buildMirror(new THREE.Vector3(7.7, 3.6, WALL_Z + 0.06));

        const floor = new THREE.Mesh(
            new THREE.PlaneGeometry(60, 30),
            new THREE.MeshStandardMaterial({ color: '#d9c6b1', roughness: 0.75 }),
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = FLOOR_Y;
        floor.receiveShadow = true;
        this.scene.add(floor);

        // cornice line along the top of the arches
        const cornice = new THREE.Mesh(new THREE.BoxGeometry(32, 0.12, 0.18), wallMat);
        cornice.position.set(0, 7.6, WALL_Z + 0.09);
        this.scene.add(cornice);
    }

    buildMinis(minis) {
        const palette = ['#f6efe7', '#f2c9cf', '#c8d6c0', '#e9d9c4', '#b97a43', '#ffffff', '#e4b9a6', '#d7d3e6'];
        const capPalette = ['#d8b27c', '#ffffff', '#2c2522', '#e7d6c3'];
        const body = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 18), new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.6 }), minis.length);
        const caps = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14), new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 }), minis.length);
        const m4 = new THREE.Matrix4();
        const col = new THREE.Color();
        minis.forEach((m, i) => {
            const capH = m.h * 0.22;
            m4.makeScale(m.r, m.h, m.r).setPosition(m.x, m.y + m.h / 2, m.z);
            body.setMatrixAt(i, m4);
            body.setColorAt(i, col.set(palette[Math.floor(m.c * palette.length)]));
            m4.makeScale(m.r * 0.55, capH, m.r * 0.55).setPosition(m.x, m.y + m.h + capH / 2, m.z);
            caps.setMatrixAt(i, m4);
            caps.setColorAt(i, col.set(capPalette[Math.floor(m.c * 97) % capPalette.length]));
        });
        body.castShadow = caps.castShadow = false;
        this.scene.add(body, caps);
    }

    buildBlossom(arch) {
        const g = new THREE.Group();
        const baseY = arch.y + arch.shelves[arch.shelves.length - 1] + 0.035;
        const z = WALL_Z - NICHE_DEPTH / 2;
        const vase = new THREE.Mesh(new THREE.LatheGeometry([
            [0, 0], [0.16, 0], [0.22, 0.12], [0.2, 0.3], [0.1, 0.42], [0.09, 0.5], [0.11, 0.54], [0, 0.54],
        ].map(([x, y]) => new THREE.Vector2(x, y)), 28), mat.frosted('#f4ede4'));
        vase.position.set(arch.x, baseY, z);
        g.add(vase);

        const rand = rng(21);
        const branchMat = new THREE.MeshStandardMaterial({ color: '#6b4a3a', roughness: 0.8 });
        const tips = [];
        const makeBranch = (from, dir, len, depth) => {
            const pts = [from.clone()];
            const p = from.clone();
            const d = dir.clone();
            for (let i = 0; i < 4; i++) {
                d.x += (rand() - 0.5) * 0.5;
                d.y += (rand() - 0.2) * 0.2;
                d.normalize();
                p.addScaledVector(d, len / 4);
                pts.push(p.clone());
            }
            const curve = new THREE.CatmullRomCurve3(pts);
            g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.025 * (depth + 1) * 0.6, 5), branchMat));
            for (let i = 0; i < 10; i++) tips.push(curve.getPoint(0.35 + (i / 10) * 0.65));
            if (depth > 0) {
                for (let k = 0; k < 2; k++) {
                    const at = curve.getPoint(0.45 + rand() * 0.4);
                    makeBranch(at, new THREE.Vector3(d.x + (k ? 0.8 : -0.8), 0.6, 0), len * 0.55, depth - 1);
                }
            }
        };
        const root = new THREE.Vector3(arch.x, baseY + 0.5, z);
        makeBranch(root, new THREE.Vector3(-0.55, 1, 0), 1.25, 1);
        makeBranch(root, new THREE.Vector3(0.6, 1, 0.05), 1.3, 1);
        makeBranch(root, new THREE.Vector3(0.05, 1, -0.05), 1.0, 0);

        const petals = new THREE.InstancedMesh(
            new THREE.IcosahedronGeometry(0.055, 0),
            new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#ffb9c6', emissiveIntensity: 0.15 }),
            tips.length * 2,
        );
        const m4 = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const c = new THREE.Color();
        let n = 0;
        for (const t of tips) {
            for (let k = 0; k < 2; k++) {
                const s = 0.7 + rand() * 0.8;
                e.set(rand() * 6, rand() * 6, rand() * 6);
                q.setFromEuler(e);
                m4.compose(new THREE.Vector3(t.x + (rand() - 0.5) * 0.14, t.y + (rand() - 0.5) * 0.14, t.z + (rand() - 0.5) * 0.12), q, new THREE.Vector3(s, s * 0.8, s));
                petals.setMatrixAt(n, m4);
                petals.setColorAt(n, c.set(rand() > 0.35 ? '#f7c6d0' : '#fff2f4'));
                n++;
            }
        }
        g.add(petals);
        this.scene.add(g);
    }

    buildPampas(base) {
        const g = new THREE.Group();
        const vase = new THREE.Mesh(new THREE.LatheGeometry([
            [0, 0], [0.32, 0], [0.48, 0.35], [0.5, 0.9], [0.36, 1.35], [0.22, 1.6], [0.25, 1.7], [0, 1.7],
        ].map(([x, y]) => new THREE.Vector2(x, y)), 32), new THREE.MeshStandardMaterial({ color: '#efe6da', roughness: 0.6 }));
        vase.castShadow = true;
        g.add(vase);

        const rand = rng(5);
        const stemMat = new THREE.MeshStandardMaterial({ color: '#c8b08a', roughness: 0.9 });
        const plumes = [];
        for (let i = 0; i < 9; i++) {
            const lean = (rand() - 0.5) * 1.6;
            const pts = [
                new THREE.Vector3(0, 1.5, 0),
                new THREE.Vector3(lean * 0.3, 2.6, (rand() - 0.5) * 0.4),
                new THREE.Vector3(lean * 0.8, 3.7 + rand() * 0.8, (rand() - 0.5) * 0.6),
            ];
            const curve = new THREE.QuadraticBezierCurve3(...pts);
            g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 4), stemMat));
            for (let k = 0; k < 26; k++) plumes.push(curve.getPoint(0.62 + (k / 26) * 0.38));
        }
        const fluff = new THREE.InstancedMesh(
            new THREE.SphereGeometry(0.09, 6, 5),
            new THREE.MeshStandardMaterial({ color: '#efe1c8', roughness: 1 }),
            plumes.length,
        );
        const m4 = new THREE.Matrix4();
        plumes.forEach((p, i) => {
            m4.makeScale(0.8 + rand() * 0.5, 1.8 + rand(), 0.8 + rand() * 0.5).setPosition(p.x + (rand() - 0.5) * 0.08, p.y, p.z);
            fluff.setMatrixAt(i, m4);
        });
        g.add(fluff);
        g.position.copy(base);
        this.scene.add(g);
        this.pampas = g;
    }

    buildMirror(pos) {
        const g = new THREE.Group();
        const frame = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.06, 12, 64), mat.metal('#d8b27c', 0.25));
        const glass = new THREE.Mesh(new THREE.CircleGeometry(1.08, 64), new THREE.MeshStandardMaterial({ color: '#e9e2da', metalness: 1, roughness: 0.08 }));
        glass.position.z = -0.01;
        g.add(frame, glass);
        g.position.copy(pos);
        this.scene.add(g);
    }

    buildCounter() {
        const wood = woodTexture();
        wood.repeat.set(5, 1);
        const top = wood.clone();
        top.repeat.set(4, 0.6);
        top.needsUpdate = true;
        const bodyMat = new THREE.MeshStandardMaterial({ map: wood, color: '#d9b896', roughness: 0.55 });
        const topMat = new THREE.MeshPhysicalMaterial({ map: top, color: '#ead3b8', roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.25 });

        const body = new THREE.Mesh(new RoundedBoxGeometry(24, 1.55, 2.1, 3, 0.05), bodyMat);
        body.position.set(0, FLOOR_Y + 1.55 / 2, 0.05);
        body.castShadow = body.receiveShadow = true;
        const slab = new THREE.Mesh(new RoundedBoxGeometry(24.4, 0.12, 2.45, 3, 0.05), topMat);
        slab.position.set(0, -0.06, 0.1);
        slab.receiveShadow = true;
        slab.castShadow = true;
        const strip = new THREE.Mesh(new THREE.BoxGeometry(24, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: '#ffe9c9', toneMapped: false }));
        strip.position.set(0, -0.14, 1.11);
        const kick = new THREE.Mesh(new THREE.BoxGeometry(24, 0.12, 0.05), new THREE.MeshStandardMaterial({ color: '#8b6a4e', roughness: 0.7 }));
        kick.position.set(0, FLOOR_Y + 0.06, 1.11);
        this.scene.add(body, slab, strip, kick);
        this.counterZ = 1.32;
    }

    buildCarousel() {
        this.track = new THREE.Group();
        this.scene.add(this.track);
        this.products.forEach((p, i) => {
            const holder = new THREE.Group();
            const tray = buildTray(0.8);
            const lift = new THREE.Group();
            const object = buildProduct(p);
            object.position.y += 0.028;
            lift.add(object);
            holder.add(tray, lift);
            holder.position.z = 0.15;
            holder.userData = { slug: p.slug, index: i };
            this.track.add(holder);
            this.items.push({ product: p, holder, lift, object, tray, hover: 0, spin: 0, drop: 0 });
        });
        this.half = (this.products.length * SPACING) / 2;
    }

    /* ---------------------------------------------------------------- input */

    bindInput() {
        const el = this.el;
        let down = null;
        let lastX = 0;
        let lastT = 0;
        this.velocity = 0;

        el.addEventListener('pointermove', (e) => {
            Stage.ndc(e, el, this.pointer);
            this.parallaxTarget.set(this.pointer.x, this.pointer.y);
            if (down) {
                const dx = e.clientX - lastX;
                const now = performance.now();
                const unitPx = this.unitPx();
                this.offset -= dx / unitPx;
                this.velocity = (-dx / unitPx) / Math.max(1, now - lastT) * 16;
                lastX = e.clientX;
                lastT = now;
                if (Math.abs(e.clientX - down.x) > 6) down.moved = true;
            }
        });
        el.addEventListener('pointerleave', () => {
            this.pointer.set(-10, -10);
            this.parallaxTarget.set(0, 0);
        });
        el.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button, a, .label')) return;
            down = { x: e.clientX, moved: false };
            lastX = e.clientX;
            lastT = performance.now();
            this.velocity = 0;
            gsap.killTweensOf(this);
            el.setPointerCapture?.(e.pointerId);
        });
        const release = (e) => {
            if (!down) return;
            const wasDrag = down.moved;
            down = null;
            if (wasDrag) {
                this.goTo(Math.round(this.offset + this.velocity * 6));
                return;
            }
            Stage.ndc(e, el, this.pointer);
            const hit = this.pick();
            if (hit) {
                this.goTo(this.nearestOffset(hit.holder.userData.index), 0.7);
                this.onOpen?.(hit.product.slug);
            }
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', () => { down = null; });
    }

    unitPx() {
        // how many screen pixels one product step covers at the counter
        const w = this.view?.rect.w || window.innerWidth;
        const dist = this.camera.position.distanceTo(this.lookBase);
        const visible = 2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * dist * this.camera.aspect;
        return (SPACING / visible) * w;
    }

    pick() {
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hits = this.raycaster.intersectObjects(this.items.map((i) => i.holder), true);
        if (!hits.length) return null;
        let o = hits[0].object;
        while (o && o.userData.index === undefined) o = o.parent;
        return o ? this.items[o.userData.index] : null;
    }

    /* ---------------------------------------------------------------- API */

    get index() {
        const n = this.products.length;
        return ((Math.round(this.offset) % n) + n) % n;
    }

    nearestOffset(index) {
        const n = this.products.length;
        const base = Math.round(this.offset);
        let delta = (((index - base) % n) + n) % n;
        if (delta > n / 2) delta -= n;
        return base + delta;
    }

    goTo(target, duration = 0.9) {
        gsap.to(this, { offset: target, duration, ease: 'power3.out', overwrite: true });
    }

    next() { this.goTo(Math.round(this.offset) + 1); }
    prev() { this.goTo(Math.round(this.offset) - 1); }
    focus(slug) {
        const i = this.products.findIndex((p) => p.slug === slug);
        if (i >= 0) this.goTo(this.nearestOffset(i), 0.8);
    }

    /** Little hop-and-spin when a product goes into the bag. */
    celebrate(slug) {
        const item = this.items.find((i) => i.product.slug === slug);
        if (!item) return;
        gsap.timeline()
            .to(item.lift.position, { y: 0.7, duration: 0.35, ease: 'power2.out' })
            .to(item.lift.rotation, { y: `+=${Math.PI * 2}`, duration: 0.7, ease: 'power2.inOut' }, 0)
            .to(item.lift.position, { y: 0, duration: 0.5, ease: 'bounce.out' }, 0.35);
    }

    /** Opening sequence: camera glides in, products drop onto their trays. */
    intro() {
        const tl = gsap.timeline();
        this.camIntro.set(0, 2.5, 7);
        tl.to(this.camIntro, { x: 0, y: 0, z: 0, duration: 2.4, ease: 'power3.out' }, 0);
        this.items.forEach((item, i) => {
            item.lift.position.y = 4 + i * 0.2;
            item.lift.rotation.y = -1.5;
            tl.to(item.lift.position, { y: 0, duration: 1.1, ease: 'bounce.out' }, 0.5 + i * 0.07);
            tl.to(item.lift.rotation, { y: 0, duration: 1.4, ease: 'power3.out' }, 0.5 + i * 0.07);
        });
        return tl;
    }

    /** Camera push toward the selected product while the detail view opens. */
    zoomTo(on) {
        gsap.to(this.zoom, { amount: on ? 1 : 0, duration: on ? 0.9 : 0.8, ease: 'power3.inOut' });
    }

    setScroll(p) {
        this.scrollP = p;
    }

    bindLabels(container) {
        container.querySelectorAll('.label').forEach((el) => this.labelEls.set(el.dataset.slug, el));
    }

    /* ---------------------------------------------------------------- frame */

    fit(w, h) {
        const aspect = w / h;
        // keep ~2.6 products visible on portrait screens
        const tanHalf = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
        const minHalfWidth = aspect < 1 ? 2.75 : 5.2;
        const needed = minHalfWidth / (tanHalf * aspect);
        const dist = Math.max(10, needed);
        this.camBase.set(0, 2.1 + (dist - 10) * 0.16, dist);
        this.lookBase.set(0, aspect < 1 ? 2.3 + (dist - 10) * 0.09 : 1.55, 0);
        this.portrait = aspect < 1;
        this.scene.fog.near = dist + 6;
        this.scene.fog.far = dist + 26;
    }

    update(dt, t) {
        const n = this.products.length;
        const span = n * SPACING;

        // camera: base + intro + parallax + scroll + zoom
        const ease = quality.reducedMotion ? 0 : Math.min(1, dt * 3);
        this.parallax.lerp(this.parallaxTarget, ease);
        const z = this.zoom.amount;
        const cam = this.camera.position;
        cam.copy(this.camBase).add(this.camIntro);
        cam.x += this.parallax.x * 0.55;
        cam.y += this.parallax.y * 0.3 + this.scrollP * 1.8;
        cam.z += this.scrollP * 1.5;
        const look = this.lookTmp.copy(this.lookBase);
        look.y += this.scrollP * 0.6;
        // zoom toward the centred product
        cam.lerp(this.zoomCam, z * 0.85);
        look.lerp(this.zoomLook, z * 0.85);
        this.camera.lookAt(look);
        this.camera.updateMatrixWorld();

        // hover
        const hit = this.pointer.x > -2 && !this.dragging ? this.pick() : null;
        if (hit !== this.hovered) {
            this.hovered = hit;
            this.el.style.cursor = hit ? 'pointer' : '';
            this.labelEls.forEach((el, slug) => el.classList.toggle('is-hover', hit?.product.slug === slug));
        }

        const active = this.index;
        const w = this.view.rect.w;
        const h = this.view.rect.h;

        this.items.forEach((item, i) => {
            let x = ((i - this.offset) * SPACING) % span;
            if (x > span / 2) x -= span;
            if (x < -span / 2) x += span;
            const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(x), span / 2 - 1.6, span / 2);
            item.holder.position.x = x;
            item.holder.scale.setScalar(Math.max(0.001, edge));

            const isHover = this.hovered === item;
            item.hover += ((isHover ? 1 : 0) - item.hover) * Math.min(1, dt * 8);
            item.object.position.y = 0.028 + item.hover * 0.22 + Math.sin(t * 1.4 + i) * 0.012;
            item.spin += dt * (isHover ? 1.6 : (i === active ? 0.25 : 0));
            const facing = -x * 0.06; // gently turn toward the camera
            item.object.rotation.y = facing + item.spin + (i === active ? 0 : 0);
            if (!isHover && i !== active) item.spin *= 0.98;

            // label projection
            const label = this.labelEls.get(item.product.slug);
            if (label) {
                this.tmp.set(x, -0.1, this.counterZ).applyMatrix4(this.track.matrixWorld);
                this.tmp.project(this.camera);
                const sx = (this.tmp.x * 0.5 + 0.5) * w;
                const sy = (-this.tmp.y * 0.5 + 0.5) * h;
                const vis = edge > 0.5 && this.tmp.z < 1 && sx > -80 && sx < w + 80;
                label.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, 0)`;
                label.style.opacity = vis ? String(Math.min(1, (edge - 0.5) * 2) * (1 - this.zoom.amount)) : '0';
                label.classList.toggle('is-active', i === active);
                label.style.pointerEvents = vis ? '' : 'none';
            }
        });

        if (active !== this.lastIndex) {
            this.lastIndex = active;
            this.onIndex?.(active);
        }

    }
}

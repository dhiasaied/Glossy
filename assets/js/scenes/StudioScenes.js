import * as THREE from 'three';
import gsap from 'gsap';
import { buildProduct, buildTray, buildBlobShadow, applyShade } from '../models/ProductFactory.js';

function lights(scene, envMap, intensity = 0.9) {
    scene.environment = envMap;
    scene.environmentIntensity = intensity;
    scene.add(new THREE.HemisphereLight('#fff7f0', '#d8c0b4', 1.0));
    const key = new THREE.DirectionalLight('#fff3e8', 2.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight('#ffe0ea', 1.6);
    rim.position.set(-3, 2.5, -4);
    scene.add(rim);
}

/** Normalised display wrapper: product on a tray, scaled to a common height. */
function displayUnit(product, { trayRadius = 0.95, targetHeight = 1.25, colors = null } = {}) {
    const group = new THREE.Group();
    const object = buildProduct(product, colors);
    const s = Math.min(1.35, targetHeight / object.userData.height);
    const spin = new THREE.Group();
    object.scale.multiplyScalar(s);
    object.position.y = 0.028 * trayRadius;
    spin.add(object);
    group.add(buildBlobShadow(trayRadius * 2.6, 0.55), buildTray(trayRadius), spin);
    return { group, spin, object };
}

/* ======================================================================= */

/**
 * Product detail viewer: drag to rotate, auto-turntable, animated swaps.
 */
export class DetailStudio {
    constructor(stage, el, products) {
        this.el = el;
        this.products = new Map(products.map((p) => [p.slug, p]));
        this.units = new Map();
        this.scene = new THREE.Scene();
        lights(this.scene, stage.envMap, 1.0);
        this.camera = new THREE.PerspectiveCamera(26, 1, 0.1, 50);
        this.camera.position.set(0, 1.35, 6);
        this.look = new THREE.Vector3(0, 0.72, 0);
        this.stageRoot = new THREE.Group();
        this.scene.add(this.stageRoot);
        this.yaw = 0;
        this.velocity = 0.35;
        this.pitch = 0;
        this.current = null;

        let drag = null;
        el.addEventListener('pointerdown', (e) => {
            if (e.target.closest('button')) return;
            drag = { x: e.clientX, y: e.clientY };
            el.setPointerCapture?.(e.pointerId);
            el.classList.add('is-dragging');
        });
        el.addEventListener('pointermove', (e) => {
            if (!drag) return;
            const dx = e.clientX - drag.x;
            const dy = e.clientY - drag.y;
            drag = { x: e.clientX, y: e.clientY };
            this.velocity = dx * 0.6;
            this.yaw += dx * 0.012;
            this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, -0.35, 0.35);
        });
        const end = () => {
            drag = null;
            el.classList.remove('is-dragging');
        };
        el.addEventListener('pointerup', end);
        el.addEventListener('pointercancel', end);
        this.dragging = () => !!drag;

        this.view = stage.add({ el, scene: this.scene, camera: this.camera, update: (dt, t) => this.update(dt, t), resize: (w, h) => this.fit(w, h) });
    }

    unit(slug) {
        if (!this.units.has(slug)) {
            const u = displayUnit(this.products.get(slug), { trayRadius: 1.0, targetHeight: 1.3 });
            this.units.set(slug, u);
        }
        return this.units.get(slug);
    }

    /** Live shade swap on the product currently in the studio. */
    setShade(slug, colors) {
        const unit = this.units.get(slug);
        if (unit && colors?.length) applyShade(unit.object, colors);
    }

    show(slug, direction = 0) {
        const next = this.unit(slug);
        const prev = this.current;
        if (prev === next) return;
        if (prev) {
            gsap.to(prev.group.position, { x: -direction * 3.2, duration: 0.55, ease: 'power3.in' });
            gsap.to(prev.group.scale, {
                x: 0.6, y: 0.6, z: 0.6, duration: 0.55, ease: 'power3.in',
                onComplete: () => this.stageRoot.remove(prev.group),
            });
        }
        this.stageRoot.add(next.group);
        gsap.killTweensOf(next.group.position);
        gsap.killTweensOf(next.group.scale);
        next.group.position.set(direction * 3.2, direction ? 0 : -0.4, 0);
        next.group.scale.setScalar(direction ? 0.6 : 0.4);
        next.spin.rotation.y = -1.2;
        this.yaw = 0;
        this.velocity = 0.35;
        gsap.to(next.group.position, { x: 0, y: 0, duration: 0.9, delay: prev ? 0.25 : 0.1, ease: 'power3.out' });
        gsap.to(next.group.scale, { x: 1, y: 1, z: 1, duration: 1.0, delay: prev ? 0.25 : 0.1, ease: 'back.out(1.4)' });
        gsap.to(next.spin.rotation, { y: 0, duration: 1.3, delay: 0.1, ease: 'power3.out' });
        this.current = next;
        const lid = next.object.userData.lid;
        if (lid) gsap.fromTo(lid.rotation, { x: 0 }, { x: -1.95, duration: 1.1, delay: 0.6, ease: 'back.out(1.6)' });
    }

    fit(w, h) {
        const aspect = w / h;
        this.camera.position.z = aspect < 0.9 ? 6.4 / Math.max(aspect, 0.6) * 0.85 : 6;
    }

    update(dt) {
        if (!this.dragging()) {
            this.velocity += (0.35 - this.velocity) * Math.min(1, dt * 1.5);
            this.yaw += this.velocity * dt * 0.6;
            this.pitch *= 0.96;
        }
        this.stageRoot.rotation.y = this.yaw;
        this.stageRoot.rotation.x = this.pitch * 0.5;
        this.camera.lookAt(this.look);
    }
}

/* ======================================================================= */

/**
 * "The edit" grid: one shared scene, one view per card — each card only shows
 * its own product (visibility is toggled just before that view renders).
 */
export class CardStudio {
    constructor(stage, elements, products) {
        this.scene = new THREE.Scene();
        lights(this.scene, stage.envMap, 0.95);
        this.units = new Map();
        const bySlug = new Map(products.map((p) => [p.slug, p]));

        elements.forEach((el, i) => {
            const slug = el.dataset.slug;
            const unit = displayUnit(bySlug.get(slug), { trayRadius: 0.95, targetHeight: 1.3 });
            unit.group.visible = false;
            unit.hover = 0;
            unit.spinSpeed = 0;
            unit.offset = i * 0.9;
            this.scene.add(unit.group);
            this.units.set(el, unit);

            const card = el.closest('.card');
            card.addEventListener('pointerenter', () => { unit.hovering = true; });
            card.addEventListener('pointerleave', () => { unit.hovering = false; });

            const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 40);
            camera.position.set(0, 1.55, 5.3);
            const look = new THREE.Vector3(0, 0.62, 0);
            stage.add({
                el,
                scene: this.scene,
                camera,
                // don't draw the product before its card has faded in
                skip: () => Number(card.style.opacity || 1) < 0.15,
                update: (dt, t) => {
                    for (const u of this.units.values()) u.group.visible = false;
                    unit.group.visible = true;
                    unit.hover += ((unit.hovering ? 1 : 0) - unit.hover) * Math.min(1, dt * 6);
                    unit.spin.rotation.y = Math.sin(t * 0.5 + unit.offset) * 0.5 + unit.spinSpeed;
                    unit.spinSpeed += dt * unit.hover * 2.2;
                    unit.spin.position.y = unit.hover * 0.18;
                    camera.position.z = 5.3 - unit.hover * 0.5;
                    camera.lookAt(look);
                },
            });
        });
    }
}

/* ======================================================================= */

/**
 * Small transparent PNGs of products, used by the bag, toast and receipt.
 * Keys are "slug" (default shade) or "slug|shadeCode"; each is rendered on
 * first use into a corner of the main canvas, copied out, then cached.
 */
export function createThumbnails(stage, products, size = 192) {
    const renderer = stage.renderer;
    const bySlug = new Map(products.map((p) => [p.slug, p]));
    const scene = new THREE.Scene();
    lights(scene, stage.envMap, 1.0);
    const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
    camera.position.set(0, 1.5, 5.2);
    camera.lookAt(0, 0.68, 0);
    const out = document.createElement('canvas');
    const ctx = out.getContext('2d');
    const gl = renderer.domElement;
    const cache = {};

    const render = (key) => {
        const [slug, code] = String(key).split('|');
        const product = bySlug.get(slug);
        if (!product) return '';
        const shade = code ? product.variants.find((v) => v.code === code) : null;
        const dpr = renderer.getPixelRatio();
        out.width = out.height = size * dpr;
        const unit = displayUnit(product, { trayRadius: 0.95, targetHeight: 1.3, colors: shade?.colors?.length ? shade.colors : null });
        unit.spin.rotation.y = 0.35;
        scene.add(unit.group);
        renderer.setScissorTest(true);
        renderer.setViewport(0, 0, size, size);
        renderer.setScissor(0, 0, size, size);
        renderer.clear(true, true, true);
        renderer.render(scene, camera);
        ctx.clearRect(0, 0, out.width, out.height);
        ctx.drawImage(gl, 0, gl.height - size * dpr, size * dpr, size * dpr, 0, 0, out.width, out.height);
        scene.remove(unit.group);
        renderer.clear(true, true, true);
        renderer.setScissorTest(false);
        stage.frame(); // repaint the page immediately so the corner never flashes
        return out.toDataURL('image/png');
    };

    return new Proxy(cache, {
        get(target, key) {
            if (typeof key !== 'string') return undefined;
            if (!(key in target)) target[key] = render(key.endsWith('|') ? key.slice(0, -1) : key);
            return target[key];
        },
    });
}

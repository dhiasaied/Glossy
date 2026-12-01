import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { quality } from './quality.js';

/**
 * One WebGLRenderer + one fixed full-screen canvas for the whole page.
 *
 * Each 3D "view" is bound to a DOM element; every frame the stage scissors the
 * canvas to that element's rectangle and renders the view's scene into it.
 * One GL context, shared GPU resources, and views that are off-screen cost
 * nothing — which is what keeps a page with a dozen 3D scenes smooth on phones.
 */
export class Stage {
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new THREE.WebGLRenderer({
            canvas,
            antialias: quality.antialias,
            alpha: true,
            powerPreference: 'high-performance',
        });
        this.renderer.setPixelRatio(quality.dpr);
        this.renderer.setClearColor(0x000000, 0);
        this.renderer.outputColorSpace = THREE.SRGBColorSpace;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.05;
        this.renderer.shadowMap.enabled = quality.shadows;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.autoClear = false;

        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();

        this.views = [];
        this.exclusive = null; // when set, only this view renders (modals)
        this.last = performance.now();
        this.elapsed = 0;
        this.running = false;
        this.listeners = new Set();

        this.resize = this.resize.bind(this);
        window.addEventListener('resize', this.resize);
        this.resize();
    }

    get maxAnisotropy() {
        return this.renderer.capabilities.getMaxAnisotropy();
    }

    resize() {
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.renderer.setSize(this.width, this.height, false);
    }

    /**
     * @param {{el: HTMLElement, scene: THREE.Scene, camera: THREE.Camera, update?: Function, resize?: Function, before?: Function}} view
     */
    add(view) {
        view.rect = { w: 0, h: 0 };
        view.visible = false;
        this.views.push(view);
        return view;
    }

    onFrame(fn) {
        this.listeners.add(fn);
        return () => this.listeners.delete(fn);
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.renderer.setAnimationLoop(() => this.frame());
    }

    frame() {
        const now = performance.now();
        const dt = Math.min((now - this.last) / 1000, 1 / 20);
        this.last = now;
        this.elapsed += dt;
        const t = this.elapsed;
        const r = this.renderer;

        for (const fn of this.listeners) fn(dt, t);

        r.setScissorTest(false);
        r.clear(true, true, true);
        r.setScissorTest(true);

        const list = this.exclusive ? [this.exclusive] : this.views;
        for (const view of this.views) {
            if (!list.includes(view)) {
                view.visible = false;
                continue;
            }
            this.renderView(view, dt, t);
        }
    }

    renderView(view, dt, t) {
        const box = view.el.getBoundingClientRect();
        const onScreen = box.bottom > 0 && box.top < this.height && box.right > 0 && box.left < this.width
            && box.width > 2 && box.height > 2 && view.el.offsetParent !== null;
        view.visible = onScreen;
        if (!onScreen || view.skip?.()) return;

        if (Math.abs(box.width - view.rect.w) > 0.5 || Math.abs(box.height - view.rect.h) > 0.5) {
            view.rect.w = box.width;
            view.rect.h = box.height;
            if (view.camera.isPerspectiveCamera) {
                view.camera.aspect = box.width / box.height;
                view.camera.updateProjectionMatrix();
            }
            view.resize?.(box.width, box.height);
        }

        view.box = box;
        view.update?.(dt, t);

        const bottom = this.height - box.bottom;
        this.renderer.setViewport(box.left, bottom, box.width, box.height);
        // Scissor to the visible part only, so partially scrolled views stay cheap.
        const sx = Math.max(0, box.left);
        const sy = Math.max(0, bottom);
        const sw = Math.min(this.width, box.right) - sx;
        const sh = Math.min(this.height, this.height - Math.max(0, box.top)) - sy;
        if (sw <= 0 || sh <= 0) return;
        this.renderer.setScissor(sx, sy, sw, sh);
        this.renderer.render(view.scene, view.camera);
    }

    /** Pointer helper: normalised device coords inside a view's element. */
    static ndc(event, el, target = new THREE.Vector2()) {
        const rect = el.getBoundingClientRect();
        target.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        target.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        return target;
    }
}

import './styles/app.css';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger.js';
import Lenis from 'lenis';
import { Stage } from './js/core/Stage.js';
import { quality } from './js/core/quality.js';
import { setAnisotropy } from './js/core/textures.js';
import { BoutiqueScene } from './js/scenes/BoutiqueScene.js';
import { BasketScene, RegisterScene } from './js/scenes/RitualScenes.js';
import { DetailStudio, CardStudio, createThumbnails } from './js/scenes/StudioScenes.js';
import { Cart, money, skuOf } from './js/ui/Cart.js';
import { DetailPanel } from './js/ui/DetailPanel.js';
import { BagDrawer } from './js/ui/BagDrawer.js';
import { Receipt } from './js/ui/Receipt.js';

gsap.registerPlugin(ScrollTrigger);

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));

const data = JSON.parse($('#gl-data').textContent);
const { products } = data;

/* ------------------------------------------------------------------ loader */
const loader = {
    value: 0,
    set(v) {
        gsap.to(this, {
            value: v, duration: 0.4, overwrite: true,
            onUpdate: () => {
                $('#loader-bar').style.transform = `scaleX(${this.value / 100})`;
                $('#loader-pct').textContent = `${Math.round(this.value)}%`;
            },
        });
    },
};

async function waitFonts() {
    if (!document.fonts) return;
    const fonts = [
        'italic 400 64px "Instrument Serif"',
        '400 64px "Instrument Serif"',
        '600 64px "Inter Tight"',
        '500 64px "Inter Tight"',
    ];
    await Promise.race([
        Promise.all(fonts.map((f) => document.fonts.load(f))),
        new Promise((r) => setTimeout(r, 2500)),
    ]);
}

/* ------------------------------------------------------------------ helpers */
function splitChars(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w) => `<span class="split-word" aria-hidden="true">${[...w].map((c) => `<span class="split-char">${c}</span>`).join('')}</span>`).join(' ');
    return $$('.split-char', el);
}

function splitWords(el) {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.innerHTML = words.map((w) => `<span class="split-word" aria-hidden="true"><span class="split-inner">${w}</span></span>`).join(' ');
    return $$('.split-inner', el);
}

let toastTimer;
function toast(title, text, thumb) {
    const el = $('#toast');
    $('strong', el).textContent = title;
    $('span', el).textContent = text;
    const img = $('.toast__thumb', el);
    img.hidden = !thumb;
    if (thumb) img.src = thumb;
    clearTimeout(toastTimer);
    gsap.killTweensOf(el);
    gsap.fromTo(el, { y: 30, opacity: 0, visibility: 'visible' }, { y: 0, opacity: 1, duration: 0.5, ease: 'back.out(1.6)' });
    toastTimer = setTimeout(() => gsap.to(el, { y: 20, opacity: 0, duration: 0.35, onComplete: () => gsap.set(el, { visibility: 'hidden' }) }), 3200);
}

/* ------------------------------------------------------------------ boot */
async function boot() {
    loader.set(8);
    await waitFonts();
    loader.set(25);

    const stage = new Stage($('#gl-canvas'));
    setAnisotropy(Math.min(8, stage.maxAnisotropy));
    window.__glossy = { stage, quality };

    const cart = new Cart(products, data.api);

    await nextFrame();
    let detail;
    const openProduct = (slug, { fromHero = false, push = true } = {}) => {
        if (fromHero && !quality.reducedMotion) {
            boutique.zoomTo(true);
            setTimeout(() => detail.open(slug, { push }), 420);
        } else {
            detail.open(slug, { push });
        }
    };

    const boutique = new BoutiqueScene(stage, $('#hero'), products, {
        onOpen: (slug) => openProduct(slug, { fromHero: true }),
        onIndex: (i) => { $('#counter-index').textContent = String(i + 1).padStart(2, '0'); },
    });
    boutique.bindLabels($('#labels'));
    loader.set(55);

    await nextFrame();
    let receipt;
    const basket = new BasketScene(stage, $('[data-view="basket"]'), products, { onClick: () => bag.open() });
    const register = new RegisterScene(stage, $('[data-view="register"]'), { onCheckout: () => receipt.start(toast) });
    loader.set(70);

    await nextFrame();
    new CardStudio(stage, $$('[data-view="card"]'), products);
    const studio = new DetailStudio(stage, $('[data-view="studio"]'), products);
    loader.set(85);

    await nextFrame();
    const thumbs = createThumbnails(stage, products);
    loader.set(100);

    detail = new DetailPanel({
        root: $('#detail'),
        products,
        studio,
        stage,
        cart,
        urls: { product: data.productUrl, home: data.homeUrl },
        onOpenChange: (open, slug) => {
            document.documentElement.classList.toggle('is-detail', open);
            if (open) boutique.focus(slug);
            else {
                boutique.zoomTo(false);
                document.title = 'Glossy — A little more glow';
            }
        },
    });
    const bag = new BagDrawer({ root: $('#bag'), cart, thumbs, onCheckout: () => startCheckout() });
    receipt = new Receipt({ root: $('#receipt'), cart, thumbs, register });

    /* ---- smooth scrolling (Lenis drives ScrollTrigger and the render loop) */
    const lenis = new Lenis({ lerp: 0.09, smoothWheel: true, syncTouch: quality.mobile, syncTouchLerp: 0.12 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((time) => {
        lenis.raf(time * 1000);
        stage.frame();
    });
    gsap.ticker.lagSmoothing(0);
    let locked = false;
    new MutationObserver(() => {
        const now = document.documentElement.classList.contains('is-locked');
        if (now === locked) return;
        locked = now;
        if (now) lenis.stop();
        else lenis.start();
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    const scrollTo = (target, opts = {}) => lenis.scrollTo(target, { offset: -70, duration: 1.4, ...opts });

    /* ---- checkout: bring the register into view, then print */
    const startCheckout = () => {
        if (!cart.lines.length) {
            toast('Your basket is empty', 'Tap + on any product to start a ritual.');
            scrollTo('#hero');
            return;
        }
        const rect = $('#ritual').getBoundingClientRect();
        const inView = rect.top < innerHeight * 0.5 && rect.bottom > innerHeight * 0.5;
        if (inView) receipt.start(toast);
        else {
            scrollTo('#ritual', { duration: 1.2 });
            setTimeout(() => receipt.start(toast), 1300);
        }
    };
    document.addEventListener('glossy:checkout', startCheckout);

    /* ---- cart -> 3D + UI */
    const syncCart = (animate) => {
        const s = cart.summary();
        $('#bag-count').textContent = s.units;
        basket.sync(cart.basketItems(), { animate });
        register.setTotal(s.total, s.units);
        $('#basket-empty').classList.toggle('is-hidden', s.units > 0);
    };
    cart.addEventListener('change', () => syncCart(true));
    cart.addEventListener('added', (e) => {
        const p = products.find((x) => x.slug === e.detail.slug);
        const sku = skuOf(p, e.detail.variant);
        boutique.celebrate(p.slug);
        gsap.fromTo('#bag-count', { scale: 1.6 }, { scale: 1, duration: 0.6, ease: 'elastic.out(1, 0.4)' });
        toast(`${p.name}${sku.label ? ` · ${sku.label}` : ''} added`, `${money(sku.price)} · basket total ${money(cart.summary().total)}`, thumbs[`${p.slug}|${e.detail.variant || ''}`]);
    });
    syncCart(false);

    /* ---- delegated clicks */
    document.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add]');
        if (add) {
            e.preventDefault();
            // default shade; if it's sold out, open the product to pick another
            if (!cart.add(add.dataset.add)) openProduct(add.dataset.add);
            return;
        }
        const open = e.target.closest('[data-open]');
        if (open) {
            e.preventDefault();
            openProduct(open.dataset.open, { fromHero: !!open.closest('#hero') });
            return;
        }
        const card = e.target.closest('[data-view="card"]');
        if (card) {
            openProduct(card.dataset.slug);
            return;
        }
        const link = e.target.closest('[data-scroll-to]');
        if (link) {
            e.preventDefault();
            scrollTo(link.dataset.scrollTo);
        }
    });
    document.addEventListener('keydown', (e) => {
        const card = e.target.closest?.('[data-view="card"]');
        if (card && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            openProduct(card.dataset.slug);
        }
    });
    $('#counter-next').addEventListener('click', () => boutique.next());
    $('#counter-prev').addEventListener('click', () => boutique.prev());
    $('#bag-open').addEventListener('click', () => bag.open());
    $('#ritual-bag').addEventListener('click', () => bag.open());
    $('#ritual-checkout').addEventListener('click', startCheckout);
    window.addEventListener('keydown', (e) => {
        if (detail.isOpen || !$('#bag').hidden || !$('#receipt').hidden) return;
        const hero = $('#hero').getBoundingClientRect();
        if (hero.bottom < innerHeight * 0.4) return;
        if (e.key === 'ArrowRight') boutique.next();
        if (e.key === 'ArrowLeft') boutique.prev();
    });
    window.addEventListener('popstate', (e) => {
        const slug = e.state?.slug;
        if (slug) detail.open(slug, { push: false });
        else detail.close({ push: false });
    });

    /* ---- scroll choreography */
    ScrollTrigger.create({
        trigger: '#hero',
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        onUpdate: (st) => boutique.setScroll(st.progress),
    });
    gsap.to('.hero__copy', { yPercent: -40, opacity: 0, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: '60% top', scrub: true } });
    gsap.to('#nav', {
        '--nav-bg': 1, ease: 'none',
        scrollTrigger: { trigger: '#hero', start: '70% top', end: 'bottom top', scrub: true },
    });

    gsap.from('.ritual__copy > *', {
        y: 40, opacity: 0, stagger: 0.08, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: '#ritual', start: 'top 75%' },
    });
    gsap.from('.view-box', {
        opacity: 0, duration: 1.0, stagger: 0.15, ease: 'power2.out',
        scrollTrigger: { trigger: '#ritual', start: 'top 70%' },
    });
    gsap.from('.section-head > *', {
        y: 40, opacity: 0, stagger: 0.1, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: '#edit', start: 'top 80%' },
    });
    ScrollTrigger.batch('.card', {
        start: 'top 88%',
        onEnter: (els) => gsap.fromTo(els, { y: 60, opacity: 0 }, { y: 0, opacity: 1, stagger: 0.08, duration: 0.9, ease: 'power3.out', clearProps: 'transform' }),
    });
    gsap.set('.card', { opacity: 0 });

    const words = splitWords($('[data-split]'));
    gsap.fromTo(words, { yPercent: 110 }, {
        yPercent: 0, stagger: 0.025, ease: 'power3.out', duration: 1,
        scrollTrigger: { trigger: '#philosophy', start: 'top 70%' },
    });
    $$('[data-count]').forEach((el) => {
        const obj = { v: 0 };
        gsap.to(obj, {
            v: Number(el.dataset.count), duration: 1.6, ease: 'power2.out',
            scrollTrigger: { trigger: el, start: 'top 85%' },
            onUpdate: () => { el.textContent = Math.round(obj.v); },
        });
    });
    gsap.to('.marquee__track', { xPercent: -50, duration: 22, ease: 'none', repeat: -1 });

    /* ---- intro */
    const chars = splitChars($('#hero-title'));
    await nextFrame();
    stage.frame();
    const intro = gsap.timeline({ delay: 0.15 });
    intro.to('#loader', { opacity: 0, duration: 0.6, ease: 'power2.out', onComplete: () => $('#loader').remove() })
        .add(boutique.intro(), 0.1)
        .from('#nav', { y: -30, opacity: 0, duration: 0.8, ease: 'power3.out' }, 0.6)
        .from('.hero__eyebrow', { y: 20, opacity: 0, duration: 0.7, ease: 'power3.out' }, 0.9)
        .from(chars, { yPercent: 120, rotate: 6, opacity: 0, stagger: 0.025, duration: 0.9, ease: 'power4.out' }, 0.95)
        .from('.hero__sub, .hero__controls, .hero__hint', { y: 20, opacity: 0, stagger: 0.08, duration: 0.7, ease: 'power3.out' }, 1.4)
        .from('#labels', { opacity: 0, duration: 0.8 }, 1.6);
    if (quality.reducedMotion) intro.progress(1);

    if (data.initialProduct) {
        history.replaceState({ slug: data.initialProduct }, '');
        setTimeout(() => detail.open(data.initialProduct, { push: false }), 900);
    }
    ScrollTrigger.refresh();
}

boot().catch((err) => {
    console.error(err);
    const l = $('#loader');
    if (l) l.querySelector('.loader__pct').textContent = 'WebGL is unavailable on this device.';
});

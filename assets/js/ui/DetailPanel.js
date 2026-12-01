import gsap from 'gsap';
import { money, skuOf } from './Cart.js';

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const paragraphs = (text) => esc(text).split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

/** Product detail sections, in display order. */
const SECTIONS = [
    ['usage', 'How to use'],
    ['recommendations', 'Good to know'],
    ['goldenRules', 'Our promise'],
    ['results', 'Results'],
];

/**
 * Product detail overlay: HTML panel on the right, live 3D studio on the left.
 */
export class DetailPanel {
    constructor({ root, products, studio, stage, cart, urls, onOpenChange, onShade }) {
        this.root = root;
        this.products = products;
        this.studio = studio;
        this.stage = stage;
        this.cart = cart;
        this.urls = urls;
        this.onOpenChange = onOpenChange;
        this.onShade = onShade;
        this.slug = null;
        this.variant = null;
        this.qty = 1;

        $('#detail-close').addEventListener('click', () => this.close());
        $('.detail__backdrop', root).addEventListener('click', () => this.close());
        $('#detail-prev').addEventListener('click', () => this.step(-1));
        $('#detail-next').addEventListener('click', () => this.step(1));
        root.querySelectorAll('[data-qty]').forEach((b) => b.addEventListener('click', () => {
            this.qty = Math.max(1, Math.min(20, this.qty + Number(b.dataset.qty)));
            this.renderPrice();
        }));
        $('#detail-add').addEventListener('click', () => this.add(false));
        $('#detail-buy').addEventListener('click', () => this.add(true));
        $('#detail-shades').addEventListener('click', (e) => {
            const b = e.target.closest('[data-shade]');
            if (b && !b.disabled) this.selectShade(b.dataset.shade);
        });
        document.addEventListener('keydown', (e) => {
            if (this.root.hidden) return;
            if (e.key === 'Escape') this.close();
            if (e.target.closest?.('#detail-shades')) return;
            if (e.key === 'ArrowRight') this.step(1);
            if (e.key === 'ArrowLeft') this.step(-1);
        });
    }

    get isOpen() {
        return !this.root.hidden;
    }

    get product() {
        return this.products.find((x) => x.slug === this.slug);
    }

    open(slug, { push = true } = {}) {
        const first = !this.isOpen;
        this.fill(slug, 0);
        if (push) history.pushState({ slug }, '', this.urls.product.replace('product-slug', slug));
        if (!first) return;

        this.lastFocus = document.activeElement;
        this.root.hidden = false;
        this.stage.exclusive = this.studio.view;
        this.onOpenChange?.(true, slug);
        document.documentElement.classList.add('is-locked');
        gsap.timeline()
            .fromTo($('.detail__backdrop', this.root), { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power2.out' })
            .fromTo($('.detail__panel', this.root), { xPercent: 12, opacity: 0 }, { xPercent: 0, opacity: 1, duration: 0.8, ease: 'power3.out' }, 0.1)
            .fromTo(this.root.querySelectorAll('.detail__card > *'), { y: 24, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, stagger: 0.04, ease: 'power3.out' }, 0.25);
        setTimeout(() => $('#detail-close').focus({ preventScroll: true }), 50);
    }

    close({ push = true } = {}) {
        if (!this.isOpen) return;
        if (push) history.pushState({}, '', this.urls.home);
        gsap.timeline({
            onComplete: () => {
                this.root.hidden = true;
                this.stage.exclusive = null;
                document.documentElement.classList.remove('is-locked');
                this.lastFocus?.focus?.({ preventScroll: true });
            },
        })
            .to($('.detail__panel', this.root), { xPercent: 10, opacity: 0, duration: 0.4, ease: 'power2.in' })
            .to($('.detail__backdrop', this.root), { opacity: 0, duration: 0.4 }, 0.1);
        this.onOpenChange?.(false, this.slug);
    }

    step(dir) {
        const i = this.products.findIndex((p) => p.slug === this.slug);
        const next = this.products[(i + dir + this.products.length) % this.products.length];
        this.fill(next.slug, dir);
        history.replaceState({ slug: next.slug }, '', this.urls.product.replace('product-slug', next.slug));
        this.onOpenChange?.(true, next.slug);
    }

    fill(slug, direction) {
        const p = this.products.find((x) => x.slug === slug);
        if (!p) return;
        this.slug = slug;
        this.variant = p.variants.length ? (p.variants.find((v) => v.code === p.defaultVariant && v.inStock) || p.variants.find((v) => v.inStock) || p.variants[0]).code : null;
        this.qty = 1;
        this.studio.show(slug, direction);
        document.title = `${p.name} — Glossy`;

        $('#detail-cat').textContent = [p.brand, p.category, p.size].filter(Boolean).join(' · ');
        $('#detail-name').textContent = p.name;
        $('#detail-desc').innerHTML = paragraphs(p.description);

        const wrap = $('#detail-shades-wrap');
        wrap.hidden = !p.variants.length;
        $('#detail-shades').innerHTML = p.variants.map((v) => `
            <button type="button" class="shade" role="radio" data-shade="${esc(v.code)}" ${v.inStock ? '' : 'disabled'}
                aria-label="${esc(v.label)}${v.inStock ? '' : ' (sold out)'}" title="${esc(v.label)}${v.inStock ? '' : ' · Sold out'}"
                style="--c1:${esc(v.colors[0] || p.model.shade || '#ccc')};--c2:${esc(v.colors[1] || v.colors[0] || p.model.shade || '#ccc')}"></button>`).join('');

        $('#detail-notes').innerHTML = SECTIONS.filter(([k]) => p[k]).map(([k, title]) => `
            <article class="note"><h4>${title}</h4>${paragraphs(p[k])}</article>`).join('');

        this.renderSku();
        if (direction) {
            gsap.fromTo(this.root.querySelectorAll('.detail__card > *'), { x: 18 * direction, opacity: 0 }, { x: 0, opacity: 1, duration: 0.5, stagger: 0.03, ease: 'power3.out' });
        }
    }

    selectShade(code) {
        this.variant = code;
        this.renderSku();
        this.onShade?.(this.slug, code);
    }

    /** Everything that depends on the chosen SKU (shade). */
    renderSku() {
        const p = this.product;
        const sku = skuOf(p, this.variant);
        this.root.querySelectorAll('[data-shade]').forEach((b) => {
            const on = b.dataset.shade === this.variant;
            b.classList.toggle('is-on', on);
            b.setAttribute('aria-checked', on ? 'true' : 'false');
        });
        $('#detail-shade-name').textContent = sku.label || '';
        const discount = sku.retailPrice > sku.price ? Math.round((1 - sku.price / sku.retailPrice) * 100) : 0;
        $('#detail-pricebox').innerHTML = `<b>${money(sku.price)}</b>${discount ? `<s>${money(sku.retailPrice)}</s><em>−${discount}%</em>` : ''}`
            + (sku.inStock ? '' : '<span class="detail__oos">Sold out</span>');
        $('#detail-code').textContent = `Product code ${sku.code}`;
        $('#detail-add').disabled = !sku.inStock;
        $('#detail-buy').disabled = !sku.inStock;
        this.studio.setShade(p.slug, sku.colors || []);
        this.renderPrice();
    }

    renderPrice() {
        const sku = skuOf(this.product, this.variant);
        $('#detail-qty').textContent = this.qty;
        $('#detail-price').textContent = money(sku.price * this.qty);
    }

    add(buyNow) {
        if (!this.cart.add(this.slug, this.variant, this.qty)) return;
        gsap.fromTo($('#detail-add'), { scale: 0.96 }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
        if (buyNow) {
            this.close();
            setTimeout(() => document.dispatchEvent(new CustomEvent('glossy:checkout')), 500);
        }
    }
}

import gsap from 'gsap';
import { money } from './Cart.js';

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Slide-in bag with quantity controls and server-validated totals.
 */
export class BagDrawer {
    constructor({ root, cart, thumbs, onCheckout }) {
        this.root = root;
        this.cart = cart;
        this.thumbs = thumbs;
        root.querySelectorAll('[data-bag-close]').forEach((b) => b.addEventListener('click', () => this.close()));
        $('#bag-checkout').addEventListener('click', () => this.close(onCheckout));
        $('#bag-list').addEventListener('click', (e) => {
            const btn = e.target.closest('[data-step]');
            if (!btn) return;
            const { slug, variant, qty } = btn.dataset;
            this.cart.setQty(slug, variant || null, Number(qty) + Number(btn.dataset.step));
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.root.hidden) this.close();
        });
        cart.addEventListener('change', () => this.render());
        this.render();
    }

    open() {
        this.root.hidden = false;
        document.documentElement.classList.add('is-locked');
        gsap.fromTo(this.root.querySelector('.bag__panel'), { xPercent: 100 }, { xPercent: 0, duration: 0.6, ease: 'power4.out' });
        gsap.fromTo(this.root.querySelector('.bag__backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.4 });
        gsap.fromTo(this.root.querySelectorAll('.bag__item'), { x: 40, opacity: 0 }, { x: 0, opacity: 1, stagger: 0.05, delay: 0.15, duration: 0.5, ease: 'power3.out' });
        this.refreshQuote();
    }

    close(done) {
        if (this.root.hidden) return;
        gsap.to(this.root.querySelector('.bag__panel'), { xPercent: 100, duration: 0.45, ease: 'power3.in' });
        gsap.to(this.root.querySelector('.bag__backdrop'), {
            opacity: 0, duration: 0.45,
            onComplete: () => {
                this.root.hidden = true;
                if (document.getElementById('detail').hidden) document.documentElement.classList.remove('is-locked');
                if (typeof done === 'function') requestAnimationFrame(() => done());
            },
        });
    }

    render() {
        const s = this.cart.summary();
        $('#bag-empty').hidden = s.lines.length > 0;
        $('#bag-checkout').disabled = s.lines.length === 0;
        $('#bag-list').innerHTML = s.lines.map((l) => `
            <li class="bag__item">
                <img src="${this.thumbs[`${l.slug}|${l.variant || ''}`] || this.thumbs[l.slug] || ''}" alt="" width="72" height="72">
                <div class="bag__info">
                    <b>${esc(l.product.name)}</b>
                    <small>${l.sku.label ? `Shade ${esc(l.sku.label)} · ` : ''}${esc(l.sku.code)}</small>
                    <div class="qty qty--sm">
                        <button type="button" data-step="-1" data-slug="${esc(l.slug)}" data-variant="${esc(l.variant || '')}" data-qty="${l.qty}" aria-label="Decrease">−</button>
                        <output>${l.qty}</output>
                        <button type="button" data-step="1" data-slug="${esc(l.slug)}" data-variant="${esc(l.variant || '')}" data-qty="${l.qty}" aria-label="Increase">+</button>
                    </div>
                </div>
                <span class="bag__price">${money(l.total)}${l.sku.retailPrice > l.sku.price ? `<s>${money(l.sku.retailPrice * l.qty)}</s>` : ''}</span>
            </li>`).join('');
        this.renderTotals(s);
        if (!this.root.hidden) this.refreshQuote();
    }

    renderTotals(t) {
        $('#bag-totals').innerHTML = `
            ${t.savings ? `<dt>Regular price</dt><dd><s>${money(t.regularTotal)}</s></dd><dt>Glossy offers</dt><dd>−${money(t.savings)}</dd>` : ''}
            <dt>Delivery</dt><dd>Free</dd>
            <dt class="totals__grand">Total</dt><dd class="totals__grand">${money(t.total)}</dd>`;
    }

    /** Re-price through the Symfony API so the drawer always shows server truth. */
    refreshQuote() {
        if (!this.cart.lines.length) return;
        clearTimeout(this.quoteTimer);
        this.quoteTimer = setTimeout(async () => {
            try {
                this.renderTotals(await this.cart.quote());
            } catch {
                /* keep local preview */
            }
        }, 150);
    }
}

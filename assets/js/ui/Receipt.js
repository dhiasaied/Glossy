import gsap from 'gsap';
import { money } from './Cart.js';

const $ = (sel) => document.querySelector(sel);

/** Deterministic barcode bars from the order number. */
function barcode(code) {
    let bars = '';
    let seed = 0;
    for (const ch of code) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    for (let i = 0; i < 46; i++) {
        seed = (seed * 1103515245 + 12345) >>> 0;
        const w = 1 + (seed % 4);
        bars += `<i style="width:${w}px;margin-right:${1 + ((seed >> 8) % 3)}px"></i>`;
    }
    return bars;
}

/**
 * The printed beauty receipt — fed by POST /api/checkout.
 */
export class Receipt {
    constructor({ root, cart, thumbs, register }) {
        this.root = root;
        this.cart = cart;
        this.thumbs = thumbs;
        this.register = register;
        root.querySelectorAll('[data-receipt-close]').forEach((b) => b.addEventListener('click', () => this.close()));
        $('#receipt-pay').addEventListener('click', () => this.pay());
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && !this.root.hidden) this.close();
        });
    }

    async start(toast) {
        if (!this.cart.lines.length) {
            toast?.('Your basket is empty', 'Add something glowy first.');
            return;
        }
        let data;
        try {
            [data] = await Promise.all([this.cart.checkout(), this.register?.print()]);
        } catch (err) {
            toast?.('Checkout failed', err.message);
            this.register?.resetPrint();
            return;
        }
        this.fill(data);
        this.open();
    }

    fill(r) {
        this.data = r;
        const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
        $('#receipt-thumbs').innerHTML = r.lines.slice(0, 5).map((l) => `<img src="${this.thumbs[`${l.slug}|${l.shade ? l.code : ''}`] || this.thumbs[l.slug] || ''}" alt="">`).join('');
        $('#receipt-lines').innerHTML = r.lines.map((l) => `
            <li><span>${esc(l.name)}<small>${l.qty} × ${money(l.unitPrice)}${l.retailPrice > l.unitPrice ? ` <s>${money(l.retailPrice)}</s>` : ''} · ${esc(l.code)}</small></span><b>${money(l.total)}</b></li>`).join('');
        $('#receipt-totals').innerHTML = `
            ${r.savings ? `<dt>Regular price</dt><dd><s>${money(r.regularTotal)}</s></dd><dt>Glossy offers</dt><dd>−${money(r.savings)}</dd>` : ''}
            <dt class="totals__grand">Total</dt><dd class="totals__grand">${money(r.total)}</dd>`;
        $('#receipt-ship').textContent = r.shippingNote || '';
        $('#receipt-barcode').innerHTML = barcode(r.orderNumber);
        const date = new Date(r.issuedAt);
        $('#receipt-meta').textContent = `${r.orderNumber} · ${date.toLocaleDateString('en-GB')} ${date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
        $('#receipt-total').textContent = money(r.total);
        $('#receipt-pay').hidden = false;
        $('#receipt-done').hidden = true;
    }

    open() {
        this.root.hidden = false;
        document.documentElement.classList.add('is-locked');
        const paper = $('#receipt-paper');
        gsap.timeline()
            .fromTo(this.root.querySelector('.receipt__backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.4 })
            .fromTo(this.root.querySelector('.receipt__slot'), { y: -30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out' }, 0)
            // stepped "printer" feed, then a soft settle
            .fromTo(paper, { yPercent: -100 }, { yPercent: -8, duration: 1.5, ease: 'steps(18)' }, 0.35)
            .to(paper, { yPercent: 0, duration: 0.5, ease: 'back.out(2)' });
    }

    close() {
        gsap.to(this.root.querySelector('.receipt__printer'), {
            y: 40, opacity: 0, duration: 0.35, ease: 'power2.in',
            onComplete: () => {
                this.root.hidden = true;
                gsap.set(this.root.querySelector('.receipt__printer'), { y: 0, opacity: 1 });
                document.documentElement.classList.remove('is-locked');
            },
        });
        gsap.to(this.root.querySelector('.receipt__backdrop'), { opacity: 0, duration: 0.35 });
        this.register?.resetPrint();
    }

    pay() {
        // Demo store: no payment provider — the order is confirmed and the bag cleared.
        $('#receipt-pay').hidden = true;
        const done = $('#receipt-done');
        done.hidden = false;
        gsap.fromTo(done, { scale: 0.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(2)' });
        gsap.fromTo('#receipt-paper', { rotate: 0 }, { rotate: -1.5, duration: 0.15, yoyo: true, repeat: 3 });
        this.cart.clear();
    }
}

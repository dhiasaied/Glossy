/**
 * Bag state: persisted in localStorage, priced server-side through the API.
 * A line is one SKU: {slug, variant (shade code or null), qty}.
 * Emits "change" events with a local preview (same prices as the server).
 */
const KEY = 'glossy.bag.v2';

/** Euro price: €24.50 */
export const money = (cents) => `€${(cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

/** The purchasable SKU for a product + optional shade code. */
export function skuOf(product, variant) {
    if (!product.variants.length) {
        return { code: product.code, name: product.name, label: null, price: product.price, retailPrice: product.retailPrice, inStock: product.inStock, colors: [] };
    }
    return product.variants.find((v) => v.code === (variant || product.defaultVariant)) || null;
}

export class Cart extends EventTarget {
    constructor(products, api) {
        super();
        this.products = new Map(products.map((p) => [p.slug, p]));
        this.api = api;
        this.lines = this.load();
    }

    load() {
        try {
            const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
            if (!Array.isArray(raw)) return [];
            return raw.filter((l) => {
                const p = this.products.get(l.slug);
                const sku = p && skuOf(p, l.variant);
                return sku && sku.inStock && Number.isInteger(l.qty) && l.qty > 0;
            });
        } catch {
            return [];
        }
    }

    save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(this.lines));
        } catch {
            /* private mode — bag simply won't persist */
        }
        this.dispatchEvent(new CustomEvent('change', { detail: this.summary() }));
    }

    add(slug, variant = null, qty = 1) {
        const p = this.products.get(slug);
        const sku = p && skuOf(p, variant);
        if (!sku || !sku.inStock) return false;
        const code = p.variants.length ? sku.code : null;
        const line = this.lines.find((l) => l.slug === slug && (l.variant || null) === code);
        if (line) line.qty = Math.min(20, line.qty + qty);
        else this.lines.push({ slug, variant: code, qty });
        this.save();
        this.dispatchEvent(new CustomEvent('added', { detail: { slug, variant: code, qty } }));
        return true;
    }

    setQty(slug, variant, qty) {
        const line = this.lines.find((l) => l.slug === slug && (l.variant || null) === (variant || null));
        if (!line) return;
        if (qty <= 0) this.lines = this.lines.filter((l) => l !== line);
        else line.qty = Math.min(20, qty);
        this.save();
    }

    clear() {
        this.lines = [];
        this.save();
    }

    /** Local preview, mirrors App\Checkout\CheckoutCalculator. */
    summary() {
        let subtotal = 0;
        let regular = 0;
        let units = 0;
        const lines = this.lines.map((l) => {
            const product = this.products.get(l.slug);
            const sku = skuOf(product, l.variant);
            subtotal += sku.price * l.qty;
            regular += sku.retailPrice * l.qty;
            units += l.qty;
            return { ...l, product, sku, total: sku.price * l.qty };
        });
        return { lines, subtotal, regularTotal: regular, savings: regular - subtotal, total: subtotal, units };
    }

    /** What physically sits in the basket: one object per unit, with its shade. */
    basketItems() {
        return this.summary().lines.flatMap((l) => Array.from({ length: Math.min(l.qty, 6) }, () => ({ slug: l.slug, variant: l.variant })));
    }

    payload() {
        return { items: this.lines.map(({ slug, variant, qty }) => ({ slug, variant, qty })) };
    }

    async request(url) {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify(this.payload()),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Something went wrong.');
        return data;
    }

    quote() {
        return this.request(this.api.quote);
    }

    checkout() {
        return this.request(this.api.checkout);
    }
}

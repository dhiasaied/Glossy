<?php

declare(strict_types=1);

namespace App\Checkout;

use App\Catalog\ProductCatalog;

/**
 * Prices a bag server-side from the Glossy catalogue, so the client never
 * decides what things cost. Each line is one SKU (a product or one of its
 * shades) at its catalogue price.
 */
final class CheckoutCalculator
{
    public const MAX_LINES = 30;
    public const MAX_QUANTITY = 20;

    public function __construct(private readonly ProductCatalog $catalog)
    {
    }

    /**
     * @param array<mixed> $items raw items as posted: [{slug, variant, qty}]
     *
     * @return array<string, mixed>
     *
     * @throws InvalidCartException
     */
    public function quote(array $items): array
    {
        if ([] === $items) {
            throw new InvalidCartException('Your bag is empty.');
        }
        if (\count($items) > self::MAX_LINES) {
            throw new InvalidCartException('Too many lines in the bag.');
        }

        $lines = [];
        $subtotal = 0;
        $regular = 0;

        foreach ($items as $item) {
            if (!\is_array($item)) {
                throw new InvalidCartException('Malformed bag item.');
            }
            $product = $this->catalog->find((string) ($item['slug'] ?? ''));
            if (null === $product) {
                throw new InvalidCartException(\sprintf('Unknown product "%s".', (string) ($item['slug'] ?? '')));
            }
            $variant = isset($item['variant']) && '' !== $item['variant'] ? (string) $item['variant'] : null;
            $sku = $this->catalog->sku($product, $variant);
            if (null === $sku) {
                throw new InvalidCartException(\sprintf('Unknown shade for %s.', $product['name']));
            }
            if (!$sku['inStock']) {
                throw new InvalidCartException(\sprintf('%s is out of stock.', $sku['name']));
            }
            $qty = filter_var($item['qty'] ?? 1, \FILTER_VALIDATE_INT);
            if (false === $qty || $qty < 1 || $qty > self::MAX_QUANTITY) {
                throw new InvalidCartException('Invalid quantity.');
            }

            $total = $sku['price'] * $qty;
            $subtotal += $total;
            $regular += $sku['retailPrice'] * $qty;
            $lines[] = [
                'slug' => $product['slug'],
                'code' => $sku['code'],
                'name' => $sku['name'],
                'shade' => $sku['label'],
                'qty' => $qty,
                'unitPrice' => $sku['price'],
                'retailPrice' => $sku['retailPrice'],
                'total' => $total,
            ];
        }

        return [
            'currency' => 'EUR',
            'lines' => $lines,
            'regularTotal' => $regular,
            'savings' => $regular - $subtotal,
            'subtotal' => $subtotal,
            'total' => $subtotal,
            'shippingNote' => 'Complimentary delivery on every Glossy order.',
        ];
    }
}

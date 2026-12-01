<?php

declare(strict_types=1);

namespace App\Catalog;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * The Glossy catalogue, read from data/catalog.json.
 *
 * It is the single source for the HTML UI, the API, checkout pricing and the
 * 3D models (each product carries a "model" block describing its packaging),
 * so every view shows the same names, shades and prices.
 */
final class ProductCatalog
{
    /** @var array<string, mixed>|null */
    private ?array $data = null;

    public function __construct(
        #[Autowire('%kernel.project_dir%/data/catalog.json')]
        private readonly string $file,
    ) {
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function all(): array
    {
        return $this->data()['products'];
    }

    /**
     * @return array<string, mixed>|null
     */
    public function find(string $slug): ?array
    {
        foreach ($this->all() as $product) {
            if ($product['slug'] === $slug) {
                return $product;
            }
        }

        return null;
    }

    /**
     * Resolves the purchasable SKU: the chosen shade, or the product itself.
     *
     * @param array<string, mixed> $product
     *
     * @return array<string, mixed>|null {code, name, label, price, retailPrice, inStock}
     */
    public function sku(array $product, ?string $variantCode): ?array
    {
        if ([] === $product['variants']) {
            if (null !== $variantCode && '' !== $variantCode && $variantCode !== $product['code']) {
                return null;
            }

            return [
                'code' => $product['code'],
                'name' => $product['name'],
                'label' => null,
                'price' => $product['price'],
                'retailPrice' => $product['retailPrice'],
                'inStock' => $product['inStock'],
            ];
        }

        foreach ($product['variants'] as $v) {
            if ($v['code'] === ($variantCode ?? $product['defaultVariant'])) {
                return $v;
            }
        }

        return null;
    }

    /**
     * @return array<string, mixed>
     */
    private function data(): array
    {
        if (null === $this->data) {
            if (!is_file($this->file)) {
                throw new \RuntimeException(\sprintf('Catalogue file not found: %s', $this->file));
            }
            $this->data = json_decode((string) file_get_contents($this->file), true, 512, \JSON_THROW_ON_ERROR);
        }

        return $this->data;
    }
}

<?php

declare(strict_types=1);

namespace App\Tests\Controller;

use App\Catalog\ProductCatalog;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;

/**
 * Runs against data/catalog.json; expectations are derived from the catalogue
 * rather than hard-coded prices.
 */
final class ShopTest extends WebTestCase
{
    private function catalog(): ProductCatalog
    {
        return static::getContainer()->get(ProductCatalog::class);
    }

    public function testBoutiquePageRendersCatalogue(): void
    {
        $client = static::createClient();
        $crawler = $client->request('GET', '/');

        self::assertResponseIsSuccessful();
        self::assertSelectorTextContains('h1', 'A little more glow.');
        $products = $this->catalog()->all();
        self::assertCount(\count($products), $crawler->filter('#labels .label'));
        self::assertCount(\count($products), $crawler->filter('[data-view="card"]'));
        self::assertSelectorTextContains('.footer', 'Glossy');

        $data = json_decode($crawler->filter('#gl-data')->text(), true, 512, \JSON_THROW_ON_ERROR);
        self::assertSame(array_column($products, 'code'), array_column($data['products'], 'code'));
        self::assertNull($data['initialProduct']);
    }

    public function testCatalogueIsConsistent(): void
    {
        static::createClient();
        $kinds = ['capsule', 'dropper', 'elixir', 'jar', 'balm', 'toner', 'foundation', 'lipstick', 'mascara', 'blushduo', 'brush'];
        foreach ($this->catalog()->all() as $p) {
            self::assertSame('Glossy', $p['brand']);
            self::assertMatchesRegularExpression('/^\d{7}$/', $p['code']);
            self::assertGreaterThan(0, $p['price']);
            self::assertGreaterThanOrEqual($p['price'], $p['retailPrice']);
            self::assertNotSame('', $p['description']);
            self::assertContains($p['model']['kind'], $kinds);
            if ($p['variants']) {
                self::assertNotNull($this->catalog()->sku($p, null), $p['slug'].' default shade');
            }
            foreach ($p['variants'] as $v) {
                self::assertMatchesRegularExpression('/^\d{7}$/', $v['code']);
                self::assertNotEmpty($v['colors']);
            }
        }
    }

    public function testProductDeepLink(): void
    {
        $client = static::createClient();
        $first = $this->catalog()->all()[0];
        $crawler = $client->request('GET', '/product/'.$first['slug']);

        self::assertResponseIsSuccessful();
        self::assertSelectorTextContains('title', $first['name']);
        $data = json_decode($crawler->filter('#gl-data')->text(), true);
        self::assertSame($first['slug'], $data['initialProduct']);

        $client->request('GET', '/product/not-a-product');
        self::assertResponseStatusCodeSame(404);
    }

    public function testQuoteUsesShadePrices(): void
    {
        $client = static::createClient();
        $shaded = current(array_filter($this->catalog()->all(), static fn ($p) => \count($p['variants']) > 1));
        $onOffer = array_values(array_filter($shaded['variants'], static fn ($v) => $v['inStock'] && $v['retailPrice'] > $v['price']));
        $shade = $onOffer[0] ?? $shaded['variants'][0];

        $this->postJson($client, '/api/quote', ['items' => [['slug' => $shaded['slug'], 'variant' => $shade['code'], 'qty' => 2]]]);
        self::assertResponseIsSuccessful();
        $q = json_decode($client->getResponse()->getContent(), true);
        self::assertSame($shade['price'] * 2, $q['total']);
        self::assertSame(($shade['retailPrice'] - $shade['price']) * 2, $q['savings']);
        self::assertSame($shade['code'], $q['lines'][0]['code']);
        self::assertSame($shade['name'], $q['lines'][0]['name']);
    }

    public function testCheckoutReturnsReceipt(): void
    {
        $client = static::createClient();
        $simple = current(array_filter($this->catalog()->all(), static fn ($p) => [] === $p['variants'] && $p['inStock']));
        $this->postJson($client, '/api/checkout', ['items' => [['slug' => $simple['slug'], 'qty' => 3]]]);

        self::assertResponseStatusCodeSame(201);
        $r = json_decode($client->getResponse()->getContent(), true);
        self::assertMatchesRegularExpression('/^GL-[A-F0-9]{7}$/', $r['orderNumber']);
        self::assertSame($simple['price'] * 3, $r['total']);
        self::assertSame($simple['code'], $r['lines'][0]['code']);
    }

    public function testCheckoutRejectsBadCarts(): void
    {
        $client = static::createClient();
        $products = $this->catalog()->all();
        $shaded = current(array_filter($products, static fn ($p) => \count($p['variants']) > 1));
        $simple = current(array_filter($products, static fn ($p) => [] === $p['variants']));
        $soldOut = null;
        foreach ($products as $p) {
            foreach ($p['variants'] as $v) {
                if (!$v['inStock']) {
                    $soldOut = ['slug' => $p['slug'], 'variant' => $v['code'], 'qty' => 1];
                }
            }
        }
        self::assertNotNull($soldOut, 'catalogue should contain a sold-out shade');

        foreach ([
            ['items' => []],
            ['items' => [['slug' => 'nope', 'qty' => 1]]],
            ['items' => [['slug' => $simple['slug'], 'qty' => 0]]],
            ['items' => [['slug' => $shaded['slug'], 'variant' => '0000000', 'qty' => 1]]],
            ['items' => [['slug' => $simple['slug'], 'variant' => '0000000', 'qty' => 1]]],
            ['items' => [$soldOut]],
            ['nothing' => true],
        ] as $payload) {
            $this->postJson($client, '/api/checkout', $payload);
            self::assertResponseStatusCodeSame(422, json_encode($payload));
        }
    }

    private function postJson($client, string $url, array $body): void
    {
        $client->request('POST', $url, server: ['CONTENT_TYPE' => 'application/json'], content: json_encode($body));
    }
}

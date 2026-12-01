<?php

declare(strict_types=1);

namespace App\Controller\Api;

use App\Catalog\ProductCatalog;
use App\Checkout\CheckoutCalculator;
use App\Checkout\InvalidCartException;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Routing\Attribute\Route;

#[Route('/api', name: 'api_')]
final class ShopApiController extends AbstractController
{
    public function __construct(
        private readonly ProductCatalog $catalog,
        private readonly CheckoutCalculator $calculator,
    ) {
    }

    #[Route('/products', name: 'products', methods: ['GET'])]
    public function products(): JsonResponse
    {
        return $this->json(['products' => $this->catalog->all()]);
    }

    #[Route('/products/{slug}', name: 'product', methods: ['GET'])]
    public function product(string $slug): JsonResponse
    {
        $product = $this->catalog->find($slug);
        if (null === $product) {
            return $this->json(['error' => 'Product not found.'], Response::HTTP_NOT_FOUND);
        }

        return $this->json($product);
    }

    /** Live bag pricing (used by the register display). */
    #[Route('/quote', name: 'quote', methods: ['POST'])]
    public function quote(Request $request): JsonResponse
    {
        try {
            return $this->json($this->calculator->quote($this->items($request)));
        } catch (InvalidCartException $e) {
            return $this->json(['error' => $e->getMessage()], Response::HTTP_UNPROCESSABLE_ENTITY);
        }
    }

    /** Places the (demo) order and returns the printed beauty receipt. */
    #[Route('/checkout', name: 'checkout', methods: ['POST'])]
    public function checkout(Request $request): JsonResponse
    {
        try {
            $quote = $this->calculator->quote($this->items($request));
        } catch (InvalidCartException $e) {
            return $this->json(['error' => $e->getMessage()], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $receipt = $quote + [
            'orderNumber' => 'GL-'.strtoupper(substr(bin2hex(random_bytes(4)), 0, 7)),
            'issuedAt' => (new \DateTimeImmutable())->format(\DATE_ATOM),
            'message' => 'Thank you for glowing with us.',
        ];

        return $this->json($receipt, Response::HTTP_CREATED);
    }

    /**
     * @return array<mixed>
     */
    private function items(Request $request): array
    {
        try {
            $payload = $request->toArray();
        } catch (\Throwable) {
            throw new InvalidCartException('Invalid JSON body.');
        }

        $items = $payload['items'] ?? null;
        if (!\is_array($items)) {
            throw new InvalidCartException('Missing "items".');
        }

        return array_values($items);
    }
}

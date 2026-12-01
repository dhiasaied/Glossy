<?php

declare(strict_types=1);

namespace App\Controller;

use App\Catalog\ProductCatalog;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\Routing\Attribute\Route;

final class PageController extends AbstractController
{
    public function __construct(private readonly ProductCatalog $catalog)
    {
    }

    #[Route('/', name: 'home', methods: ['GET'])]
    public function home(): Response
    {
        return $this->renderBoutique(null);
    }

    /**
     * Deep link: the same boutique page, opened straight on a product.
     */
    #[Route('/product/{slug}', name: 'product', requirements: ['slug' => '[a-z0-9-]+'], methods: ['GET'])]
    public function product(string $slug): Response
    {
        $product = $this->catalog->find($slug) ?? throw new NotFoundHttpException('Product not found.');

        return $this->renderBoutique($product);
    }

    /**
     * @param array<string, mixed>|null $product
     */
    private function renderBoutique(?array $product): Response
    {
        return $this->render('boutique/index.html.twig', [
            'products' => $this->catalog->all(),
            'initialProduct' => $product,
        ]);
    }
}

# Glossy

> An immersive 3D beauty boutique where Glossy skincare and make-up can be browsed, turned in the hand, shade-matched and checked out — rendered live in WebGL.

![Symfony](https://img.shields.io/badge/Symfony-7.4-000000?logo=symfony)
![PHP](https://img.shields.io/badge/PHP-%E2%89%A5%208.2-777BB4?logo=php&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.187-000000?logo=threedotjs)
![GSAP](https://img.shields.io/badge/GSAP-3.15-88CE02?logo=greensock&logoColor=white)
![Tests](https://img.shields.io/badge/PHPUnit-11.5-3C9CD7)

---

## Table of Contents

1. [Overview](#overview)
2. [Project Objectives](#project-objectives)
3. [Features](#features)
4. [Technologies Used](#technologies-used)
5. [UI/UX Design](#uiux-design)
6. [Project Architecture](#project-architecture)
7. [Installation](#installation)
8. [Getting Started](#getting-started)
9. [Project Structure](#project-structure)
10. [Configuration](#configuration)
11. [Screenshots & Preview](#screenshots--preview)
12. [Video Presentation](#video-presentation)
13. [Performance & Optimization](#performance--optimization)
14. [Responsive Design](#responsive-design)
15. [Security](#security)
16. [Future Improvements](#future-improvements)
17. [Author](#author)
18. [License](#license)

---

## Overview

**Glossy** is a Symfony web application that turns an online beauty catalogue into a place you can walk into. The landing page is a warmly lit boutique: arched niches with glowing shelves, a cherry-blossom branch, a pampas vase and a long oak counter. The Glossy collection rests on polished silver trays along that counter.

Every product is a procedural 3D model built in Three.js. Visitors can drag the counter, pick products up, change shades and watch the colour update on the model, drop items into a 3D wire basket, and print a beauty receipt from a 3D cash register.

The whole collection is defined in one catalogue file, `data/catalog.json`: names, € prices, offers, stock, shades, descriptions and the packaging of each 3D model. The page, the JSON API, server-side checkout pricing and the 3D scenes all read from it, so the same information appears everywhere.

## Project Objectives

- **Make product discovery tactile.** Products can be rotated, lifted and compared in 3D, not only viewed as flat pictures.
- **Keep one source of truth.** UI, API, checkout and 3D models read from the same catalogue.
- **Deliver a premium, cinematic feel.** Use smooth scrolling, GSAP choreography and physically based materials while staying usable on phones.
- **Keep the stack lean.** Server-rendered Symfony with AssetMapper: no Node.js build step and no front-end framework.

## Features

### 3D boutique (hero)
- Boutique interior with three lit arched niches, LED-lit shelves of miniature stock, a blossom branch, a pampas vase, a round brass mirror and a wooden counter with an LED strip.
- An **endless product carousel** of trays along the counter. Browse by drag or swipe with inertia, by the ‹ › buttons, or by the ← → keys.
- Hovering a product lifts and spins it. Clicking it moves the camera in and opens the product detail view.
- Product name cards are HTML elements that follow each product's 3D position every frame.
- An intro sequence: the camera glides in, products drop onto their trays, and the headline animates in letter by letter.

### Product detail studio
- A 3D turntable with drag-to-rotate, inertia and slight tilt, plus previous/next navigation.
- A **shade picker**. Each shade has its own product code, price and stock state, and sold-out shades are disabled.
- The shade colour is applied **live** to the model: lipstick bullet, foundation liquid or blush pans.
- Current price, struck-through regular price and discount badge for products on offer.
- Content sections: *How to use*, *Good to know*, *Our promise*, *Results*.
- Shareable deep links (`/product/{slug}`) that work with the browser's back and forward buttons.

### Ritual: basket and register
- A 3D powder-coated **wire basket**. Each added unit drops in, in its chosen shade, with a bounce.
- A 3D **cash register** with a live LCD that counts up to the total and a pressable *CHECKOUT* key.
- At checkout the register prints a paper strip, then an API-priced **beauty receipt** feeds out of a printer slot. The receipt has shade-accurate thumbnails, product codes, regular prices, savings and a barcode.

### Shop features
- A product grid ("The edit") in which every card has its own live 3D view, with shade swatches and offer badges.
- A bag drawer with quantity controls. Its totals are re-checked against the server API.
- The bag is saved in `localStorage` and filtered against the current catalogue when the page loads.
- A statistics section calculated from the catalogue: product, shade and category counts.

### The collection
12 products and 27 shades:

| Category | Products |
| --- | --- |
| Serums | Bright C Glow Serum · Peptide Bounce Serum · Lumière Brightening Drops · Golden Hour Night Elixir |
| Moisturisers | Aqua Cloud Cream |
| Cleansers | Melt Away Cleansing Balm |
| Toners | Tea Leaf Clarifying Toner |
| Foundation | Second Skin Foundation (6 shades) |
| Lipstick | Velvet Cream Lipstick (16 shades) |
| Mascara | Flutter Lash Mascara |
| Blush | Cheek Duo (5 shades) |
| Brushes | Buff & Blend Foundation Brush |

## Technologies Used

| Layer | Technology | Version | Role |
| --- | --- | --- | --- |
| Language | PHP | ≥ 8.2 | Back-end runtime |
| Framework | Symfony (FrameworkBundle, Console, Dotenv, Runtime, Yaml) | 7.4 | Routing, controllers, DI, console |
| Templating | Twig + Twig Extra Bundle | 3.x | Server-rendered pages and partials |
| Assets | Symfony AssetMapper + importmap | 7.4 | Native ES modules, no bundler or Node build |
| 3D | Three.js (+ `RoomEnvironment`, `RoundedBoxGeometry` add-ons) | 0.187.0 | WebGL rendering, PBR materials, procedural models |
| Animation | GSAP + ScrollTrigger | 3.15.1 | Timelines, transitions, scroll choreography |
| Scrolling | Lenis | 1.3.29 | Smooth scrolling kept in sync with the render loop |
| Fonts | Google Fonts: Inter Tight, Instrument Serif | — | UI type and editorial accents |
| Testing | PHPUnit, Symfony BrowserKit, CssSelector | 11.5 / 7.4 | Functional and API tests |

## UI/UX Design

- **Visual identity.** A warm palette defined as CSS custom properties: cream `#efe6dc`, paper `#f8f3ed`, ink `#2d2226` and a signature plum `#6b3a5a` with blush accents. The serif *glossy* wordmark (Instrument Serif italic) appears in the navigation, the footer, on the receipt and printed on the packaging, against tight, modern Inter Tight headings.
- **Atmosphere.** ACES filmic tone mapping, image-based lighting from a PMREM-filtered `RoomEnvironment`, soft shadows, distance fog and emissive niche glows give the space a gallery-like calm.
- **Packaging.** Eleven procedural packaging types: capsule bottles, a frosted dropper, a rose-gold airless elixir, a turquoise cream jar, a low balm jar, a toner bottle, a square foundation bottle, an ivory bullet lipstick, a mascara tube, a two-pan blush palette and a flat-top brush. Each carries Glossy print artwork drawn on canvas.
- **Motion design.** Camera dolly into a selected product, a staggered intro, letter-by-letter headline reveals, inertial carousel snapping, bounce-in basket drops and a stepped "printer feed" for the receipt.
- **Interaction feedback.** Products lift on hover, labels highlight, the bag counter pops, toasts carry a thumbnail of the exact shade, and the register's keys tap when the total changes.
- **Accessibility.** Semantic landmarks, `aria` labels and roles (dialogs, radio-group shade picker, live toast region), keyboard support (← → browsing, Enter/Space on cards, Escape to close overlays), focus returned on close and `prefers-reduced-motion` support.

## Project Architecture

```text
                         data/catalog.json
                                 │ single source of truth
                                 ▼
                      ProductCatalog (service)
            ┌────────────────────┼─────────────────────┐
            ▼                    ▼                     ▼
     PageController       ShopApiController     CheckoutCalculator
  /  and /product/{slug}  /api/products …       server-side pricing
            │             /api/quote, /api/checkout    ▲
            ▼                    ▲                     │
Twig templates + JSON payload    │ fetch (JSON)        │
            │                    │                     │
            ▼                    │                     │
┌────────────────────────── Browser (ES modules via importmap) ──────────────┐
│ app.js — boot, Lenis + GSAP ticker, ScrollTrigger, event wiring            │
│ Stage — one WebGLRenderer, many scissored "views" bound to DOM elements    │
│   BoutiqueScene · BasketScene · RegisterScene · DetailStudio · CardStudio  │
│ ProductFactory — procedural packaging, live shade application              │
│ Cart · DetailPanel · BagDrawer · Receipt — UI state and overlays           │
└────────────────────────────────────────────────────────────────────────────┘
```

**Key design decisions**

- **One canvas, many views.** One fixed full-screen `<canvas>` and one WebGL context render every 3D scene on the page. Each frame, `Stage` reads the on-screen rectangle of each placeholder element and scissors the renderer to it. Views that are off-screen are skipped.
- **Server-side pricing.** The browser only sends `{slug, variant, qty}`. `CheckoutCalculator` looks up every SKU in the catalogue, checks that it exists, is in stock and has a valid quantity, and computes the totals itself.
- **Render loop on the GSAP ticker.** Lenis scrolling and WebGL rendering run in the same tick, so the 3D views stay aligned with the DOM while scrolling.

### HTTP endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/` | The boutique |
| `GET` | `/product/{slug}` | The boutique, opened on a product (404 for unknown slugs) |
| `GET` | `/api/products` | Full catalogue |
| `GET` | `/api/products/{slug}` | A single product |
| `POST` | `/api/quote` | Prices a bag: `{"items":[{"slug","variant","qty"}]}` |
| `POST` | `/api/checkout` | Prices a bag and returns a receipt with an order number (`201`) |

Invalid bags return `422` with an `error` message.

## Installation

### Prerequisites

| Requirement | Notes |
| --- | --- |
| PHP ≥ 8.2 | with `ctype` and `iconv` |
| Composer 2 | dependency management |
| A WebGL-capable browser | any current desktop or mobile browser |

Node.js is **not** required.

### Steps

```bash
# Install PHP dependencies (also installs importmap packages into assets/vendor)
composer install
```

## Getting Started

Start a local server with PHP's built-in web server and the included router script. The router serves real files from `public/` and sends everything else, including AssetMapper's `/assets/*` in development, to Symfony:

```bash
php -S 127.0.0.1:5194 -t public config/dev-router.php
```

Then open **http://127.0.0.1:5194**.

If you use the Symfony CLI:

```bash
symfony serve
```

Run the test suite:

```bash
php bin/phpunit
```

The tests check page rendering, deep links, catalogue consistency, shade-level pricing, receipts and rejection of invalid bags.

### Useful commands

| Command | Purpose |
| --- | --- |
| `php bin/console debug:router` | List application routes |
| `php bin/console lint:twig templates` | Validate Twig templates |
| `php bin/console importmap:outdated` | Check front-end package updates |
| `php bin/console asset-map:compile` | Compile assets for production |

## Project Structure

```text
glossy/
├── assets/
│   ├── app.js                    # Boot, smooth scroll, ScrollTrigger, intro, event wiring
│   ├── styles/app.css            # Design tokens, layout, components, breakpoints
│   ├── vendor/                   # importmap packages (three, gsap, lenis) — generated
│   └── js/
│       ├── core/
│       │   ├── Stage.js          # Single renderer + scissored multi-view system
│       │   ├── quality.js        # Device tiers (DPR, shadows, detail)
│       │   └── textures.js       # Canvas textures: wood, plaster, prints, LCD, receipt
│       ├── models/
│       │   ├── ProductFactory.js # Procedural packaging, trays, shadows, shades
│       │   └── materials.js      # Glass, frosted, plastic, metal, print materials
│       ├── scenes/
│       │   ├── BoutiqueScene.js  # Hero interior and counter carousel
│       │   ├── RitualScenes.js   # Wire basket and cash register
│       │   └── StudioScenes.js   # Detail studio, grid cards, shade thumbnails
│       └── ui/
│           ├── Cart.js           # Bag state, SKU resolution, API calls
│           ├── DetailPanel.js    # Product overlay and shade picker
│           ├── BagDrawer.js      # Slide-in bag
│           └── Receipt.js        # Printed beauty receipt
├── config/
│   ├── dev-router.php            # Router for `php -S`
│   ├── packages/                 # Framework, AssetMapper, Twig, cache, routing
│   └── routes.yaml
├── data/catalog.json             # The Glossy collection
├── public/index.php              # Front controller
├── src/
│   ├── Catalog/ProductCatalog.php
│   ├── Checkout/                 # CheckoutCalculator, InvalidCartException
│   └── Controller/               # PageController, Api/ShopApiController
├── templates/
│   ├── base.html.twig
│   └── boutique/                 # Page and section partials, price macros
├── tests/Controller/ShopTest.php
├── importmap.php                 # Front-end dependency map
└── composer.json
```

## Configuration

| Setting | Where | Description |
| --- | --- | --- |
| `APP_ENV` | `.env` / `.env.local` | `dev` by default; use `prod` in production |
| `APP_SECRET` | `.env.local` | Empty in `.env`. Set a long random value locally and in production |
| `DEFAULT_URI` | `.env` | Base URI used when generating URLs from the CLI |
| Collection | `data/catalog.json` | Products, shades, prices, offers, stock, copy and 3D packaging |
| Checkout limits | `src/Checkout/CheckoutCalculator.php` | Up to 30 lines per bag and 20 units per line |
| Front-end packages | `importmap.php` | Pinned versions of `three`, `gsap`, `lenis` |
| Rendering tiers | `assets/js/core/quality.js` | Pixel-ratio caps, shadow-map sizes, shelf density |

### Adding a product

Add an entry to `data/catalog.json` with a unique `slug` and 7-digit `code`, prices in cents (`price`, and `retailPrice` for offers), its copy fields and a `model` block. The model block sets `kind`, which is one of `capsule`, `dropper`, `elixir`, `jar`, `balm`, `toner`, `foundation`, `lipstick`, `mascara`, `blushduo` or `brush`, plus its colours and print lines. Shade products list `variants`, each with its own `code`, `label`, prices, `inStock` and `colors`, and name a `defaultVariant`.

## Screenshots & Preview

No screenshots are included in the repository yet. To add them, save images under a folder such as `docs/screenshots/` and reference them here, for example:

```markdown
![Boutique counter](docs/screenshots/hero.png)
```

Suggested views to capture: the boutique counter, the product grid, the detail studio with the shade picker, the basket and register, and the printed receipt, each at desktop and mobile sizes.

## Video Presentation

No video presentation is included in the repository yet. A walkthrough can be linked here once it is recorded.

## Performance & Optimization

- **Single WebGL context.** All 3D views share one renderer, one set of GPU resources and one PMREM environment map. Off-screen views are not rendered, and each view is scissored to its visible area.
- **Shared scenes.** The grid cards share one scene; visibility is switched per view just before it renders.
- **Device tiers.** `quality.js` caps the pixel ratio (1.25 / 1.6 / 2), sets shadow-map resolution (512 / 1024 / 2048), lathe segment counts and shelf density, and disables antialiasing on the lowest tier.
- **Cheap lighting where possible.** Real-time shadow maps are used only in the hero and ritual scenes. Product studios use soft blob shadows.
- **Instancing.** Shelf stock, blossoms, pampas plumes and basket wires are drawn with `InstancedMesh`.
- **Procedural assets.** Models and textures are generated in code, so there are no 3D model or image files to download. Print textures are sized to the true aspect of each label.
- **Lazy work.** Shade thumbnails are rendered on first use and cached. Detail-studio models are built on demand.
- **No build step.** AssetMapper serves versioned native ES modules. `asset-map:compile` produces static assets for production.
- **Motion preferences.** `prefers-reduced-motion` skips parallax and finishes intro animations immediately.

## Responsive Design

- Fluid typography and spacing with `clamp()`, and `svh` units for the full-height hero.
- Breakpoints at **1080 px** (3-column grid, stacked ritual card), **860 px** (2-column grid, compact navigation, detail viewer stacked above its panel) and **560 px** (single-column basket and register, condensed labels and cards).
- The hero camera re-frames itself for portrait screens: it pulls back so several products stay visible, and fog distance scales with it.
- Touch is supported: swipe the counter, drag to rotate in the studio, `touch-action` tuned per element, and Lenis `syncTouch` on mobile so 3D views stay aligned with the page.

## Security

- **Server-side pricing.** Prices, stock and SKU validity are enforced by `CheckoutCalculator`. Client totals are only a preview.
- **Input validation.** Unknown products or shades, out-of-stock SKUs, invalid quantities, oversized bags and malformed JSON are rejected with `422`.
- **Output escaping.** Twig auto-escaping is used throughout. Embedded JSON is encoded with `JSON_HEX_TAG | JSON_HEX_AMP`, and text inserted with `innerHTML` in the front end is escaped first.
- **Scope.** The application has no user accounts, takes no payments and stores no personal data. The bag lives only in the visitor's `localStorage`.
- **Before deploying:** set `APP_SECRET` and `APP_ENV=prod`, serve over HTTPS, and consider rate-limiting the `/api/*` endpoints. If orders ever become persistent, add CSRF protection.

## Future Improvements

- Persistent orders and a payment-provider integration.
- An admin screen for editing the collection instead of editing `data/catalog.json` by hand.
- More packaging types, such as eyeshadow palettes, liquid lipsticks and sponges.
- Optional KTX2/Draco assets or baked lighting for even faster first paint on low-end devices.
- Automated end-to-end and visual-regression tests for the 3D views.

## Author

**Dhia Saied**

## License

This project is **proprietary** (`"license": "proprietary"` in `composer.json`). All rights reserved.

# noamzamir.com

The bilingual (English and Hebrew) site of Noam Zamir — handcrafted woodwork from reclaimed wood. It is a static Astro site that runs as a [kitshn](https://kitshn.yarden-zamir.com) Active Site: contact messages and shop order requests are stored by the site itself, with no separate server.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design, routes and data, and [kitshn.md](kitshn.md) for hosting.

## Develop

Requires Node 22 or later (CI builds with Node 24).

```sh
npm ci
npm run dev      # http://localhost:4321
npm run build    # writes dist/
npm run check    # astro check: types and templates
```

`npm run dev` and `npm run preview` serve the pages without the kitshn runtime, so the contact form and the cart checkout fall back to WhatsApp and email links. To try the forms and the owner inbox, run the site under kitshn:

```sh
kitshn check                                  # validate kitshn.recipe.ts
kitshn try                                    # build and serve with the Active Site runtime
KITSHN_TRY_AS=owner kitshn try                # also open /admin/ as the owner
```

## Layout

| Path | Holds |
| --- | --- |
| `src/data/*.json` | All page copy, galleries, products and image metadata, in English and Hebrew |
| `src/lib/` | Typed data access (`data.ts`), types and UI strings with path helpers (`i18n.ts`) |
| `src/views/` | One view per page type; each takes `lang` |
| `src/pages/` | Thin English routes and their `/he/` twins; `/admin/` is the owner inbox |
| `src/components/` | Header, footer with contact form, cart drawer, lightbox, galleries, cards |
| `src/scripts/` | Browser code: kitshn client loader, contact form, cart, lightbox, inbox |
| `public/` | Optimized images, favicon and `_redirects` for legacy Hebrew URLs |

## Editing content

Change text, photos or prices in `src/data/*.json`. Every gallery photo needs `src`, `width`, `height` and `alt`; the width and height keep the justified galleries free of layout shift. A new gallery entry gets `/<slug>/` and `/he/<slug>/` pages automatically, and a new product gets `/product/<slug>/` and `/he/product/<slug>/`.

## Messages and orders

The footer form adds a row to the `inquiries` collection and the cart checkout adds a row to `orders` (see `kitshn.recipe.ts`). Visitors can only create rows, at most 5 every 5 minutes. The site owner reads them at `/admin/` after signing in, and marks each one `new`, `replied` or `archived`.

## License

MIT

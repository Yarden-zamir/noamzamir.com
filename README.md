# noamzamir.com

The bilingual (Hebrew and English) site of Noam Zamir — handcrafted woodwork from reclaimed wood. It is a static Astro 7 site that runs as a [kitshn](https://kitshn.yarden-zamir.com) Active Site: contact messages, shop order requests and the owner's content edits are stored by the site itself, with no separate server. The content editor, inbox and widgets come from the shared [kitshn-cms](https://github.com/Yarden-zamir/kitshn-cms) package.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the design, routes and data, and [kitshn.md](kitshn.md) for hosting.

## Develop

Requires Node 22.23.4 or later (CI builds with Node 24).

```sh
npm ci
npm run dev      # http://localhost:4321
npm run build    # writes dist/
npm run check    # astro sync, then TypeScript 7 over .ts and .astro files
```

`npm run dev` and `npm run preview` serve the pages without the kitshn runtime, so the contact form and the cart checkout fall back to WhatsApp and email links, and the footer shows no login. To try the forms, the editor and the inbox, run the site under kitshn:

```sh
kitshn check                                  # validate kitshn.recipe.ts
kitshn try                                    # build and serve with the Active Site runtime
KITSHN_TRY_AS=anonymous kitshn try            # as a visitor: footer "Owner Login", writes refused
KITSHN_TRY_AS=owner kitshn try                # as the owner: toolbar, inline editing, /admin/
```

## Layout

| Path | Holds |
| --- | --- |
| `src/data/*.json` | All page copy, galleries, products and image metadata, in English and Hebrew |
| `src/lib/` | Typed data access (`data.ts`), types, UI strings with path helpers (`i18n.ts`), and the content editor's schema (`cmsConfig.ts`) |
| `src/views/` | One view per page type; each takes `lang` |
| `src/pages/` | Thin Hebrew routes at the root (the default language) and their English twins under `/en/`; `/admin/` is the Content Studio and inbox |
| `src/components/` | Header, footer with contact form and owner login, cart drawer, hero, galleries, cards, prices |
| `src/scripts/` | Browser code: `cmsBoot.ts` (every page), `cmsRender.ts` (re-rendered lists), contact form, cart, `/admin/` |
| `public/` | Optimized images, favicon and `_redirects` for legacy Hebrew and `/he/` URLs |

## Editing content

The owner edits the live site: **Owner Login** at the end of the footer, then **Edit Page** to change text and photos in place, or **Content Studio** (also at `/admin/`) for every section, new galleries and new products. **Save & Publish** makes the change visible to every visitor at once. Edits are stored in kitshn KV over the defaults below; *Reset to site defaults* in the Studio returns a section to them.

The defaults live in `src/data/*.json`. Change text, photos or prices there and deploy. Every gallery photo needs `src`, `width`, `height` and `alt`; the width and height keep the justified galleries free of layout shift. A new gallery entry gets `/<slug>/` (Hebrew) and `/en/<slug>/` (English) pages automatically, and a new product gets `/product/<slug>/` and `/en/product/<slug>/`.

## Messages and orders

The footer form adds a row to the `inquiries` collection and the cart checkout adds a row to `orders` (see `kitshn.recipe.ts`). Visitors can only create rows, at most 5 every 5 minutes. The site owner reads them in the Inbox (owner toolbar or `/admin/`), replies by email or WhatsApp, and marks each one `new`, `replied` or `archived`.

## License

MIT

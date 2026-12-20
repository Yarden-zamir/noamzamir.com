// The content editor's schema. SiteDO (`cms` + `cms_drafts` + `cms_submissions`) is the single authoritative source of
// truth; no site copy is baked into Git or client JS. Every field here edits something a visitor sees.
import { createEmptyStore } from "kitshn-cms/fetch";
import type { CollectionSchema, FieldSchema, Label, SectionSchema } from "kitshn-cms/schema";
import { defaultNav, langs, localePath, t } from "./i18n";
import type { Lang, Product } from "./types";

const L = (en: string, he: string): Label => ({ en, he });

export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
const SLUG_PATTERN_SOURCE = "^[a-z0-9][a-z0-9-]*$";

const text = (key: string, label: Label, extra: Partial<Extract<FieldSchema, { type: "text" }>> = {}): FieldSchema => ({
  key,
  type: "text",
  label,
  ...extra,
});

/** Slug text field with lowercase kebab-case pattern metadata and bilingual guidance. */
const slugField = (help: Label, placeholder: string): FieldSchema => ({
  key: "slug",
  type: "text",
  label: L("Slug", "מזהה בכתובת"),
  dir: "ltr",
  required: true,
  maxLength: 80,
  placeholder,
  pattern: SLUG_PATTERN_SOURCE,
  help,
});

/** A title and paragraphs per language, stored as `en.title`, `en.paragraphs`, `he.title`, `he.paragraphs`. */
const titleAndParagraphs: FieldSchema = {
  type: "bilingual",
  label: L("Text", "טקסט"),
  fields: [
    text("title", L("Title", "כותרת"), { required: true, maxLength: 140 }),
    { key: "paragraphs", type: "paragraphs", label: L("Paragraphs", "פסקאות") },
  ],
};

const photo = (key: string, label: Label, help?: Label): FieldSchema => ({ key, type: "image", label, ...(help ? { help } : {}) });
const photos = (key: string, label: Label, help?: Label): FieldSchema => ({
  key,
  type: "gallery",
  label,
  captions: false,
  localizedAlt: true,
  ...(help ? { help } : {}),
});

const ltr = { dir: "ltr" } as const;
const rtl = { dir: "rtl" } as const;

const slugHelp = L(
  "Used in the page address — lowercase English letters, numbers, and hyphens only (e.g. wooden-stairs).",
  "משמש לכתובת הדף — אותיות באנגלית קטנות, ספרות ומקפים בלבד (למשל wooden-stairs).",
);

const productSlugHelp = L(
  "Used in the product page address — lowercase English letters, numbers, and hyphens only (e.g. oak-wooden-sink).",
  "משמש לכתובת דף המוצר — אותיות באנגלית קטנות, ספרות ומקפים בלבד (למשל oak-wooden-sink).",
);

const enStrings = t("en");
const heStrings = t("he");

export const sections: SectionSchema[] = [
  {
    id: "site",
    label: L("Site Info", "פרטי האתר"),
    description: L(
      "The logo, brand text, navigation menu, contact details, social links, and the videos above the footer.",
      "הלוגו, פרטי המותג, תפריט הניווט, פרטי הקשר, קישורים לרשתות חברתיות והסרטונים שמעל התחתית.",
    ),
    page: "/#contact",
    fields: [
      {
        key: "brand",
        type: "object",
        label: L("Brand", "מותג"),
        fields: [
          text("nameEn", L("Name (English)", "שם (אנגלית)"), { ...ltr, required: true }),
          text("nameHe", L("Name (Hebrew)", "שם (עברית)"), { ...rtl, required: true }),
          text("taglineEn", L("Tagline (English)", "סלוגן (אנגלית)"), ltr),
          text("taglineHe", L("Tagline (Hebrew)", "סלוגן (עברית)"), rtl),
          {
            key: "footerNote",
            type: "bilingual",
            label: L("Footer note", "שורת תחתית"),
            default: { en: enStrings.footerNote, he: heStrings.footerNote },
          },
          photo("logo", L("Logo", "לוגו")),
        ],
      },
      {
        key: "contact",
        type: "object",
        label: L("Contact details", "פרטי קשר"),
        fields: [
          {
            key: "contactTitle",
            type: "bilingual",
            label: L("Contact heading", "כותרת צור קשר"),
            default: { en: enStrings.contactMe, he: heStrings.contactMe },
          },
          { key: "phoneDisplay", type: "phone", label: L("Phone (as shown)", "טלפון (כפי שמוצג)") },
          {
            key: "phoneHref",
            type: "url",
            label: L("Phone link", "קישור טלפון"),
            help: L(
              "Optional — derived automatically from Phone (such as tel:+972502661401).",
              "אופציונלי — נגזר אוטומטית מהטלפון (למשל tel:+972502661401).",
            ),
          },
          {
            key: "whatsappNumber",
            type: "phone",
            label: L("WhatsApp number", "מספר וואטסאפ"),
            help: L(
              "Digits with the country code, such as 972502661401. Used for header, footer, cart, and product WhatsApp buttons.",
              "ספרות עם קידומת המדינה, למשל 972502661401. מעדכן את כל כפתורי הוואטסאפ באתר, בעגלה ובדפי המוצר.",
            ),
          },
          { key: "email", type: "email", label: L("Email (as shown)", "אימייל (כפי שמוצג)") },
          {
            key: "emailHref",
            type: "url",
            label: L("Email link", "קישור אימייל"),
            help: L(
              "Optional — derived automatically from Email (such as mailto:name@example.com).",
              "אופציונלי — נגזר אוטומטית מהאימייל (למשל mailto:name@example.com).",
            ),
          },
          text("locationEn", L("Location (English)", "מיקום (אנגלית)"), ltr),
          text("locationHe", L("Location (Hebrew)", "מיקום (עברית)"), rtl),
          { key: "mapsHref", type: "url", label: L("Map link", "קישור למפה") },
          {
            key: "socialLinks",
            type: "list",
            label: L("Social links", "רשתות חברתיות"),
            itemNoun: L("link", "קישור"),
            itemLabel: "label",
            defaultItem: { label: "", href: "" },
            fields: [
              text("label", L("Label", "שם"), { required: true }),
              { key: "href", type: "url", label: L("Link", "קישור"), required: true },
            ],
          },
        ],
      },
      {
        key: "nav",
        type: "object",
        label: L("Navigation menu", "תפריט ניווט"),
        collapsed: true,
        fields: [
          {
            key: "he",
            type: "list",
            label: L("Hebrew menu", "תפריט בעברית"),
            itemNoun: L("link", "קישור"),
            itemLabel: "label",
            defaultItem: { label: "", href: "/" },
            default: defaultNav.he,
            fields: [
              text("label", L("Label", "תווית"), { ...rtl, required: true }),
              { key: "href", type: "url", label: L("Link", "קישור"), required: true },
            ],
          },
          {
            key: "en",
            type: "list",
            label: L("English menu", "תפריט באנגלית"),
            itemNoun: L("link", "קישור"),
            itemLabel: "label",
            defaultItem: { label: "", href: "/en/" },
            default: defaultNav.en,
            fields: [
              text("label", L("Label", "תווית"), { ...ltr, required: true }),
              { key: "href", type: "url", label: L("Link", "קישור"), required: true },
            ],
          },
        ],
      },
      {
        key: "videos",
        type: "list",
        label: L("Videos above the footer", "סרטונים מעל התחתית"),
        itemNoun: L("video", "סרטון"),
        itemLabel: (item: { titleEn?: string; titleHe?: string }, i: number, locale: string) =>
          (locale === "he" ? item.titleHe : item.titleEn) || item.titleEn || `#${i + 1}`,
        itemImage: "thumbnail",
        uniqueKey: "id",
        defaultItem: { id: "", titleEn: "", titleHe: "", thumbnail: "" },
        fields: [
          {
            key: "id",
            type: "youtube",
            label: L("YouTube video", "סרטון יוטיוב"),
            required: true,
            help: L("The video ID or its YouTube link.", "מזהה הסרטון או הקישור שלו ביוטיוב."),
          },
          text("titleEn", L("Title (English)", "כותרת (אנגלית)"), ltr),
          text("titleHe", L("Title (Hebrew)", "כותרת (עברית)"), rtl),
          {
            key: "thumbnail",
            type: "image",
            valueFormat: "src",
            label: L("Thumbnail", "תמונה מקדימה"),
            help: L("Leave empty to use YouTube's own thumbnail.", "השאירו ריק כדי להשתמש בתמונה של יוטיוב."),
          },
        ],
      },
    ],
  },
  {
    id: "pages",
    label: L("Pages", "דפים"),
    description: L(
      "Home, About, the three portfolio intros, My Home, Shop texts & policies, and the FAQ.",
      "דף הבית, אודות, שלושת דפי הפרויקטים, הבית שלי, טקסטים ומדיניות החנות ושאלות נפוצות.",
    ),
    page: "/",
    fields: [
      {
        key: "home",
        type: "object",
        label: L("Home page", "דף הבית"),
        fields: [
          photos("slides", L("Hero slideshow", "מצגת ראשית")),
          {
            type: "bilingual",
            label: L("Welcome and feature cards", "פתיחה וכרטיסים"),
            layout: "tabs",
            fields: [
              text("welcomeTitle", L("Welcome title", "כותרת פתיחה"), { required: true, maxLength: 90 }),
              { key: "welcomeParagraphs", type: "paragraphs", label: L("Welcome text", "טקסט פתיחה") },
              text("readMoreText", L("Button text", "טקסט הכפתור")),
              { key: "readMoreHref", type: "url", label: L("Button link", "קישור הכפתור") },
              {
                key: "cards",
                type: "list",
                label: L("Feature cards", "כרטיסים"),
                itemNoun: L("card", "כרטיס"),
                itemLabel: "title",
                itemImage: "image",
                defaultItem: { title: "", paragraphs: [], buttonText: "", href: "/", image: { src: "", alt: "" } },
                fields: [
                  text("title", L("Title", "כותרת"), { required: true }),
                  { key: "paragraphs", type: "paragraphs", label: L("Text", "טקסט") },
                  text("buttonText", L("Button text", "טקסט הכפתור")),
                  { key: "href", type: "url", label: L("Button link", "קישור הכפתור") },
                  photo("image", L("Photo", "תמונה")),
                ],
              },
            ],
          },
        ],
      },
      {
        key: "about",
        type: "object",
        label: L("About", "אודות"),
        collapsed: true,
        fields: [
          titleAndParagraphs,
          photos("portraits", L("Portraits beside the text", "תמונות לצד הטקסט")),
          photos("gallery", L("Workshop gallery", "גלריית הסדנה")),
        ],
      },
      { key: "projects", type: "object", label: L("Projects intro", "פתיח פרויקטים"), collapsed: true, fields: [titleAndParagraphs] },
      { key: "customMade", type: "object", label: L("Custom Made intro", "פתיח התאמה אישית"), collapsed: true, fields: [titleAndParagraphs] },
      {
        key: "specialProjects",
        type: "object",
        label: L("Special Projects intro", "פתיח פרויקטים מיוחדים"),
        collapsed: true,
        fields: [titleAndParagraphs],
      },
      {
        key: "myHome",
        type: "object",
        label: L("My Home", "הבית שלי"),
        collapsed: true,
        fields: [titleAndParagraphs, photos("photos", L("Photos", "תמונות"))],
      },
      {
        key: "faq",
        type: "object",
        label: L("FAQ", "שאלות נפוצות"),
        collapsed: true,
        fields: [
          {
            type: "bilingual",
            label: L("Questions and answers", "שאלות ותשובות"),
            layout: "tabs",
            fields: [
              text("title", L("Title", "כותרת"), { required: true }),
              { key: "intro", type: "textarea", label: L("Intro", "פתיח"), rows: 2 },
              {
                key: "items",
                type: "list",
                label: L("Questions", "שאלות"),
                itemNoun: L("question", "שאלה"),
                itemLabel: "q",
                defaultItem: { q: "", a: "" },
                fields: [
                  text("q", L("Question", "שאלה"), { required: true }),
                  { key: "a", type: "textarea", label: L("Answer", "תשובה"), rows: 4 },
                ],
              },
            ],
          },
        ],
      },
      {
        key: "shop",
        type: "object",
        label: L("Shop", "חנות"),
        collapsed: true,
        default: {
          en: {
            title: enStrings.shop,
            paragraphs: [],
            policiesTitle: enStrings.shopPolicies,
            policies: [...enStrings.policies],
            checkoutLead: enStrings.checkoutLead,
            metaDescription: enStrings.shopMetaDescription,
          },
          he: {
            title: heStrings.shop,
            paragraphs: [],
            policiesTitle: heStrings.shopPolicies,
            policies: [...heStrings.policies],
            checkoutLead: heStrings.checkoutLead,
            metaDescription: heStrings.shopMetaDescription,
          },
        },
        fields: [
          {
            type: "bilingual",
            label: L("Shop texts & policies", "טקסטים ומדיניות החנות"),
            layout: "tabs",
            fields: [
              text("title", L("Title", "כותרת"), { required: true, maxLength: 140 }),
              { key: "paragraphs", type: "paragraphs", label: L("Intro paragraphs", "פסקאות פתיחה") },
              text("policiesTitle", L("Policies heading", "כותרת מדיניות החנות"), { maxLength: 140 }),
              { key: "policies", type: "paragraphs", label: L("Shop policies", "מדיניות החנות") },
              { key: "checkoutLead", type: "textarea", label: L("Cart checkout note", "הסבר בטופס הזמנה"), rows: 2 },
              { key: "metaDescription", type: "textarea", label: L("Search description", "תיאור למנועי חיפוש"), rows: 2, maxLength: 200 },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "galleries",
    label: L("Galleries", "גלריות"),
    description: L(
      "Every project and custom-made gallery. A new gallery shows on its category page right away.",
      "כל גלריות הפרויקטים וההתאמה האישית. גלריה חדשה מופיעה מיד בדף הקטגוריה שלה.",
    ),
    page: "/projects/",
    fields: [
      {
        key: "items",
        type: "list",
        label: L("Galleries", "גלריות"),
        itemNoun: L("gallery", "גלריה"),
        itemLabel: "{locale}.title",
        itemImage: "featuredImage",
        uniqueKey: "slug",
        filterBy: "category",
        defaultItem: () => ({
          slug: `gallery-${Date.now().toString(36)}`,
          category: "custom-made",
          featuredImage: { src: "", alt: "" },
          en: { title: "", paragraphs: [] },
          he: { title: "", paragraphs: [] },
          photos: [],
        }),
        fields: [
          slugField(slugHelp, "wooden-stairs"),
          {
            key: "category",
            type: "select",
            label: L("Category", "קטגוריה"),
            required: true,
            options: [
              { value: "projects", label: L("Projects", "פרויקטים") },
              { value: "custom-made", label: L("Custom Made", "התאמה אישית") },
              { value: "special-projects", label: L("Special Projects", "פרויקטים מיוחדים") },
            ],
          },
          photo("featuredImage", L("Card photo", "תמונת הכרטיס")),
          titleAndParagraphs,
          photos("photos", L("Photos", "תמונות")),
        ],
      },
    ],
  },
  {
    id: "products",
    label: L("Shop products", "מוצרי החנות"),
    description: L(
      "Names, prices, stock, measurements and photos of the shop products.",
      "שמות, מחירים, מלאי, מידות ותמונות של מוצרי החנות.",
    ),
    page: "/shop/",
    fields: [
      {
        key: "items",
        type: "list",
        label: L("Products", "מוצרים"),
        itemNoun: L("product", "מוצר"),
        itemLabel: "{locale}.name",
        itemImage: "images[0]",
        uniqueKey: "slug",
        defaultItem: () => {
          const sample = (globalThis as { __kitshnCms?: { store?: { products?: { items?: Product[] } } } }).__kitshnCms?.store?.products?.items?.[0];
          return {
            slug: `product-${Date.now().toString(36)}`,
            priceIls: null,
            regularPriceIls: null,
            onSale: false,
            inStock: true,
            specs: { woodEn: "", woodHe: "", height: "", width: "", length: "" },
            tags: [],
            images: [],
            en: {
              name: "",
              shipping: sample?.en?.shipping || enStrings.defaultShipping,
              leadTime: sample?.en?.leadTime || enStrings.defaultLeadTime,
              description: [],
            },
            he: {
              name: "",
              shipping: sample?.he?.shipping || heStrings.defaultShipping,
              leadTime: sample?.he?.leadTime || heStrings.defaultLeadTime,
              description: [],
            },
          };
        },
        fields: [
          slugField(productSlugHelp, "oak-wooden-sink"),
          {
            type: "bilingual",
            label: L("Name and texts", "שם וטקסטים"),
            fields: [
              text("name", L("Name", "שם"), { required: true }),
              { key: "description", type: "paragraphs", label: L("Description", "תיאור") },
              text("shipping", L("Shipping", "משלוח")),
              text("leadTime", L("Lead time", "זמן אספקה")),
            ],
          },
          { key: "priceIls", type: "number", label: L("Price", "מחיר"), min: 1, step: 1, unit: "₪", required: true },
          {
            key: "regularPriceIls",
            type: "number",
            label: L("Regular price", "מחיר רגיל"),
            min: 0,
            step: 1,
            unit: "₪",
            help: L("Shown crossed out when the product is on sale.", "מוצג מחוק כשהמוצר במבצע."),
          },
          { key: "onSale", type: "boolean", label: L("On sale", "במבצע") },
          { key: "inStock", type: "boolean", label: L("In stock", "במלאי") },
          {
            key: "specs",
            type: "object",
            label: L("Specifications", "מפרט"),
            fields: [
              text("woodEn", L("Wood (English)", "סוג עץ (אנגלית)"), ltr),
              text("woodHe", L("Wood (Hebrew)", "סוג עץ (עברית)"), rtl),
              text("height", L("Height", "גובה"), ltr),
              text("width", L("Width", "רוחב"), ltr),
              text("length", L("Length", "אורך"), ltr),
            ],
          },
          {
            key: "tags",
            type: "list",
            label: L("Tags", "תגיות"),
            itemNoun: L("tag", "תגית"),
            help: L("Used to suggest related products on the product page.", "משמש להצעת מוצרים דומים בדף המוצר."),
            of: { type: "text" },
          },
          photos("images", L("Photos", "תמונות")),
        ],
      },
    ],
  },
];

const statuses = ["new", "replied", "archived"];

export const collections: CollectionSchema[] = [
  {
    name: "inquiries",
    label: L("Messages", "פניות"),
    statuses,
    nameField: "name",
    emailField: "email",
    phoneField: "phone",
    messageField: "message",
    replySubject: L("Re: your message to Noam Zamir", "בהמשך לפנייתך לנועם זמיר"),
    fields: [
      { key: "name", label: L("Name", "שם") },
      { key: "email", label: L("Email", "אימייל"), format: "email" },
      { key: "phone", label: L("Phone", "טלפון"), format: "phone" },
      { key: "message", label: L("Message", "הודעה"), format: "multiline" },
      { key: "lang", label: L("Language", "שפה") },
      { key: "page", label: L("Sent from", "נשלח מהדף") },
    ],
  },
  {
    name: "orders",
    label: L("Orders", "הזמנות"),
    statuses,
    nameField: "name",
    emailField: "email",
    phoneField: "phone",
    messageField: "shippingNotes",
    itemsField: "itemsJson",
    replySubject: L("Your order from Noam Zamir", "ההזמנה שלך מנועם זמיר"),
    fields: [
      { key: "name", label: L("Name", "שם") },
      { key: "email", label: L("Email", "אימייל"), format: "email" },
      { key: "phone", label: L("Phone", "טלפון"), format: "phone" },
      { key: "itemsJson", label: L("Items", "פריטים"), format: "items" },
      { key: "totalIls", label: L("Total (₪)", "סה״כ (₪)") },
      { key: "shippingNotes", label: L("Delivery address & notes", "כתובת למשלוח והערות"), format: "multiline" },
      { key: "lang", label: L("Language", "שפה") },
    ],
  },
];

/** Empty structural defaults derived solely from `sections`; no site copy is stored in Git or client JS. */
export const defaults = createEmptyStore(sections, { locales: [...langs] });

export type CmsStore = typeof defaults;

export const PRODUCTION_ADMIN_URL = "https://noamzamir.com/admin/";

export const TRUSTED_PREVIEW_ORIGINS: readonly string[] =
  import.meta.env && import.meta.env.DEV
    ? [
        "https://noamzamir.com",
        "https://noamzamir.yarden-zamir.com",
        "http://127.0.0.1:4321",
        "http://localhost:4321",
      ]
    : ["https://noamzamir.com", "https://noamzamir.yarden-zamir.com"];

const PREVIEW_PAGES: ReadonlyArray<{ readonly path: string; readonly label: Label }> = [
  { path: "/", label: L("Home", "בית") },
  { path: "/shop/", label: L("Shop", "חנות") },
  { path: "/projects/", label: L("Projects", "פרויקטים") },
  { path: "/custom-made/", label: L("Custom Made", "התאמה אישית") },
  { path: "/special-projects/", label: L("Special Projects", "פרויקטים מיוחדים") },
  { path: "/about/", label: L("About", "אודות") },
  { path: "/my-home/", label: L("My Home", "הבית על הואדי") },
  { path: "/faq/", label: L("FAQ", "שאלות ותשובות") },
];

export function localizedSections(lang: Lang): SectionSchema[] {
  return sections.map((s) => (s.page ? { ...s, page: localePath(s.page, lang) } : s));
}

export function localizedPreviewPages(lang: Lang): ReadonlyArray<{ readonly path: string; readonly label: Label }> {
  return PREVIEW_PAGES.map((p) => ({ path: localePath(p.path, lang), label: p.label }));
}

export function isPreviewMode(): boolean {
  if (import.meta.env?.PUBLIC_CMS_PREVIEW === "1") return true;
  if (typeof location !== "undefined" && (/^pr-\d+-/.test(location.hostname) || /-pr-\d+\./.test(location.hostname))) {
    return true;
  }
  return false;
}

/** The editor configuration shared by every page and /admin/. */
export function cmsBaseConfig(lang: Lang, siteName?: string) {
  return {
    ...(siteName ? { siteName } : {}),
    locale: lang,
    locales: [...langs],
    defaults,
    sections: localizedSections(lang),
    previewPages: localizedPreviewPages(lang),
    collections,
    authoritative: true as const,
    storage: { kind: "collection", collection: "cms" } as const,
    drafts: {
      collection: "cms_drafts",
      submissionsCollection: "cms_submissions",
      param: "draft",
      schemaVersion: 1,
    } as const,
    trustedPreviewOrigins: TRUSTED_PREVIEW_ORIGINS,
    productionAdminUrl: PRODUCTION_ADMIN_URL,
    previewMode: isPreviewMode(),
    live: false,
    adminPath: "/admin/",
    siteUrl: localePath("/", lang),
    phoneCountryCode: "972",
    images: { maxDim: 1600, quality: 0.84 },
  };
}

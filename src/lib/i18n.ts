import { localize, sanitizeUrl } from "kitshn-cms/hydrate";
import type { Lang, NavItem, Photo, Product, Section } from "./types";

/** Hebrew is the default language: it lives at `/`, English at `/en/`. */
export const defaultLang: Lang = "he";

export const langs: readonly Lang[] = ["he", "en"];

/** Static site navigation (fallback when the `site` CMS section omits `nav`). */
export const defaultNav: Record<Lang, NavItem[]> = {
  en: [
    { label: "Home", href: "/en/" },
    { label: "About", href: "/en/about/" },
    { label: "Projects", href: "/en/projects/" },
    { label: "Custom Made", href: "/en/custom-made/" },
    { label: "Special Projects", href: "/en/special-projects/" },
    { label: "Shop", href: "/en/shop/" },
    { label: "My Home", href: "/en/my-home/" },
    { label: "FAQ", href: "/en/faq/" },
    { label: "Contact", href: "#contact" },
  ],
  he: [
    { label: "בית", href: "/" },
    { label: "אודות", href: "/about/" },
    { label: "פרויקטים", href: "/projects/" },
    { label: "התאמה אישית", href: "/custom-made/" },
    { label: "פרויקטים מיוחדים", href: "/special-projects/" },
    { label: "חנות", href: "/shop/" },
    { label: "הבית על הואדי", href: "/my-home/" },
    { label: "שאלות ותשובות", href: "/faq/" },
    { label: "צור קשר", href: "#contact" },
  ],
};

export const dir = (lang: Lang): "ltr" | "rtl" => (lang === "he" ? "rtl" : "ltr");

/** `/about/` in Hebrew is `/en/about/` in English. `path` is the Hebrew (default) path and starts with `/`. */
export function localePath(path: string, lang: Lang): string {
  if (lang === defaultLang || path.startsWith("#")) return path;
  return path === "/" ? "/en/" : `/en${path}`;
}

/** The language of a page path: `/en/...` is English, every other path Hebrew. */
export function pathLang(pathname: string): Lang {
  return pathname === "/en" || pathname.startsWith("/en/") ? "en" : defaultLang;
}

/** Collapses leading slashes and backslashes to one `/`, so a path can never become protocol-relative (`//host`). */
function rootRelative(path: string): string {
  return path.replace(/^[/\\]+/, "/");
}

/** The Hebrew (default) path of any page path: `/en/about/` → `/about/`; `/en//evil.example/` → `/evil.example/`. */
export function basePath(pathname: string): string {
  const slashed = pathname.endsWith("/") ? pathname : `${pathname}/`;
  const path = rootRelative(slashed);
  if (path === "/en/") return "/";
  return rootRelative(path.startsWith("/en/") ? path.slice(3) : path);
}

/** The same page in the other language. */
export function counterpartPath(pathname: string, to: Lang): string {
  return localePath(basePath(pathname), to);
}

/** Normalizes a same-site nav href to a trailing-slash pathname, or null for hashes/external links. */
export function normalizeNavPath(href: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith("#")) return null;
  let path = trimmed;
  if (/^https?:\/\//i.test(path)) {
    try {
      const url = new URL(path);
      if (url.hostname !== "noamzamir.com" && url.hostname !== "www.noamzamir.com") return null;
      path = url.pathname;
    } catch {
      return null;
    }
  }
  const stop = path.search(/[?#]/);
  if (stop >= 0) path = path.slice(0, stop);
  if (!path.startsWith("/")) return null;
  const clean = path.replace(/\/+$/, "");
  return clean ? `${clean}/` : "/";
}

/** Matches a nav link against the current pathname (plus its parent section for gallery/product detail routes). */
export function isNavItemActive(href: string, pathname: string, section?: Section): boolean {
  const target = normalizeNavPath(href);
  const current = normalizeNavPath(pathname);
  if (!target || !current) return false;
  if (target === current) return true;
  if (section && section !== "none" && section !== "home") {
    return basePath(target) === `/${section}/`;
  }
  return false;
}

/** Derives a `tel:` link from `phoneDisplay` whenever `phoneHref` is missing or points to a different number. */
export function derivePhoneHref(phoneDisplay?: string, phoneHref?: string): string {
  const display = (phoneDisplay ?? "").trim();
  const explicit = sanitizeUrl(phoneHref, { allowMailTel: true }) ?? "";
  const displayDigits = display.replace(/\D/g, "");
  const explicitDigits = explicit.replace(/^tel:/i, "").replace(/\D/g, "");
  if (explicit && /^tel:/i.test(explicit) && (!displayDigits || explicitDigits === displayDigits)) {
    return explicit;
  }
  if (displayDigits) {
    const derived =
      display.startsWith("+") || displayDigits.startsWith("972")
        ? `tel:+${displayDigits}`
        : `tel:${displayDigits}`;
    return sanitizeUrl(derived, { allowMailTel: true }) ?? "";
  }
  return explicit;
}

/**
 * The "+" shown before a displayed phone number that starts with Israel's country code but omits the plus
 * (`972-50-...` reads as `+972-50-...`). Display only: the stored `phoneDisplay` and the derived links stay as they are.
 */
export function phoneDisplayPlus(phoneDisplay?: string): string {
  return /^\(?972/.test((phoneDisplay ?? "").trim()) ? "+" : "";
}

/** Derives a `mailto:` link from `email` whenever `emailHref` is missing or points to a different address. */
export function deriveEmailHref(email?: string, emailHref?: string): string {
  const addr = (email ?? "").trim();
  const explicit = sanitizeUrl(emailHref, { allowMailTel: true }) ?? "";
  if (explicit && /^mailto:/i.test(explicit)) {
    const explicitAddr = explicit.slice(7).split("?")[0]?.trim().toLowerCase() ?? "";
    if (!addr || explicitAddr === addr.toLowerCase()) return explicit;
  }
  if (addr && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
    return sanitizeUrl(`mailto:${addr}`, { allowMailTel: true }) ?? "";
  }
  return explicit;
}

/** Derives a WhatsApp chat URL from canonical `whatsappNumber` (falling back only to a sanitized http(s) URL). */
export function deriveWhatsappHref(whatsappNumber?: string, whatsappHref?: string): string {
  const digits = (whatsappNumber ?? "").replace(/\D/g, "");
  if (digits) return sanitizeUrl(`https://api.whatsapp.com/send?phone=${digits}`, { allowMailTel: true }) ?? "";
  const explicit = sanitizeUrl(whatsappHref) ?? "";
  return /^https?:\/\//i.test(explicit) ? explicit : "";
}

/** A positive finite price, or null for a missing, blank or invalid one (`Number(null)` and `Number("")` are 0). */
function positivePrice(value: unknown): number | null {
  if (value == null || (typeof value === "string" && value.trim() === "")) return null;
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** True only when an in-stock product is on sale with a real price and a strictly higher regular price. */
export function isProductOnSale(
  product: Pick<Product, "onSale" | "priceIls" | "regularPriceIls"> & { inStock?: boolean },
): boolean {
  if (!product.onSale || product.inStock === false) return false;
  const price = positivePrice(product.priceIls);
  const regular = positivePrice(product.regularPriceIls);
  return price !== null && regular !== null && regular > price;
}

/** Resolves a photo alt (plain string or `{ he, en }` record) to the requested language. */
export function photoAlt(alt: Photo["alt"] | undefined, lang: Lang): string {
  const v = localize(alt, lang, langs);
  return typeof v === "string" ? v : "";
}

export function formatIls(amount: number): string {
  return `₪${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(amount)}`;
}

const strings = {
  en: {
    skip: "Skip to content",
    menu: "Menu",
    closeMenu: "Close menu",
    language: "Language",
    english: "English",
    hebrew: "עברית",
    openCart: "Open cart",
    whatsapp: "WhatsApp",
    chatOnWhatsapp: "Chat on WhatsApp",
    previousSlide: "Previous slide",
    nextSlide: "Next slide",
    goToSlide: "Go to slide",
    more: "More...",
    openPhoto: "Open photo",
    videos: "Videos",
    play: "Play video",
    contactMe: "Contact Me",
    name: "Name",
    email: "Email",
    phone: "Phone Number",
    message: "Your Message",
    send: "Send",
    sending: "Sending…",
    required: "Required",
    sent: "Thank you! Your message was sent. Noam will get back to you soon.",
    rateLimited: "Too many messages in a short time. Please wait a few minutes and try again.",
    sendFailed: "The message could not be sent.",
    offline: "Online sending is not available right now.",
    fallbackLead: "You can reach Noam directly:",
    viaWhatsapp: "Send via WhatsApp",
    viaEmail: "Send via email",
    invalidForm: "Please fill in your name, a valid email and a message.",
    invalidOrder: "Please fill in your name and a valid email.",
    orderFallback: "You can still send this order with the WhatsApp button above.",
    footerNote: "Handcrafted woodwork from reclaimed wood",
    hostedOn: "Hosted on",
    shop: "Shop",
    showingAll: (n: number) => `Showing all ${n} results`,
    sortLabel: "Sort products",
    sortDefault: "Default sorting",
    sortPriceAsc: "Sort by price: low to high",
    sortPriceDesc: "Sort by price: high to low",
    sale: "Sale!",
    regularPrice: "Original price",
    currentPrice: "Current price",
    addToCart: "Add To Cart",
    added: "Added ✓",
    shopCategory: "Shop",
    wood: "Wood",
    height: "Height",
    width: "Width",
    length: "Length",
    specifications: "Specifications",
    inStock: "In stock",
    soldOut: "Sold out",
    orderViaWhatsapp: "Order via WhatsApp",
    inquireCustomOrderWhatsapp: "Inquire for custom order on WhatsApp",
    relatedProducts: "Related products",
    shopPolicies: "Shop policies",
    policies: [
      "I welcome custom orders and will do my best to suit your needs and requests. Wood is a natural material, so color variations and grain patterns differ from one item to another.",
      "Returns & exchanges: cancellations are accepted within 48 hours of the purchase day. Because of the nature of these items, unless they arrive damaged or defective, I can’t accept returns.",
      "Questions about your order? Please contact me if you have any problems with your order.",
    ],
    shopMetaDescription: "Handcrafted wooden sinks and a wooden chair made from reclaimed wood — free shipping in Israel.",
    defaultShipping: "Free shipping in Israel – Courier service. For shipping outside Israel, please contact us.",
    defaultLeadTime: "Ready to ship within one week.",
    viewPhoto: "View photo",
    yourCart: "Your Cart",
    closeCart: "Close cart",
    emptyCart: "Your cart is empty.",
    browseShop: "Browse the shop",
    remove: "Remove",
    decrease: "Decrease quantity",
    increase: "Increase quantity",
    quantity: "Quantity",
    subtotal: "Subtotal",
    checkout: "Request this order",
    checkoutLead: "Send your order request and Noam will contact you to confirm delivery and payment.",
    shippingNotes: "Delivery address & notes",
    placeOrder: "Send order request",
    orderSent: "Thank you! Your order request was sent. Noam will contact you to confirm it.",
    orderWhatsapp: "Order via WhatsApp instead",
    whatsappOrderIntro: "Hi Noam, I would like to order:",
    whatsappProductIntro: "Hi Noam, I am interested in",
    whatsappContactIntro: "Hi Noam,",
    total: "Total",
    notFoundTitle: "Page not found",
    notFoundText: "The page you are looking for does not exist or has moved.",
    backHome: "Back to the home page",
  },
  he: {
    skip: "דילוג לתוכן",
    menu: "תפריט",
    closeMenu: "סגירת התפריט",
    language: "שפה",
    english: "English",
    hebrew: "עברית",
    openCart: "פתיחת סל הקניות",
    whatsapp: "וואטסאפ",
    chatOnWhatsapp: "שיחה בוואטסאפ",
    previousSlide: "התמונה הקודמת",
    nextSlide: "התמונה הבאה",
    goToSlide: "מעבר לתמונה",
    more: "עוד...",
    openPhoto: "פתיחת התמונה",
    videos: "סרטונים",
    play: "הפעלת הסרטון",
    contactMe: "צור קשר",
    name: "שם",
    email: "אימייל",
    phone: "טלפון",
    message: "ההודעה שלך",
    send: "שליחה",
    sending: "שולח…",
    required: "שדה חובה",
    sent: "תודה! ההודעה נשלחה, ונועם יחזור אליכם בהקדם.",
    rateLimited: "נשלחו יותר מדי הודעות בזמן קצר. נא להמתין כמה דקות ולנסות שוב.",
    sendFailed: "לא ניתן היה לשלוח את ההודעה.",
    offline: "שליחה מקוונת אינה זמינה כרגע.",
    fallbackLead: "אפשר לפנות לנועם ישירות:",
    viaWhatsapp: "שליחה בוואטסאפ",
    viaEmail: "שליחה באימייל",
    invalidForm: "נא למלא שם, אימייל תקין והודעה.",
    invalidOrder: "נא למלא שם ואימייל תקין.",
    orderFallback: "אפשר לשלוח את ההזמנה גם בכפתור הוואטסאפ שלמעלה.",
    footerNote: "עבודות עץ בעבודת יד מעץ ממוחזר",
    hostedOn: "מאוחסן על גבי",
    shop: "חנות",
    showingAll: (n: number) => `מוצגים ${n} פריטים`,
    sortLabel: "מיון המוצרים",
    sortDefault: "מיון ברירת מחדל",
    sortPriceAsc: "מיון לפי מחיר: מהנמוך לגבוה",
    sortPriceDesc: "מיון לפי מחיר: מהגבוה לנמוך",
    sale: "מבצע!",
    regularPrice: "המחיר המקורי",
    currentPrice: "המחיר הנוכחי",
    addToCart: "הוספה לסל",
    added: "נוסף ✓",
    shopCategory: "חנות",
    wood: "סוג עץ",
    height: "גובה",
    width: "רוחב",
    length: "אורך",
    specifications: "מפרט",
    inStock: "במלאי",
    soldOut: "אזל מהמלאי",
    orderViaWhatsapp: "הזמנה בוואטסאפ",
    inquireCustomOrderWhatsapp: "לבירור הזמנה בהתאמה אישית בוואטסאפ",
    relatedProducts: "מוצרים נוספים",
    shopPolicies: "מדיניות החנות",
    policies: [
      "אשמח לקבל הזמנות בהתאמה אישית, ואעשה כמיטב יכולתי להתאים כל פריט לצרכים ולבקשות שלכם. עץ הוא חומר טבעי, ולכן הגוון והמרקם משתנים מפריט לפריט.",
      "ביטולים והחזרות: אפשר לבטל הזמנה בתוך 48 שעות מיום הרכישה. בשל אופי הפריטים לא ניתן להחזיר אותם, אלא אם הגיעו פגומים או ניזוקו במשלוח.",
      "יש לכם שאלה על ההזמנה? צרו איתי קשר בכל עניין, ואשמח לעזור.",
    ],
    shopMetaDescription: "כיורי עץ וכיסא עץ בעבודת יד מעץ ממוחזר — משלוח חינם בישראל.",
    defaultShipping: "משלוח חינם בכל הארץ עם שליח עד הבית. למשלוח לחו״ל צרו איתי קשר.",
    defaultLeadTime: "מוכן למשלוח בתוך שבוע.",
    viewPhoto: "צפייה בתמונה",
    yourCart: "סל הקניות שלך",
    closeCart: "סגירת סל הקניות",
    emptyCart: "סל הקניות ריק.",
    browseShop: "למעבר לחנות",
    remove: "הסרה",
    decrease: "הפחתת כמות",
    increase: "הוספת כמות",
    quantity: "כמות",
    subtotal: "סכום ביניים",
    checkout: "בקשת הזמנה",
    checkoutLead: "שלחו בקשת הזמנה, ונועם יחזור אליכם לתיאום המשלוח והתשלום.",
    shippingNotes: "כתובת למשלוח והערות",
    placeOrder: "שליחת בקשת ההזמנה",
    orderSent: "תודה! בקשת ההזמנה נשלחה, ונועם יחזור אליכם לאישור.",
    orderWhatsapp: "או הזמנה בוואטסאפ",
    whatsappOrderIntro: "היי נועם, אשמח להזמין:",
    whatsappProductIntro: "היי נועם, אני מתעניין/ת במוצר:",
    whatsappContactIntro: "היי נועם,",
    total: "סה״כ",
    notFoundTitle: "הדף לא נמצא",
    notFoundText: "הדף שחיפשת אינו קיים או שהועבר.",
    backHome: "חזרה לדף הבית",
  },
} as const;

export type Strings = (typeof strings)["en"] | (typeof strings)["he"];

export const t = (lang: Lang): Strings => strings[lang];

/** Plain strings the browser scripts need, serialized into a `data-` attribute. */
export function clientStrings(lang: Lang) {
  const s = strings[lang];
  return {
    lang,
    sending: s.sending,
    send: s.send,
    sent: s.sent,
    rateLimited: s.rateLimited,
    sendFailed: s.sendFailed,
    offline: s.offline,
    fallbackLead: s.fallbackLead,
    invalidForm: s.invalidForm,
    invalidOrder: s.invalidOrder,
    orderFallback: s.orderFallback,
    added: s.added,
    remove: s.remove,
    decrease: s.decrease,
    increase: s.increase,
    quantity: s.quantity,
    placeOrder: s.placeOrder,
    orderSent: s.orderSent,
    whatsappOrderIntro: s.whatsappOrderIntro,
    whatsappContactIntro: s.whatsappContactIntro,
    total: s.total,
  };
}

export type ClientStrings = ReturnType<typeof clientStrings>;

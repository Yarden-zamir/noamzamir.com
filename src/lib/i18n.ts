import type { Lang, NavItem } from "./types";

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

/** The Hebrew (default) path of any page path: `/en/about/` → `/about/`. */
export function basePath(pathname: string): string {
  const path = pathname.endsWith("/") ? pathname : `${pathname}/`;
  if (path === "/en/") return "/";
  return path.startsWith("/en/") ? path.slice(3) : path;
}

/** The same page in the other language. */
export function counterpartPath(pathname: string, to: Lang): string {
  return localePath(basePath(pathname), to);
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
    cart: "Cart",
    openCart: "Open cart",
    whatsapp: "WhatsApp",
    chatOnWhatsapp: "Chat on WhatsApp",
    previousSlide: "Previous slide",
    nextSlide: "Next slide",
    goToSlide: "Go to slide",
    more: "More...",
    photos: "photos",
    openPhoto: "Open photo",
    lightbox: "Photo viewer",
    close: "Close",
    previous: "Previous",
    next: "Next",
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
    shopCategory: "shop",
    wood: "Wood",
    height: "Height",
    width: "Width",
    length: "Length",
    specifications: "Specifications",
    inStock: "In stock",
    orderViaWhatsapp: "Order via WhatsApp",
    relatedProducts: "Related products",
    shopPolicies: "Shop policies",
    policies: [
      "I welcome custom orders and will do my best to suit your needs and requests. Wood is a natural material, so color variations and grain patterns differ from one item to another.",
      "Returns & exchanges: cancellations are accepted within 48 hours of the purchase day. Because of the nature of these items, unless they arrive damaged or defective, I can’t accept returns.",
      "Questions about your order? Please contact me if you have any problems with your order.",
    ],
    backToShop: "Back to shop",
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
    cart: "סל קניות",
    openCart: "פתיחת סל הקניות",
    whatsapp: "וואטסאפ",
    chatOnWhatsapp: "שיחה בוואטסאפ",
    previousSlide: "התמונה הקודמת",
    nextSlide: "התמונה הבאה",
    goToSlide: "מעבר לתמונה",
    more: "עוד...",
    photos: "תמונות",
    openPhoto: "פתיחת התמונה",
    lightbox: "צפייה בתמונות",
    close: "סגירה",
    previous: "הקודם",
    next: "הבא",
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
    orderViaWhatsapp: "הזמנה בוואטסאפ",
    relatedProducts: "מוצרים נוספים",
    shopPolicies: "מדיניות החנות",
    policies: [
      "אשמח לקבל הזמנות בהתאמה אישית, ואעשה כמיטב יכולתי להתאים כל פריט לצרכים ולבקשות שלכם. עץ הוא חומר טבעי, ולכן הגוון והמרקם משתנים מפריט לפריט.",
      "ביטולים והחזרות: אפשר לבטל הזמנה בתוך 48 שעות מיום הרכישה. בשל אופי הפריטים לא ניתן להחזיר אותם, אלא אם הגיעו פגומים או ניזוקו במשלוח.",
      "יש לכם שאלה על ההזמנה? צרו איתי קשר בכל עניין, ואשמח לעזור.",
    ],
    backToShop: "חזרה לחנות",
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
    viaWhatsapp: s.viaWhatsapp,
    viaEmail: s.viaEmail,
    invalidForm: s.invalidForm,
    invalidOrder: s.invalidOrder,
    orderFallback: s.orderFallback,
    addToCart: s.addToCart,
    added: s.added,
    emptyCart: s.emptyCart,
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

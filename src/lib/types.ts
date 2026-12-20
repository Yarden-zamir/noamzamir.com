export type Lang = "en" | "he";

export interface Photo {
  src: string;
  width: number;
  height: number;
  alt: string | Partial<Record<Lang, string>>;
}

export interface TextBlock {
  title: string;
  paragraphs: string[];
}

export interface HomeCard {
  title: string;
  paragraphs: string[];
  buttonText: string;
  href: string;
  image: Photo;
}

export interface HomeCopy {
  welcomeTitle: string;
  welcomeParagraphs: string[];
  readMoreText: string;
  readMoreHref: string;
  cards: HomeCard[];
}

export interface FaqCopy {
  title: string;
  intro: string;
  items: { q: string; a: string }[];
}

export interface ShopCopy {
  title: string;
  paragraphs: string[];
  policiesTitle: string;
  policies: string[];
  checkoutLead: string;
  metaDescription: string;
}

export interface Pages {
  home: { slides: Photo[]; en: HomeCopy; he: HomeCopy };
  about: { portraits: Photo[]; gallery: Photo[]; en: TextBlock; he: TextBlock };
  projects: Record<Lang, TextBlock>;
  customMade: Record<Lang, TextBlock>;
  specialProjects: Record<Lang, TextBlock>;
  myHome: { photos: Photo[]; en: TextBlock; he: TextBlock };
  faq: Record<Lang, FaqCopy>;
  shop: Record<Lang, ShopCopy>;
}

export type Category = "projects" | "custom-made" | "special-projects";

export interface Gallery {
  slug: string;
  category: Category;
  featuredImage: Photo;
  en: TextBlock;
  he: TextBlock;
  photos: Photo[];
}

export interface ProductCopy {
  name: string;
  shipping: string;
  leadTime: string;
  description: string[];
}

export interface Product {
  id?: number;
  slug: string;
  priceIls: number;
  regularPriceIls: number;
  onSale: boolean;
  inStock: boolean;
  specs: { woodEn: string; woodHe: string; height: string; width: string; length: string };
  tags: string[];
  images: Photo[];
  en: ProductCopy;
  he: ProductCopy;
}

export interface NavItem {
  label: string;
  href: string;
}

export interface Video {
  id: string;
  titleEn: string;
  titleHe: string;
  thumbnail: string;
}

export interface Site {
  brand: {
    nameEn: string;
    nameHe: string;
    taglineEn: string;
    taglineHe: string;
    footerNote?: Record<Lang, string>;
    logo: Photo;
  };
  contact: {
    contactTitle?: Record<Lang, string>;
    phoneDisplay: string;
    phoneHref: string;
    whatsappNumber: string;
    whatsappHref: string;
    email: string;
    emailHref: string;
    locationEn: string;
    locationHe: string;
    mapsHref: string;
    socialLinks?: NavItem[];
  };
  videos: Video[];
  nav: Record<Lang, NavItem[]>;
}

/** The top-level section a page belongs to, used to highlight the header link. */
export type Section =
  | "home"
  | "about"
  | "projects"
  | "custom-made"
  | "special-projects"
  | "shop"
  | "my-home"
  | "faq"
  | "none";

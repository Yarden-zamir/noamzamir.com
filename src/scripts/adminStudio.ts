// /admin/: the full-page Content Studio, Drafts, and Messages & Orders inbox from kitshn-cms. Signed-out visitors and
// Members without `control` see a sign-in gate; nothing here is readable without the owner's access.
import { mountCmsStudio } from "kitshn-cms/editor";
import { cmsBaseConfig, localizedPreviewPages, localizedSections } from "../lib/cmsConfig";
import { defaultLang, dir, localePath, pathLang } from "../lib/i18n";
import type { Lang } from "../lib/types";

/** `?lang=en` / `?lang=he`, else the language of the page the owner came from, else Hebrew. */
function studioLang(): Lang {
  const asked = new URLSearchParams(location.search).get("lang");
  if (asked === "he" || asked === "en") return asked;
  try {
    const from = document.referrer ? new URL(document.referrer) : null;
    if (from && from.origin === location.origin) return pathLang(from.pathname);
  } catch {
    // An unreadable referrer falls through to the default language.
  }
  return defaultLang;
}

const container = document.querySelector<HTMLElement>("#studio");
const initialLang = studioLang();
const brandHe = container?.dataset.brandHe || undefined;
const brandEn = container?.dataset.brandEn || undefined;

function applyDocumentLang(lang: Lang, updateUrl = false): void {
  const brand = lang === "he" ? brandHe : brandEn;
  document.documentElement.lang = lang;
  document.documentElement.dir = dir(lang);
  if (lang === "en" && brand) document.title = `Content Studio | ${brand}`;
  else if (brand) document.title = `סטודיו תוכן | ${brand}`;
  if (updateUrl) {
    const url = new URL(location.href);
    url.searchParams.set("lang", lang);
    history.replaceState(null, "", url);
  }
}

applyDocumentLang(initialLang);

if (container) {
  const sectionsByLang = { he: localizedSections("he"), en: localizedSections("en") };
  const previewPagesByLang = { he: localizedPreviewPages("he"), en: localizedPreviewPages("en") };
  const activeLang = (): Lang => {
    const attr = container.getAttribute("lang");
    if (attr === "en" || attr === "he") return attr;
    return initialLang;
  };

  const base = cmsBaseConfig(initialLang, initialLang === "he" ? brandHe : brandEn);
  const config = {
    ...base,
    get siteName() {
      return activeLang() === "he" ? brandHe : brandEn;
    },
    get siteUrl() {
      return localePath("/", activeLang());
    },
    get sections() {
      return sectionsByLang[activeLang()];
    },
    get previewPages() {
      return previewPagesByLang[activeLang()];
    },
  };

  // Sync <html lang/dir>, document title, and `?lang=` when switching language inside Settings without losing state.
  let lastLang: Lang = initialLang;
  new MutationObserver(() => {
    const next = activeLang();
    if (next === lastLang) return;
    lastLang = next;
    applyDocumentLang(next, true);
  }).observe(container, { attributes: true, attributeFilter: ["lang"] });

  void mountCmsStudio(container, config).then((controller) => {
    // On the sign-in / unavailable / preview gate (before Settings is accessible), offer a clean HE <-> EN link.
    if (!controller.canEdit) {
      const gate = container.querySelector(".kcms-gate");
      if (gate) {
        const other: Lang = activeLang() === "he" ? "en" : "he";
        const switchUrl = new URL(location.href);
        switchUrl.searchParams.set("lang", other);
        const link = document.createElement("a");
        link.className = "kcms-btn kcms-btn-quiet";
        link.href = switchUrl.toString();
        link.setAttribute("data-admin-lang-switch", other);
        link.textContent = other === "en" ? "English" : "עברית";
        gate.append(link);
      }
    }
  });
}

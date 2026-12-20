// /admin/: the full-page Content Studio, Drafts, and Messages & Orders inbox from kitshn-cms. Signed-out visitors and
// Members without `control` see a sign-in gate; nothing here is readable without the owner's access.
import { mountCmsStudio } from "kitshn-cms/editor";
import { cmsBaseConfig } from "../lib/cmsConfig";
import { defaultLang, dir, pathLang } from "../lib/i18n";
import type { Lang } from "../lib/types";

/** `?lang=en`, else the language of the page the owner came from, else Hebrew. */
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
const lang = studioLang();
const brand = (lang === "he" ? container?.dataset.brandHe : container?.dataset.brandEn) || undefined;
document.documentElement.lang = lang;
document.documentElement.dir = dir(lang);
if (lang === "en" && brand) document.title = `Content Studio | ${brand}`;
else if (brand) document.title = `סטודיו תוכן | ${brand}`;

if (container) void mountCmsStudio(container, cmsBaseConfig(lang, brand));

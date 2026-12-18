// /admin/: the full-page Content Studio and the Messages & Orders inbox from kitshn-cms. Signed-out visitors and
// Members without `control` see a sign-in gate; nothing here is readable without the owner's access.
import { mountCmsStudio } from "kitshn-cms/editor";
import { cmsBaseConfig } from "../lib/cmsConfig";
import { site } from "../lib/data";
import type { Lang } from "../lib/types";

/** `?lang=he`, else the language of the page the owner came from, else the browser's. */
function studioLang(): Lang {
  const asked = new URLSearchParams(location.search).get("lang");
  if (asked === "he" || asked === "en") return asked;
  try {
    const from = document.referrer ? new URL(document.referrer) : null;
    if (from && from.origin === location.origin) return from.pathname.startsWith("/he/") ? "he" : "en";
  } catch {
    // An unreadable referrer falls through to the browser language.
  }
  return navigator.language.toLowerCase().startsWith("he") ? "he" : "en";
}

const lang = studioLang();
document.documentElement.lang = lang;
document.documentElement.dir = lang === "he" ? "rtl" : "ltr";
if (lang === "he") document.title = `סטודיו תוכן | ${site.brand.nameHe}`;

const container = document.querySelector<HTMLElement>("#studio");
if (container) void mountCmsStudio(container, cmsBaseConfig(lang));

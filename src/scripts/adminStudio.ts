// /admin/: the full-page Content Studio and the Messages & Orders inbox from kitshn-cms. Signed-out visitors and
// Members without `control` see a sign-in gate; nothing here is readable without the owner's access.
import { mountCmsStudio } from "kitshn-cms/editor";
import { cmsBaseConfig } from "../lib/cmsConfig";
import { site } from "../lib/data";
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

const lang = studioLang();
document.documentElement.lang = lang;
document.documentElement.dir = dir(lang);
if (lang === "en") document.title = `Content Studio | ${site.brand.nameEn}`;

const container = document.querySelector<HTMLElement>("#studio");
if (container) void mountCmsStudio(container, cmsBaseConfig(lang));

import {
  errorMessage,
  errorStatus,
  KitshnUnavailableError,
  loadKitshn,
  type InquiryData,
  type KitshnCollection,
  type KitshnRow,
  type KitshnSdk,
  type OrderData,
  type OrderItem,
} from "./kitshnClient";

type Name = "inquiries" | "orders";
type Status = "new" | "replied" | "archived";
type AnyRow = KitshnRow<InquiryData> | KitshnRow<OrderData>;

const STATUSES: Status[] = ["new", "replied", "archived"];
const ACTION_LABEL: Record<Status, string> = { new: "Mark new", replied: "Mark replied", archived: "Archive" };
const PAGE = 200;
const MAX_PAGES = 5;

const ils = (n: number) => `₪${new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(n)}`;
const statusOf = (row: AnyRow): Status => {
  const s = row.data.status;
  return s === "replied" || s === "archived" ? s : "new";
};

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = "", text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) {
    node.textContent = text;
    // Visitors write in Hebrew or English; each text keeps its own direction.
    node.dir = "auto";
  }
  return node;
}

function link(href: string, text: string, className = "font-semibold text-teal-dark hover:underline"): HTMLAnchorElement {
  const a = el("a", className, text);
  a.href = href;
  return a;
}

function parseItems(json: string): OrderItem[] {
  try {
    const value = JSON.parse(json) as unknown;
    return Array.isArray(value) ? (value as OrderItem[]) : [];
  } catch {
    return [];
  }
}

export async function initAdmin(): Promise<void> {
  const state = document.querySelector<HTMLElement>("[data-admin-state]")!;
  const signin = document.querySelector<HTMLElement>("[data-admin-signin]")!;
  const signinText = document.querySelector<HTMLElement>("[data-signin-text]")!;
  const app = document.querySelector<HTMLElement>("[data-admin-app]")!;
  const user = document.querySelector<HTMLElement>("[data-admin-user]")!;
  const list = document.querySelector<HTMLUListElement>("[data-rows]")!;
  const empty = document.querySelector<HTMLElement>("[data-empty]")!;
  const filter = document.querySelector<HTMLSelectElement>("[data-filter]")!;
  const tabs = [...document.querySelectorAll<HTMLButtonElement>("[data-tab]")];

  let kitshn: KitshnSdk;
  try {
    kitshn = await loadKitshn();
  } catch (error) {
    state.textContent =
      error instanceof KitshnUnavailableError
        ? "The kitshn runtime is not available here. Open /admin/ on the published site, or run it with `kitshn try`."
        : errorMessage(error);
    return;
  }

  document.querySelector("[data-login]")?.addEventListener("click", () => kitshn.login("/admin/"));

  let me;
  try {
    me = await kitshn.me();
  } catch (error) {
    state.textContent = `Could not check access: ${errorMessage(error)}`;
    return;
  }

  if (me.signedIn) {
    user.replaceChildren(el("span", "text-muted", `Signed in${me.name ? ` as ${me.name}` : ""}`));
    const out = el("button", "cursor-pointer font-semibold text-plum hover:underline", "Sign out");
    out.type = "button";
    out.addEventListener("click", () => kitshn.logout());
    user.append(out);
  }

  if (!me.canControl) {
    state.textContent = "";
    signin.hidden = false;
    if (me.signedIn)
      signinText.textContent =
        "This account cannot manage the site. Sign in with the owner account to read messages and orders.";
    return;
  }

  state.textContent = "";
  app.hidden = false;

  const collections: Record<Name, KitshnCollection<InquiryData | OrderData>> = {
    inquiries: kitshn.collection<InquiryData | OrderData>("inquiries"),
    orders: kitshn.collection<InquiryData | OrderData>("orders"),
  };
  const rows: Record<Name, AnyRow[]> = { inquiries: [], orders: [] };
  let active: Name = "inquiries";

  const load = async (name: Name) => {
    const all: AnyRow[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page++) {
      const result = await collections[name].list({ sort: "createdAt", dir: "desc", limit: PAGE, cursor });
      all.push(...(result.rows as AnyRow[]));
      if (!result.cursor) break;
      cursor = result.cursor;
    }
    rows[name] = all;
  };

  const counts = () => {
    for (const name of ["inquiries", "orders"] as const) {
      const n = rows[name].filter((r) => statusOf(r) === "new").length;
      const badge = document.querySelector<HTMLElement>(`[data-count="${name}"]`);
      if (badge) badge.textContent = n ? String(n) : "";
    }
  };

  const setStatus = async (name: Name, row: AnyRow, status: Status, card: HTMLElement) => {
    for (const b of card.querySelectorAll("button")) b.disabled = true;
    try {
      const updated = (await collections[name].patch(
        row.id,
        { status },
        row.revision ? { ifRevision: row.revision } : { ifVersion: row.version },
      )) as AnyRow;
      rows[name] = rows[name].map((r) => (r.id === row.id ? updated : r));
      state.textContent = `Marked ${status}.`;
    } catch (error) {
      const code = errorStatus(error);
      state.textContent =
        code === 409 || code === 412
          ? "This row changed elsewhere. The list was reloaded; try again."
          : `Could not update: ${errorMessage(error)}`;
      await load(name).catch(() => {});
    }
    render();
  };

  const card = (name: Name, row: AnyRow): HTMLLIElement => {
    const li = el("li", "rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5");
    const status = statusOf(row);
    const data = row.data;

    const head = el("div", "flex flex-wrap items-center gap-x-3 gap-y-1");
    head.append(el("strong", "text-lg text-plum", data.name || "(no name)"), el("span", `pill pill-${status}`, status));
    const when = el("time", "ms-auto text-sm text-muted", new Date(row.createdAt).toLocaleString());
    when.dateTime = new Date(row.createdAt).toISOString();
    head.append(when);

    const contact = el("p", "mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm");
    if (data.email) contact.append(link(`mailto:${data.email}`, data.email));
    if (data.phone) {
      contact.append(link(`tel:${data.phone.replace(/[^\d+]/g, "")}`, data.phone));
      const digits = data.phone.replace(/\D/g, "").replace(/^0/, "972");
      if (digits) contact.append(link(`https://wa.me/${digits}`, "WhatsApp"));
    }
    contact.append(el("span", "text-muted", `lang: ${data.lang}`));
    if ("page" in data && data.page) contact.append(el("span", "text-muted", `page: ${data.page}`));

    li.append(head, contact);

    if (name === "inquiries") {
      li.append(el("p", "mt-3 whitespace-pre-wrap leading-relaxed", (data as InquiryData).message));
    } else {
      const order = data as OrderData;
      const table = el("table", "mt-3 w-full text-sm");
      const body = el("tbody");
      for (const item of parseItems(order.itemsJson)) {
        const tr = el("tr", "border-b border-black/5");
        tr.append(
          el("td", "py-1.5", String(item.name ?? item.slug)),
          el("td", "py-1.5 text-center", `× ${item.qty}`),
          el("td", "py-1.5 text-end font-semibold", ils(Number(item.priceIls) * Number(item.qty))),
        );
        body.append(tr);
      }
      const total = el("tr");
      total.append(el("td", "pt-2 font-bold", "Total"), el("td"), el("td", "pt-2 text-end font-bold text-plum", ils(order.totalIls)));
      body.append(total);
      table.append(body);
      li.append(table);
      if (order.shippingNotes) li.append(el("p", "mt-3 whitespace-pre-wrap rounded-lg bg-surface p-3 text-sm", order.shippingNotes));
    }

    const actions = el("div", "mt-4 flex flex-wrap gap-2");
    for (const next of STATUSES.filter((s) => s !== status)) {
      const b = el(
        "button",
        `cursor-pointer rounded-full px-4 py-1.5 text-sm font-semibold transition disabled:opacity-50 ${
          next === "archived" ? "bg-black/5 text-ink hover:bg-black/10" : "bg-teal text-white hover:bg-teal-dark"
        }`,
        ACTION_LABEL[next],
      );
      b.type = "button";
      b.addEventListener("click", () => setStatus(name, row, next, li));
      actions.append(b);
    }
    if (data.email) {
      const subject = name === "orders" ? "Your order request — Noam Zamir" : "Re: your message — Noam Zamir";
      actions.append(
        link(
          `mailto:${data.email}?subject=${encodeURIComponent(subject)}`,
          "Reply by email",
          "rounded-full border border-plum/25 px-4 py-1.5 text-sm font-semibold text-plum hover:bg-plum/5",
        ),
      );
    }
    li.append(actions);
    return li;
  };

  const render = () => {
    const want = filter.value;
    const visible = rows[active].filter((r) => {
      const s = statusOf(r);
      return want === "all" || (want === "open" ? s !== "archived" : s === want);
    });
    list.replaceChildren(...visible.map((r) => card(active, r)));
    empty.hidden = visible.length > 0;
    counts();
  };

  const refresh = async () => {
    state.textContent = "Loading…";
    try {
      await Promise.all([load("inquiries"), load("orders")]);
      state.textContent = "";
    } catch (error) {
      state.textContent = `Could not load rows: ${errorMessage(error)}`;
    }
    render();
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      active = tab.dataset.tab as Name;
      for (const t of tabs) t.setAttribute("aria-selected", String(t === tab));
      render();
    });
  }
  filter.addEventListener("change", render);
  document.querySelector("[data-refresh]")?.addEventListener("click", refresh);

  // Reload when a visitor adds a row while the inbox is open.
  const pending: Partial<Record<Name, number>> = {};
  for (const name of ["inquiries", "orders"] as const) {
    collections[name].subscribe((message) => {
      if (message.type !== "row") return;
      window.clearTimeout(pending[name]);
      pending[name] = window.setTimeout(() => {
        load(name).then(render, () => {});
      }, 400);
    });
  }

  await refresh();
}

#!/usr/bin/env node
// Zero-dependency CMS CLI helper for noamzamir.com (Node 20+ built-in fetch + child_process).
//
// Usage:
//   node scripts/cms.mjs export [out.json]
//   node scripts/cms.mjs list-drafts [--json]
//   node scripts/cms.mjs pull-cache [out.json]
//   node scripts/cms.mjs draft-set --id <slug> [--title "<title>"] [--section <sec> --file <json>] [--preview-url <url>] [--pr <num>] [--branch <name>]
//   node scripts/cms.mjs submit --draft <slug> --section <sec> --file <json> [--title "<title>"] [--note "<note>"]

import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const DEFAULT_ORIGIN = "https://noamzamir.com";
const DEFAULT_CARD_ID = "app-noamzamir-com-1502387784-prod";
const CMS_COLLECTION = "cms";
const DRAFTS_COLLECTION = "cms_drafts";
const SUBMISSIONS_COLLECTION = "cms_submissions";
const SCHEMA_VERSION = 1;
const MAX_SECTION_BYTES = 240 * 1024;
const VALID_SECTIONS = new Set(["site", "pages", "galleries", "products"]);
const DRAFT_ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const URL_CONTROLS = /[\u0000-\u001F\u007F-\u009F\u00AD\u200B-\u200F\u2028\u2029\u2060\uFEFF]/;
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost", "[::1]"]);
const KITSHN_INSTALL_URL = "https://kitshn.com/install/";

const siteOrigin = (process.env.CMS_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, "");
const cardId = process.env.KITSHN_CARD_ID || DEFAULT_CARD_ID;

function usage() {
  console.error(`Usage:
  node scripts/cms.mjs export [out.json]
  node scripts/cms.mjs list-drafts [--json]
  node scripts/cms.mjs pull-cache [out.json]
  node scripts/cms.mjs draft-set --id <slug> [--title "<title>"] [--section <sec> --file <json>] [--preview-url <url>] [--pr <num>] [--branch <name>] [--commit <sha>]
  node scripts/cms.mjs submit --draft <slug> --section <sec> --file <json> [--title "<title>"] [--note "<note>"]

Environment:
  CMS_ORIGIN        Live site origin (default: ${DEFAULT_ORIGIN})
  KITSHN_CARD_ID    Target kitshn card ID (default: ${DEFAULT_CARD_ID})
  CMS_SUBMIT_TOKEN  Optional bearer token for POST /_kitshn/in/submit (otherwise uses \`kitshn op site.rows_mutate\`)`);
}

function fail(message, code = 1) {
  console.error(`cms: ${message}`);
  process.exit(code);
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {string[]} */
  const positional = [];
  /** @type {Record<string, string | boolean>} */
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--") {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (arg === "-h" || arg === "--help") {
      flags.help = true;
      continue;
    }
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq >= 0) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next === undefined || next.startsWith("--")) {
          flags[key] = true;
        } else {
          flags[key] = next;
          i++;
        }
      }
      continue;
    }
    positional.push(arg);
  }
  return { positional, flags };
}

/** @param {Record<string, string | boolean>} flags @param {string} name */
function stringFlag(flags, name) {
  const value = flags[name];
  if (value === undefined) return undefined;
  if (typeof value !== "string" || !value.trim()) fail(`--${name} requires a value.`, 2);
  return value.trim();
}

/** @param {unknown} v */
function isPlainObject(v) {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

/** @param {string} raw */
function sanitizePreviewUrl(raw) {
  const text = raw.trim();
  if (!text || URL_CONTROLS.test(text) || text.includes("\\")) return null;
  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.username || url.password || !url.hostname) return null;
  if (url.protocol === "https:") return url.href;
  if (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname.toLowerCase())) return url.href;
  return null;
}

/** @param {string} draftId @param {string} sectionId */
function newDraftSectionKey(draftId, sectionId) {
  const rand = randomBytes(6).toString("hex").slice(0, 10);
  const stamp = `${Date.now().toString(36)}-${rand}`;
  const dSlug = draftId.slice(0, 18).replace(/-+$/g, "") || "d";
  const sSlug = sectionId.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 16).replace(/[-_]+$/g, "") || "s";
  return `dsec-${dSlug}-${sSlug}-${stamp}`.slice(0, 64);
}

/** @param {string} url */
async function fetchJson(url) {
  const res = await fetch(url, {
    method: "GET",
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`GET ${url} failed with HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
  }
  return await res.json();
}

/** @param {string} collection @param {string} id */
async function getRow(collection, id) {
  return await fetchJson(`${siteOrigin}/_kitshn/data/${encodeURIComponent(collection)}/${encodeURIComponent(id)}`);
}

/** @param {string} collection */
async function listRows(collection) {
  /** @type {any[]} */
  const rows = [];
  /** @type {string | null} */
  let cursor = null;
  for (let page = 0; page < 20; page++) {
    const query = new URLSearchParams({ limit: "200" });
    if (cursor) query.set("cursor", cursor);
    const res = await fetchJson(`${siteOrigin}/_kitshn/data/${encodeURIComponent(collection)}?${query.toString()}`);
    if (!res) break;
    if (Array.isArray(res.rows)) rows.push(...res.rows);
    const next = typeof res.cursor === "string" && res.cursor ? res.cursor : null;
    if (!next || next === cursor) break;
    cursor = next;
  }
  return rows;
}

/** @param {any} row */
function extractValue(row) {
  if (!isPlainObject(row) || row.data === null || row.data === undefined) return undefined;
  if (isPlainObject(row.data) && Object.hasOwn(row.data, "value")) return row.data.value;
  return row.data;
}

async function fetchLiveCms() {
  let manifestRow = await getRow(CMS_COLLECTION, "manifest");
  if (!manifestRow || !isPlainObject(manifestRow.data)) {
    throw new Error(`No live CMS manifest found at ${siteOrigin}/_kitshn/data/${CMS_COLLECTION}/manifest`);
  }

  /** @param {any} mRow */
  async function readFromManifest(mRow) {
    const data = isPlainObject(mRow.data) ? mRow.data : {};
    const sectionMap = isPlainObject(data.sections) ? data.sections : {};
    /** @type {Record<string, unknown>} */
    const sections = {};
    let missing = 0;
    const entries = await Promise.all(
      Object.entries(sectionMap).map(async ([secId, key]) => [secId, typeof key === "string" ? await getRow(CMS_COLLECTION, key) : null]),
    );
    for (const [secId, row] of entries) {
      const value = extractValue(row);
      if (value !== undefined) sections[secId] = value;
      else missing++;
    }
    return { manifest: data, sections, missing };
  }

  let live = await readFromManifest(manifestRow);
  if (live.missing > 0) {
    const again = await getRow(CMS_COLLECTION, "manifest");
    if (again && again.revision !== manifestRow.revision) {
      manifestRow = again;
      live = await readFromManifest(again);
    }
  }

  return {
    manifestRevision: typeof manifestRow.revision === "string" ? manifestRow.revision : null,
    manifestVersion: typeof manifestRow.version === "number" ? manifestRow.version : 0,
    manifest: live.manifest,
    sections: live.sections,
  };
}

async function fetchDrafts(includeSections = false) {
  const rows = await listRows(DRAFTS_COLLECTION);
  const byId = new Map();
  for (const row of rows) {
    if (typeof row?.id === "string") byId.set(row.id, row);
  }
  const draftRows = rows.filter(
    (row) => typeof row?.id === "string" && row.id.startsWith("draft-") && DRAFT_ID_RE.test(row.id.slice(6)),
  );
  const drafts = await Promise.all(
    draftRows.map(async (row) => {
      const id = row.id.slice(6);
      const data = isPlainObject(row.data) ? row.data : {};
      const inline = isPlainObject(data.sections) ? data.sections : {};
      const sectionKeys = isPlainObject(data.sectionKeys) ? data.sectionKeys : {};
      const sectionIds = [...new Set([...Object.keys(inline), ...Object.keys(sectionKeys)])].sort();
      const updatedAt =
        typeof data.updatedAt === "string" && data.updatedAt
          ? data.updatedAt
          : typeof row.updatedAt === "number"
            ? new Date(row.updatedAt).toISOString()
            : "";
      const summary = {
        id,
        rowId: row.id,
        title: typeof data.title === "string" && data.title.trim() ? data.title.trim() : id,
        baseRevision: typeof data.baseRevision === "string" && data.baseRevision ? data.baseRevision : null,
        schemaVersion: typeof data.schemaVersion === "number" ? data.schemaVersion : SCHEMA_VERSION,
        code: isPlainObject(data.code) ? data.code : null,
        sectionIds,
        updatedAt,
        revision: typeof row.revision === "string" ? row.revision : null,
        version: typeof row.version === "number" ? row.version : 0,
      };
      if (!includeSections) return summary;
      /** @type {Record<string, unknown>} */
      const sections = {};
      for (const [secId, val] of Object.entries(inline)) {
        if (secId && secId !== "__proto__" && val !== undefined) sections[secId] = val;
      }
      for (const [secId, key] of Object.entries(sectionKeys)) {
        if (typeof key !== "string" || !key) continue;
        const secRow = byId.get(key) ?? (await getRow(DRAFTS_COLLECTION, key));
        const val = extractValue(secRow);
        if (val !== undefined) sections[secId] = val;
      }
      return { ...summary, sections };
    }),
  );
  return drafts.sort((a, b) => (b.updatedAt > a.updatedAt ? 1 : b.updatedAt < a.updatedAt ? -1 : a.id.localeCompare(b.id)));
}

/** @param {string} filePath */
async function readJsonFile(filePath) {
  const fullPath = resolve(process.cwd(), filePath);
  let text;
  try {
    text = await readFile(fullPath, "utf8");
  } catch (error) {
    fail(`Could not read JSON file "${fullPath}": ${error instanceof Error ? error.message : String(error)}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    fail(`Invalid JSON in "${fullPath}": ${error instanceof Error ? error.message : String(error)}`, 2);
  }
  const bytes = Buffer.byteLength(JSON.stringify(parsed) ?? "", "utf8");
  if (bytes > MAX_SECTION_BYTES) {
    fail(`JSON payload in "${filePath}" is ${Math.ceil(bytes / 1024)} KiB, above the ${Math.round(MAX_SECTION_BYTES / 1024)} KiB row limit.`, 2);
  }
  return parsed;
}

/**
 * Calls `kitshn op site.rows_mutate --input -` via stdin so payloads never enter process arguments.
 * @param {Record<string, unknown>} payload
 * @param {string | undefined} intent
 */
function callRowsMutate(payload, intent) {
  const args = ["op", "site.rows_mutate", "--input", "-"];
  if (intent) args.push("--intent", intent);
  const res = spawnSync("kitshn", args, {
    input: JSON.stringify(payload),
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"],
  });
  if (res.error) {
    const err = /** @type {NodeJS.ErrnoException} */ (res.error);
    if (err.code === "ENOENT") {
      fail(`\`kitshn\` CLI is not installed or not on PATH. Install it first: ${KITSHN_INSTALL_URL}`);
    }
    fail(`Failed to run \`kitshn\`: ${err.message}`);
  }
  if (res.status === 3) {
    if (res.stdout) process.stdout.write(res.stdout);
    if (res.stderr) process.stderr.write(res.stderr);
    process.exit(3);
  }
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || "").trim();
    throw Object.assign(new Error(detail || `kitshn exited with code ${res.status}`), { exitCode: res.status ?? 1 });
  }
  const out = (res.stdout || "").trim();
  if (!out) return null;
  try {
    return JSON.parse(out);
  } catch {
    return out;
  }
}

/** @param {string | undefined} outFile */
async function cmdExport(outFile) {
  const [live, drafts] = await Promise.all([fetchLiveCms(), fetchDrafts(true)]);
  const payload = {
    format: "kitshn-cms-backup",
    version: 1,
    siteOrigin,
    exportedAt: new Date().toISOString(),
    manifestRevision: live.manifestRevision,
    manifest: live.manifest,
    sections: live.sections,
    drafts,
  };
  const json = `${JSON.stringify(payload, null, 2)}\n`;
  if (outFile) {
    const fullPath = resolve(process.cwd(), outFile);
    await mkdir(dirname(fullPath), { recursive: true });
    await writeFile(fullPath, json, "utf8");
    const count = Object.keys(live.sections).length;
    console.log(`Exported ${count} sections (rev ${live.manifestRevision ?? "none"}) and ${drafts.length} draft(s) to ${outFile}`);
  } else {
    process.stdout.write(json);
  }
}

/** @param {Record<string, string | boolean>} flags */
async function cmdListDrafts(flags) {
  const drafts = await fetchDrafts(false);
  if (flags.json) {
    process.stdout.write(`${JSON.stringify(drafts, null, 2)}\n`);
    return;
  }
  if (!drafts.length) {
    console.log(`No open drafts on ${siteOrigin}.`);
    return;
  }
  for (const d of drafts) {
    const parts = [
      d.id,
      `"${d.title}"`,
      `sections=[${d.sectionIds.join(",") || "none"}]`,
      d.updatedAt ? `updated=${d.updatedAt}` : "",
      d.code?.pullRequest ? `pr=#${d.code.pullRequest}` : "",
      d.code?.branch ? `branch=${d.code.branch}` : "",
      d.code?.previewUrl ? `preview=${d.code.previewUrl}` : "",
      `url=${siteOrigin}/?draft=${d.id}`,
    ].filter(Boolean);
    console.log(parts.join("  "));
  }
}

/** @param {string | undefined} outFile */
async function cmdPullCache(outFile) {
  const target = outFile || ".cms-cache.json";
  const live = await fetchLiveCms();
  const payload = {
    siteOrigin,
    fetchedAt: new Date().toISOString(),
    manifestRevision: live.manifestRevision,
    manifest: live.manifest,
    sections: live.sections,
  };
  const fullPath = resolve(process.cwd(), target);
  await mkdir(dirname(fullPath), { recursive: true });
  await writeFile(fullPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  const count = Object.keys(live.sections).length;
  console.log(`Saved ${count} sections (rev ${live.manifestRevision ?? "none"}) to ${target}. Run CMS_OFFLINE=1 npm run dev`);
}

/** @param {Record<string, string | boolean>} flags */
async function cmdDraftSet(flags) {
  const id = stringFlag(flags, "id");
  if (!id || !DRAFT_ID_RE.test(id)) {
    fail("--id is required and must match [a-z0-9][a-z0-9-]{0,39}.", 2);
  }
  const titleArg = stringFlag(flags, "title");
  const section = stringFlag(flags, "section");
  const file = stringFlag(flags, "file");
  const previewUrlRaw = stringFlag(flags, "preview-url");
  const prRaw = stringFlag(flags, "pr");
  const branch = stringFlag(flags, "branch");
  const commit = stringFlag(flags, "commit");
  const intent = stringFlag(flags, "intent") || `Update CMS draft ${id}`;

  if ((section && !file) || (!section && file)) {
    fail("--section and --file must be provided together.", 2);
  }
  if (section && !VALID_SECTIONS.has(section)) {
    fail(`Unknown section "${section}". Expected one of: ${[...VALID_SECTIONS].join(", ")}.`, 2);
  }

  /** @type {Record<string, unknown>} */
  const nextCodeFields = {};
  if (previewUrlRaw !== undefined) {
    const safe = sanitizePreviewUrl(previewUrlRaw);
    if (!safe) fail("--preview-url must use https:// (or http://127.0.0.1 / http://localhost).", 2);
    nextCodeFields.previewUrl = safe;
  }
  if (prRaw !== undefined) {
    const pr = Number(prRaw);
    if (!Number.isInteger(pr) || pr <= 0) fail("--pr must be a positive integer.", 2);
    nextCodeFields.pullRequest = pr;
  }
  if (branch !== undefined) nextCodeFields.branch = branch;
  if (commit !== undefined) nextCodeFields.commit = commit;

  if (!section && !titleArg && Object.keys(nextCodeFields).length === 0) {
    fail("Provide --section and --file, or at least one metadata flag (--title, --preview-url, --pr, --branch).", 2);
  }

  const sectionValue = file ? await readJsonFile(file) : undefined;
  const rowId = `draft-${id}`;

  const [manifestRow, existingRow] = await Promise.all([
    getRow(CMS_COLLECTION, "manifest").catch(() => null),
    getRow(DRAFTS_COLLECTION, rowId).catch(() => null),
  ]);
  const existing = existingRow && isPlainObject(existingRow.data) && (existingRow.version ?? 0) > 0 ? existingRow : null;
  const prevData = existing ? existing.data : {};
  const prevSectionKeys = isPlainObject(prevData.sectionKeys) ? prevData.sectionKeys : {};
  const prevInline = isPlainObject(prevData.sections) ? prevData.sections : {};

  /** @type {string | null} */
  let createdKey = null;
  if (section) {
    createdKey = newDraftSectionKey(id, section);
    callRowsMutate(
      {
        cardId,
        collection: DRAFTS_COLLECTION,
        action: "create",
        id: createdKey,
        data: { draftId: id, sectionId: section, value: sectionValue },
      },
      `${intent} (section ${section})`,
    );
  }

  const updatedAt = new Date().toISOString();
  const title = titleArg || (typeof prevData.title === "string" && prevData.title.trim()) || id;
  const baseRevision =
    typeof prevData.baseRevision === "string" && prevData.baseRevision
      ? prevData.baseRevision
      : typeof manifestRow?.revision === "string"
        ? manifestRow.revision
        : null;
  const prevCode = isPlainObject(prevData.code) ? prevData.code : {};
  const mergedCode =
    Object.keys(nextCodeFields).length > 0
      ? { ...prevCode, ...nextCodeFields }
      : Object.keys(prevCode).length > 0
        ? prevCode
        : null;

  try {
    if (!existing) {
      /** @type {Record<string, unknown>} */
      const data = {
        id,
        title,
        baseRevision,
        schemaVersion: SCHEMA_VERSION,
        ...(mergedCode ? { code: mergedCode } : {}),
        sectionKeys: createdKey && section ? { [section]: createdKey } : {},
        updatedAt,
      };
      callRowsMutate({ cardId, collection: DRAFTS_COLLECTION, action: "create", id: rowId, data }, intent);
    } else {
      /** @type {Record<string, unknown>} */
      const patch = { id, title, baseRevision, schemaVersion: SCHEMA_VERSION, updatedAt };
      if (createdKey && section) {
        patch.sectionKeys = { [section]: createdKey };
        if (Object.hasOwn(prevInline, section)) {
          const remaining = Object.keys(prevInline).filter((k) => k !== section);
          patch.sections = remaining.length ? { [section]: null } : null;
        }
      }
      if (Object.keys(nextCodeFields).length > 0) patch.code = nextCodeFields;
      const ifVersion = typeof existing.revision === "string" && existing.revision ? existing.revision : existing.version;
      callRowsMutate(
        { cardId, collection: DRAFTS_COLLECTION, action: "patch", id: rowId, patch, ifVersion },
        intent,
      );
    }
  } catch (error) {
    if (createdKey) {
      try {
        callRowsMutate({ cardId, collection: DRAFTS_COLLECTION, action: "delete", id: createdKey }, `Clean up unused ${createdKey}`);
      } catch {
        // Best-effort cleanup of orphaned section row.
      }
    }
    fail(error instanceof Error ? error.message : String(error));
  }

  const prevKey = section && typeof prevSectionKeys[section] === "string" ? prevSectionKeys[section] : null;
  if (prevKey && prevKey !== createdKey) {
    try {
      callRowsMutate({ cardId, collection: DRAFTS_COLLECTION, action: "delete", id: prevKey }, `Retire superseded ${prevKey}`);
    } catch {
      // Unreferenced section rows are harmless and can be cleaned up later.
    }
  }

  console.log(`${existing ? "Updated" : "Created"} draft "${id}" (${title}).`);
  console.log(`Preview URL: ${siteOrigin}/?draft=${id}`);
  if (mergedCode?.previewUrl) console.log(`Linked PR preview: ${mergedCode.previewUrl}`);
}

/** @param {Record<string, string | boolean>} flags */
async function cmdSubmit(flags) {
  const draftId = stringFlag(flags, "draft") || stringFlag(flags, "id");
  if (!draftId || !DRAFT_ID_RE.test(draftId)) {
    fail("--draft is required and must match [a-z0-9][a-z0-9-]{0,39}.", 2);
  }
  const section = stringFlag(flags, "section");
  if (!section || !VALID_SECTIONS.has(section)) {
    fail(`--section is required and must be one of: ${[...VALID_SECTIONS].join(", ")}.`, 2);
  }
  const file = stringFlag(flags, "file");
  if (!file) fail("--file is required.", 2);

  const title = stringFlag(flags, "title") || draftId;
  const note = stringFlag(flags, "note") || "";
  const intent = stringFlag(flags, "intent") || `Submit ${section} draft proposal for ${draftId}`;

  const value = await readJsonFile(file);
  const manifestRow = await getRow(CMS_COLLECTION, "manifest").catch(() => null);
  const payload = {
    draftId,
    title,
    baseRevision: typeof manifestRow?.revision === "string" ? manifestRow.revision : null,
    schemaVersion: SCHEMA_VERSION,
    note,
    sections: { [section]: value },
  };

  const token = process.env.CMS_SUBMIT_TOKEN?.trim();
  if (token) {
    const url = `${siteOrigin}/_kitshn/in/submit`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      fail(`POST ${url} failed with HTTP ${res.status}${detail ? `: ${detail.slice(0, 200)}` : ""}`);
    }
    console.log(`Submitted section "${section}" for draft "${draftId}" via inbound webhook.`);
  } else {
    try {
      callRowsMutate({ cardId, collection: SUBMISSIONS_COLLECTION, action: "create", data: payload }, intent);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
    }
    console.log(`Submitted section "${section}" for draft "${draftId}" to ${SUBMISSIONS_COLLECTION}.`);
  }
  console.log(`Review and apply in Studio: ${siteOrigin}/admin/#drafts`);
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === "-h" || command === "--help") {
    usage();
    process.exit(command ? 0 : 2);
  }
  const { positional, flags } = parseArgs(rest);
  if (flags.help) {
    usage();
    process.exit(0);
  }

  switch (command) {
    case "export":
      await cmdExport(positional[0]);
      break;
    case "list-drafts":
      await cmdListDrafts(flags);
      break;
    case "pull-cache":
      await cmdPullCache(positional[0]);
      break;
    case "draft-set":
      await cmdDraftSet(flags);
      break;
    case "submit":
      await cmdSubmit(flags);
      break;
    default:
      fail(`Unknown command "${command}".`, 2);
  }
}

main().catch((error) => {
  fail(error instanceof Error ? error.message : String(error));
});

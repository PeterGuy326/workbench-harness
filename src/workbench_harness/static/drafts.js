import { api, pretty } from "./ui.js";

// Share only this tab's unsaved edits between the graph and JSON editor.
// Keep the base revision with each draft, even after a trip through the gallery.
export const edits = new Map();

function draftId(id, cases) {
  const ids = new Set(cases.map((c) => c.id));
  const base = "my-" + id.slice(0, 39).replace(/-+$/, "");
  let next = base,
    i = 1;
  while (ids.has(next)) next = base + "-" + i++;
  return next;
}

export async function draft(cases, key) {
  const blank = key === "-",
    item = cases.find((c) => c.id === key);
  if (!blank && !item) throw new Error("没有这个模板");
  const base = await api(blank ? "/starter" : "/cases/" + key);
  if (!item?.savedVersion && (!blank || cases.some((c) => c.id === base.id)))
    base.id = draftId(blank ? "first" : key, cases);
  base.fields ??= {};
  const initial = pretty(base);
  const existing = edits.get(key);
  const version = existing?.version ?? item?.savedVersion ?? 0;
  const conflicts = (slug) =>
    cases.some((c) => c.id === slug && !(c.savedVersion && version && key === slug));
  return {
    initial,
    version,
    conflicts,
    value: existing?.value ?? initial,
    update(value) {
      if (value !== initial) edits.set(key, { value, version });
      else edits.delete(key);
    },
  };
}

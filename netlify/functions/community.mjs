// Gemeinsame Bibliothek: Lebensmittel, die Nutzer:innen anlegen oder scannen, für alle sichtbar.
// Gespeichert werden nur Name, Marke, Barcode und Nährwerte – keine Einträge, keine persönlichen Daten.
import { getStore } from "@netlify/blobs";

const MAX_ITEMS = 20000;
const NUTS = ["kcal", "protein", "carbs", "fat", "sugar", "fiber", "satfat", "salt"];
const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "");

function clean(f) {
  if (!f || typeof f !== "object") return null;
  const name = String(f.name || "").trim().slice(0, 80);
  const brand = String(f.brand || "").trim().slice(0, 40);
  const code = String(f.code || "").replace(/\D/g, "").slice(0, 14);
  const basis = ["100g", "100ml", "portion"].includes(f.basis) ? f.basis : "100g";
  if (name.length < 2) return null;
  const n = {};
  for (const k of NUTS) {
    const v = Number(f.n && f.n[k]);
    if (f.n && f.n[k] !== undefined && f.n[k] !== null && f.n[k] !== "" && isFinite(v) && v >= 0 && v <= (k === "kcal" ? 1000 : 100)) n[k] = Math.round(v * 10) / 10;
  }
  if (n.kcal === undefined) return null;
  const psize = Number(f.psize);
  return {
    name, brand, code, basis, n,
    psize: basis !== "portion" && isFinite(psize) && psize > 0 && psize < 5000 ? Math.round(psize) : null,
    plabel: basis === "portion" ? String(f.plabel || "").slice(0, 40) : "",
    t: Date.now(),
  };
}

export default async (req) => {
  const store = getStore("kalorientracker-community");
  const headers = { "content-type": "application/json", "cache-control": "no-store" };
  if (req.method === "GET") {
    const v = await store.get("foods");
    return new Response(v || "{}", { headers });
  }
  if (req.method === "POST") {
    let body;
    try { body = JSON.parse(await req.text()); } catch { return new Response("Kein JSON", { status: 400 }); }
    const list = (Array.isArray(body) ? body : [body]).slice(0, 50).map(clean).filter(Boolean);
    if (!list.length) return new Response('{"ok":true,"added":0}', { headers });
    for (let attempt = 0; attempt < 3; attempt++) {
      const cur = JSON.parse((await store.get("foods")) || "{}");
      for (const f of list) {
        const key = f.code ? "c" + f.code : "n" + norm(f.name + " " + f.brand).slice(0, 60);
        cur[key] = f;
      }
      const keys = Object.keys(cur);
      if (keys.length > MAX_ITEMS) keys.sort((a, b) => cur[a].t - cur[b].t).slice(0, keys.length - MAX_ITEMS).forEach((k) => delete cur[k]);
      try { await store.set("foods", JSON.stringify(cur)); return new Response(JSON.stringify({ ok: true, added: list.length }), { headers }); }
      catch (e) { if (attempt === 2) throw e; }
    }
  }
  return new Response("Nicht erlaubt", { status: 405 });
};

export const config = { path: "/api/community" };

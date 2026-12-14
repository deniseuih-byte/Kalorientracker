// Cloud-Sicherung für den Kalorientracker.
// Jedes Handy hat einen eigenen, zufälligen Wiederherstellungs-Code. Nur wer den Code kennt, kann die Daten lesen.
import { getStore } from "@netlify/blobs";

const KEY = /^[a-z0-9]{24,64}$/;
const MAX = 4_000_000; // 4 MB pro Person

export default async (req) => {
  const url = new URL(req.url);
  const key = (url.searchParams.get("k") || "").toLowerCase();
  if (!KEY.test(key)) return new Response("Ungültiger Code", { status: 400 });
  const store = getStore("kalorientracker");
  const headers = { "content-type": "application/json", "cache-control": "no-store" };

  if (req.method === "GET") {
    const v = await store.get(key);
    return new Response(v || "null", { headers });
  }
  if (req.method === "PUT") {
    const body = await req.text();
    if (body.length > MAX) return new Response("Zu groß", { status: 413 });
    let data;
    try { data = JSON.parse(body); } catch { return new Response("Kein JSON", { status: 400 }); }
    if (!data || typeof data !== "object" || Array.isArray(data)) return new Response("Ungültig", { status: 400 });
    await store.set(key, body);
    return new Response('{"ok":true}', { headers });
  }
  return new Response("Nicht erlaubt", { status: 405 });
};

export const config = { path: "/api/sync" };

import { getStore } from "@netlify/blobs";

export const CATEGORIES = [
  { id_kategori: 1, nama_kategori: "Elektronik" },
  { id_kategori: 2, nama_kategori: "Tas" },
  { id_kategori: 3, nama_kategori: "Dompet" },
  { id_kategori: 4, nama_kategori: "Pakaian" },
  { id_kategori: 5, nama_kategori: "Aksesori" },
  { id_kategori: 6, nama_kategori: "Dokumen" },
  { id_kategori: 7, nama_kategori: "Lainnya" }
];

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_PHOTO_TYPES = new Set(["image/jpeg", "image/png"]);

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

export function errorResponse(message, status = 400) {
  return jsonResponse({ success: false, message }, status);
}

export function getItemStore() {
  return getStore("lofo-items-v1");
}

export function getPhotoStore() {
  return getStore("lofo-photos-v1");
}

export async function listItems() {
  const store = getItemStore();
  const { blobs } = await store.list({ prefix: "item:" });
  const entries = await Promise.all(
    blobs.map(async ({ key }) => store.get(key, { type: "json" }))
  );
  return entries.filter(Boolean).sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
}

export function publicItem(item) {
  const { token_edit, ...visibleItem } = item;
  return visibleItem;
}

export function validItemInput(data) {
  const name = String(data.nama_barang ?? "").trim();
  const categoryId = Number(data.id_kategori);
  const description = String(data.deskripsi ?? "").trim();
  const location = String(data.lokasi_ditemukan ?? "").trim();
  const date = String(data.tanggal_ditemukan ?? "").trim();
  const contact = String(data.kontak_penemu ?? "").trim();

  if (!name || name.length > 100) {
    return { error: "Nama barang wajib diisi (maksimal 100 karakter)." };
  }
  if (!Number.isInteger(categoryId) || !CATEGORIES.some(item => item.id_kategori === categoryId)) {
    return { error: "Kategori barang tidak valid." };
  }
  if (!description || description.length > 3000) {
    return { error: "Deskripsi wajib diisi (maksimal 3000 karakter)." };
  }
  if (!location || location.length > 150) {
    return { error: "Lokasi wajib diisi (maksimal 150 karakter)." };
  }
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? new Date(`${date}T00:00:00.000Z`)
    : null;
  if (
    !parsedDate ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== date
  ) {
    return { error: "Tanggal ditemukan tidak valid." };
  }
  if (!contact || contact.length > 30) {
    return { error: "Kontak penemu wajib diisi (maksimal 30 karakter)." };
  }
  return {
    value: {
      nama_barang: name,
      id_kategori: categoryId,
      kategori: CATEGORIES.find(item => item.id_kategori === categoryId).nama_kategori,
      deskripsi: description,
      lokasi_ditemukan: location,
      tanggal_ditemukan: date,
      kontak_penemu: contact
    }
  };
}

export async function checkPostingRateLimit(ipAddress) {
  if (!ipAddress) {
    return false;
  }

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(ipAddress)
  );
  const ipKey = [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
  const store = getStore("lofo-rate-limits-v1");
  const key = `posting:${ipKey}`;
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const previous = await store.get(key, { type: "json" });
  const recent = Array.isArray(previous?.timestamps)
    ? previous.timestamps.filter(timestamp => now - timestamp < windowMs)
    : [];

  if (recent.length >= 3) {
    return false;
  }

  recent.push(now);
  await store.setJSON(key, { timestamps: recent });
  return true;
}

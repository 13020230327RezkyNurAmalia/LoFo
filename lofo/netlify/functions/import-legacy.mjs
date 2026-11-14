import {
  errorResponse,
  getItemStore,
  jsonResponse
} from "../lib/lofo.mjs";

const MAX_IMPORT_BYTES = 1_000_000;

export default async function handler(request) {
  if (request.method !== "POST") {
    return errorResponse("Method tidak diizinkan.", 405);
  }

  const secret = process.env.MIGRATION_SECRET || "";
  const authorization = request.headers.get("authorization") || "";
  if (!secret || authorization !== `Bearer ${secret}`) {
    return errorResponse("Not Found.", 404);
  }

  const rawBody = await request.arrayBuffer();
  if (rawBody.byteLength > MAX_IMPORT_BYTES) {
    return errorResponse("Berkas impor terlalu besar; impor dalam beberapa bagian.", 413);
  }

  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return errorResponse("JSON impor tidak valid.");
  }
  const rows = Array.isArray(payload)
    ? payload
    : payload && Array.isArray(payload.items)
      ? payload.items
      : null;
  if (!Array.isArray(rows) || rows.length > 250) {
    return errorResponse("Data impor harus berupa array sampai 250 barang.");
  }

  const store = getItemStore();
  let imported = 0;
  let skipped = 0;
  for (const row of rows) {
    const id = String(row.id_barang ?? "").trim();
    const token = String(row.token_edit ?? "").trim();
    const photoName = String(row.foto ?? "").trim();
    if (
      !/^\d{1,20}$/.test(id) ||
      !/^\d{6,12}$/.test(token) ||
      (photoName !== "" && !/^[A-Za-z0-9._-]{1,120}$/.test(photoName))
    ) {
      return errorResponse(`Data barang ${id || "(tanpa ID)"} tidak valid.`);
    }
    const item = {
      id_barang: id,
      nama_barang: String(row.nama_barang ?? "").slice(0, 100),
      id_kategori: Number(row.id_kategori),
      kategori: String(row.kategori ?? row.nama_kategori ?? "Lainnya").slice(0, 100),
      deskripsi: String(row.deskripsi ?? "").slice(0, 3000),
      lokasi_ditemukan: String(row.lokasi_ditemukan ?? "").slice(0, 150),
      tanggal_ditemukan: String(row.tanggal_ditemukan ?? ""),
      kontak_penemu: String(row.kontak_penemu ?? "").slice(0, 30),
      status: row.status === "Sudah Dikembalikan" ? row.status : "Belum Diambil",
      created_at: String(row.created_at ?? new Date().toISOString()),
      token_edit: token,
      foto: photoName ? `/uploads/${encodeURIComponent(photoName)}` : ""
    };
    if (
      !item.nama_barang ||
      !Number.isInteger(item.id_kategori) ||
      !item.deskripsi ||
      !item.lokasi_ditemukan ||
      !item.tanggal_ditemukan ||
      !item.kontak_penemu
    ) {
      return errorResponse(`Data barang ${id} tidak lengkap.`);
    }

    const result = await store.setJSON(`item:${id}`, item, { onlyIfNew: true });
    if (result.modified) {
      imported++;
    } else {
      skipped++;
    }
  }

  return jsonResponse({
    success: true,
    message: "Impor data lama selesai.",
    imported,
    skipped
  });
}

export const config = { path: "/api/import-legacy" };

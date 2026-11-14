import { createHash, timingSafeEqual } from "node:crypto";
import {
  errorResponse,
  getItemStore,
  jsonResponse
} from "../lib/lofo.mjs";

function tokensMatch(left, right) {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export default async function handler(request) {
  if (request.method !== "POST") {
    return errorResponse("Request harus menggunakan method POST.", 405);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Data permintaan tidak valid.");
  }

  const id = String(form.get("id_barang") || "").trim();
  const token = String(form.get("token_edit") || "").trim();
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id) || !/^\d{6,12}$/.test(token)) {
    return errorResponse("ID barang dan kode pengelolaan wajib valid.");
  }

  try {
    const store = getItemStore();
    const key = `item:${id}`;
    const item = await store.get(key, { type: "json" });
    if (!item || !tokensMatch(String(item.token_edit || ""), token)) {
      return errorResponse("Kode pengelolaan salah atau barang tidak ditemukan.", 403);
    }

    if (item.status === "Sudah Dikembalikan") {
      return jsonResponse({
        success: true,
        message: "Barang sudah ditandai dikembalikan."
      });
    }

    item.status = "Sudah Dikembalikan";
    await store.setJSON(key, item);
    return jsonResponse({
      success: true,
      message: "Status barang berhasil diubah menjadi sudah dikembalikan."
    });
  } catch (error) {
    console.error("Gagal mengubah status barang:", error);
    return errorResponse("Terjadi kesalahan saat mengubah status barang.", 500);
  }
}

export const config = { path: "/api/update-status" };

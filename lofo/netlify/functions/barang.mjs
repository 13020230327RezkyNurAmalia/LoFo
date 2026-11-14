import { errorResponse, jsonResponse, listItems, publicItem } from "../lib/lofo.mjs";

export default async function handler(request) {
  if (request.method !== "GET") {
    return errorResponse("Method tidak diizinkan.", 405);
  }

  try {
    const items = await listItems();
    return jsonResponse({ success: true, data: items.map(publicItem) });
  } catch (error) {
    console.error("Gagal memuat barang:", error);
    return errorResponse("Data barang gagal dimuat.", 500);
  }
}

export const config = { path: "/api/barang" };

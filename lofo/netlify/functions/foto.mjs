import { errorResponse, getPhotoStore } from "../lib/lofo.mjs";

export default async function handler(request) {
  if (request.method !== "GET") {
    return errorResponse("Method tidak diizinkan.", 405);
  }

  const id = new URL(request.url).searchParams.get("id") || "";
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) {
    return errorResponse("Foto tidak ditemukan.", 404);
  }

  try {
    const store = getPhotoStore();
    const result = await store.getWithMetadata(`photo:${id}`, { type: "blob" });
    if (!result) {
      return errorResponse("Foto tidak ditemukan.", 404);
    }
    const contentType = result.metadata?.contentType;
    if (!["image/jpeg", "image/png"].includes(contentType)) {
      return errorResponse("Format foto tidak valid.", 415);
    }
    return new Response(result.data, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400"
      }
    });
  } catch (error) {
    console.error("Gagal memuat foto:", error);
    return errorResponse("Foto gagal dimuat.", 500);
  }
}

export const config = { path: "/api/foto" };

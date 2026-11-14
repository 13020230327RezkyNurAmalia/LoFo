import { CATEGORIES, errorResponse, jsonResponse } from "../lib/lofo.mjs";

export default function handler(request) {
  if (request.method !== "GET") {
    return errorResponse("Method tidak diizinkan.", 405);
  }
  return jsonResponse({ success: true, data: CATEGORIES });
}

export const config = { path: "/api/kategori" };

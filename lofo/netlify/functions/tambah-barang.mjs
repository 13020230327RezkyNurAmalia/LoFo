import { randomInt, randomUUID } from "node:crypto";
import {
  ALLOWED_PHOTO_TYPES,
  checkPostingRateLimit,
  errorResponse,
  getItemStore,
  getPhotoStore,
  jsonResponse,
  MAX_PHOTO_BYTES,
  validItemInput
} from "../lib/lofo.mjs";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function telegramMessage(item, detailUrl) {
  const description = item.deskripsi.length > 140
    ? `${item.deskripsi.slice(0, 137)}...`
    : item.deskripsi;
  return [
    "<b>🔔 BARANG TEMUAN BARU</b>",
    "",
    `<b>Nama Barang:</b> ${escapeHtml(item.nama_barang)}`,
    `<b>Kategori:</b> ${escapeHtml(item.kategori)}`,
    `<b>Lokasi:</b> ${escapeHtml(item.lokasi_ditemukan)}`,
    `<b>Tanggal:</b> ${escapeHtml(item.tanggal_ditemukan)}`,
    `<b>Deskripsi:</b> ${escapeHtml(description)}`,
    `<b>Kontak:</b> ${escapeHtml(item.kontak_penemu)}`,
    "",
    `<a href="${escapeHtml(detailUrl)}">Lihat Detail Barang</a>`
  ].join("\n");
}

async function telegramCall(token, method, fields, photo) {
  let body;
  if (photo) {
    body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      body.append(key, value);
    }
    body.append(
      "photo",
      photo,
      photo.type === "image/png" ? "barang.png" : "barang.jpg"
    );
  } else {
    body = JSON.stringify(fields);
  }

  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: photo ? undefined : { "Content-Type": "application/json" },
    body,
    signal: AbortSignal.timeout(20_000)
  });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Telegram mengembalikan respons yang tidak valid.");
  }
  if (!response.ok || result.ok !== true) {
    throw new Error(result.description || `Telegram ${method} gagal.`);
  }
}

async function sendToGroup(chatId, item, detailUrl, photo, token) {
  const caption = telegramMessage(item, detailUrl);
  if (photo) {
    try {
      await telegramCall(token, "sendPhoto", {
        chat_id: chatId,
        caption,
        parse_mode: "HTML"
      }, photo);
      return { success: true };
    } catch (error) {
      console.warn("Telegram sendPhoto gagal; mencoba pesan teks:", error.message);
    }
  }

  try {
    await telegramCall(token, "sendMessage", {
      chat_id: chatId,
      text: caption,
      parse_mode: "HTML",
      disable_web_page_preview: false
    });
    return { success: true };
  } catch (error) {
    return { success: false, message: error.message };
  }
}

async function notifyGroups(item, detailUrl, photo) {
  const token = process.env.BOT_TOKEN || "";
  const configuredIds = process.env.TELEGRAM_GROUP_IDS ||
    "-5465907437,-5504367241";
  const groupIds = [...new Set(configuredIds.split(/[,\r\n]+/).map(id => id.trim()).filter(Boolean))];
  if (!token) {
    throw new Error("BOT_TOKEN belum dikonfigurasi di Netlify.");
  }
  if (groupIds.length === 0 || groupIds.some(id => !/^-\d{5,20}$/.test(id))) {
    throw new Error("TELEGRAM_GROUP_IDS tidak valid.");
  }

  const results = await Promise.all(groupIds.map(chatId =>
    sendToGroup(chatId, item, detailUrl, photo, token)
  ));
  const sent = results.filter(result => result.success).length;
  const failed = results.length - sent;
  return {
    sent,
    failed,
    errors: results.flatMap((result, index) =>
      result.success ? [] : [{ chat_id: groupIds[index], message: result.message }]
    )
  };
}

export default async function handler(request, context) {
  if (request.method !== "POST") {
    return errorResponse("Request harus menggunakan method POST.", 405);
  }

  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return errorResponse("Origin tidak diizinkan.", 403);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("Formulir tidak valid.");
  }
  if (String(form.get("website") || "").trim()) {
    return errorResponse("Permintaan tidak valid.", 400);
  }

  const input = validItemInput({
    nama_barang: form.get("nama_barang"),
    id_kategori: form.get("id_kategori"),
    deskripsi: form.get("deskripsi"),
    lokasi_ditemukan: form.get("lokasi_ditemukan"),
    tanggal_ditemukan: form.get("tanggal_ditemukan"),
    kontak_penemu: form.get("kontak_penemu")
  });
  if (input.error) {
    return errorResponse(input.error);
  }

  const photo = form.get("foto_barang");
  if (!(photo instanceof File) || photo.size === 0) {
    return errorResponse("Foto barang wajib diunggah.");
  }
  if (photo.size > MAX_PHOTO_BYTES) {
    return errorResponse("Ukuran foto maksimal 5 MB.");
  }
  if (!ALLOWED_PHOTO_TYPES.has(photo.type)) {
    return errorResponse("Foto harus berformat JPG, JPEG, atau PNG.");
  }

  const bytes = new Uint8Array(await photo.arrayBuffer());
  const signature = photo.type === "image/jpeg"
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9
    : bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (!signature) {
    return errorResponse("Isi file tidak sesuai dengan format foto.");
  }

  try {
    const allowed = await checkPostingRateLimit(context.ip);
    if (!allowed) {
      return errorResponse("Terlalu banyak percobaan. Coba lagi beberapa menit.", 429);
    }

    const id = randomUUID();
    const tokenEdit = randomInt(100_000_000, 9_999_999_999).toString();
    const createdAt = new Date().toISOString();
    const item = {
      id_barang: id,
      ...input.value,
      status: "Belum Diambil",
      created_at: createdAt,
      token_edit: tokenEdit,
      foto: `/api/foto?id=${encodeURIComponent(id)}`,
      foto_mime: photo.type
    };

    const photoStore = getPhotoStore();
    const photoStored = await photoStore.set(`photo:${id}`, photo, {
      onlyIfNew: true,
      metadata: { contentType: photo.type }
    });
    if (!photoStored.modified) {
      throw new Error("ID foto bertabrakan; silakan kirim ulang.");
    }
    try {
      const itemStored = await getItemStore().setJSON(`item:${id}`, item, {
        onlyIfNew: true
      });
      if (!itemStored.modified) {
        throw new Error("ID barang bertabrakan; silakan kirim ulang.");
      }
    } catch (error) {
      await photoStore.delete(`photo:${id}`);
      throw error;
    }

    const siteUrl = process.env.URL || new URL(request.url).origin;
    const detailUrl = new URL(
      `/detail-barang.html?id=${encodeURIComponent(id)}`,
      siteUrl
    ).href;
    let delivery = { sent: 0, failed: 0, errors: [] };
    let telegramMessageText = "";
    try {
      delivery = await notifyGroups(item, detailUrl, photo);
      if (delivery.sent === 0) {
        telegramMessageText = delivery.errors.map(error => error.message).join("; ");
      } else if (delivery.failed > 0) {
        telegramMessageText = `Terkirim ke ${delivery.sent} grup, gagal di ${delivery.failed} grup.`;
      }
    } catch (error) {
      console.error("Barang tersimpan tetapi notifikasi Telegram gagal:", error);
      telegramMessageText = error.message;
    }

    const telegramStatus = delivery.sent === 0
      ? "failed"
      : delivery.failed > 0
        ? "partial"
        : "sent";
    return jsonResponse({
      success: true,
      message: "Barang berhasil diposting.",
      data: {
        id_barang: id,
        nama_barang: item.nama_barang,
        nama_file: "",
        telegram_payload: null,
        telegram_terkirim: telegramStatus === "sent",
        telegram_status: telegramStatus,
        telegram_pesan: telegramMessageText,
        telegram_sent: delivery.sent,
        telegram_failed: delivery.failed,
        token_edit: tokenEdit,
        kode_pengelolaan: tokenEdit
      }
    });
  } catch (error) {
    console.error("Gagal menyimpan posting:", error);
    return errorResponse("Barang gagal disimpan. Coba lagi nanti.", 500);
  }
}

export const config = { path: "/api/tambah-barang" };

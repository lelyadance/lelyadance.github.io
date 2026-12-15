const CATEGORIES = [
  ["lesson", "Занятия"],
  ["performance", "Выступления"],
  ["creative", "Фотопроекты"],
  ["team", "Команда"],
  ["other", "Другое"]
];

const json = (data, status, extra) => new Response(JSON.stringify(data), {
  status: status || 200,
  headers: Object.assign({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  }, extra || {})
});

const telegram = async (env, method, payload) => {
  const response = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/" + method, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error("Telegram API: " + (result.description || response.status));
  return result.result;
};

const sendMessage = (env, chatId, text, replyMarkup) => telegram(env, "sendMessage", {
  chat_id: chatId,
  text,
  reply_markup: replyMarkup,
  disable_web_page_preview: true
});

const answerCallback = (env, callbackId, text) => telegram(env, "answerCallbackQuery", {
  callback_query_id: callbackId,
  text: text || ""
});

const sendStoredPhoto = async (env, chatId, photo) => {
  const object = await env.PHOTOS.get(photo.object_key);
  if (!object) throw new Error("Файл фотографии не найден в хранилище.");
  const category = CATEGORIES.find(item => item[0] === photo.category);
  const caption = (category ? category[1] + (photo.caption ? " · " + photo.caption : "") : photo.caption).slice(0, 1000);
  const form = new FormData();
  form.set("chat_id", String(chatId));
  form.append("photo", new Blob([await object.arrayBuffer()], { type: photo.mime_type }), "lelya-photo");
  form.set("caption", caption);
  form.set("reply_markup", JSON.stringify(keyboard([[{ text: "Удалить фотографию", callback_data: "delete:" + photo.id }]])));
  const response = await fetch("https://api.telegram.org/bot" + env.TELEGRAM_BOT_TOKEN + "/sendPhoto", { method: "POST", body: form });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error("Telegram API: " + (result.description || response.status));
};

const isAdmin = (env, userId) => {
  const allowed = String(env.ADMIN_TELEGRAM_IDS || "").split(",").map(value => value.trim()).filter(Boolean);
  return allowed.includes(String(userId));
};

const keyboard = rows => ({ inline_keyboard: rows });

const categoryKeyboard = id => keyboard([
  CATEGORIES.slice(0, 2).map(item => ({ text: item[1], callback_data: "cat:" + id + ":" + item[0] })),
  CATEGORIES.slice(2, 4).map(item => ({ text: item[1], callback_data: "cat:" + id + ":" + item[0] })),
  [{ text: CATEGORIES[4][1], callback_data: "cat:" + id + ":other" }],
  [{ text: "Отменить", callback_data: "cancel:" + id }]
]);

const confirmKeyboard = id => keyboard([
  [{ text: "Проверено — опубликовать", callback_data: "publish:" + id }],
  [{ text: "Отменить", callback_data: "cancel:" + id }]
]);

const safeError = error => String(error && error.message ? error.message : error).slice(0, 300);

async function saveIncomingPhoto(env, message) {
  const photos = message.photo || [];
  const best = photos[photos.length - 1];
  if (!best || !best.file_id) throw new Error("Не удалось определить фотографию.");
  const fileInfo = await telegram(env, "getFile", { file_id: best.file_id });
  if (!fileInfo.file_path) throw new Error("Telegram не вернул путь к файлу.");
  const fileResponse = await fetch("https://api.telegram.org/file/bot" + env.TELEGRAM_BOT_TOKEN + "/" + fileInfo.file_path);
  if (!fileResponse.ok) throw new Error("Не удалось скачать фотографию из Telegram.");
  const mimeType = (fileResponse.headers.get("content-type") || "image/jpeg").split(";")[0].toLowerCase();
  const extensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  if (!extensions[mimeType]) throw new Error("Поддерживаются только JPG, PNG и WebP.");
  const buffer = await fileResponse.arrayBuffer();
  if (buffer.byteLength > 9 * 1024 * 1024) throw new Error("Файл больше 9 МБ. Отправь фото как обычное сжатое изображение.");
  const id = crypto.randomUUID();
  const objectKey = "photos/" + id + "." + extensions[mimeType];
  await env.PHOTOS.put(objectKey, buffer, {
    httpMetadata: { contentType: mimeType, cacheControl: "public, max-age=86400" },
    customMetadata: { photoId: id }
  });
  await env.DB.prepare(
    "INSERT INTO photos (id, object_key, mime_type, category, caption, status, created_at) VALUES (?, ?, ?, ?, ?, 'draft', ?)"
  ).bind(id, objectKey, mimeType, "other", "", new Date().toISOString()).run();
  return id;
}

async function clearDraft(env, id, userId) {
  const row = await env.DB.prepare("SELECT object_key FROM photos WHERE id = ? AND status = 'draft'").bind(id).first();
  if (row) await env.PHOTOS.delete(row.object_key);
  await env.DB.prepare("UPDATE photos SET status = 'deleted' WHERE id = ? AND status = 'draft'").bind(id).run();
  await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_user_id = ? AND draft_photo_id = ?").bind(String(userId), id).run();
}

async function setSession(env, userId, photoId) {
  await env.DB.prepare(
    "INSERT INTO admin_sessions (telegram_user_id, draft_photo_id, updated_at) VALUES (?, ?, ?) ON CONFLICT(telegram_user_id) DO UPDATE SET draft_photo_id = excluded.draft_photo_id, updated_at = excluded.updated_at"
  ).bind(String(userId), photoId, new Date().toISOString()).run();
}

async function publishPhoto(env, id, userId) {
  const row = await env.DB.prepare("SELECT id FROM photos WHERE id = ? AND status = 'draft'").bind(id).first();
  if (!row) return false;
  await env.DB.prepare("UPDATE photos SET status = 'published', published_at = ? WHERE id = ? AND status = 'draft'")
    .bind(new Date().toISOString(), id).run();
  await env.DB.prepare("DELETE FROM admin_sessions WHERE telegram_user_id = ? AND draft_photo_id = ?").bind(String(userId), id).run();
  return true;
}

async function handlePhoto(env, message) {
  const chatId = message.chat.id;
  const id = await saveIncomingPhoto(env, message);
  await sendMessage(env, chatId,
    "Фото получено. Выбери, в какой раздел галереи его добавить:",
    categoryKeyboard(id)
  );
}

async function handleText(env, message) {
  const chatId = message.chat.id;
  const userId = String(message.from.id);
  const text = String(message.text || "").trim();

  if (text === "/start" || text === "/help") {
    await sendMessage(env, chatId,
      "Менеджер фотографий LELYA DANCE\n\nОтправь фотографию — я помогу добавить её на сайт.\n\n/photos — опубликованные фото и удаление\n/cancel — отменить текущую подготовку\n\nПубликация выполняется только после твоего подтверждения."
    );
    return;
  }

  if (text === "/photos") {
    const result = await env.DB.prepare(
      "SELECT id, object_key, mime_type, category, caption, published_at FROM photos WHERE status = 'published' ORDER BY published_at DESC LIMIT 10"
    ).all();
    if (!result.results.length) {
      await sendMessage(env, chatId, "Пока нет опубликованных фотографий.");
      return;
    }
    await sendMessage(env, chatId, "Последние опубликованные фотографии (до 10):");
    for (const photo of result.results) {
      await sendStoredPhoto(env, chatId, photo);
    }
    return;
  }

  if (text === "/cancel") {
    const session = await env.DB.prepare("SELECT draft_photo_id FROM admin_sessions WHERE telegram_user_id = ?").bind(userId).first();
    if (session) await clearDraft(env, session.draft_photo_id, userId);
    await sendMessage(env, chatId, session ? "Подготовка фотографии отменена." : "Нет активной подготовки фотографии.");
    return;
  }

  const session = await env.DB.prepare("SELECT draft_photo_id FROM admin_sessions WHERE telegram_user_id = ?").bind(userId).first();
  if (!session) {
    await sendMessage(env, chatId, "Сначала отправь фотографию. Команда /help покажет доступные действия.");
    return;
  }

  if (text.length > 240) {
    await sendMessage(env, chatId, "Подпись слишком длинная. Максимум — 240 символов.");
    return;
  }

  await env.DB.prepare("UPDATE photos SET caption = ? WHERE id = ? AND status = 'draft'")
    .bind(text, session.draft_photo_id).run();
  await sendMessage(env, chatId,
    "Подпись сохранена. Перед публикацией проверь, что действующее соглашение родителей разрешает размещение этой фотографии на публичном сайте студии.",
    confirmKeyboard(session.draft_photo_id)
  );
}

async function handleCallback(env, callback) {
  const userId = String(callback.from.id);
  const chatId = callback.message && callback.message.chat ? callback.message.chat.id : callback.from.id;
  const data = String(callback.data || "").split(":");
  const action = data[0];
  const id = data[1];

  if (action === "cat" && id) {
    const category = data[2];
    if (!CATEGORIES.some(item => item[0] === category)) {
      await answerCallback(env, callback.id, "Неизвестная категория.");
      return;
    }
    const row = await env.DB.prepare("SELECT id FROM photos WHERE id = ? AND status = 'draft'").bind(id).first();
    if (!row) {
      await answerCallback(env, callback.id, "Черновик уже недоступен.");
      return;
    }
    await env.DB.prepare("UPDATE photos SET category = ? WHERE id = ?").bind(category, id).run();
    await setSession(env, userId, id);
    await answerCallback(env, callback.id, "Категория выбрана.");
    await sendMessage(env, chatId,
      "Теперь отправь подпись к фотографии одним сообщением. Если подпись не нужна, отправь /skip. Отмена — /cancel.",
    );
    return;
  }

  if (action === "cancel" && id) {
    await clearDraft(env, id, userId);
    await answerCallback(env, callback.id, "Фотография отменена.");
    await sendMessage(env, chatId, "Черновик удалён и не будет опубликован.");
    return;
  }

  if (action === "publish" && id) {
    const published = await publishPhoto(env, id, userId);
    await answerCallback(env, callback.id, published ? "Опубликовано!" : "Черновик уже недоступен.");
    await sendMessage(env, chatId, published
      ? "Готово! Фотография опубликована в галерее сайта."
      : "Не удалось опубликовать: черновик не найден.");
    return;
  }

  if (action === "delete" && id) {
    const row = await env.DB.prepare("SELECT object_key FROM photos WHERE id = ? AND status = 'published'").bind(id).first();
    if (!row) {
      await answerCallback(env, callback.id, "Фотография уже удалена.");
      return;
    }
    await env.PHOTOS.delete(row.object_key);
    await env.DB.prepare("UPDATE photos SET status = 'deleted' WHERE id = ?").bind(id).run();
    await answerCallback(env, callback.id, "Фотография удалена.");
    await sendMessage(env, chatId, "Фотография удалена из галереи. На сайте она исчезнет после обновления кэша.");
    return;
  }

  await answerCallback(env, callback.id, "Неизвестное действие.");
}

async function handleWebhook(request, env) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET || !env.ADMIN_TELEGRAM_IDS) {
    return json({ error: "Bot is not configured" }, 503);
  }
  if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.TELEGRAM_WEBHOOK_SECRET) {
    return json({ error: "Unauthorized" }, 401);
  }
  const update = await request.json();
  try {
    if (update.callback_query) {
      if (update.callback_query.message && update.callback_query.message.chat.type !== "private") {
        await answerCallback(env, update.callback_query.id, "Используй бота в личных сообщениях.");
        return json({ ok: true });
      }
      if (!isAdmin(env, update.callback_query.from.id)) {
        await answerCallback(env, update.callback_query.id, "Нет доступа.");
        return json({ ok: true });
      }
      await handleCallback(env, update.callback_query);
    } else if (update.message) {
      if (update.message.chat && update.message.chat.type !== "private") return json({ ok: true });
      if (!isAdmin(env, update.message.from && update.message.from.id)) {
        return json({ ok: true });
      }
      if (update.message.photo) {
        await handlePhoto(env, update.message);
      } else if (update.message.text) {
        const text = update.message.text.trim();
        if (text === "/skip") {
          const userId = String(update.message.from.id);
          const session = await env.DB.prepare("SELECT draft_photo_id FROM admin_sessions WHERE telegram_user_id = ?").bind(userId).first();
          if (!session) {
            await sendMessage(env, update.message.chat.id, "Нет фотографии, ожидающей подпись.");
          } else {
            await env.DB.prepare("UPDATE photos SET caption = '' WHERE id = ? AND status = 'draft'").bind(session.draft_photo_id).run();
            await sendMessage(env, update.message.chat.id,
              "Публикуем без подписи? Проверь, что действующее соглашение родителей разрешает размещение этой фотографии на публичном сайте студии.",
              confirmKeyboard(session.draft_photo_id)
            );
          }
        } else {
          await handleText(env, update.message);
        }
      }
    }
  } catch (error) {
    console.error("Telegram update failed", safeError(error));
    const chatId = update.message && update.message.chat ? update.message.chat.id :
      update.callback_query && update.callback_query.message ? update.callback_query.message.chat.id : null;
    if (chatId) {
      try { await sendMessage(env, chatId, "Не удалось обработать действие: " + safeError(error)); } catch (_) {}
    }
  }
  return json({ ok: true });
}

async function publicPhotos(env) {
  const result = await env.DB.prepare(
    "SELECT id, category, caption, published_at FROM photos WHERE status = 'published' ORDER BY published_at DESC LIMIT 100"
  ).all();
  const origin = env.PUBLIC_SITE_ORIGIN || "https://lelyadance.github.io";
  return json({
    photos: result.results.map(photo => ({
      id: photo.id,
      category: photo.category,
      caption: photo.caption,
      createdAt: photo.published_at,
      url: "/media/" + photo.id
    }))
  }, 200, {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, OPTIONS",
    "access-control-allow-headers": "Content-Type",
    "cache-control": "public, max-age=60, s-maxage=300"
  });
}

async function media(request, env, id) {
  const row = await env.DB.prepare(
    "SELECT object_key, mime_type FROM photos WHERE id = ? AND status = 'published'"
  ).bind(id).first();
  if (!row) return new Response("Not found", { status: 404 });
  const object = await env.PHOTOS.get(row.object_key);
  if (!object) return new Response("Not found", { status: 404 });
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("content-type", row.mime_type);
  headers.set("cache-control", "public, max-age=3600, s-maxage=86400");
  headers.set("x-content-type-options", "nosniff");
  headers.set("access-control-allow-origin", env.PUBLIC_SITE_ORIGIN || "https://lelyadance.github.io");
  return new Response(request.method === "HEAD" ? null : object.body, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS" && url.pathname === "/api/photos") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": env.PUBLIC_SITE_ORIGIN || "https://lelyadance.github.io",
          "access-control-allow-methods": "GET, OPTIONS",
          "access-control-allow-headers": "Content-Type",
          "access-control-max-age": "86400"
        }
      });
    }
    if (request.method === "GET" && url.pathname === "/api/photos") {
      return publicPhotos(env);
    }
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/media/")) {
      const id = url.pathname.slice("/media/".length);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
      return media(request, env, id);
    }
    if (request.method === "POST" && url.pathname === "/telegram/webhook") {
      return handleWebhook(request, env);
    }
    if (url.pathname === "/health") return json({ ok: true, service: "lelya-photo-manager" });
    return new Response("Not found", { status: 404 });
  }
};

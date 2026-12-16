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

const ownerIds = env => String(env.ADMIN_TELEGRAM_IDS || "").split(",").map(value => value.trim()).filter(Boolean);
const isOwner = (env, userId) => ownerIds(env).includes(String(userId));

async function isAdmin(env, userId) {
  if (isOwner(env, userId)) return true;
  const row = await env.DB.prepare(
    "SELECT telegram_user_id FROM photo_admins WHERE telegram_user_id = ? AND status = 'active'"
  ).bind(String(userId)).first();
  return Boolean(row);
}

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
const adminRequestKeyboard = userId => keyboard([[
  { text: "Одобрить", callback_data: "admin:approve:" + userId },
  { text: "Отклонить", callback_data: "admin:reject:" + userId }
]]);

async function handleAccessRequest(env, message) {
  const user = message.from || {};
  const userId = String(user.id);
  const existing = await env.DB.prepare("SELECT status FROM photo_admins WHERE telegram_user_id = ?").bind(userId).first();
  if (existing && existing.status === "pending") {
    await sendMessage(env, message.chat.id, "Твой запрос уже отправлен владельцу студии. Дождись подтверждения.");
    return;
  }
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO photo_admins (telegram_user_id, username, first_name, status, created_at, updated_at) VALUES (?, ?, ?, 'pending', ?, ?) ON CONFLICT(telegram_user_id) DO UPDATE SET username = excluded.username, first_name = excluded.first_name, status = 'pending', updated_at = excluded.updated_at"
  ).bind(userId, user.username || null, user.first_name || null, now, now).run();

  await sendMessage(env, message.chat.id, "Запрос на доступ отправлен владельцу LELYA DANCE. После одобрения ты сможешь отправлять фотографии боту.");
  const displayName = [user.first_name, user.last_name].filter(Boolean).join(" ") || "Без имени";
  const username = user.username ? "@" + user.username : "не указан";
  const notice = "Новый запрос на доступ к фотогалерее LELYA DANCE\n\nИмя: " + displayName +
    "\nUsername: " + username + "\nTelegram ID: " + userId;
  for (const ownerId of ownerIds(env)) {
    try { await sendMessage(env, ownerId, notice, adminRequestKeyboard(userId)); }
    catch (error) { console.error("Could not notify gallery owner", safeError(error)); }
  }
}

async function handleAdmins(env, chatId) {
  const result = await env.DB.prepare(
    "SELECT telegram_user_id, username, first_name, status FROM photo_admins WHERE status IN ('pending', 'active') ORDER BY CASE status WHEN 'pending' THEN 0 ELSE 1 END, created_at ASC"
  ).all();
  if (!result.results.length) {
    await sendMessage(env, chatId, "Дополнительных администраторов пока нет. Попроси человека открыть бота и отправить /start.");
    return;
  }
  const buttons = [];
  const lines = ["Управление доступом к фотогалерее:", ""];
  for (const admin of result.results) {
    const name = admin.username ? "@" + admin.username : (admin.first_name || "Без имени");
    const status = admin.status === "pending" ? "ОЖИДАЕТ ОДОБРЕНИЯ" : "АДМИНИСТРАТОР";
    lines.push(name + " · " + status + " · ID " + admin.telegram_user_id);
    if (admin.status === "pending") {
      buttons.push([
        { text: "Одобрить " + name.slice(0, 18), callback_data: "admin:approve:" + admin.telegram_user_id },
        { text: "Отклонить", callback_data: "admin:reject:" + admin.telegram_user_id }
      ]);
    } else {
      buttons.push([{ text: "Удалить " + name.slice(0, 24), callback_data: "admin:remove:" + admin.telegram_user_id }]);
    }
  }
  await sendMessage(env, chatId, lines.join("\n"), keyboard(buttons));
}

async function handleAdminCallback(env, callback) {
  const parts = String(callback.data || "").split(":");
  const action = parts[1], targetId = parts[2];
  if (!["approve", "reject", "remove"].includes(action) || !/^\d{1,20}$/.test(targetId || "")) {
    await answerCallback(env, callback.id, "Некорректная команда.");
    return;
  }
  const target = await env.DB.prepare(
    "SELECT telegram_user_id, username, first_name, status FROM photo_admins WHERE telegram_user_id = ?"
  ).bind(targetId).first();
  if (!target || (action === "approve" && target.status !== "pending") ||
      (action === "remove" && target.status !== "active")) {
    await answerCallback(env, callback.id, "Запрос уже обработан или пользователь не найден.");
    return;
  }
  const nextStatus = action === "approve" ? "active" : "rejected";
  await env.DB.prepare("UPDATE photo_admins SET status = ?, updated_at = ? WHERE telegram_user_id = ?")
    .bind(nextStatus, new Date().toISOString(), targetId).run();
  const resultText = action === "approve" ? "Пользователь добавлен в администраторы." :
    action === "remove" ? "Доступ администратора отозван." : "Запрос отклонён.";
  await answerCallback(env, callback.id, resultText);
  try {
    await sendMessage(env, targetId, action === "approve"
      ? "Тебе выдан доступ администратора фотогалереи LELYA DANCE. Теперь можешь отправлять фотографии боту."
      : action === "remove"
        ? "Твой доступ администратора фотогалереи LELYA DANCE отозван."
        : "Запрос на доступ к фотогалерее LELYA DANCE отклонён.");
  } catch (error) { console.error("Could not notify gallery user", safeError(error)); }
  const name = target.username ? "@" + target.username : (target.first_name || targetId);
  await sendMessage(env, callback.message.chat.id, resultText + "\nПользователь: " + name);
  await handleAdmins(env, callback.message.chat.id);
}


const safeError = error => String(error && error.message ? error.message : error).slice(0, 300);

async function saveIncomingPhoto(env, message) {
  const photos = message.photo || [];
  const best = photos[photos.length - 1];
  if (!best || !best.file_id) throw new Error("Не удалось определить фотографию.");
  // Telegram's hosted Bot API currently permits downloading files up to 20 MB.
  if (best.file_size && best.file_size > 20 * 1024 * 1024) {
    throw new Error("Фотография превышает лимит Telegram Bot API для скачивания (20 МБ). Отправь её как обычное фото.");
  }
  const id = crypto.randomUUID();
  // object_key is retained as a legacy non-null database column from migration 0001.
  // No R2 bucket or object is used; the Telegram file_id is the source of truth.
  await env.DB.prepare(
    "INSERT INTO photos (id, object_key, mime_type, telegram_file_id, category, caption, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'draft', ?)"
  ).bind(id, "telegram:" + best.file_id, "image/jpeg", best.file_id, "other", "", new Date().toISOString()).run();
  return id;
}

async function clearDraft(env, id, userId) {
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

async function sendStoredPhoto(env, chatId, photo) {
  if (!photo.telegram_file_id) throw new Error("У фотографии нет Telegram file_id.");
  const category = CATEGORIES.find(item => item[0] === photo.category);
  const caption = (category ? category[1] + (photo.caption ? " · " + photo.caption : "") : photo.caption).slice(0, 1000);
  await telegram(env, "sendPhoto", {
    chat_id: chatId,
    photo: photo.telegram_file_id,
    caption,
    reply_markup: keyboard([[{ text: "Удалить фотографию", callback_data: "delete:" + photo.id }]])
  });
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
      "Менеджер фотографий LELYA DANCE\n\nОтправь фотографию — я помогу добавить её на сайт.\n\n/photos — опубликованные фото и удаление\n/cancel — отменить текущую подготовку\n/admins — управление администраторами (только владелец)\n\nПубликация выполняется только после твоего подтверждения."
    );
    return;
  }

  if (text === "/photos") {
    const result = await env.DB.prepare(
      "SELECT id, telegram_file_id, category, caption, published_at FROM photos WHERE status = 'published' ORDER BY published_at DESC LIMIT 10"
    ).all();
    if (!result.results.length) {
      await sendMessage(env, chatId, "Пока нет опубликованных фотографий.");
      return;
    }
    await sendMessage(env, chatId, "Последние опубликованные фотографии (до 10):");
    for (const photo of result.results) await sendStoredPhoto(env, chatId, photo);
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
      "Теперь отправь подпись к фотографии одним сообщением. Если подпись не нужна, отправь /skip. Отмена — /cancel."
    );
    return;
  }

  if (action === "cancel" && id) {
    await clearDraft(env, id, userId);
    await answerCallback(env, callback.id, "Фотография отменена.");
    await sendMessage(env, chatId, "Черновик отменён и не будет опубликован.");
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
    const result = await env.DB.prepare("UPDATE photos SET status = 'deleted' WHERE id = ? AND status = 'published'").bind(id).run();
    const deleted = result.meta ? result.meta.changes > 0 : true;
    await answerCallback(env, callback.id, deleted ? "Фотография удалена." : "Фотография уже удалена.");
    await sendMessage(env, chatId, deleted
      ? "Фотография удалена из галереи. Она больше не будет выдаваться сайту."
      : "Фотография уже была удалена.");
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
      const callback = update.callback_query;
      if (callback.message && callback.message.chat.type !== "private") {
        await answerCallback(env, callback.id, "Используй бота в личных сообщениях.");
        return json({ ok: true });
      }
      if (String(callback.data || "").startsWith("admin:")) {
        if (!isOwner(env, callback.from.id)) {
          await answerCallback(env, callback.id, "Управлять администраторами может только владелец.");
          return json({ ok: true });
        }
        await handleAdminCallback(env, callback);
      } else {
        if (!await isAdmin(env, callback.from.id)) {
          await answerCallback(env, callback.id, "Нет доступа.");
          return json({ ok: true });
        }
        await handleCallback(env, callback);
      }
    } else if (update.message) {
      const message = update.message;
      if (message.chat && message.chat.type !== "private") return json({ ok: true });
      const userId = message.from && message.from.id;
      const messageText = String(message.text || "").trim();
      const command = messageText.split(/\s+/)[0].split("@")[0];

      if (!await isAdmin(env, userId)) {
        if (command === "/start") await handleAccessRequest(env, message);
        else await sendMessage(env, message.chat.id, "У тебя пока нет доступа. Чтобы запросить его у владельца студии, отправь /start.");
        return json({ ok: true });
      }

      if (command === "/admins") {
        if (!isOwner(env, userId)) await sendMessage(env, message.chat.id, "Управлять списком администраторов может только владелец студии.");
        else await handleAdmins(env, message.chat.id);
        return json({ ok: true });
      }

      if (message.photo) {
        await handlePhoto(env, message);
      } else if (message.text) {
        if (command === "/skip") {
          const session = await env.DB.prepare("SELECT draft_photo_id FROM admin_sessions WHERE telegram_user_id = ?").bind(String(userId)).first();
          if (!session) {
            await sendMessage(env, message.chat.id, "Нет фотографии, ожидающей подпись.");
          } else {
            await env.DB.prepare("UPDATE photos SET caption = '' WHERE id = ? AND status = 'draft'").bind(session.draft_photo_id).run();
            await sendMessage(env, message.chat.id,
              "Публикуем без подписи? Проверь, что действующее соглашение родителей разрешает размещение этой фотографии на публичном сайте студии.",
              confirmKeyboard(session.draft_photo_id)
            );
          }
        } else {
          await handleText(env, message);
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

async function media(request, env, id, origin) {
  const row = await env.DB.prepare(
    "SELECT telegram_file_id FROM photos WHERE id = ? AND status = 'published'"
  ).bind(id).first();
  if (!row || !row.telegram_file_id) return new Response("Not found", { status: 404 });

  // Check publication status before consulting cache so deleted photos cannot be served from edge cache.
  const cache = caches.default;
  const cacheKey = new Request(new URL("/_media-cache/" + id, origin).toString(), { method: "GET" });
  let response = await cache.match(cacheKey);
  if (!response) {
    const fileInfo = await telegram(env, "getFile", { file_id: row.telegram_file_id });
    if (!fileInfo.file_path) return new Response("Telegram file unavailable", { status: 502 });
    const fileUrl = "https://api.telegram.org/file/bot" + env.TELEGRAM_BOT_TOKEN + "/" + fileInfo.file_path;
    const upstream = await fetch(fileUrl);
    if (!upstream.ok) return new Response("Telegram media unavailable", { status: 502 });
    // Telegram's file endpoint may label valid image bytes as application/octet-stream.
    // Detect the actual format from the file signature instead of trusting that header.
    const bytes = await upstream.arrayBuffer();
    const view = new Uint8Array(bytes);
    const starts = (...signature) => signature.every((value, index) => view[index] === value);
    let contentType = null;
    if (starts(0xff, 0xd8, 0xff)) contentType = "image/jpeg";
    else if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) contentType = "image/png";
    else if (starts(0x47, 0x49, 0x46, 0x38, 0x37, 0x61) || starts(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)) contentType = "image/gif";
    else if (view.length >= 12 && starts(0x52, 0x49, 0x46, 0x46) &&
      view[8] === 0x57 && view[9] === 0x45 && view[10] === 0x42 && view[11] === 0x50) contentType = "image/webp";
    if (!contentType) {
      console.error("Telegram returned an unrecognized media payload", {
        contentType: upstream.headers.get("content-type"),
        filePath: fileInfo.file_path,
        bytes: view.length
      });
      return new Response("Telegram did not return a supported image", { status: 415 });
    }
    const headers = new Headers({
      "content-type": contentType,
      "cache-control": "public, max-age=300, s-maxage=86400",
      "x-content-type-options": "nosniff",
      "access-control-allow-origin": env.PUBLIC_SITE_ORIGIN || "https://lelyadance.github.io"
    });
    const length = upstream.headers.get("content-length");
    if (length) headers.set("content-length", length);
    response = new Response(bytes, { status: 200, headers });
    await cache.put(cacheKey, response.clone());
  }

  if (request.method === "HEAD") return new Response(null, { status: response.status, headers: response.headers });
  return response;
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
    if (request.method === "GET" && url.pathname === "/api/photos") return publicPhotos(env);
    if ((request.method === "GET" || request.method === "HEAD") && url.pathname.startsWith("/media/")) {
      const id = url.pathname.slice("/media/".length);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
      return media(request, env, id, url.origin);
    }
    if (request.method === "POST" && url.pathname === "/telegram/webhook") return handleWebhook(request, env);
    if (url.pathname === "/health") return json({
      ok: true,
      service: "lelya-photo-manager",
      storage: "telegram",
      configuration: {
        telegramBotToken: Boolean(env.TELEGRAM_BOT_TOKEN),
        telegramWebhookSecret: Boolean(env.TELEGRAM_WEBHOOK_SECRET),
        adminTelegramIds: Boolean(env.ADMIN_TELEGRAM_IDS)
      }
    });
    return new Response("Not found", { status: 404 });
  }
};

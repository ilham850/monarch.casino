import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const ENV_PATH = path.join(__dirname, '.env');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Load server/.env manually (zero extra dependencies)
if (fs.existsSync(ENV_PATH)) {
  const lines = fs.readFileSync(ENV_PATH, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx > 0) {
      const key = trimmed.slice(0, eqIdx).trim();
      const val = trimmed.slice(eqIdx + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const PORT = Number(process.env.PORT || 3001);
const TG_API = BOT_TOKEN ? `https://api.telegram.org/bot${BOT_TOKEN}` : '';
const SITE_URL = (
  process.env.SITE_URL ||
  process.env.WEB_APP_URL ||
  process.env.PUBLIC_SITE_URL ||
  'https://monarch-casino.vercel.app'
).replace(/\/+$/, '');
const WELCOME_BANNER_PATH = path.join(
  __dirname,
  '..',
  'public',
  'assets',
  'branding',
  'image_16.png'
);

const WELCOME_CAPTION = [
  '*👑 MONARCH CASINO-ya Xoş Gəlmisiniz! 👑*',
  '',
  'Hörmətli istifadəçi, platformamıza qoşulduğunuz üçün təşəkkür edirik!',
  '',
  'Royal təcrübəyə hazır olun: ən son slotlar, canlı kazino və böyük uduşlar sizi gözləyir.',
  '',
  '🚀 *Sürətli Depozit və Çıxarış:* Bütün bank kartları və elektron cüzdanlar (10 AZN-dən başlayaraq) dəstəklənir.',
  '🛡️ *Təhlükəsiz və Ədalətli Oyun:* Bütün oyunlarımız lisenziyalıdır və ədalətli oyun standartlarına cavab verir.',
  '',
  'Aşağıdakı düyməyə basaraq birbaşa sayta keçid alın və ilk oyununuzu qeydiyyatdan keçmədən, qonaq kimi sınayın!',
].join('\n');

const ENV_ADMIN_IDS = (process.env.TELEGRAM_ADMIN_CHAT_ID || '')
  .split(',')
  .map((s) => Number(s.trim()))
  .filter((n) => Number.isFinite(n) && n !== 0);

const DEFAULT_STORE = {
  payment: {
    cardNumber: process.env.DEPOSIT_CARD_NUMBER || '5243754450595705',
    bankName: process.env.DEPOSIT_BANK_NAME || 'UNİBANK',
  },
  adminChatIds: ENV_ADMIN_IDS,
  nextDepositId: 1001,
  nextWithdrawId: 2001,
  deposits: [],
  withdrawals: [],
};

function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      const mergedAdmins = Array.from(
        new Set([...(parsed.adminChatIds || []), ...ENV_ADMIN_IDS])
      );
      return {
        ...DEFAULT_STORE,
        ...parsed,
        adminChatIds: mergedAdmins,
        payment: { ...DEFAULT_STORE.payment, ...(parsed.payment || {}) },
      };
    }
  } catch (err) {
    console.error('Failed to read store.json:', err.message);
  }
  return structuredClone(DEFAULT_STORE);
}

let store = loadStore();

function saveStore() {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}

// Track admin conversational state for changing card/bank
const adminStepState = new Map(); // chatId -> { step: 'WAIT_CARD' | 'WAIT_BANK', pendingCard?: string }

// ===== TELEGRAM API HELPERS =====
async function tgCall(method, payload) {
  if (!TG_API) return null;
  try {
    const res = await fetch(`${TG_API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.ok) {
      console.error(`Telegram ${method} error:`, data.description);
    }
    return data;
  } catch (err) {
    console.error(`Telegram ${method} failed:`, err.message);
    return null;
  }
}

async function tgSendPhotoBuffer(chatId, buffer, filename, caption, replyMarkup, parseMode) {
  if (!TG_API) return null;
  try {
    const form = new FormData();
    form.append('chat_id', String(chatId));
    form.append('caption', caption);
    if (parseMode) {
      form.append('parse_mode', parseMode);
    }
    if (replyMarkup) {
      form.append('reply_markup', JSON.stringify(replyMarkup));
    }
    const isPng = String(filename || '').toLowerCase().endsWith('.png');
    const blob = new Blob([buffer], { type: isPng ? 'image/png' : 'image/jpeg' });
    form.append('photo', blob, filename || 'receipt.jpg');

    const res = await fetch(`${TG_API}/sendPhoto`, {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    if (!data.ok) {
      console.error('Telegram sendPhoto error:', data.description);
    }
    return data;
  } catch (err) {
    console.error('Telegram sendPhoto failed:', err.message);
    return null;
  }
}

async function sendWelcomePost(chatId) {
  const replyMarkup = {
    inline_keyboard: [[{ text: 'OYUNA BAŞLA', url: SITE_URL }]],
  };

  if (fs.existsSync(WELCOME_BANNER_PATH)) {
    const bannerBuffer = fs.readFileSync(WELCOME_BANNER_PATH);
    const res = await tgSendPhotoBuffer(
      chatId,
      bannerBuffer,
      'image_16.png',
      WELCOME_CAPTION,
      replyMarkup,
      'Markdown'
    );
    if (res?.ok) return;
  }

  const bannerUrl =
    process.env.WELCOME_BANNER_URL || `${SITE_URL}/assets/branding/image_16.png`;
  const urlRes = await tgCall('sendPhoto', {
    chat_id: chatId,
    photo: bannerUrl,
    caption: WELCOME_CAPTION,
    parse_mode: 'Markdown',
    reply_markup: replyMarkup,
  });

  if (!urlRes?.ok) {
    await tgCall('sendMessage', {
      chat_id: chatId,
      text: WELCOME_CAPTION,
      parse_mode: 'Markdown',
      reply_markup: replyMarkup,
    });
  }
}

function getMainAdminKeyboard() {
  return {
    inline_keyboard: [
      [{ text: 'Ümumi Depozit Sorğuları', callback_data: 'menu_deposits' }],
      [{ text: 'Çıxarış Sorğuları', callback_data: 'menu_withdrawals' }],
      [{ text: 'Kart Məlumatlarını Dəyiş', callback_data: 'menu_edit_card' }],
    ],
  };
}

async function sendAdminMenu(chatId, prefix = '') {
  const pendingDep = store.deposits.filter((d) => d.status === 'PENDING').length;
  const pendingWdr = store.withdrawals.filter((w) => w.status === 'PENDING').length;

  const text = [
    prefix ? `${prefix}\n` : '',
    'MONARCH CASINO — ADMIN PANEL',
    '────────────────────',
    `Cari Kart: ${store.payment.cardNumber}`,
    `Cari Bank: ${store.payment.bankName}`,
    `Gözləyən Depozitlər: ${pendingDep}`,
    `Gözləyən Çıxarışlar: ${pendingWdr}`,
  ]
    .filter(Boolean)
    .join('\n');

  await tgCall('sendMessage', {
    chat_id: chatId,
    text,
    reply_markup: getMainAdminKeyboard(),
  });
}

async function notifyAdminsNewDeposit(dep, receiptBuffer, receiptFilename) {
  if (!store.adminChatIds.length) {
    console.log(
      `[Deposit #${dep.id}] Saved locally. Send /start to @monarchcasinoadn_bot to receive live notifications.`
    );
    return;
  }

  const caption = [
    `YENİ DEPOZİT SORĞUSU #${dep.id}`,
    '────────────────────',
    `Məbləğ: ${dep.amount.toFixed(2)} AZN`,
    `Promokod: ${dep.promoCode || 'Yoxdur'}`,
    `Qeyd: ${dep.note || 'Yoxdur'}`,
    `Ödəniş Kartı: ${dep.targetCard} (${dep.targetBank})`,
    `İstifadəçi ID: ${dep.clientId}`,
    `Vaxt: ${new Date(dep.createdAt).toLocaleString('az-AZ')}`,
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Qəbul et', callback_data: `dep_approve_${dep.id}` },
        { text: 'Ləğv et', callback_data: `dep_reject_${dep.id}` },
      ],
    ],
  };

  for (const chatId of store.adminChatIds) {
    if (receiptBuffer) {
      await tgSendPhotoBuffer(chatId, receiptBuffer, receiptFilename, caption, replyMarkup);
    } else {
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: caption,
        reply_markup: replyMarkup,
      });
    }
  }
}

async function notifyAdminsNewWithdraw(wdr) {
  if (!store.adminChatIds.length) {
    console.log(
      `[Withdraw #${wdr.id}] Saved locally. Send /start to @monarchcasinoadn_bot to receive live notifications.`
    );
    return;
  }

  const text = [
    `YENİ ÇIXARIŞ SORĞUSU #${wdr.id}`,
    '────────────────────',
    `Məbləğ: ${wdr.amount.toFixed(2)} AZN`,
    `Kart (16 rəqəm): ${wdr.cardNumber}`,
    `Bank: ${wdr.bankName}`,
    `Kart Sahibi: ${wdr.cardHolder}`,
    `İstifadəçi ID: ${wdr.clientId}`,
    `Vaxt: ${new Date(wdr.createdAt).toLocaleString('az-AZ')}`,
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Qəbul et', callback_data: `wdr_approve_${wdr.id}` },
        { text: 'Ləğv et', callback_data: `wdr_reject_${wdr.id}` },
      ],
    ],
  };

  for (const chatId of store.adminChatIds) {
    await tgCall('sendMessage', {
      chat_id: chatId,
      text,
      reply_markup: replyMarkup,
    });
  }
}

// ===== TELEGRAM LONG-POLLING LOOP =====
let tgOffset = 0;

async function handleTelegramUpdate(update) {
  if (update.message) {
    const msg = update.message;
    const chatId = msg.chat.id;
    const text = (msg.text || '').trim();

    // Auto-register admin chat on /start
    if (!store.adminChatIds.includes(chatId)) {
      store.adminChatIds.push(chatId);
      saveStore();
    }

    if (/^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
      adminStepState.delete(chatId);
      await sendWelcomePost(chatId);
      return;
    }

    if (text === '/menu' || text === '/admin') {
      adminStepState.delete(chatId);
      await sendAdminMenu(chatId, 'Admin panelə xoş gəlmisiniz.');
      return;
    }

    // Handle card/bank edit flow
    const state = adminStepState.get(chatId);
    if (state && state.step === 'WAIT_CARD') {
      const digits = text.replace(/\s+/g, '');
      if (!/^\d{16}$/.test(digits)) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'Xəta: Zəhmət olmasa düzgün 16 rəqəmli kart nömrəsi daxil edin (məs: 5243754450595705).',
        });
        return;
      }
      adminStepState.set(chatId, { step: 'WAIT_BANK', pendingCard: digits });
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `Kart qəbul edildi: ${digits}\nİndi yeni Bank adını daxil edin (məs: UNİBANK, KAPİTAL BANK):`,
      });
      return;
    }

    if (state && state.step === 'WAIT_BANK') {
      if (text.length < 2) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: 'Zəhmət olmasa düzgün bank adı daxil edin.',
        });
        return;
      }
      store.payment.cardNumber = state.pendingCard;
      store.payment.bankName = text.toUpperCase();
      saveStore();
      adminStepState.delete(chatId);
      await sendAdminMenu(
        chatId,
        `Kart məlumatları yeniləndi!\nYeni Kart: ${store.payment.cardNumber}\nYeni Bank: ${store.payment.bankName}`
      );
      return;
    }

    await sendAdminMenu(chatId);
    return;
  }

  if (update.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message.chat.id;
    const data = cb.data || '';

    await tgCall('answerCallbackQuery', { callback_query_id: cb.id });

    if (!store.adminChatIds.includes(chatId)) {
      store.adminChatIds.push(chatId);
      saveStore();
    }

    if (data === 'menu_deposits') {
      const recent = store.deposits.slice(-10).reverse();
      if (!recent.length) {
        await sendAdminMenu(chatId, 'Hələ heç bir depozit sorğusu yoxdur.');
        return;
      }

      for (const dep of recent) {
        const statusLabel =
          dep.status === 'APPROVED'
            ? 'TƏSDİQLƏNDİ'
            : dep.status === 'REJECTED'
              ? 'İMTİNA EDİLDİ'
              : 'GÖZLƏYİR';
        const summary = [
          `DEPOZİT #${dep.id} [${statusLabel}]`,
          `Məbləğ: ${dep.amount.toFixed(2)} AZN`,
          `Promokod: ${dep.promoCode || 'Yoxdur'}`,
          `Qeyd: ${dep.note || 'Yoxdur'}`,
          `Qəbz: ${dep.receiptFile ? 'Yüklənib' : 'Yoxdur'}`,
          `Tarix: ${new Date(dep.createdAt).toLocaleString('az-AZ')}`,
        ].join('\n');

        const replyMarkup =
          dep.status === 'PENDING'
            ? {
                inline_keyboard: [
                  [
                    { text: 'Qəbul et', callback_data: `dep_approve_${dep.id}` },
                    { text: 'Ləğv et', callback_data: `dep_reject_${dep.id}` },
                  ],
                ],
              }
            : undefined;

        await tgCall('sendMessage', {
          chat_id: chatId,
          text: summary,
          reply_markup: replyMarkup,
        });
      }
      await sendAdminMenu(chatId);
      return;
    }

    if (data === 'menu_withdrawals') {
      const recent = store.withdrawals.slice(-10).reverse();
      if (!recent.length) {
        await sendAdminMenu(chatId, 'Hələ heç bir çıxarış sorğusu yoxdur.');
        return;
      }

      for (const wdr of recent) {
        const statusLabel =
          wdr.status === 'APPROVED'
            ? 'ÖDƏNİLDİ'
            : wdr.status === 'REJECTED'
              ? 'İMTİNA EDİLDİ'
              : 'GÖZLƏYİR';
        const summary = [
          `ÇIXARIŞ #${wdr.id} [${statusLabel}]`,
          `Məbləğ: ${wdr.amount.toFixed(2)} AZN`,
          `Kart: ${wdr.cardNumber}`,
          `Bank: ${wdr.bankName}`,
          `Ad Soyad: ${wdr.cardHolder}`,
          `Tarix: ${new Date(wdr.createdAt).toLocaleString('az-AZ')}`,
        ].join('\n');

        const replyMarkup =
          wdr.status === 'PENDING'
            ? {
                inline_keyboard: [
                  [
                    { text: 'Qəbul et', callback_data: `wdr_approve_${wdr.id}` },
                    { text: 'Ləğv et', callback_data: `wdr_reject_${wdr.id}` },
                  ],
                ],
              }
            : undefined;

        await tgCall('sendMessage', {
          chat_id: chatId,
          text: summary,
          reply_markup: replyMarkup,
        });
      }
      await sendAdminMenu(chatId);
      return;
    }

    if (data === 'menu_edit_card') {
      adminStepState.set(chatId, { step: 'WAIT_CARD' });
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: `Cari Kart: ${store.payment.cardNumber} (${store.payment.bankName})\n\nYeni 16 rəqəmli kart nömrəsini göndərin:`,
      });
      return;
    }

    if (data.startsWith('dep_approve_') || data.startsWith('dep_reject_')) {
      const isApprove = data.startsWith('dep_approve_');
      const id = Number(data.split('_')[2]);
      const dep = store.deposits.find((d) => d.id === id);
      const messageId = cb.message?.message_id;

      // Immediately remove inline buttons from the message
      if (messageId) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: { inline_keyboard: [] },
        });
      }

      if (!dep) return;
      dep.status = isApprove ? 'APPROVED' : 'REJECTED';
      dep.updatedAt = new Date().toISOString();
      saveStore();

      await tgCall('sendMessage', {
        chat_id: chatId,
        text: isApprove
          ? `Qəbul etdiniz — Depozit #${dep.id} (+${dep.amount.toFixed(2)} AZN)`
          : `Ləğv etdiniz — Depozit #${dep.id} (${dep.amount.toFixed(2)} AZN)`,
      });
      return;
    }

    if (data.startsWith('wdr_approve_') || data.startsWith('wdr_reject_')) {
      const isApprove = data.startsWith('wdr_approve_');
      const id = Number(data.split('_')[2]);
      const wdr = store.withdrawals.find((w) => w.id === id);
      const messageId = cb.message?.message_id;

      // Immediately remove inline buttons from the message
      if (messageId) {
        await tgCall('editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: { inline_keyboard: [] },
        });
      }

      if (!wdr) return;
      wdr.status = isApprove ? 'APPROVED' : 'REJECTED';
      wdr.updatedAt = new Date().toISOString();
      saveStore();

      await tgCall('sendMessage', {
        chat_id: chatId,
        text: isApprove
          ? `Qəbul etdiniz — Çıxarış #${wdr.id} (${wdr.amount.toFixed(2)} AZN)`
          : `Ləğv etdiniz — Çıxarış #${wdr.id} (${wdr.amount.toFixed(2)} AZN)`,
      });
      return;
    }
  }
}

async function pollTelegram() {
  if (!TG_API) return;
  try {
    const res = await fetch(`${TG_API}/getUpdates?timeout=25&offset=${tgOffset}`);
    const data = await res.json();
    if (data.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        tgOffset = update.update_id + 1;
        await handleTelegramUpdate(update);
      }
    }
  } catch (err) {
    console.error('Telegram poll error:', err.message);
    await new Promise((r) => setTimeout(r, 3000));
  }
  setImmediate(pollTelegram);
}

// ===== HTTP REST API =====
function sendJson(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const urlObj = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = urlObj.pathname;

  try {
    // GET /api/payment-settings -> live deposit card & bank
    if (req.method === 'GET' && pathname === '/api/payment-settings') {
      sendJson(res, 200, {
        ok: true,
        cardNumber: store.payment.cardNumber,
        bankName: store.payment.bankName,
      });
      return;
    }

    // GET /api/client-requests?clientId=... -> check approved deposits / rejected withdrawals
    if (req.method === 'GET' && pathname === '/api/client-requests') {
      const clientId = urlObj.searchParams.get('clientId') || '';
      const deposits = store.deposits
        .filter((d) => d.clientId === clientId)
        .slice(-15)
        .reverse();
      const withdrawals = store.withdrawals
        .filter((w) => w.clientId === clientId)
        .slice(-15)
        .reverse();
      sendJson(res, 200, { ok: true, deposits, withdrawals });
      return;
    }

    // POST /api/deposit
    if (req.method === 'POST' && pathname === '/api/deposit') {
      const body = await readJsonBody(req);
      const amount = Number(body.amount);
      const clientId = String(body.clientId || 'guest').slice(0, 64);
      const promoCode = String(body.promoCode || '').trim().slice(0, 40);
      const note = String(body.note || '').trim().slice(0, 240);
      const receiptDataUrl = typeof body.receiptDataUrl === 'string' ? body.receiptDataUrl : '';
      const receiptName = String(body.receiptName || 'receipt.jpg').slice(0, 80);

      if (!Number.isFinite(amount) || amount < 10) {
        sendJson(res, 400, { ok: false, error: 'Minimum depozit məbləği 10 AZN-dir.' });
        return;
      }

      let receiptFile = null;
      let receiptBuffer = null;

      if (receiptDataUrl && receiptDataUrl.includes(',')) {
        const base64 = receiptDataUrl.split(',')[1];
        receiptBuffer = Buffer.from(base64, 'base64');
        const safeExt = receiptName.toLowerCase().endsWith('.png') ? 'png' : 'jpg';
        receiptFile = `dep_${store.nextDepositId}.${safeExt}`;
        fs.writeFileSync(path.join(UPLOADS_DIR, receiptFile), receiptBuffer);
      }

      const dep = {
        id: store.nextDepositId++,
        clientId,
        amount: Number(amount.toFixed(2)),
        promoCode,
        note,
        receiptFile,
        targetCard: store.payment.cardNumber,
        targetBank: store.payment.bankName,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };

      store.deposits.push(dep);
      saveStore();

      await notifyAdminsNewDeposit(dep, receiptBuffer, receiptName);

      sendJson(res, 200, { ok: true, deposit: dep });
      return;
    }

    // POST /api/withdraw
    if (req.method === 'POST' && pathname === '/api/withdraw') {
      const body = await readJsonBody(req);
      const amount = Number(body.amount);
      const clientId = String(body.clientId || 'guest').slice(0, 64);
      const cardNumber = String(body.cardNumber || '').replace(/\s+/g, '');
      const bankName = String(body.bankName || '').trim().slice(0, 64);
      const cardHolder = String(body.cardHolder || '').trim().slice(0, 80);

      if (!/^\d{16}$/.test(cardNumber)) {
        sendJson(res, 400, { ok: false, error: 'Kartın 16 rəqəmini düzgün daxil edin.' });
        return;
      }
      if (bankName.length < 2) {
        sendJson(res, 400, { ok: false, error: 'Bank adını daxil edin.' });
        return;
      }
      if (cardHolder.length < 3) {
        sendJson(res, 400, { ok: false, error: 'Kart sahibinin Ad və Soyadını daxil edin.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        sendJson(res, 400, { ok: false, error: 'Düzgün çıxarış məbləği daxil edin.' });
        return;
      }

      const wdr = {
        id: store.nextWithdrawId++,
        clientId,
        amount: Number(amount.toFixed(2)),
        cardNumber,
        bankName,
        cardHolder,
        status: 'PENDING',
        createdAt: new Date().toISOString(),
      };

      store.withdrawals.push(wdr);
      saveStore();

      await notifyAdminsNewWithdraw(wdr);

      sendJson(res, 200, { ok: true, withdrawal: wdr });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Not found' });
  } catch (err) {
    console.error('API Error:', err.message);
    sendJson(res, 500, { ok: false, error: 'Server xətası baş verdi.' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`MONARCH CASINO Backend & Admin Bot running on http://localhost:${PORT}`);
  if (TG_API) {
    console.log('Telegram Admin Bot (@monarchcasinoadn_bot) polling started...');
    pollTelegram();
  }
});

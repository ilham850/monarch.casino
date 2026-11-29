import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseRequestBody } from './_store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_BANNER_CANDIDATES = [
  path.join(__dirname, '_welcome.png'),
  path.join(process.cwd(), 'public', 'welcome.png'),
  path.join(process.cwd(), 'public', 'assets', 'branding', 'welcome.png'),
  path.join(process.cwd(), 'public', 'assets', 'branding', 'image_16.png'),
];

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

function resolveSiteUrl(req) {
  const configured =
    process.env.SITE_URL ||
    process.env.WEB_APP_URL ||
    process.env.PUBLIC_SITE_URL ||
    '';
  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  const host = req?.headers?.['x-forwarded-host'] || req?.headers?.host || '';
  if (host && !host.includes('localhost') && !host.startsWith('127.0.0.1')) {
    const proto = req?.headers?.['x-forwarded-proto'] || 'https';
    return `${proto}://${host}`.replace(/\/+$/, '');
  }

  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`.replace(/\/+$/, '');
  }

  return 'https://monarch-casino.vercel.app';
}

function readLocalBannerBuffer() {
  for (const candidate of LOCAL_BANNER_CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) {
        return fs.readFileSync(candidate);
      }
    } catch (err) {
      console.error('[MONARCH:GAME-BOT] Failed reading banner candidate:', candidate, err.message);
    }
  }
  return null;
}

async function tgJson(botToken, method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => null);
}

async function sendWelcomePhotoFromDisk(botToken, chatId, caption, replyMarkup) {
  const buffer = readLocalBannerBuffer();
  if (!buffer) {
    throw new Error('Local welcome.png banner file not found');
  }

  const form = new FormData();
  form.append('chat_id', String(chatId));
  form.append('caption', caption);
  form.append('parse_mode', 'Markdown');
  form.append('reply_markup', JSON.stringify(replyMarkup));
  form.append('photo', new Blob([buffer], { type: 'image/png' }), 'welcome.png');

  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: 'POST',
    body: form,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.ok) {
    throw new Error(data?.description || `Telegram sendPhoto HTTP ${res.status}`);
  }
  return data;
}

const DEFAULT_GAME_BOT_TOKEN = '8965163903:AAHJIfcHlBLTMn8bhsiJpydvphayXnsw2Co';

export default async function handler(req, res) {
  const botToken =
    process.env.GAME_BOT_TOKEN ||
    process.env.TELEGRAM_GAME_BOT_TOKEN ||
    DEFAULT_GAME_BOT_TOKEN;

  if (req.method !== 'POST') {
    return res.status(200).json({
      ok: true,
      bot: 'monarchcasinogame_bot',
      configured: Boolean(botToken),
      tokenSource: process.env.GAME_BOT_TOKEN
        ? 'GAME_BOT_TOKEN'
        : process.env.TELEGRAM_GAME_BOT_TOKEN
          ? 'TELEGRAM_GAME_BOT_TOKEN'
          : 'game-bot-default',
      hasLocalBanner: Boolean(readLocalBannerBuffer()),
    });
  }

  if (!botToken) {
    console.error('[MONARCH:GAME-BOT] Missing GAME_BOT_TOKEN env var');
    return res.status(200).json({ ok: false, error: 'Missing GAME_BOT_TOKEN' });
  }

  const update = await parseRequestBody(req);
  const msg = update?.message;
  const chatId = msg?.chat?.id;
  const text = (msg?.text || '').trim();

  console.log('[MONARCH:GAME-BOT] Incoming update:', {
    chatId: chatId || null,
    text: text || null,
  });

  if (chatId && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
    const siteUrl = resolveSiteUrl(req);
    const replyMarkup = {
      inline_keyboard: [[{ text: '🎮 OYUNA BAŞLA', web_app: { url: siteUrl } }]],
    };

    try {
      await sendWelcomePhotoFromDisk(botToken, chatId, WELCOME_CAPTION, replyMarkup);
      console.log('[MONARCH:GAME-BOT] /start sendPhoto succeeded (local file):', {
        chatId,
        siteUrl,
      });
    } catch (photoErr) {
      console.error('[MONARCH:GAME-BOT] /start sendPhoto failed, falling back to sendMessage:', {
        chatId,
        error: photoErr?.message || String(photoErr),
      });

      try {
        const msgRes = await tgJson(botToken, 'sendMessage', {
          chat_id: chatId,
          text: WELCOME_CAPTION,
          parse_mode: 'Markdown',
          reply_markup: replyMarkup,
        });
        console.log('[MONARCH:GAME-BOT] /start sendMessage fallback result:', {
          chatId,
          ok: Boolean(msgRes?.ok),
          error: msgRes?.ok ? null : msgRes?.description || 'unknown',
        });
      } catch (msgErr) {
        console.error('[MONARCH:GAME-BOT] /start sendMessage fallback failed:', msgErr?.message);
      }
    }
  }

  return res.status(200).json({ ok: true });
}

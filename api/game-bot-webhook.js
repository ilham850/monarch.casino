import { parseRequestBody } from './_store.js';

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

async function tg(botToken, method, payload) {
  if (!botToken) return null;
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.json().catch(() => null);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(200).json({
      ok: true,
      bot: 'monarchcasinogame_bot',
      configured: Boolean(process.env.GAME_BOT_TOKEN || process.env.TELEGRAM_GAME_BOT_TOKEN),
    });
  }

  const botToken = process.env.GAME_BOT_TOKEN || process.env.TELEGRAM_GAME_BOT_TOKEN;
  if (!botToken) {
    console.error('[MONARCH:GAME-BOT] Missing GAME_BOT_TOKEN environment variable');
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
    const bannerUrl =
      process.env.WELCOME_BANNER_URL || `${siteUrl}/assets/branding/image_16.png`;
    const replyMarkup = {
      inline_keyboard: [[{ text: 'OYUNA BAŞLA', url: siteUrl }]],
    };

    const photoRes = await tg(botToken, 'sendPhoto', {
      chat_id: chatId,
      photo: bannerUrl,
      caption: WELCOME_CAPTION,
      parse_mode: 'Markdown',
      reply_markup: replyMarkup,
    });

    console.log('[MONARCH:GAME-BOT] /start welcome sent:', {
      chatId,
      siteUrl,
      bannerUrl,
      ok: Boolean(photoRes?.ok),
      error: photoRes?.ok ? null : photoRes?.description || 'unknown',
    });

    if (!photoRes?.ok) {
      await tg(botToken, 'sendMessage', {
        chat_id: chatId,
        text: WELCOME_CAPTION,
        parse_mode: 'Markdown',
        reply_markup: replyMarkup,
      });
    }
  }

  return res.status(200).json({ ok: true });
}

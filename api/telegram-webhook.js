import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  getStorageMode,
  parseRequestBody,
  readVercelStore,
  writeVercelStore,
} from './_store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_BANNER_CANDIDATES = [
  path.join(__dirname, '_welcome.png'),
  path.join(process.cwd(), 'public', 'welcome.png'),
  path.join(process.cwd(), 'public', 'assets', 'branding', 'welcome.png'),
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
  if (req.method !== 'POST') return res.status(200).json({ ok: true });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const update = await parseRequestBody(req);

  console.log('[MONARCH:WEBHOOK] Incoming update:', {
    hasCallback: Boolean(update?.callback_query),
    hasMessage: Boolean(update?.message),
    messageText: update?.message?.text || null,
    callbackData: update?.callback_query?.data || null,
    storage: getStorageMode(),
  });

  if (update?.message) {
    const msg = update.message;
    const chatId = msg.chat?.id;
    const text = (msg.text || '').trim();

    if (chatId && /^\/start(?:@\w+)?(?:\s|$)/i.test(text)) {
      const siteUrl = resolveSiteUrl(req);
      const replyMarkup = {
        inline_keyboard: [[{ text: '🎮 OYUNA BAŞLA', url: siteUrl }]],
      };

      try {
        let buffer = null;
        for (const candidate of LOCAL_BANNER_CANDIDATES) {
          if (fs.existsSync(candidate)) {
            buffer = fs.readFileSync(candidate);
            break;
          }
        }
        if (!buffer) throw new Error('Local welcome.png not found');

        const form = new FormData();
        form.append('chat_id', String(chatId));
        form.append('caption', WELCOME_CAPTION);
        form.append('parse_mode', 'Markdown');
        form.append('reply_markup', JSON.stringify(replyMarkup));
        form.append('photo', new Blob([buffer], { type: 'image/png' }), 'welcome.png');

        const photoHttp = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
          method: 'POST',
          body: form,
        });
        const photoRes = await photoHttp.json().catch(() => null);
        if (!photoHttp.ok || !photoRes?.ok) {
          throw new Error(photoRes?.description || `Telegram sendPhoto HTTP ${photoHttp.status}`);
        }
        console.log('[MONARCH:WEBHOOK] /start sendPhoto succeeded (local file):', { chatId });
      } catch (photoErr) {
        console.error('[MONARCH:WEBHOOK] /start sendPhoto failed, falling back to sendMessage:', {
          chatId,
          error: photoErr?.message || String(photoErr),
        });
        await tg(botToken, 'sendMessage', {
          chat_id: chatId,
          text: WELCOME_CAPTION,
          parse_mode: 'Markdown',
          reply_markup: replyMarkup,
        });
      }

      return res.status(200).json({ ok: true });
    }
  }

  if (update?.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;
    const data = cb.data || '';

    await tg(botToken, 'answerCallbackQuery', { callback_query_id: cb.id });

    let isDeposit = false;
    let isApprove = false;
    let id = 0;
    let cbClientId = '';
    let cbAmount = 0;

    if (data.includes('|')) {
      const [action, rawId, cid, rawCents] = data.split('|');
      isDeposit = action === 'da' || action === 'dr';
      isApprove = action === 'da' || action === 'wa';
      id = Number(rawId);
      cbClientId = cid || '';
      cbAmount = Number(rawCents || 0) / 100;
    } else if (
      data.startsWith('dep_approve_') ||
      data.startsWith('dep_reject_') ||
      data.startsWith('wdr_approve_') ||
      data.startsWith('wdr_reject_')
    ) {
      isDeposit = data.startsWith('dep_');
      isApprove = data.includes('_approve_');
      id = Number(data.split('_')[2]);
    } else {
      console.log('[MONARCH:WEBHOOK] Ignored unknown callback:', data);
      return res.status(200).json({ ok: true });
    }

    const store = await readVercelStore();
    const list = isDeposit ? store.deposits : store.withdrawals;
    let item = list.find((x) => x.id === id);

    const nextStatus = isApprove ? 'approved' : 'rejected';
    const requestId = `${isDeposit ? 'DEP' : 'WDR'}-${id}`;

    if (!item && cbClientId && cbAmount > 0) {
      item = {
        id,
        requestId,
        clientId: cbClientId,
        amount: Number(cbAmount.toFixed(2)),
        status: nextStatus,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      list.push(item);
    } else if (item) {
      item.requestId = item.requestId || requestId;
      item.status = nextStatus;
      item.updatedAt = new Date().toISOString();
    }

    await writeVercelStore(store);

    console.log('[MONARCH:WEBHOOK] Decision persisted:', {
      requestId,
      clientId: item?.clientId || cbClientId,
      amount: item?.amount || cbAmount,
      status: nextStatus,
      storage: getStorageMode(),
    });

    if (chatId && messageId) {
      await tg(botToken, 'editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] },
      });

      await tg(botToken, 'sendMessage', {
        chat_id: chatId,
        text: isApprove
          ? `Qəbul etdiniz (${requestId}${item ? ` — +${item.amount.toFixed(2)} AZN` : ''})`
          : `Ləğv etdiniz (${requestId}${item ? ` — ${item.amount.toFixed(2)} AZN` : ''})`,
      });
    }
  }

  return res.status(200).json({ ok: true });
}

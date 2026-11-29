import {
  getAdminChatIds,
  getStorageMode,
  parseRequestBody,
  readVercelStore,
  writeVercelStore,
} from './_store.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  const botToken = process.env.TELEGRAM_BOT_TOKEN;
  const adminIds = getAdminChatIds();
  const body = await parseRequestBody(req);

  const amount = Number(body.amount);
  const clientId = String(body.clientId || 'guest').slice(0, 32);
  const promoCode = String(body.promoCode || '').trim().slice(0, 40);
  const note = String(body.note || '').trim().slice(0, 240);
  const receiptDataUrl = typeof body.receiptDataUrl === 'string' ? body.receiptDataUrl : '';
  const receiptName = String(body.receiptName || 'receipt.jpg').slice(0, 80);

  if (!Number.isFinite(amount) || amount < 10) {
    return res.status(400).json({ ok: false, error: 'Minimum depozit məbləği 10 AZN-dir.' });
  }

  const store = await readVercelStore();
  const depId = Math.floor(100000 + Math.random() * 900000);
  const requestId = `DEP-${depId}`;
  const amountFixed = Number(amount.toFixed(2));
  const amountCents = Math.round(amountFixed * 100);
  const targetCard = store.payment.cardNumber;
  const targetBank = store.payment.bankName;

  const dep = {
    id: depId,
    requestId,
    clientId,
    amount: amountFixed,
    promoCode,
    note,
    targetCard,
    targetBank,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  store.deposits.push(dep);
  if (store.deposits.length > 200) store.deposits = store.deposits.slice(-200);
  await writeVercelStore(store);

  console.log('[MONARCH:DEPOSIT] Created:', {
    requestId,
    clientId,
    amount: amountFixed,
    status: dep.status,
    storage: getStorageMode(),
    adminCount: adminIds.length,
  });

  const caption = [
    `YENİ DEPOZİT SORĞUSU #${depId}`,
    '────────────────────',
    `Sorğu ID: ${requestId}`,
    `Məbləğ: ${dep.amount.toFixed(2)} AZN`,
    `Promokod: ${promoCode || 'Yoxdur'}`,
    `Qeyd: ${note || 'Yoxdur'}`,
    `Ödəniş Kartı: ${targetCard} (${targetBank})`,
    `İstifadəçi ID: ${clientId}`,
    `Vaxt: ${new Date().toISOString()}`,
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Qəbul et', callback_data: `da|${depId}|${clientId}|${amountCents}` },
        { text: 'Ləğv et', callback_data: `dr|${depId}|${clientId}|${amountCents}` },
      ],
    ],
  };

  if (botToken && adminIds.length > 0) {
    const tgBase = `https://api.telegram.org/bot${botToken}`;
    let receiptBuffer = null;
    if (receiptDataUrl && receiptDataUrl.includes(',')) {
      receiptBuffer = Buffer.from(receiptDataUrl.split(',')[1], 'base64');
    }

    for (const chatId of adminIds) {
      try {
        let tgRes;
        if (receiptBuffer) {
          const form = new FormData();
          form.append('chat_id', chatId);
          form.append('caption', caption);
          form.append('reply_markup', JSON.stringify(replyMarkup));
          form.append('photo', new Blob([receiptBuffer], { type: 'image/jpeg' }), receiptName);
          tgRes = await fetch(`${tgBase}/sendPhoto`, { method: 'POST', body: form });
        } else {
          tgRes = await fetch(`${tgBase}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: caption,
              reply_markup: replyMarkup,
            }),
          });
        }
        const tgData = await tgRes.json().catch(() => ({}));
        console.log('[MONARCH:DEPOSIT] Telegram notify:', {
          chatId,
          ok: tgData.ok,
          error: tgData.description || null,
        });
      } catch (err) {
        console.error('[MONARCH:DEPOSIT] Telegram notify error:', err.message);
      }
    }
  } else {
    console.warn('[MONARCH:DEPOSIT] Missing TELEGRAM_BOT_TOKEN or TELEGRAM_ADMIN_CHAT_ID');
  }

  return res.status(200).json({ ok: true, deposit: dep });
}

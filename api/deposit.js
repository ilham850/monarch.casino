import {
  getAdminChatIds,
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
  const amountFixed = Number(amount.toFixed(2));
  const amountCents = Math.round(amountFixed * 100);
  const targetCard = store.payment.cardNumber;
  const targetBank = store.payment.bankName;

  const dep = {
    id: depId,
    requestId: `DEP-${depId}`,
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

  const caption = [
    `YENİ DEPOZİT SORĞUSU #${depId}`,
    '────────────────────',
    `Məbləğ: ${dep.amount.toFixed(2)} AZN`,
    `Promokod: ${promoCode || 'Yoxdur'}`,
    `Qeyd: ${note || 'Yoxdur'}`,
    `Ödəniş Kartı: ${targetCard} (${targetBank})`,
    `İstifadəçi ID: ${clientId}`,
    `Vaxt: ${new Date().toISOString()}`,
  ].join('\n');

  // Compact callback_data carries id + clientId + amountCents (always <= 64 bytes)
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
        if (receiptBuffer) {
          const form = new FormData();
          form.append('chat_id', chatId);
          form.append('caption', caption);
          form.append('reply_markup', JSON.stringify(replyMarkup));
          form.append('photo', new Blob([receiptBuffer], { type: 'image/jpeg' }), receiptName);
          await fetch(`${tgBase}/sendPhoto`, { method: 'POST', body: form });
        } else {
          await fetch(`${tgBase}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              chat_id: chatId,
              text: caption,
              reply_markup: replyMarkup,
            }),
          });
        }
      } catch (err) {
        console.error('Telegram deposit notify error:', err.message);
      }
    }
  }

  return res.status(200).json({ ok: true, deposit: dep });
}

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
  const cardNumber = String(body.cardNumber || '').replace(/\s+/g, '');
  const bankName = String(body.bankName || '').trim().slice(0, 64);
  const cardHolder = String(body.cardHolder || '').trim().slice(0, 80);

  if (!/^\d{16}$/.test(cardNumber)) {
    return res.status(400).json({ ok: false, error: 'Kartın 16 rəqəmini düzgün daxil edin.' });
  }
  if (bankName.length < 2) {
    return res.status(400).json({ ok: false, error: 'Bank adını daxil edin.' });
  }
  if (cardHolder.length < 3) {
    return res.status(400).json({ ok: false, error: 'Kart sahibinin Ad və Soyadını daxil edin.' });
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ ok: false, error: 'Düzgün çıxarış məbləği daxil edin.' });
  }

  const store = await readVercelStore();
  const wdrId = Math.floor(200000 + Math.random() * 800000);
  const amountFixed = Number(amount.toFixed(2));
  const amountCents = Math.round(amountFixed * 100);

  const wdr = {
    id: wdrId,
    requestId: `WDR-${wdrId}`,
    clientId,
    amount: amountFixed,
    cardNumber,
    bankName,
    cardHolder,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  store.withdrawals.push(wdr);
  if (store.withdrawals.length > 200) store.withdrawals = store.withdrawals.slice(-200);
  await writeVercelStore(store);

  const text = [
    `YENİ ÇIXARIŞ SORĞUSU #${wdrId}`,
    '────────────────────',
    `Məbləğ: ${wdr.amount.toFixed(2)} AZN`,
    `Kart (16 rəqəm): ${cardNumber}`,
    `Bank: ${bankName}`,
    `Kart Sahibi: ${cardHolder}`,
    `İstifadəçi ID: ${clientId}`,
    `Vaxt: ${new Date().toISOString()}`,
  ].join('\n');

  const replyMarkup = {
    inline_keyboard: [
      [
        { text: 'Qəbul et', callback_data: `wa|${wdrId}|${clientId}|${amountCents}` },
        { text: 'Ləğv et', callback_data: `wr|${wdrId}|${clientId}|${amountCents}` },
      ],
    ],
  };

  if (botToken && adminIds.length > 0) {
    const tgBase = `https://api.telegram.org/bot${botToken}`;
    for (const chatId of adminIds) {
      try {
        await fetch(`${tgBase}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text, reply_markup: replyMarkup }),
        });
      } catch (err) {
        console.error('Telegram withdraw notify error:', err.message);
      }
    }
  }

  return res.status(200).json({ ok: true, withdrawal: wdr });
}

import { parseRequestBody, readVercelStore, writeVercelStore } from './_store.js';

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

  if (update?.callback_query) {
    const cb = update.callback_query;
    const chatId = cb.message?.chat?.id;
    const messageId = cb.message?.message_id;
    const data = cb.data || '';

    await tg(botToken, 'answerCallbackQuery', { callback_query_id: cb.id });

    // Supports compact format: da|id|clientId|amountCents, dr|..., wa|..., wr|...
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
      return res.status(200).json({ ok: true });
    }

    const store = await readVercelStore();
    const list = isDeposit ? store.deposits : store.withdrawals;
    let item = list.find((x) => x.id === id);

    // Even if container was cold-started, reconstruct the approved/rejected record from callback_data!
    if (!item && cbClientId && cbAmount > 0) {
      item = {
        id,
        requestId: `${isDeposit ? 'DEP' : 'WDR'}-${id}`,
        clientId: cbClientId,
        amount: Number(cbAmount.toFixed(2)),
        status: isApprove ? 'approved' : 'rejected',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      list.push(item);
    } else if (item) {
      item.status = isApprove ? 'approved' : 'rejected';
      item.updatedAt = new Date().toISOString();
    }

    await writeVercelStore(store);

    // Immediately remove inline buttons & confirm to admin
    if (chatId && messageId) {
      await tg(botToken, 'editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] },
      });

      await tg(botToken, 'sendMessage', {
        chat_id: chatId,
        text: isApprove
          ? `Qəbul etdiniz (#${id}${item ? ` — ${item.amount.toFixed(2)} AZN` : ''})`
          : `Ləğv etdiniz (#${id}${item ? ` — ${item.amount.toFixed(2)} AZN` : ''})`,
      });
    }
  }

  return res.status(200).json({ ok: true });
}

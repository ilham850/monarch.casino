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

    if (
      data.startsWith('dep_approve_') ||
      data.startsWith('dep_reject_') ||
      data.startsWith('wdr_approve_') ||
      data.startsWith('wdr_reject_')
    ) {
      const isDeposit = data.startsWith('dep_');
      const isApprove = data.includes('_approve_');
      const id = Number(data.split('_')[2]);

      const store = readVercelStore();
      const list = isDeposit ? store.deposits : store.withdrawals;
      const item = list.find((x) => x.id === id);
      if (item) {
        item.status = isApprove ? 'APPROVED' : 'REJECTED';
        item.updatedAt = new Date().toISOString();
        writeVercelStore(store);
      }

      // Immediately remove inline buttons from the admin notification message
      if (chatId && messageId) {
        await tg(botToken, 'editMessageReplyMarkup', {
          chat_id: chatId,
          message_id: messageId,
          reply_markup: { inline_keyboard: [] },
        });

        await tg(botToken, 'sendMessage', {
          chat_id: chatId,
          text: isApprove
            ? `Qəbul etdiniz (#${id})`
            : `Ləğv etdiniz (#${id})`,
        });
      }
    }
  }

  return res.status(200).json({ ok: true });
}

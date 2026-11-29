import { readVercelStore } from './_store.js';

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const clientId = String(req.query?.clientId || '');
  const store = readVercelStore();

  const deposits = store.deposits
    .filter((d) => d.clientId === clientId)
    .slice(-15)
    .reverse();
  const withdrawals = store.withdrawals
    .filter((w) => w.clientId === clientId)
    .slice(-15)
    .reverse();

  return res.status(200).json({ ok: true, deposits, withdrawals });
}

import { readVercelStore } from './_store.js';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).end();

  const clientId = String(req.query?.clientId || '');
  const store = await readVercelStore();

  const deposits = store.deposits
    .filter((d) => d.clientId === clientId)
    .slice(-20)
    .reverse();
  const withdrawals = store.withdrawals
    .filter((w) => w.clientId === clientId)
    .slice(-20)
    .reverse();

  return res.status(200).json({ ok: true, deposits, withdrawals });
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  return res.status(200).json({
    ok: true,
    cardNumber: process.env.DEPOSIT_CARD_NUMBER || '5243754450595705',
    bankName: process.env.DEPOSIT_BANK_NAME || 'UNİBANK',
  });
}

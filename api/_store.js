import fs from 'node:fs';

const TMP_STORE_PATH = '/tmp/monarch_casino_store.json';

function getDefaultStore() {
  return {
    payment: {
      cardNumber: process.env.DEPOSIT_CARD_NUMBER || '5243754450595705',
      bankName: process.env.DEPOSIT_BANK_NAME || 'UNİBANK',
    },
    deposits: [],
    withdrawals: [],
  };
}

export function readVercelStore() {
  try {
    if (fs.existsSync(TMP_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TMP_STORE_PATH, 'utf8'));
      return {
        ...getDefaultStore(),
        ...parsed,
        payment: { ...getDefaultStore().payment, ...(parsed.payment || {}) },
      };
    }
  } catch {
    // Ignore read error
  }
  return getDefaultStore();
}

export function writeVercelStore(store) {
  try {
    fs.writeFileSync(TMP_STORE_PATH, JSON.stringify(store), 'utf8');
  } catch {
    // Ignore write error in restricted tmp
  }
}

export function getAdminChatIds() {
  const raw = process.env.TELEGRAM_ADMIN_CHAT_ID || '';
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export async function parseRequestBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body);
    } catch {
      return {};
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

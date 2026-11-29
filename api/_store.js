import fs from 'node:fs';

const TMP_STORE_PATH = '/tmp/monarch_casino_store.json';
const KV_KEY = 'monarch_casino_store_v1';

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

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

function normalizeStore(parsed) {
  const def = getDefaultStore();
  return {
    ...def,
    ...(parsed || {}),
    payment: { ...def.payment, ...(parsed?.payment || {}) },
    deposits: Array.isArray(parsed?.deposits) ? parsed.deposits : [],
    withdrawals: Array.isArray(parsed?.withdrawals) ? parsed.withdrawals : [],
  };
}

export async function readVercelStore() {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(`${kv.url}/get/${KV_KEY}`, {
        headers: { Authorization: `Bearer ${kv.token}` },
      });
      const json = await res.json();
      if (json && typeof json.result === 'string' && json.result) {
        return normalizeStore(JSON.parse(json.result));
      }
      if (json && json.result && typeof json.result === 'object') {
        return normalizeStore(json.result);
      }
    } catch (err) {
      console.error('KV read error:', err.message);
    }
  }

  try {
    if (fs.existsSync(TMP_STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(TMP_STORE_PATH, 'utf8'));
      return normalizeStore(parsed);
    }
  } catch {
    // Ignore read error
  }
  return getDefaultStore();
}

export async function writeVercelStore(store) {
  const payload = JSON.stringify(store);

  const kv = getKvConfig();
  if (kv) {
    try {
      await fetch(`${kv.url}/set/${KV_KEY}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: payload,
      });
    } catch (err) {
      console.error('KV write error:', err.message);
    }
  }

  try {
    fs.writeFileSync(TMP_STORE_PATH, payload, 'utf8');
  } catch {
    // Ignore tmp write error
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

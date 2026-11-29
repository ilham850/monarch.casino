import fs from 'node:fs';

const TMP_STORE_PATH = '/tmp/monarch_casino_store.json';
const KV_KEY = 'monarch_casino_store_v2';

function getKvConfig() {
  // Check standard Vercel KV / Upstash Redis env variable names first
  let url =
    process.env.KV_REST_API_URL ||
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.REDIS_REST_API_URL ||
    '';
  let token =
    process.env.KV_REST_API_TOKEN ||
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.REDIS_REST_API_TOKEN ||
    '';
  let source = url && token ? 'standard-env' : '';

  // Also auto-detect custom-prefixed Vercel Marketplace Redis env vars (e.g. MYAPP_KV_REST_API_URL)
  if (!url || !token) {
    const keys = Object.keys(process.env);
    const urlKey = keys.find(
      (k) => k.endsWith('_REST_API_URL') || k.endsWith('_REDIS_REST_URL')
    );
    const tokenKey = keys.find(
      (k) => k.endsWith('_REST_API_TOKEN') || k.endsWith('_REDIS_REST_TOKEN')
    );
    if (urlKey && tokenKey && process.env[urlKey] && process.env[tokenKey]) {
      url = process.env[urlKey];
      token = process.env[tokenKey];
      source = urlKey;
    }
  }

  return url && token ? { url: url.replace(/\/$/, ''), token, source } : null;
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

export function getStorageMode() {
  return getKvConfig() ? 'upstash-kv' : 'tmp-memory-fallback';
}

export async function readVercelStore() {
  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(kv.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['GET', KV_KEY]),
      });
      const json = await res.json();
      if (json && typeof json.result === 'string' && json.result) {
        const parsed = normalizeStore(JSON.parse(json.result));
        globalThis.__MONARCH_STORE__ = parsed;
        return parsed;
      }
      if (json && json.result && typeof json.result === 'object') {
        const parsed = normalizeStore(json.result);
        globalThis.__MONARCH_STORE__ = parsed;
        return parsed;
      }
    } catch (err) {
      console.error('[MONARCH:STORE] KV read failed:', err.message);
    }
  }

  try {
    if (fs.existsSync(TMP_STORE_PATH)) {
      const parsed = normalizeStore(JSON.parse(fs.readFileSync(TMP_STORE_PATH, 'utf8')));
      globalThis.__MONARCH_STORE__ = parsed;
      return parsed;
    }
  } catch (err) {
    console.error('[MONARCH:STORE] /tmp read failed:', err.message);
  }

  if (globalThis.__MONARCH_STORE__) {
    return normalizeStore(globalThis.__MONARCH_STORE__);
  }

  return getDefaultStore();
}

export async function writeVercelStore(store) {
  const normalized = normalizeStore(store);
  const payload = JSON.stringify(normalized);
  globalThis.__MONARCH_STORE__ = normalized;

  const kv = getKvConfig();
  if (kv) {
    try {
      const res = await fetch(kv.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${kv.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(['SET', KV_KEY, payload]),
      });
      const json = await res.json().catch(() => ({}));
      console.log('[MONARCH:STORE] KV write:', res.status, json.result || json.error || 'ok');
    } catch (err) {
      console.error('[MONARCH:STORE] KV write failed:', err.message);
    }
  } else {
    console.log(
      '[MONARCH:STORE] Using /tmp+memory fallback (configure KV_REST_API_URL & KV_REST_API_TOKEN for cross-instance persistence on Vercel)'
    );
  }

  try {
    fs.writeFileSync(TMP_STORE_PATH, payload, 'utf8');
  } catch (err) {
    console.error('[MONARCH:STORE] /tmp write failed:', err.message);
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

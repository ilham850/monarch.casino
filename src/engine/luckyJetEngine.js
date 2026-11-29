/**
 * Globally Synchronized Lucky Jet Live Round Engine
 *
 * Uses a deterministic UTC 1-hour window epoch + SplitMix32 cryptographic-style hash
 * so EVERY browser, tab, phone, or device opened at the same moment sees:
 * - the exact same Round ID
 * - the exact same phase (BETTING / FLYING / CRASHED)
 * - the exact same live multiplier (x) and flight trajectory
 * - the exact same crash point and recent 16-round history
 */

export const BETTING_DURATION_MS = 4500; // 4.5s betting countdown
export const CRASH_PAUSE_MS = 3200; // 3.2s crash display pause
export const GROWTH_RATE = 0.095; // multiplier(t) = e^(0.095 * tSeconds)

const WINDOW_MS = 3600 * 1000; // 1-hour deterministic sync window
const SALT = 0x9e3779b9;

function hashUint32(n) {
  let x = (n ^ SALT) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  x = (x ^ (x >>> 16)) >>> 0;
  return x;
}

/**
 * Generates a realistic, non-repeating crash multiplier for any global round seed.
 * Distribution (~4% house edge):
 * - ~4% instant 1.00x crash
 * - ~36% early 1.02x - 1.60x
 * - ~41% mid 1.61x - 5.00x
 * - ~10% high 5.01x - 10.00x
 * - ~9% mega 10.01x - 150.00x
 */
export function getCrashPointForSeed(seed) {
  const h = hashUint32(seed);
  const u = h / 4294967296; // [0, 1)
  const houseEdge = 0.04;
  if (u < houseEdge) return 1.0;
  const raw = (1 - houseEdge) / (1 - u);
  return Math.min(150, Math.max(1.02, Math.floor(raw * 100) / 100));
}

export function getFlightDurationMs(crashPoint) {
  if (crashPoint <= 1.0) return 180;
  return Math.max(250, Math.round((Math.log(crashPoint) / GROWTH_RATE) * 1000));
}

function buildRound(windowIndex, localIndex, startMs) {
  const seed = Math.imul(windowIndex, 100003) + localIndex * 7919 + 17;
  const crashPoint = getCrashPointForSeed(seed);
  const flightMs = getFlightDurationMs(crashPoint);
  const totalMs = BETTING_DURATION_MS + flightMs + CRASH_PAUSE_MS;
  const roundId = windowIndex * 1000 + localIndex;

  return {
    roundId,
    startTimestamp: startMs,
    flightStartTimestamp: startMs + BETTING_DURATION_MS,
    crashTimestamp: startMs + BETTING_DURATION_MS + flightMs,
    endTimestamp: startMs + totalMs,
    crashPoint,
    flightMs,
    totalMs,
  };
}

// Cache recent window timelines in memory for instant O(1) lookups on every animation frame
const windowCache = new Map();

function getWindowRounds(windowIndex) {
  if (windowCache.has(windowIndex)) {
    return windowCache.get(windowIndex);
  }

  const windowStart = windowIndex * WINDOW_MS;
  const windowEnd = windowStart + WINDOW_MS;
  const rounds = [];
  let cursor = windowStart;
  let localIndex = 0;

  while (cursor < windowEnd) {
    const r = buildRound(windowIndex, localIndex, cursor);
    rounds.push(r);
    cursor = r.endTimestamp;
    localIndex++;
  }

  // Keep cache small (max 4 windows)
  if (windowCache.size > 4) {
    const oldestKey = windowCache.keys().next().value;
    windowCache.delete(oldestKey);
  }
  windowCache.set(windowIndex, rounds);
  return rounds;
}

/**
 * Computes the exact live state of Lucky Jet at any UTC timestamp `nowMs`.
 * Deterministic across all clients and tabs.
 */
export function getLiveRoundState(nowMs = Date.now()) {
  const windowIndex = Math.floor(nowMs / WINDOW_MS);
  const rounds = getWindowRounds(windowIndex);

  let currentIdx = rounds.length - 1;
  for (let i = 0; i < rounds.length; i++) {
    if (nowMs >= rounds[i].startTimestamp && nowMs < rounds[i].endTimestamp) {
      currentIdx = i;
      break;
    }
  }

  const round = rounds[currentIdx];
  const elapsedInRound = Math.max(0, nowMs - round.startTimestamp);

  let phase = 'BETTING';
  let multiplier = 1.0;
  let countdownMs = 0;
  let flightSeconds = 0;

  if (nowMs < round.flightStartTimestamp) {
    phase = 'BETTING';
    multiplier = 1.0;
    countdownMs = Math.max(0, round.flightStartTimestamp - nowMs);
  } else if (nowMs < round.crashTimestamp) {
    phase = 'FLYING';
    flightSeconds = (nowMs - round.flightStartTimestamp) / 1000;
    const rawMult = Math.pow(Math.E, GROWTH_RATE * flightSeconds);
    multiplier = Math.min(round.crashPoint, Math.max(1.0, Math.floor(rawMult * 100) / 100));
  } else {
    phase = 'CRASHED';
    multiplier = round.crashPoint;
    flightSeconds = round.flightMs / 1000;
  }

  // Gather the last 16 completed rounds (including current round if already CRASHED)
  const history = [];
  if (phase === 'CRASHED') {
    history.push({ roundId: round.roundId, value: round.crashPoint });
  }

  for (let i = currentIdx - 1; i >= 0 && history.length < 16; i--) {
    history.push({ roundId: rounds[i].roundId, value: rounds[i].crashPoint });
  }

  if (history.length < 16) {
    const prevRounds = getWindowRounds(windowIndex - 1);
    for (let i = prevRounds.length - 1; i >= 0 && history.length < 16; i--) {
      history.push({ roundId: prevRounds[i].roundId, value: prevRounds[i].crashPoint });
    }
  }

  return {
    roundId: round.roundId,
    startTimestamp: round.startTimestamp,
    phase,
    multiplier,
    crashPoint: round.crashPoint,
    countdownMs,
    flightSeconds,
    elapsedInRound,
    history,
  };
}

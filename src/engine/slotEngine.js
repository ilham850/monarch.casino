import { CREDITS_PER_AZN, PAYLINES, SYMBOLS } from '../data/games.js';

/**
 * House-Safe Strict 3x5 Slot Math Engine (100 credits = 1 AZN)
 *
 * Kassa-Protection Payout Profile:
 * - Balanced house-safe win rate (~16.4%, up ~4.6% from ~11.8%) so players stay engaged while kassa stays protected.
 * - Small wins at Bet = 1 typically fall in 0.20 - 0.80 AZN range, spaced out cleanly.
 * - Cherry leads line wins (~65% of wins), with cooldown so it never hits back-to-back.
 * - Watermelon & Grape wins happen rarely (~9% of wins).
 * - 3x Seven happens occasionally (~4.5% of wins = 1.00 AZN at Bet=1).
 * - 5x Seven (50 AZN at Bet=1) is ultra-rare (~0.08% of wins => ~1 in 10,000+ spins).
 */

const LOW_FRUITS = ['orange', 'lemon', 'plum'];
const MID_FRUITS = ['watermelon', 'grape'];
const ALL_REGULAR = ['cherry', 'lemon', 'orange', 'plum', 'grape', 'watermelon', 'seven'];

let lastSpinWasWin = false;

function pickFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Evaluates a 3x5 grid against ONLY the selected active paylines (1..20) and scatter rules.
 */
export function evaluateGrid(grid, activeLines, bet) {
  const totalBetCredits = activeLines * bet;
  const totalBet = Number((totalBetCredits / CREDITS_PER_AZN).toFixed(2));
  const winningLines = [];
  let lineWinCredits = 0;

  const linesToCheck = PAYLINES.slice(0, activeLines);

  for (const payline of linesToCheck) {
    const [r0, c0] = payline.coords[0];
    const firstSymbol = grid[r0][c0];
    if (firstSymbol === 'scatter') continue;

    let count = 1;
    for (let i = 1; i < payline.coords.length; i++) {
      const [ri, ci] = payline.coords[i];
      if (grid[ri][ci] === firstSymbol) {
        count++;
      } else {
        break;
      }
    }

    const symbolDef = SYMBOLS[firstSymbol];
    const minMatch = symbolDef.minMatch || 3;

    if (count >= minMatch) {
      const baseCredits = symbolDef.payouts[count] || 0;
      const credits = baseCredits * bet;
      const payout = Number((credits / CREDITS_PER_AZN).toFixed(2));
      if (credits > 0) {
        lineWinCredits += credits;
        const cells = payline.coords.slice(0, count).map(([row, col]) => ({ row, col }));
        winningLines.push({
          lineId: payline.id,
          color: payline.color,
          coords: payline.coords,
          rows: payline.rows,
          symbolId: firstSymbol,
          count,
          credits,
          payout,
          cells,
        });
      }
    }
  }

  // Scatter (anywhere on 3x5 grid)
  const scatterCells = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 5; col++) {
      if (grid[row][col] === 'scatter') {
        scatterCells.push({ row, col });
      }
    }
  }

  let scatterWin = null;
  let scatterCredits = 0;
  if (scatterCells.length >= 3) {
    const count = Math.min(scatterCells.length, 5);
    const baseCredits = SYMBOLS.scatter.payouts[count] || 0;
    scatterCredits = baseCredits * bet;
    const payout = Number((scatterCredits / CREDITS_PER_AZN).toFixed(2));
    if (scatterCredits > 0) {
      scatterWin = {
        symbolId: 'scatter',
        count: scatterCells.length,
        credits: scatterCredits,
        payout,
        cells: scatterCells,
      };
    }
  }

  const totalWinCredits = lineWinCredits + scatterCredits;
  const totalWin = Number((totalWinCredits / CREDITS_PER_AZN).toFixed(2));

  return {
    grid,
    winningLines,
    scatterWin,
    totalWinCredits,
    totalWin,
    totalBetCredits,
    totalBet,
    isBigWin: totalWin >= totalBet * 10,
    isMegaWin: totalWin >= totalBet * 30,
  };
}

/**
 * Builds a clean non-winning 3x5 board (0 AZN win) with natural visual variety
 * (occasional 1-2 scatters or 1-2 sevens as visual teasers, never paying).
 */
function buildCleanMissGrid() {
  const col0Pool = ['lemon', 'orange', 'plum', 'watermelon'];
  const col1Pool = ['grape', 'cherry', 'seven'];
  const restPool = ALL_REGULAR;

  const grid = [
    Array(5).fill('lemon'),
    Array(5).fill('orange'),
    Array(5).fill('plum'),
  ];

  for (let r = 0; r < 3; r++) {
    grid[r][0] = pickFrom(col0Pool);
    grid[r][1] = pickFrom(col1Pool);
    for (let c = 2; c < 5; c++) {
      grid[r][c] = pickFrom(restPool);
    }
  }

  // Keep sevens sparse on miss boards (at most 1-2 scattered teasers)
  let sevenCount = 0;
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[r][c] === 'seven') {
        sevenCount++;
        if (sevenCount > 2) grid[r][c] = pickFrom(LOW_FRUITS);
      }
    }
  }

  // Occasional 1 or 2 teaser scatters
  if (Math.random() < 0.24) {
    const c1 = Math.floor(Math.random() * 5);
    grid[Math.floor(Math.random() * 3)][c1] = 'scatter';
    if (Math.random() < 0.3) {
      const c2 = (c1 + 2) % 5;
      grid[Math.floor(Math.random() * 3)][c2] = 'scatter';
    }
  }

  return grid;
}

/**
 * Builds a controlled winning grid targeting a specific symbol & match length on 1 active payline,
 * ensuring clean kassa-safe payouts without accidental runaway multi-line floods.
 */
function buildTargetedLineWinGrid(activeLines, targetSymbol, targetCount) {
  const grid = buildCleanMissGrid();

  // Pick a random active payline (1..activeLines)
  const chosenLine = PAYLINES[Math.floor(Math.random() * activeLines)];
  const fillerOther = targetSymbol === 'plum' ? 'orange' : 'plum';

  // Ensure columns 0..targetCount-1 don't accidentally match targetSymbol on non-chosen rows
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[r][c] === targetSymbol || grid[r][c] === 'scatter') {
        grid[r][c] = fillerOther;
      }
    }
  }

  // Place exact targetSymbol along chosenLine[0..targetCount-1]
  for (let i = 0; i < targetCount; i++) {
    const [r, c] = chosenLine.coords[i];
    grid[r][c] = targetSymbol;
  }

  // Ensure the next column on chosenLine breaks the run if targetCount < 5
  if (targetCount < 5) {
    const [rNext, cNext] = chosenLine.coords[targetCount];
    if (grid[rNext][cNext] === targetSymbol) {
      grid[rNext][cNext] = fillerOther;
    }
  }

  return grid;
}

/**
 * Builds a controlled 3x or 4x Scatter win grid.
 */
function buildScatterWinGrid(scatterCount) {
  const grid = buildCleanMissGrid();
  // Remove any existing scatters first
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      if (grid[r][c] === 'scatter') grid[r][c] = pickFrom(LOW_FRUITS);
    }
  }
  // Pick distinct columns for scatterCount
  const cols = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, scatterCount);
  for (const c of cols) {
    const r = Math.floor(Math.random() * 3);
    grid[r][c] = 'scatter';
  }
  return grid;
}

/**
 * Main Spin Generator — Strict Kassa-Safe Distribution
 */
export function spinReels(activeLines, bet) {
  // Balanced win rate (~16.4% overall, +4.6% from previous ~11.8%) while still preventing cherry spam
  const hitChance = lastSpinWasWin ? 0.06 : 0.185;

  if (Math.random() >= hitChance) {
    lastSpinWasWin = false;
    const missGrid = buildCleanMissGrid();
    return evaluateGrid(missGrid, activeLines, bet);
  }

  lastSpinWasWin = true;
  const tierRoll = Math.random();
  let grid;

  if (tierRoll < 0.65) {
    // 65% of wins: Cherry (mostly 3x = 0.20 AZN, sometimes 4x = 0.50 AZN or 2x = 0.05 AZN at Bet=1)
    const sub = Math.random();
    const count = sub < 0.62 ? 3 : sub < 0.88 ? 4 : 2;
    grid = buildTargetedLineWinGrid(activeLines, 'cherry', count);
  } else if (tierRoll < 0.85) {
    // 20% of wins: Low fruits (orange / lemon / plum) — 3x (0.20 AZN) or 4x (0.50 AZN) at Bet=1
    const sym = pickFrom(LOW_FRUITS);
    const count = Math.random() < 0.72 ? 3 : 4;
    grid = buildTargetedLineWinGrid(activeLines, sym, count);
  } else if (tierRoll < 0.94) {
    // 9% of wins: Rare Watermelon or Grape — 3x (0.50 AZN at Bet=1)
    const sym = pickFrom(MID_FRUITS);
    grid = buildTargetedLineWinGrid(activeLines, sym, 3);
  } else if (tierRoll < 0.985) {
    // 4.5% of wins: Occasional 3x Seven (1.00 AZN at Bet=1)
    grid = buildTargetedLineWinGrid(activeLines, 'seven', 3);
  } else if (tierRoll < 0.9992) {
    // ~1.4% of wins: Rare 3x Scatter (0.20 AZN) or very rare 4x Scatter (1.00 AZN)
    const scCount = Math.random() < 0.85 ? 3 : 4;
    grid = buildScatterWinGrid(scCount);
  } else {
    // 0.08% of wins (~1 in 10,000+ spins): Ultra-rare 5x Seven (50.00 AZN at Bet=1)
    grid = buildTargetedLineWinGrid(activeLines, 'seven', 5);
  }

  const result = evaluateGrid(grid, activeLines, bet);

  // Guard: keep small wins tidy at Bet=1 (unless it's the rare 3x/5x seven or 4x scatter)
  if (result.totalWin === 0) {
    lastSpinWasWin = false;
  }

  return result;
}

export function createInitialGrid() {
  return [
    ['seven', 'watermelon', 'scatter', 'watermelon', 'seven'],
    ['grape', 'plum', 'seven', 'orange', 'grape'],
    ['cherry', 'lemon', 'plum', 'orange', 'cherry'],
  ];
}

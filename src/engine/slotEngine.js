import { CREDITS_PER_AZN, PAYLINES, SYMBOLS } from '../data/games.js';

/**
 * MONARCH CASINO 3x5 Slot Math Engine (100 credits = 1 AZN)
 *
 * Rules & Profile:
 * - Balanced win rate (~17% base), dynamically boosted for high-deposit losing accounts.
 * - Stacked (alt-üst) fruit screens appear ~2-3 times per session (çıx-gir), spaced out
 *   with cooldown so high-payout stacked screens never hit back-to-back:
 *   * Mostly 1st & 2nd column stacked Cherry screens.
 *   * 1-2-3 column Lemon & Plum screens.
 * - Watermelon & Grape invariants (enforced on EVERY generated board):
 *   * Max 2 vertically per column (never 3 stacked in any column).
 *   * Never a 5-of-a-kind line win.
 * - 5x Seven (777) drop share tuned to 5%-10% of wins (~6.0% base, up to ~9.5% for
 *   high-deposit losing accounts).
 */

const LOW_FRUITS = ['orange', 'lemon', 'plum'];
const MID_FRUITS = ['watermelon', 'grape'];
const SAFE_FILLERS = ['orange', 'lemon', 'plum'];
const ALL_REGULAR = ['cherry', 'lemon', 'orange', 'plum', 'grape', 'watermelon', 'seven'];

let lastSpinWasWin = false;
let lastSpinWasBigStacked = false;
let sessionStackedCount = 0;
let sessionStackedTarget = Math.random() < 0.5 ? 2 : 3;
let spinsSinceLastStacked = 99;

function pickFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Resets per-entry ("çıx-gir") session counters when entering or switching a slot game.
 */
export function resetSlotSession() {
  lastSpinWasWin = false;
  lastSpinWasBigStacked = false;
  sessionStackedCount = 0;
  sessionStackedTarget = Math.random() < 0.5 ? 2 : 3; // 2-3 stacked fruit screens per session
  spinsSinceLastStacked = 99;
}

/**
 * Computes a normalized [0..1] boost factor for accounts that have deposited significantly
 * and are currently in a net losing state.
 */
function computeLossBoost(playerContext) {
  if (!playerContext || typeof playerContext !== 'object') return 0;

  const balance = Math.max(0, Number(playerContext.balance) || 0);
  const totalDeposited = Math.max(0, Number(playerContext.totalDeposited) || 0);
  const totalWithdrawn = Math.max(0, Number(playerContext.totalWithdrawn) || 0);
  const totalWagered = Math.max(0, Number(playerContext.totalWagered) || 0);
  const totalWon = Math.max(0, Number(playerContext.totalWon) || 0);

  if (totalDeposited >= 20) {
    const netLoss = Math.max(0, totalDeposited - (balance + totalWithdrawn));
    if (netLoss > 0) {
      const lossRatio = Math.min(1, netLoss / totalDeposited);
      const depositScale = Math.min(1, totalDeposited / 150);
      return Math.min(1, lossRatio * (0.45 + 0.55 * depositScale));
    }
  }

  const wagerLoss = Math.max(0, totalWagered - totalWon);
  if (wagerLoss >= 15) {
    return Math.min(0.35, wagerLoss / 120);
  }

  return 0;
}

/**
 * Strictly enforces Watermelon & Grape invariants on ANY 3x5 grid:
 * 1. No column may contain 3 vertical 'watermelon' or 3 vertical 'grape' (max 2 per column).
 * 2. No payline (1..20) may contain 5 consecutive 'watermelon' or 5 consecutive 'grape'.
 */
function enforceSymbolConstraints(grid) {
  for (let pass = 0; pass < 2; pass++) {
    // 1. Break any 5-of-a-kind payline for watermelon or grape
    for (const payline of PAYLINES) {
      const firstCoord = payline.coords[0];
      const sym = grid[firstCoord[0]][firstCoord[1]];
      if (sym !== 'watermelon' && sym !== 'grape') continue;

      let allFive = true;
      for (let i = 1; i < 5; i++) {
        const [r, c] = payline.coords[i];
        if (grid[r][c] !== sym) {
          allFive = false;
          break;
        }
      }
      if (allFive) {
        const [r4, c4] = payline.coords[4];
        grid[r4][c4] = pickFrom(SAFE_FILLERS);
      }
    }

    // 2. Ensure max 2 vertical watermelon and max 2 vertical grape in every column
    for (let c = 0; c < 5; c++) {
      for (const restricted of MID_FRUITS) {
        let count = 0;
        for (let r = 0; r < 3; r++) {
          if (grid[r][c] === restricted) count++;
        }
        if (count >= 3) {
          const replaceRow = Math.floor(Math.random() * 3);
          grid[replaceRow][c] = pickFrom(SAFE_FILLERS);
        }
      }
    }
  }

  return grid;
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

  return enforceSymbolConstraints(grid);
}

/**
 * Builds a controlled winning grid targeting a specific symbol & match length on 1 active payline,
 * ensuring clean payouts without accidental runaway multi-line floods.
 */
function buildTargetedLineWinGrid(activeLines, targetSymbol, targetCount) {
  const grid = buildCleanMissGrid();

  // Safety guard: never allow 5-of-a-kind for watermelon or grape
  const safeCount =
    (targetSymbol === 'watermelon' || targetSymbol === 'grape') && targetCount >= 5
      ? 4
      : targetCount;

  // Pick a random active payline (1..activeLines)
  const chosenLine = PAYLINES[Math.floor(Math.random() * activeLines)];
  const fillerOther = targetSymbol === 'plum' ? 'orange' : 'plum';

  // Ensure columns don't accidentally match targetSymbol on non-chosen rows
  for (let c = 0; c < 5; c++) {
    for (let r = 0; r < 3; r++) {
      if (grid[r][c] === targetSymbol || grid[r][c] === 'scatter') {
        grid[r][c] = fillerOther;
      }
    }
  }

  // Place exact targetSymbol along chosenLine[0..safeCount-1]
  for (let i = 0; i < safeCount; i++) {
    const [r, c] = chosenLine.coords[i];
    grid[r][c] = targetSymbol;
  }

  // Ensure the next column on chosenLine breaks the run if safeCount < 5
  if (safeCount < 5) {
    const [rNext, cNext] = chosenLine.coords[safeCount];
    if (grid[rNext][cNext] === targetSymbol) {
      grid[rNext][cNext] = fillerOther;
    }
  }

  return enforceSymbolConstraints(grid);
}

/**
 * Builds a stacked (alt-üst) Cherry screen on columns 1 & 2 (col 0 & col 1).
 * Keeps col 2 controlled so payouts stay balanced and never runaway.
 */
function buildStackedCherryCols12Grid() {
  const grid = buildCleanMissGrid();
  const nonCherryPool = ['lemon', 'orange', 'plum', 'watermelon', 'grape'];

  // Stack cherry vertically across all 3 rows in columns 0 and 1
  for (let r = 0; r < 3; r++) {
    grid[r][0] = 'cherry';
    grid[r][1] = 'cherry';
  }

  // Break column 2 cleanly (at most 1 cherry cell occasionally for light 3x boost)
  const bonusCherryRow = Math.random() < 0.25 ? Math.floor(Math.random() * 3) : -1;
  for (let r = 0; r < 3; r++) {
    grid[r][2] = r === bonusCherryRow ? 'cherry' : pickFrom(nonCherryPool);
    for (let c = 3; c < 5; c++) {
      if (grid[r][c] === 'cherry' || grid[r][c] === 'scatter') {
        grid[r][c] = pickFrom(nonCherryPool);
      }
    }
  }

  return enforceSymbolConstraints(grid);
}

/**
 * Builds a stacked 1-2-3 column screen for Lemon or Plum (columns 0, 1, and 2).
 * Breaks column 3 so it remains a clean 3-column fruit screen.
 */
function buildStackedFruitCols123Grid(symbolId) {
  const grid = buildCleanMissGrid();
  const breakPool = ['orange', 'cherry', 'watermelon', 'grape'].filter((s) => s !== symbolId);

  for (let r = 0; r < 3; r++) {
    grid[r][0] = symbolId;
    grid[r][1] = symbolId;
    grid[r][2] = symbolId;
    grid[r][3] = pickFrom(breakPool);
    if (grid[r][4] === symbolId || grid[r][4] === 'scatter') {
      grid[r][4] = pickFrom(breakPool);
    }
  }

  return enforceSymbolConstraints(grid);
}

/**
 * Builds a controlled 3x or 4x Scatter win grid.
 */
function buildScatterWinGrid(scatterCount) {
  const grid = buildCleanMissGrid();
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 5; c++) {
      if (grid[r][c] === 'scatter') grid[r][c] = pickFrom(LOW_FRUITS);
    }
  }
  const cols = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).slice(0, scatterCount);
  for (const c of cols) {
    const r = Math.floor(Math.random() * 3);
    grid[r][c] = 'scatter';
  }
  return enforceSymbolConstraints(grid);
}

/**
 * Main Spin Generator
 * @param {number} activeLines
 * @param {number} bet
 * @param {object} [playerContext] - { balance, totalDeposited, totalWithdrawn, totalWagered, totalWon }
 */
export function spinReels(activeLines, bet, playerContext = null) {
  spinsSinceLastStacked += 1;
  const lossBoost = computeLossBoost(playerContext);

  // Balanced hit rate (~17% base), slightly boosted for high-deposit losing accounts
  const hitChance = lastSpinWasWin
    ? 0.06 + lossBoost * 0.025
    : 0.185 + lossBoost * 0.045;

  if (Math.random() >= hitChance) {
    lastSpinWasWin = false;
    lastSpinWasBigStacked = false;
    const missGrid = buildCleanMissGrid();
    return evaluateGrid(missGrid, activeLines, bet);
  }

  lastSpinWasWin = true;
  let grid;

  // Stacked (alt-üst) fruit screens: ~2-3 times per session, never back-to-back high-payout
  const effectiveStackedTarget = sessionStackedTarget + (lossBoost >= 0.65 ? 1 : 0);
  const canTriggerStacked =
    sessionStackedCount < effectiveStackedTarget &&
    spinsSinceLastStacked >= 5 &&
    !lastSpinWasBigStacked;

  const stackedTriggerChance = 0.26 + lossBoost * 0.22;

  if (canTriggerStacked && Math.random() < stackedTriggerChance) {
    sessionStackedCount += 1;
    spinsSinceLastStacked = 0;
    lastSpinWasBigStacked = true;

    // Mostly 1-2 stacked cherry; losing/high-deposit accounts get a higher share of 1-2-3 lemon/plum screens
    const cherryStackChance = 0.62 - lossBoost * 0.14;
    if (Math.random() < cherryStackChance) {
      grid = buildStackedCherryCols12Grid();
    } else {
      const fruitSym = Math.random() < 0.5 ? 'lemon' : 'plum';
      grid = buildStackedFruitCols123Grid(fruitSym);
    }
  } else {
    lastSpinWasBigStacked = false;
    const tierRoll = Math.random();

    // 5x Seven (777) strictly in 5%-10% interval of wins (~5.5% base -> ~9.5% for high-deposit losing accounts)
    const seven5Share = 0.07 + lossBoost * 0.025;
    const seven4Share = 0.015 + lossBoost * 0.02;
    const seven3Share = 0.055 + lossBoost * 0.02;
    const scatterShare = 0.025;
    const midFruitShare = 0.09; // Watermelon / Grape (3x or 4x only, NEVER 5x)
    const lowFruitShare = 0.22; // Orange / Lemon / Plum (3x or 4x)

    const cSeven5 = seven5Share;
    const cSeven4 = cSeven5 + seven4Share;
    const cSeven3 = cSeven4 + seven3Share;
    const cScatter = cSeven3 + scatterShare;
    const cMid = cScatter + midFruitShare;
    const cLow = cMid + lowFruitShare;

    if (tierRoll < cSeven5) {
      // 6.0% - 9.5% of wins: 5x Seven (777)
      grid = buildTargetedLineWinGrid(activeLines, 'seven', 5);
    } else if (tierRoll < cSeven4) {
      // 1.5% - 3.5% of wins: 4x Seven
      grid = buildTargetedLineWinGrid(activeLines, 'seven', 4);
    } else if (tierRoll < cSeven3) {
      // 5.5% - 7.5% of wins: 3x Seven
      grid = buildTargetedLineWinGrid(activeLines, 'seven', 3);
    } else if (tierRoll < cScatter) {
      // 2.5% of wins: 3x or 4x Scatter
      const scCount = Math.random() < 0.82 ? 3 : 4;
      grid = buildScatterWinGrid(scCount);
    } else if (tierRoll < cMid) {
      // 9% of wins: Watermelon or Grape — strictly 3x or 4x (NEVER 5x)
      const sym = pickFrom(MID_FRUITS);
      const count = Math.random() < 0.78 ? 3 : 4;
      grid = buildTargetedLineWinGrid(activeLines, sym, count);
    } else if (tierRoll < cLow) {
      // 22% of wins: Orange / Lemon / Plum — 3x or 4x
      const sym = pickFrom(LOW_FRUITS);
      const count = Math.random() < 0.7 ? 3 : 4;
      grid = buildTargetedLineWinGrid(activeLines, sym, count);
    } else {
      // Remaining (~46%-53.5%): Cherry (2x, 3x, or 4x)
      const sub = Math.random();
      const count = sub < 0.6 ? 3 : sub < 0.88 ? 4 : 2;
      grid = buildTargetedLineWinGrid(activeLines, 'cherry', count);
    }
  }

  grid = enforceSymbolConstraints(grid);
  const result = evaluateGrid(grid, activeLines, bet);

  if (result.totalWin === 0) {
    lastSpinWasWin = false;
  }

  return result;
}

export function createInitialGrid() {
  return enforceSymbolConstraints([
    ['seven', 'watermelon', 'scatter', 'watermelon', 'seven'],
    ['grape', 'plum', 'seven', 'orange', 'grape'],
    ['cherry', 'lemon', 'plum', 'orange', 'cherry'],
  ]);
}

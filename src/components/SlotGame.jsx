import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Coins,
  HelpCircle,
  Home,
  Play,
  Square,
  Trophy,
  X,
} from 'lucide-react';
import {
  BET_OPTIONS,
  BET_ROWS,
  CREDITS_PER_AZN,
  LINE_ROWS,
  SYMBOLS,
  SYMBOL_LIST,
} from '../data/games.js';
import { createInitialGrid, spinReels } from '../engine/slotEngine.js';
import { soundEngine } from '../engine/soundEngine.js';
import SymbolImage from './SymbolImage.jsx';

const LEFT_LINE_IDS = [4, 2, 6, 9, 1, 8, 7, 3, 5, 10];
const RIGHT_LINE_IDS = [14, 12, 16, 18, 11, 19, 17, 13, 15, 20];
const SYMBOL_KEYS = Object.keys(SYMBOLS);

// Sequential left-to-right reel stop timings (ms): natural 1.05s minimum spin + ~250ms per reel
const REEL_STOP_DELAYS = [1050, 1300, 1550, 1800, 2050];

function formatAzn(credits) {
  return (credits / CREDITS_PER_AZN).toFixed(2);
}

/**
 * Picks a smooth qepik-by-qepik step (in credits, where 100 credits = 1 AZN)
 * for the 200ms TAKE transfer animation so wins tick down visibly into balance.
 */
function getTakeStepCredits(totalCredits) {
  if (totalCredits <= 50) return 1; // 0.01 AZN per 200ms
  if (totalCredits <= 200) return 5; // 0.05 AZN per 200ms
  if (totalCredits <= 600) return 10; // 0.10 AZN per 200ms
  if (totalCredits <= 1500) return 25; // 0.25 AZN per 200ms
  if (totalCredits <= 4000) return 50; // 0.50 AZN per 200ms
  return 100; // 1.00 AZN per 200ms
}

/**
 * Phases:
 * - IDLE: ready to SPIN
 * - SPINNING: 5 reels rolling downward, stops left-to-right; button = STOP
 * - WIN_FLASH: all winning symbols glow together; button = STOP
 * - WIN_COUNTING: winning lines highlight one-by-one, WIN box accumulates; button = STOP
 * - TAKE_READY: full win in WIN box waiting to be collected; button = TAKE
 * - TAKING: transferring win qepik-by-qepik every 200ms to balance; button = TAKE (2nd click = instant)
 */
export default function SlotGame({ game, balance, onDeductBet, onCreditWin, onBack }) {
  const [grid, setGrid] = useState(() => createInitialGrid());
  const [activeLines, setActiveLines] = useState(20);
  const [bet, setBet] = useState(5); // Default Bet = 5 (20 lines x 5 = 100 credits = 1.00 AZN)

  const [phase, setPhase] = useState('IDLE');
  const [spinningCols, setSpinningCols] = useState([false, false, false, false, false]);
  const [landedCols, setLandedCols] = useState([false, false, false, false, false]);
  const [autoSpin, setAutoSpin] = useState(false);

  const [lastResult, setLastResult] = useState(null);
  const [displayedWinCredits, setDisplayedWinCredits] = useState(0);
  const [countingStepIndex, setCountingStepIndex] = useState(-1); // -1 = show all, >=0 = specific winStep
  const [statusText, setStatusText] = useState('Xətt və mərc seçib SPIN düyməsini sıxın');
  const [activeModal, setActiveModal] = useState(null); // null | 'bet' | 'line' | 'paytable'

  // Refs to keep timers & uncollected win 100% race-free
  const timersRef = useRef([]);
  const intervalsRef = useRef([]);
  const phaseRef = useRef(phase);
  const outcomeRef = useRef(null);
  const winStepsRef = useRef([]);
  const pendingWinCreditsRef = useRef(0);
  const autoSpinRef = useRef(autoSpin);

  phaseRef.current = phase;
  autoSpinRef.current = autoSpin;

  const theme = game.theme || {};
  const totalBetCredits = activeLines * bet;
  const totalBet = Number((totalBetCredits / CREDITS_PER_AZN).toFixed(2));
  const displayedWin = Number((displayedWinCredits / CREDITS_PER_AZN).toFixed(2));
  const controlsLocked = phase !== 'IDLE';

  function clearTimersAndIntervals() {
    timersRef.current.forEach((id) => clearTimeout(id));
    timersRef.current = [];
    intervalsRef.current.forEach((id) => clearInterval(id));
    intervalsRef.current = [];
  }

  function flushPendingWinIfAny() {
    if (pendingWinCreditsRef.current > 0) {
      const remAzn = Number((pendingWinCreditsRef.current / CREDITS_PER_AZN).toFixed(2));
      pendingWinCreditsRef.current = 0;
      onCreditWin(remAzn);
    }
  }

  // Cleanup on game switch or unmount (never lose uncollected win)
  useEffect(() => {
    clearTimersAndIntervals();
    flushPendingWinIfAny();
    setPhase('IDLE');
    setAutoSpin(false);
    setActiveModal(null);
    setSpinningCols([false, false, false, false, false]);
    setLandedCols([false, false, false, false, false]);
    setLastResult(null);
    setDisplayedWinCredits(0);
    setCountingStepIndex(-1);
    outcomeRef.current = null;
    winStepsRef.current = [];
    setGrid(createInitialGrid());
    setStatusText(`${game.name} — Xətt və mərc seçib SPIN düyməsini sıxın`);

    return () => {
      clearTimersAndIntervals();
      soundEngine.slotSpinStop();
      soundEngine.slotTakeStop();
      flushPendingWinIfAny();
    };
  }, [game.id]);

  // Auto-spin loop: triggers SPIN when IDLE, or auto-collects after short pause in TAKE_READY
  useEffect(() => {
    if (!autoSpin) return;
    if (phase === 'IDLE') {
      const t = setTimeout(() => {
        if (autoSpinRef.current && phaseRef.current === 'IDLE') {
          handleSpin();
        }
      }, 750);
      return () => clearTimeout(t);
    }
    if (phase === 'TAKE_READY') {
      const t = setTimeout(() => {
        if (autoSpinRef.current && phaseRef.current === 'TAKE_READY') {
          collectAllInstantly();
        }
      }, 1100);
      return () => clearTimeout(t);
    }
  }, [autoSpin, phase, balance, activeLines, bet]);

  function handleSelectBet(val) {
    if (controlsLocked) return;
    soundEngine.click();
    setBet(val);
    setActiveModal(null);
  }

  function handleSelectLine(val) {
    if (controlsLocked) return;
    soundEngine.click();
    setActiveLines(val);
    setActiveModal(null);
  }

  function handleMaxBet() {
    if (controlsLocked) return;
    soundEngine.click();
    setActiveLines(20);
    let bestBet = BET_OPTIONS[0];
    for (let i = BET_OPTIONS.length - 1; i >= 0; i--) {
      const candidateTotal = (20 * BET_OPTIONS[i]) / CREDITS_PER_AZN;
      if (candidateTotal <= balance) {
        bestBet = BET_OPTIONS[i];
        break;
      }
    }
    setBet(bestBet);
  }

  function handleBackClick() {
    clearTimersAndIntervals();
    soundEngine.slotSpinStop();
    soundEngine.slotTakeStop();
    flushPendingWinIfAny();
    onBack();
  }

  // ===== 1. SPIN & SEQUENTIAL LEFT-TO-RIGHT STOP =====
  function handleSpin() {
    if (phaseRef.current !== 'IDLE') return;

    if (balance < totalBet) {
      setAutoSpin(false);
      setStatusText('Balans kifayət etmir — mərcinizi azaldın və ya balansı artırın');
      return;
    }

    clearTimersAndIntervals();
    onDeductBet(totalBet);
    soundEngine.slotSpinStart();
    setActiveModal(null);
    setLastResult(null);
    setDisplayedWinCredits(0);
    setCountingStepIndex(-1);
    setLandedCols([false, false, false, false, false]);
    setSpinningCols([true, true, true, true, true]);
    setPhase('SPINNING');
    setStatusText('Barabanlar fırlanır... (Dayandırmaq üçün STOP)');

    const outcome = spinReels(activeLines, bet);
    outcomeRef.current = outcome;

    const colStopped = [false, false, false, false, false];

    // Smooth downward symbol shift for still-spinning columns (readable rhythm: 110ms)
    const rollInterval = setInterval(() => {
      setGrid((prev) => {
        const next = [
          [...prev[0]],
          [...prev[1]],
          [...prev[2]],
        ];
        for (let col = 0; col < 5; col++) {
          if (colStopped[col]) continue;
          // Shift column downward: row 2 <= row 1, row 1 <= row 0, row 0 <= new random symbol
          next[2][col] = prev[1][col];
          next[1][col] = prev[0][col];
          next[0][col] = SYMBOL_KEYS[Math.floor(Math.random() * SYMBOL_KEYS.length)];
        }
        return next;
      });
    }, 110);
    intervalsRef.current.push(rollInterval);

    // Sequential left-to-right reel stops (silent during automatic roll)
    REEL_STOP_DELAYS.forEach((delay, colIdx) => {
      const t = setTimeout(() => {
        colStopped[colIdx] = true;

        setSpinningCols((prev) => {
          const next = [...prev];
          next[colIdx] = false;
          return next;
        });

        setLandedCols((prev) => {
          const next = [...prev];
          next[colIdx] = true;
          return next;
        });

        // Lock this column to its exact final outcome symbols
        setGrid((prev) =>
          prev.map((row, rIdx) =>
            row.map((sym, cIdx) => (cIdx === colIdx ? outcome.grid[rIdx][cIdx] : sym))
          )
        );

        if (colIdx === 4) {
          clearInterval(rollInterval);
          soundEngine.slotSpinStop();
          finalizeSpinAndStartWinFlow(outcome);
        }
      }, delay);
      timersRef.current.push(t);
    });
  }

  // Player pressed STOP while reels were spinning -> snap all 5 columns immediately
  function stopSpinImmediately() {
    if (phaseRef.current !== 'SPINNING' || !outcomeRef.current) return;
    clearTimersAndIntervals();
    soundEngine.slotSpinStop();
    soundEngine.slotStop();

    const outcome = outcomeRef.current;
    setSpinningCols([false, false, false, false, false]);
    setLandedCols([true, true, true, true, true]);
    setGrid(outcome.grid);

    finalizeSpinAndStartWinFlow(outcome);
  }

  // ===== 2. WIN FLASH (STAGE 1) -> LINE-BY-LINE COUNTING (STAGE 2) =====
  function finalizeSpinAndStartWinFlow(outcome) {
    setLastResult(outcome);

    if (outcome.totalWinCredits <= 0) {
      pendingWinCreditsRef.current = 0;
      setDisplayedWinCredits(0);
      setCountingStepIndex(-1);
      setPhase('IDLE');
      setStatusText('Növbəti fırlatma üçün SPIN düyməsini sıxın');
      return;
    }

    // Build ordered list of winning steps (each winning line + scatter if present)
    const steps = [
      ...outcome.winningLines.map((wl) => ({
        type: 'line',
        lineId: wl.lineId,
        color: wl.color,
        coords: wl.coords,
        rows: wl.rows,
        symbolId: wl.symbolId,
        count: wl.count,
        credits: wl.credits,
        payout: wl.payout,
        cells: wl.cells,
      })),
    ];
    if (outcome.scatterWin) {
      steps.push({
        type: 'scatter',
        symbolId: 'scatter',
        count: outcome.scatterWin.count,
        credits: outcome.scatterWin.credits,
        payout: outcome.scatterWin.payout,
        cells: outcome.scatterWin.cells,
      });
    }

    winStepsRef.current = steps;
    pendingWinCreditsRef.current = outcome.totalWinCredits;

    // Stage 1: Simultaneous flash of ALL winning symbols across all winning lines
    setPhase('WIN_FLASH');
    setCountingStepIndex(-1);
    setDisplayedWinCredits(0);
    soundEngine.slotWin(outcome.isBigWin);
    setStatusText(
      outcome.isMegaWin
        ? 'MEGA WIN! Xətlər hesablanır...'
        : outcome.isBigWin
          ? 'BIG WIN! Xətlər hesablanır...'
          : 'QAZANC! Bütün uduş xətləri hesablanır...'
    );

    const flashTimer = setTimeout(() => {
      if (phaseRef.current !== 'WIN_FLASH') return;
      startLineByLineCounting(outcome, steps);
    }, 850);
    timersRef.current.push(flashTimer);
  }

  function startLineByLineCounting(outcome, steps) {
    setPhase('WIN_COUNTING');
    let runningCredits = 0;

    const applyStep = (step, idx) => {
      runningCredits += step.credits;
      setCountingStepIndex(idx);
      setDisplayedWinCredits(runningCredits);
      soundEngine.slotLineCount(idx);

      if (step.type === 'line') {
        setStatusText(
          `Xətt ${step.lineId} (${step.count}x): +${step.payout.toFixed(2)} AZN — Cəmi: ${formatAzn(runningCredits)} AZN`
        );
      } else {
        setStatusText(
          `Scatter (${step.count}x): +${step.payout.toFixed(2)} AZN — Cəmi: ${formatAzn(runningCredits)} AZN`
        );
      }
    };

    // Apply first winning line immediately (zero-frame flicker)
    if (steps.length > 0) {
      applyStep(steps[0], 0);
    }

    for (let idx = 1; idx < steps.length; idx++) {
      const t = setTimeout(() => {
        if (phaseRef.current !== 'WIN_COUNTING') return;
        applyStep(steps[idx], idx);
      }, idx * 750);
      timersRef.current.push(t);
    }

    // After final step completes, transition to TAKE_READY
    const finishTimer = setTimeout(() => {
      if (phaseRef.current !== 'WIN_COUNTING') return;
      enterTakeReady(outcome);
    }, steps.length * 750 + 250);
    timersRef.current.push(finishTimer);
  }

  // Player pressed STOP during WIN_FLASH or WIN_COUNTING -> show full WIN immediately & switch to TAKE
  function skipWinCountingImmediately() {
    if (
      (phaseRef.current !== 'WIN_FLASH' && phaseRef.current !== 'WIN_COUNTING') ||
      !outcomeRef.current
    ) {
      return;
    }
    clearTimersAndIntervals();
    soundEngine.slotStop();
    enterTakeReady(outcomeRef.current);
  }

  function enterTakeReady(outcome) {
    setCountingStepIndex(-1);
    setDisplayedWinCredits(outcome.totalWinCredits);
    pendingWinCreditsRef.current = outcome.totalWinCredits;
    setPhase('TAKE_READY');
    setStatusText(
      `ÜMUMİ UDUŞ: ${outcome.totalWin.toFixed(2)} AZN — Balansa köçürmək üçün TAKE basın`
    );
  }

  // ===== 3. TAKE (1st click = slow qepik-by-qepik every 200ms, 2nd click = instant) =====
  function startSlowTake() {
    if (phaseRef.current !== 'TAKE_READY') return;
    if (pendingWinCreditsRef.current <= 0) {
      setPhase('IDLE');
      return;
    }

    clearTimersAndIntervals();
    soundEngine.slotTakeStart();
    setPhase('TAKING');
    setStatusText('Uduş balansa köçürülür... (Sürətli götürmək üçün yenidən TAKE basın)');

    const stepCredits = getTakeStepCredits(pendingWinCreditsRef.current);

    const transferTick = () => {
      if (pendingWinCreditsRef.current <= 0) {
        finishTake();
        return;
      }
      const chunk = Math.min(stepCredits, pendingWinCreditsRef.current);
      pendingWinCreditsRef.current -= chunk;
      setDisplayedWinCredits(pendingWinCreditsRef.current);
      onCreditWin(Number((chunk / CREDITS_PER_AZN).toFixed(2)));

      if (pendingWinCreditsRef.current <= 0) {
        finishTake();
      }
    };

    // Execute first step immediately, then every 200ms (0.2s)
    transferTick();
    if (pendingWinCreditsRef.current > 0) {
      const iv = setInterval(transferTick, 200);
      intervalsRef.current.push(iv);
    }
  }

  function collectAllInstantly() {
    if (phaseRef.current !== 'TAKING' && phaseRef.current !== 'TAKE_READY') return;
    if (phaseRef.current === 'TAKE_READY') {
      soundEngine.slotTakeStart();
    }
    clearTimersAndIntervals();
    if (pendingWinCreditsRef.current > 0) {
      const remAzn = Number((pendingWinCreditsRef.current / CREDITS_PER_AZN).toFixed(2));
      pendingWinCreditsRef.current = 0;
      onCreditWin(remAzn);
    }
    setDisplayedWinCredits(0);
    finishTake();
  }

  function finishTake() {
    clearTimersAndIntervals();
    setDisplayedWinCredits(0);
    setPhase('IDLE');
    setStatusText('Uduş balansa əlavə olundu — Növbəti fırlatma üçün SPIN basın');
  }

  // Unified primary action button handler (SPIN / STOP / TAKE)
  function handlePrimaryButton() {
    if (phase === 'IDLE') {
      handleSpin();
    } else if (phase === 'SPINNING') {
      stopSpinImmediately();
    } else if (phase === 'WIN_FLASH' || phase === 'WIN_COUNTING') {
      skipWinCountingImmediately();
    } else if (phase === 'TAKE_READY') {
      startSlowTake();
    } else if (phase === 'TAKING') {
      collectAllInstantly();
    }
  }

  // Compute highlighted cells, leftmost-cell win amounts & SVG paylines based on current phase
  const { winningCellSet, scatterCellSet, winningLineIds, visiblePaylines, cellWinAmountMap } =
    useMemo(() => {
      const winCells = new Set();
      const scCells = new Set();
      const winIds = new Set();
      const cellAmounts = new Map();
      let linesToDraw = [];

      const addCellAmount = (row, col, amount) => {
        if (!Number.isFinite(amount) || amount <= 0) return;
        const key = `${row}-${col}`;
        const prev = cellAmounts.get(key) || 0;
        cellAmounts.set(key, Number((prev + amount).toFixed(2)));
      };

      const pickLeftmostCell = (cells) => {
        if (!cells || !cells.length) return null;
        return cells.reduce((best, c) => {
          if (!best) return c;
          if (c.col < best.col) return c;
          if (c.col === best.col && c.row < best.row) return c;
          return best;
        }, null);
      };

      const showWinVisuals =
        lastResult &&
        (phase === 'WIN_FLASH' ||
          phase === 'WIN_COUNTING' ||
          phase === 'TAKE_READY' ||
          phase === 'TAKING');

      if (showWinVisuals) {
        if (
          phase === 'WIN_COUNTING' &&
          countingStepIndex >= 0 &&
          winStepsRef.current[countingStepIndex]
        ) {
          // Highlight ONLY the currently counted line (or scatter)
          const currentStep = winStepsRef.current[countingStepIndex];
          if (currentStep.type === 'line') {
            winIds.add(currentStep.lineId);
            currentStep.cells.forEach((c) => winCells.add(`${c.row}-${c.col}`));
            linesToDraw = [currentStep];
            const firstCell = currentStep.cells.find((c) => c.col === 0) || currentStep.cells[0];
            if (firstCell) addCellAmount(firstCell.row, firstCell.col, currentStep.payout);
          } else {
            currentStep.cells.forEach((c) => scCells.add(`${c.row}-${c.col}`));
            const leftSc = pickLeftmostCell(currentStep.cells);
            if (leftSc) addCellAmount(leftSc.row, leftSc.col, currentStep.payout);
          }
        } else {
          // WIN_FLASH, TAKE_READY, TAKING: highlight ALL winning lines & scatter simultaneously
          lastResult.winningLines.forEach((wl) => {
            winIds.add(wl.lineId);
            wl.cells.forEach((c) => winCells.add(`${c.row}-${c.col}`));
            const firstCell = wl.cells.find((c) => c.col === 0) || wl.cells[0];
            if (firstCell) addCellAmount(firstCell.row, firstCell.col, wl.payout);
          });
          if (lastResult.scatterWin) {
            lastResult.scatterWin.cells.forEach((c) => scCells.add(`${c.row}-${c.col}`));
            const leftSc = pickLeftmostCell(lastResult.scatterWin.cells);
            if (leftSc) addCellAmount(leftSc.row, leftSc.col, lastResult.scatterWin.payout);
          }
          linesToDraw = lastResult.winningLines;
        }
      }

      return {
        winningCellSet: winCells,
        scatterCellSet: scCells,
        winningLineIds: winIds,
        visiblePaylines: linesToDraw,
        cellWinAmountMap: cellAmounts,
      };
    }, [lastResult, phase, countingStepIndex]);

  const hasVisibleWinHighlight = winningCellSet.size > 0 || scatterCellSet.size > 0;

  function getPaylinePointsFromCoords(coords) {
    return coords
      .map(([row, col]) => {
        const x = col * 200 + 100;
        const y = row * 200 + 100;
        return `${x},${y}`;
      })
      .join(' ');
  }

  // Primary button appearance & label
  const isStopMode = phase === 'SPINNING' || phase === 'WIN_FLASH' || phase === 'WIN_COUNTING';
  const isTakeMode = phase === 'TAKE_READY' || phase === 'TAKING';
  const primaryDisabled = phase === 'IDLE' && balance < totalBet;

  return (
    <div
      className="slot-fullscreen-shell"
      style={{
        background: theme.cabinetBg,
      }}
    >
      {/* Top HUD Bar: Left = PNG Info (?) + Game Name | Right = PNG Stat Cards (BALANS, TOTAL BET, UDUŞ) */}
      <div className="slot-hud-top">
        <div className="slot-hud-left">
          <button
            type="button"
            className="slot-png-icon-btn slot-help-png-btn"
            onClick={() => {
              soundEngine.click();
              setActiveModal('paytable');
            }}
            aria-label="Info və Paytable"
            title="Info / Paytable"
          >
            <img
              src="/buttons/info_icon.png"
              alt="Info"
              className="slot-png-img"
              draggable={false}
            />
          </button>

          <h1
            className="slot-hud-title"
            style={
              theme.titleGradient
                ? {
                    background: theme.titleGradient,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                  }
                : undefined
            }
          >
            {game.name}
          </h1>
        </div>

        <div className="slot-hud-stats slot-png-stats">
          <div className="slot-stat-png-card">
            <img
              src="/buttons/balance_box.png"
              alt="Balans"
              className="slot-stat-png-bg"
              draggable={false}
            />
            <span className="slot-stat-png-val">{balance.toFixed(2)} AZN</span>
          </div>

          <div className="slot-stat-png-card">
            <img
              src="/buttons/total_bet_box.png"
              alt="Total Bet"
              className="slot-stat-png-bg"
              draggable={false}
            />
            <span className="slot-stat-png-val">{totalBet.toFixed(2)} AZN</span>
          </div>

          <div
            className={`slot-stat-png-card ${displayedWinCredits > 0 ? 'slot-stat-png-win-glow' : ''}`}
          >
            <img
              src="/buttons/win_box.png"
              alt="Uduş"
              className="slot-stat-png-bg"
              draggable={false}
            />
            <span
              className={`slot-stat-png-val ${displayedWinCredits > 0 ? 'win-highlight' : ''}`}
            >
              {displayedWin.toFixed(2)} AZN
            </span>
          </div>
        </div>
      </div>

      {/* Main Center Reel Stage (Full, Large, Single Clean Surface) */}
      <div className="slot-stage-area">
        <div className="slot-status-strip">
          <div
            className={`status-message ${
              lastResult?.isBigWin && phase !== 'IDLE' && phase !== 'SPINNING'
                ? 'big-win-msg'
                : displayedWin > 0
                  ? 'win-msg'
                  : ''
            }`}
          >
            {statusText}
          </div>
        </div>

        {/* 3x5 Reel Board with Side Payline Numbers */}
        <div className="reel-board-wrapper slot-fullscreen-board">
          <div className="line-rail">
            {LEFT_LINE_IDS.map((id) => {
              const isActive = id <= activeLines;
              const isWin = winningLineIds.has(id);
              return (
                <div
                  key={id}
                  className={`line-badge ${isActive ? 'active' : ''} ${isWin ? 'winning' : ''}`}
                >
                  {id}
                </div>
              );
            })}
          </div>

          <div
            className="reel-grid-frame"
            style={{
              background: theme.reelFrameBg,
              borderColor: theme.reelFrameBorder,
            }}
          >
            <div className="reel-grid">
              {grid.map((row, rowIdx) =>
                row.map((symbolId, colIdx) => {
                  const sym = SYMBOLS[symbolId] || SYMBOLS.cherry;
                  const cellKey = `${rowIdx}-${colIdx}`;
                  const isWinCell = winningCellSet.has(cellKey);
                  const isScatterCell = scatterCellSet.has(cellKey);
                  const isColSpinning = spinningCols[colIdx];
                  const isColLanded = landedCols[colIdx] && phase === 'SPINNING';
                  const isDimmed = hasVisibleWinHighlight && !isWinCell && !isScatterCell;
                  const isFeaturedSymbol =
                    theme.highlightSymbol && symbolId === theme.highlightSymbol && !isColSpinning;

                  const cellPayout = cellWinAmountMap.get(cellKey);

                  return (
                    <div
                      key={cellKey}
                      className={`reel-cell ${isColSpinning ? 'spinning-down' : ''} ${
                        isColLanded ? 'reel-landed' : ''
                      } ${isWinCell ? 'winning-cell' : ''} ${
                        isScatterCell ? 'scatter-cell' : ''
                      } ${isDimmed ? 'dimmed' : ''} ${
                        isFeaturedSymbol ? 'featured-symbol-cell' : ''
                      }`}
                      style={
                        !isWinCell && !isScatterCell
                          ? {
                              background: theme.cellBg,
                              borderColor: isFeaturedSymbol
                                ? theme.highlightAccent
                                : theme.cellBorder,
                            }
                          : undefined
                      }
                    >
                      <SymbolImage
                        gameId={game.id}
                        symbolId={symbolId}
                        alt={sym.name}
                        className="reel-symbol-img"
                      />
                      {cellPayout > 0 && (
                        <span className="cell-win-amount">{cellPayout.toFixed(2)}</span>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Winning Payline SVG Overlay */}
            {visiblePaylines.length > 0 && (
              <svg
                className="payline-svg-overlay"
                viewBox="0 0 1000 600"
                preserveAspectRatio="none"
              >
                {visiblePaylines.map((wl) => {
                  const coords = wl.coords || wl.rows.map((r, c) => [r, c]);
                  return (
                    <g key={wl.lineId}>
                      <polyline
                        points={getPaylinePointsFromCoords(coords)}
                        className="payline-path"
                        style={{
                          stroke: wl.color,
                          opacity: phase === 'WIN_COUNTING' ? 1 : 0.85,
                          strokeWidth: phase === 'WIN_COUNTING' ? 8 : 5,
                        }}
                      />
                      {phase === 'WIN_COUNTING' &&
                        coords.slice(0, wl.count).map(([r, c]) => (
                          <circle
                            key={`${wl.lineId}-${r}-${c}`}
                            cx={c * 200 + 100}
                            cy={r * 200 + 100}
                            r="11"
                            fill={wl.color}
                            stroke="#ffffff"
                            strokeWidth="3"
                          />
                        ))}
                    </g>
                  );
                })}
              </svg>
            )}
          </div>

          <div className="line-rail">
            {RIGHT_LINE_IDS.map((id) => {
              const isActive = id <= activeLines;
              const isWin = winningLineIds.has(id);
              return (
                <div
                  key={id}
                  className={`line-badge ${isActive ? 'active' : ''} ${isWin ? 'winning' : ''}`}
                >
                  {id}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Control Bar: Left = PNG Home | Center = PNG Round SPIN | Right = PNG LINES & BET */}
      <div className="slot-hud-bottom slot-png-bottom">
        <div className="slot-bottom-left">
          <button
            type="button"
            className="slot-png-icon-btn slot-home-png-btn"
            onClick={handleBackClick}
            aria-label="Ana menyuya qayıt"
            title="Ana menyu"
          >
            <img
              src="/buttons/home_icon.png"
              alt="Ana menyu"
              className="slot-png-img"
              draggable={false}
            />
          </button>
        </div>

        <div className="slot-bottom-center">
          <button
            type="button"
            className={`spin-png-btn ${
              isStopMode ? 'spin-png-stop' : isTakeMode ? 'spin-png-take' : ''
            }`}
            onClick={handlePrimaryButton}
            disabled={primaryDisabled}
            aria-label={isStopMode ? 'STOP' : isTakeMode ? 'TAKE' : 'SPIN'}
          >
            <img
              src="/buttons/spin_btn.png"
              alt="SPIN"
              className="slot-png-img"
              draggable={false}
            />
            {isStopMode && <span className="spin-png-state-badge stop">STOP</span>}
            {isTakeMode && <span className="spin-png-state-badge take">TAKE</span>}
          </button>
        </div>

        <div className="slot-bottom-right">
          <button
            type="button"
            className="slot-select-png-btn"
            onClick={() => {
              if (controlsLocked) return;
              soundEngine.click();
              setActiveModal('line');
            }}
            disabled={controlsLocked}
            aria-label={`Lines: ${activeLines}`}
          >
            <img
              src="/buttons/lines_select.png"
              alt="Lines"
              className="slot-select-png-bg"
              draggable={false}
            />
            <span className="slot-select-png-val">{activeLines}</span>
          </button>

          <button
            type="button"
            className="slot-select-png-btn"
            onClick={() => {
              if (controlsLocked) return;
              soundEngine.click();
              setActiveModal('bet');
            }}
            disabled={controlsLocked}
            aria-label={`Bet: ${bet}`}
          >
            <img
              src="/buttons/bet_select.png"
              alt="Bet"
              className="slot-select-png-bg"
              draggable={false}
            />
            <span className="slot-select-png-val">{bet}</span>
          </button>
        </div>
      </div>

      {/* ===== SELECT BET MODAL ===== */}
      {activeModal === 'bet' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="selector-modal-card royal-selector-modal" onClick={(e) => e.stopPropagation()}>
            <div className="selector-modal-header">
              <h2 className="selector-modal-title">SELECT BET</h2>
              <button
                type="button"
                className="modal-close-png-btn"
                onClick={() => setActiveModal(null)}
                aria-label="Bağla"
              >
                <img
                  src="/buttons/close_btn.png"
                  alt="Bağla"
                  className="slot-png-img"
                  draggable={false}
                />
              </button>
            </div>

            <div className="selector-rows">
              {BET_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="selector-row selector-row-5">
                  {row.map((val) => {
                    const isSelected = bet === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        className={`royal-tile-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectBet(val)}
                      >
                        <img
                          src={isSelected ? '/buttons/tile_active.png' : '/buttons/tile_default.png'}
                          alt=""
                          className="royal-tile-bg"
                          draggable={false}
                        />
                        <span className="royal-tile-num">{val}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="selector-modal-hint">
              Seçilən Bet: <strong>{bet}</strong> • Total Bet:{' '}
              <strong>{totalBet.toFixed(2)} AZN</strong> ({totalBetCredits} kredit)
            </div>
          </div>
        </div>
      )}

      {/* ===== SELECT LINE MODAL ===== */}
      {activeModal === 'line' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="selector-modal-card royal-selector-modal" onClick={(e) => e.stopPropagation()}>
            <div className="selector-modal-header">
              <h2 className="selector-modal-title">SELECT LINE</h2>
              <button
                type="button"
                className="modal-close-png-btn"
                onClick={() => setActiveModal(null)}
                aria-label="Bağla"
              >
                <img
                  src="/buttons/close_btn.png"
                  alt="Bağla"
                  className="slot-png-img"
                  draggable={false}
                />
              </button>
            </div>

            <div className="selector-rows">
              {LINE_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="selector-row selector-row-5">
                  {row.map((val) => {
                    const isSelected = activeLines === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        className={`royal-tile-btn ${isSelected ? 'selected' : ''}`}
                        onClick={() => handleSelectLine(val)}
                      >
                        <img
                          src={isSelected ? '/buttons/tile_active.png' : '/buttons/tile_default.png'}
                          alt=""
                          className="royal-tile-bg"
                          draggable={false}
                        />
                        <span className="royal-tile-num">{val}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>

            <div className="selector-modal-hint">
              Aktiv Xətt: <strong>{activeLines}</strong> • Total Bet:{' '}
              <strong>{totalBet.toFixed(2)} AZN</strong> ({totalBetCredits} kredit)
            </div>
          </div>
        </div>
      )}

      {/* ===== INFO / PAYTABLE MODAL ===== */}
      {activeModal === 'paytable' && (
        <div className="modal-backdrop" onClick={() => setActiveModal(null)}>
          <div className="modal-card paytable-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Trophy size={20} color="#f5c542" />
                <div>
                  <h2 className="font-display" style={{ fontSize: '1.15rem', color: '#fde68a' }}>
                    {game.name} — PAYTABLE
                  </h2>
                  <div style={{ fontSize: '0.74rem', color: '#94a3b8', marginTop: 2 }}>
                    Cari BET = {bet} • 100 kredit = 1.00 AZN
                  </div>
                </div>
              </div>
              <button type="button" className="icon-btn" onClick={() => setActiveModal(null)}>
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.8rem', color: '#cbd5e1', marginBottom: 16, lineHeight: 1.55 }}>
              Uduşlar 1-ci sütundan başlayaraq soldan sağa aktiv xətlər üzrə hesablanır.
              Gilas simvolunda <strong>2 ədəd</strong> kombinasiya da ödəyir. Ulduz (Scatter)
              istənilən xanada 3, 4 və ya 5 ədəd düşdükdə qazandırır.
            </p>

            <div className="paytable-grid">
              {SYMBOL_LIST.map((sym) => {
                const matchCounts = Object.keys(sym.payouts)
                  .map(Number)
                  .sort((a, b) => b - a);
                return (
                  <div key={sym.id} className="paytable-item">
                    <SymbolImage gameId={game.id} symbolId={sym.id} alt={sym.name} />
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 800,
                          fontSize: '0.84rem',
                          color: sym.isScatter ? '#38bdf8' : '#fde68a',
                          marginBottom: 4,
                        }}
                      >
                        {sym.azName}
                        {sym.isScatter ? ' (İstənilən)' : ''}
                      </div>
                      <div className="paytable-rows">
                        {matchCounts.map((cnt) => {
                          const totalCr = sym.payouts[cnt] * bet;
                          return (
                            <div key={cnt} className="paytable-line-row">
                              <span>{cnt}x:</span>
                              <span style={{ color: '#fde68a', fontWeight: 700 }}>
                                {formatAzn(totalCr)} AZN
                              </span>
                              <span style={{ color: '#94a3b8', fontSize: '0.68rem' }}>
                                ({totalCr.toLocaleString()} kr)
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="paytable-footer">
              <button
                type="button"
                className="gold-btn return-game-btn"
                onClick={() => {
                  soundEngine.click();
                  setActiveModal(null);
                }}
              >
                RETURN TO GAME
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

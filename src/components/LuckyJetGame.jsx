import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  History,
  Radio,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { soundEngine } from '../engine/soundEngine.js';
import {
  BETTING_DURATION_MS,
  getLiveRoundState,
} from '../engine/luckyJetEngine.js';

const JETMAN_IMG_SRC = '/assets/games/lucky_jet/jetman.png';

export default function LuckyJetGame({ balance, onDeductBet, onCreditWin, onBack }) {
  const initialState = getLiveRoundState(Date.now());

  const [roundId, setRoundId] = useState(initialState.roundId);
  const [phase, setPhase] = useState(initialState.phase);
  const [multiplier, setMultiplier] = useState(initialState.multiplier);
  const [countdownMs, setCountdownMs] = useState(initialState.countdownMs);
  const [history, setHistory] = useState(initialState.history);

  const [betAmount, setBetAmount] = useState(10);
  const [autoCashoutEnabled, setAutoCashoutEnabled] = useState(false);
  const [autoCashoutTarget, setAutoCashoutTarget] = useState(2.0);

  // Active bet in current round & queued bet for next round
  const [activeBet, setActiveBet] = useState(null); // { roundId, amount, cashedOut, cashoutAt, payout }
  const [queuedBet, setQueuedBet] = useState(null); // { amount }
  const [lastBanner, setLastBanner] = useState('');

  const canvasRef = useRef(null);
  const pilotRef = useRef(null);

  const activeBetRef = useRef(activeBet);
  const queuedBetRef = useRef(queuedBet);
  const autoEnabledRef = useRef(autoCashoutEnabled);
  const autoTargetRef = useRef(autoCashoutTarget);

  activeBetRef.current = activeBet;
  queuedBetRef.current = queuedBet;
  autoEnabledRef.current = autoCashoutEnabled;
  autoTargetRef.current = autoCashoutTarget;

  // Synchronized global live loop
  useEffect(() => {
    let rafId;
    const particles = [];
    let prevPhase = initialState.phase;
    let prevRoundId = initialState.roundId;
    let lastTickSoundAt = 0;

    const tick = () => {
      const live = getLiveRoundState(Date.now());

      // Detect round transition
      if (live.roundId !== prevRoundId) {
        prevRoundId = live.roundId;
        setRoundId(live.roundId);
        setHistory(live.history);
        setLastBanner('');

        // Clear finished bet from previous round
        if (activeBetRef.current && activeBetRef.current.roundId !== live.roundId) {
          activeBetRef.current = null;
          setActiveBet(null);
        }

        // If entering a new round in BETTING and user queued a bet, promote it now
        if (live.phase === 'BETTING' && queuedBetRef.current) {
          const promoted = {
            roundId: live.roundId,
            amount: queuedBetRef.current.amount,
            cashedOut: false,
            cashoutAt: null,
            payout: 0,
          };
          activeBetRef.current = promoted;
          queuedBetRef.current = null;
          setActiveBet(promoted);
          setQueuedBet(null);
        }
      }

      // Detect phase transition within the same round
      if (live.phase !== prevPhase) {
        if (live.phase === 'FLYING') {
          // Promote queued bet if somehow still queued at takeoff
          if (queuedBetRef.current && !activeBetRef.current) {
            const promoted = {
              roundId: live.roundId,
              amount: queuedBetRef.current.amount,
              cashedOut: false,
              cashoutAt: null,
              payout: 0,
            };
            activeBetRef.current = promoted;
            queuedBetRef.current = null;
            setActiveBet(promoted);
            setQueuedBet(null);
          }
          particles.length = 0;
          setLastBanner('');
          lastTickSoundAt = performance.now();
          soundEngine.jetLaunch();
        } else if (live.phase === 'CRASHED') {
          soundEngine.jetCrash();
          setHistory(live.history);
          if (
            activeBetRef.current &&
            activeBetRef.current.roundId === live.roundId &&
            !activeBetRef.current.cashedOut
          ) {
            setLastBanner(`CRASH @ ${live.crashPoint.toFixed(2)}x — Mərc itirildi`);
          }
        }
        prevPhase = live.phase;
        setPhase(live.phase);
      }

      setMultiplier(live.multiplier);
      setCountdownMs(live.countdownMs);

      // Subtle rising multiplier tick sound during live flight (~every 520ms)
      if (live.phase === 'FLYING') {
        const perfNow = performance.now();
        if (perfNow - lastTickSoundAt >= 520) {
          lastTickSoundAt = perfNow;
          soundEngine.jetTick(live.multiplier);
        }
      }

      // Auto-cashout check during live flight
      if (
        live.phase === 'FLYING' &&
        activeBetRef.current &&
        activeBetRef.current.roundId === live.roundId &&
        !activeBetRef.current.cashedOut &&
        autoEnabledRef.current &&
        live.multiplier >= autoTargetRef.current
      ) {
        triggerCashout(live.multiplier);
      }

      // Draw trajectory + exhaust particles & sync pilot DOM position directly on canvas tip
      const tipPos = drawScene(
        canvasRef.current,
        live.phase,
        live.multiplier,
        particles
      );

      if (pilotRef.current) {
        if (live.phase === 'FLYING' && tipPos) {
          pilotRef.current.style.opacity = '1';
          pilotRef.current.style.transform = `translate(${tipPos.x}px, ${tipPos.y}px) translate(-50%, -58%) rotate(${tipPos.angleDeg}deg)`;
        } else {
          pilotRef.current.style.opacity = '0';
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  function triggerCashout(atMult) {
    const bet = activeBetRef.current;
    if (!bet || bet.cashedOut) return;
    const payout = Number((bet.amount * atMult).toFixed(2));
    onCreditWin(payout);
    soundEngine.jetCashout();
    const updated = {
      ...bet,
      cashedOut: true,
      cashoutAt: atMult,
      payout,
    };
    activeBetRef.current = updated;
    setActiveBet(updated);
    setLastBanner(`CASHOUT ${atMult.toFixed(2)}x — +${payout.toFixed(2)} AZN`);
  }

  function handlePlaceBet() {
    const amt = Number(betAmount);
    if (!amt || amt <= 0) return;

    if (phase === 'BETTING') {
      if (activeBet && activeBet.roundId === roundId) return;
      if (balance < amt) return;
      soundEngine.click();
      onDeductBet(amt);
      const nextBet = {
        roundId,
        amount: amt,
        cashedOut: false,
        cashoutAt: null,
        payout: 0,
      };
      activeBetRef.current = nextBet;
      setActiveBet(nextBet);
    } else {
      // Queue for next round (or cancel & refund if already queued)
      if (queuedBet) {
        soundEngine.click();
        onCreditWin(queuedBet.amount);
        queuedBetRef.current = null;
        setQueuedBet(null);
        return;
      }
      if (balance < amt) return;
      soundEngine.click();
      onDeductBet(amt);
      const q = { amount: amt };
      queuedBetRef.current = q;
      setQueuedBet(q);
    }
  }

  const hasCurrentRoundBet = activeBet && activeBet.roundId === roundId;
  const canCashout = phase === 'FLYING' && hasCurrentRoundBet && !activeBet.cashedOut;
  const livePayout = canCashout ? Number((activeBet.amount * multiplier).toFixed(2)) : 0;

  return (
    <div className="game-screen">
      {/* Top Bar */}
      <div className="game-topbar">
        <button type="button" className="back-btn" onClick={onBack}>
          <ArrowLeft size={16} />
          <span>Lobbiyə qayıt</span>
        </button>

        <div className="slot-title-plate">
          <h1>LUCKY JET</h1>
          <span className="section-count">RAUND #{roundId % 100000}</span>
        </div>

        <div className="stat-pill">
          <Radio size={15} color="#4ade80" />
          <span style={{ fontSize: '0.74rem', color: '#cbd5e1', fontWeight: 700 }}>
            CANLI SİNXRON RAUND
          </span>
        </div>
      </div>

      <div className="luckyjet-layout">
        {/* Flight Canvas Stage */}
        <div className="jet-stage-card">
          {/* Synchronized Global History Bar */}
          <div className="jet-history-bar">
            <History size={15} color="#94a3b8" style={{ flexShrink: 0, marginRight: 4 }} />
            {history.map((item) => {
              const cls = item.value >= 10 ? 'high' : item.value >= 2 ? 'mid' : 'low';
              return (
                <span key={item.roundId} className={`history-chip ${cls}`}>
                  {item.value.toFixed(2)}x
                </span>
              );
            })}
          </div>

          <div className="jet-canvas-wrap">
            <canvas ref={canvasRef} className="jet-canvas" />

            {/* Right-Facing Jetpack Pilot PNG flying along trajectory tip */}
            <div ref={pilotRef} className="jetman-pilot-wrap" aria-hidden="true">
              <div className="jetman-thruster-glow" />
              <img
                src={JETMAN_IMG_SRC}
                alt="Lucky Jet Pilot"
                className="jetman-pilot-img"
                draggable={false}
              />
            </div>

            <div className="jet-center-overlay">
              {phase === 'BETTING' ? (
                <>
                  <div
                    className="font-display"
                    style={{
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      letterSpacing: '0.12em',
                      color: '#fde68a',
                    }}
                  >
                    NÖVBƏTİ UÇUŞA HAZIRLIQ
                  </div>
                  <div className="jet-countdown-bar">
                    <div
                      className="jet-countdown-fill"
                      style={{ width: `${(countdownMs / BETTING_DURATION_MS) * 100}%` }}
                    />
                  </div>
                  <div className="jet-phase-label">
                    START: {(countdownMs / 1000).toFixed(1)}s
                  </div>
                </>
              ) : (
                <>
                  <div
                    className={`jet-multiplier-readout ${
                      phase === 'CRASHED'
                        ? 'crashed'
                        : hasCurrentRoundBet && activeBet.cashedOut
                          ? 'cashed'
                          : ''
                    }`}
                  >
                    {multiplier.toFixed(2)}x
                  </div>
                  <div className={`jet-phase-label ${phase === 'CRASHED' ? 'crashed' : ''}`}>
                    {phase === 'CRASHED'
                      ? 'UÇUB GETDİ — CRASHED'
                      : hasCurrentRoundBet && activeBet.cashedOut
                        ? `QAZANC GÖTÜRÜLDÜ: +${activeBet.payout.toFixed(2)} AZN`
                        : 'UÇUŞ DAVAM EDİR'}
                  </div>
                </>
              )}

              {lastBanner && (
                <div
                  style={{
                    marginTop: 12,
                    padding: '6px 14px',
                    borderRadius: 10,
                    background: 'rgba(5, 11, 26, 0.88)',
                    border: '1px solid rgba(245, 197, 66, 0.45)',
                    fontSize: '0.8rem',
                    fontWeight: 800,
                    color: '#fde68a',
                  }}
                >
                  {lastBanner}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bet & Cashout Panel */}
        <div className="jet-control-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Flame size={18} color="#f5c542" />
              <span className="font-display" style={{ fontWeight: 700, color: '#fde68a' }}>
                MƏRC PANELİ
              </span>
            </div>
            {hasCurrentRoundBet && (
              <span className="section-count">
                AKTİV: {activeBet.amount.toFixed(2)} AZN
              </span>
            )}
          </div>

          {/* Bet Amount Input */}
          <div className="jet-input-group">
            <div className="jet-input-label">
              <span>MƏRC MƏBLƏĞİ (AZN)</span>
              <span>BALANS: {balance.toFixed(2)}</span>
            </div>
            <div className="jet-input-row">
              <input
                type="number"
                min="1"
                step="1"
                className="jet-number-input"
                value={betAmount}
                onChange={(e) => setBetAmount(Math.max(0, Number(e.target.value)))}
              />
              <button
                type="button"
                className="quick-chip"
                onClick={() => setBetAmount((v) => Math.max(1, Number((v / 2).toFixed(2))))}
              >
                1/2
              </button>
              <button
                type="button"
                className="quick-chip"
                onClick={() =>
                  setBetAmount((v) => Math.min(balance || 100, Number((v * 2).toFixed(2))))
                }
              >
                2x
              </button>
            </div>

            <div className="quick-chips">
              {[1, 5, 10, 25, 50, 100].map((chip) => (
                <button
                  key={chip}
                  type="button"
                  className={`quick-chip ${betAmount === chip ? 'active' : ''}`}
                  onClick={() => {
                    soundEngine.click();
                    setBetAmount(chip);
                  }}
                >
                  {chip} AZN
                </button>
              ))}
            </div>
          </div>

          {/* Auto Cashout */}
          <div className="jet-input-group">
            <div className="jet-input-label">
              <span>AVTO CASHOUT</span>
              <button
                type="button"
                className={`quick-chip ${autoCashoutEnabled ? 'active' : ''}`}
                onClick={() => setAutoCashoutEnabled((v) => !v)}
              >
                {autoCashoutEnabled ? 'AKTİV' : 'DEAKTİV'}
              </button>
            </div>
            <div className="jet-input-row">
              <TrendingUp size={16} color="#8b5cf6" />
              <input
                type="number"
                min="1.1"
                max="100"
                step="0.1"
                className="jet-number-input"
                value={autoCashoutTarget}
                disabled={!autoCashoutEnabled}
                onChange={(e) => setAutoCashoutTarget(Math.max(1.1, Number(e.target.value)))}
              />
              <span className="font-mono" style={{ color: '#94a3b8', fontWeight: 700 }}>
                x
              </span>
            </div>
          </div>

          {/* Main Action Button: BET / CASHOUT / QUEUED */}
          {canCashout ? (
            <button
              type="button"
              className="jet-main-btn cashout-btn"
              onClick={() => triggerCashout(multiplier)}
            >
              <span>CASHOUT</span>
              <span className="font-mono" style={{ fontSize: '1.15rem' }}>
                {livePayout.toFixed(2)} AZN
              </span>
            </button>
          ) : phase === 'BETTING' && hasCurrentRoundBet ? (
            <button type="button" className="jet-main-btn queued-btn" disabled>
              <span>MƏRC QƏBUL EDİLDİ</span>
              <span className="font-mono" style={{ fontSize: '0.85rem' }}>
                {activeBet.amount.toFixed(2)} AZN — UÇUŞ GÖZLƏNİLİR
              </span>
            </button>
          ) : queuedBet ? (
            <button
              type="button"
              className="jet-main-btn queued-btn"
              onClick={handlePlaceBet}
            >
              <span>NÖVBƏTİ RAUND ÜÇÜN HAZIRDIR (LƏĞV ET)</span>
              <span className="font-mono" style={{ fontSize: '0.85rem' }}>
                {queuedBet.amount.toFixed(2)} AZN
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="jet-main-btn bet-btn"
              onClick={handlePlaceBet}
              disabled={betAmount <= 0 || balance < betAmount}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Zap size={18} />
                {phase === 'BETTING' ? 'MƏRC QOY' : 'NÖVBƏTİ RAUNDA MƏRC'}
              </span>
              <span className="font-mono" style={{ fontSize: '0.85rem' }}>
                {Number(betAmount || 0).toFixed(2)} AZN
              </span>
            </button>
          )}

          <div
            style={{
              padding: '12px',
              borderRadius: 12,
              background: 'rgba(4, 9, 22, 0.72)',
              border: '1px solid rgba(148, 163, 184, 0.16)',
              fontSize: '0.76rem',
              color: '#94a3b8',
              lineHeight: 1.5,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 8,
            }}
          >
            <ShieldCheck size={16} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              Bütün oyunçular eyni canlı raundu və çarpanı görür. Uçuş dayanmadan (CRASH) əvvəl
              <strong style={{ color: '#4ade80' }}> CASHOUT </strong>
              düyməsinə sıxın.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Draws the live Lucky Jet trajectory curve, radar grid, glowing exhaust flame trail,
 * and returns the exact pixel coordinates + flight angle of the curve tip for the pilot sprite.
 */
function drawScene(canvas, phase, multiplier, particles) {
  if (!canvas) return null;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return null;

  if (
    canvas.width !== Math.floor(rect.width * dpr) ||
    canvas.height !== Math.floor(rect.height * dpr)
  ) {
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
  }

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(dpr, dpr);

  const w = rect.width;
  const h = rect.height;
  ctx.clearRect(0, 0, w, h);

  // Subtle radar grid
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
  ctx.lineWidth = 1;
  const gridStep = 44;
  for (let x = 0; x < w; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y < h; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  const padL = 36;
  const padB = 34;
  const padR = 64;
  const padT = 54;

  // Axes
  ctx.strokeStyle = 'rgba(245, 197, 66, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(padL, padT);
  ctx.lineTo(padL, h - padB);
  ctx.lineTo(w - padR, h - padB);
  ctx.stroke();

  if (phase === 'BETTING') {
    ctx.restore();
    return null;
  }

  // Smooth upper-right logarithmic progress along flight arc
  const progress = Math.min(1, Math.log(Math.max(1, multiplier)) / Math.log(12));
  const endX = padL + (w - padL - padR) * Math.max(0.08, progress);
  const endY = h - padB - (h - padT - padB) * Math.pow(Math.max(0.04, progress), 0.85);

  const ctrlX = padL + (endX - padL) * 0.56;
  const ctrlY = h - padB;

  // Area fill under curve
  const areaGrad = ctx.createLinearGradient(0, endY, 0, h - padB);
  if (phase === 'CRASHED') {
    areaGrad.addColorStop(0, 'rgba(239, 68, 68, 0.32)');
    areaGrad.addColorStop(1, 'rgba(239, 68, 68, 0.01)');
  } else {
    areaGrad.addColorStop(0, 'rgba(139, 92, 246, 0.36)');
    areaGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
  }

  ctx.beginPath();
  ctx.moveTo(padL, h - padB);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.lineTo(endX, h - padB);
  ctx.closePath();
  ctx.fillStyle = areaGrad;
  ctx.fill();

  // Glowing flight curve line
  const lineGrad = ctx.createLinearGradient(padL, h - padB, endX, endY);
  if (phase === 'CRASHED') {
    lineGrad.addColorStop(0, '#f87171');
    lineGrad.addColorStop(1, '#ef4444');
  } else {
    lineGrad.addColorStop(0, '#38bdf8');
    lineGrad.addColorStop(0.55, '#a855f7');
    lineGrad.addColorStop(1, '#f5c542');
  }

  ctx.beginPath();
  ctx.moveTo(padL, h - padB);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 4;
  ctx.shadowColor = phase === 'CRASHED' ? '#ef4444' : '#a855f7';
  ctx.shadowBlur = 14;
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (phase === 'FLYING') {
    // Emit glowing jetpack flame & ember exhaust particles behind the pilot
    for (let i = 0; i < 3; i++) {
      particles.push({
        x: endX - 18 + (Math.random() - 0.5) * 6,
        y: endY + 12 + (Math.random() - 0.5) * 6,
        vx: -2.2 - Math.random() * 2.6,
        vy: 1.0 + Math.random() * 1.9,
        life: 1,
        size: 3 + Math.random() * 4.5,
        isCyan: Math.random() < 0.35,
      });
    }
    if (particles.length > 64) particles.splice(0, particles.length - 64);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.042;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fillStyle = p.isCyan
        ? `rgba(56, 189, 248, ${p.life * 0.85})`
        : `rgba(245, 197, 66, ${p.life * 0.9})`;
      ctx.fill();
    }

    // Compute tangent angle at tip of quadratic bezier for natural pitch
    const dx = endX - ctrlX;
    const dy = endY - ctrlY;
    const angleDeg = Math.max(-24, Math.min(8, (Math.atan2(dy, dx) * 180) / Math.PI + 24));

    ctx.restore();
    return { x: endX, y: endY, angleDeg };
  } else if (phase === 'CRASHED') {
    ctx.beginPath();
    ctx.arc(endX, endY, 16, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  ctx.restore();
  return null;
}

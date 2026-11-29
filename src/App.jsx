import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Cloud,
  Send,
  Volume2,
  VolumeX,
  Wallet,
} from 'lucide-react';
import Lobby from './components/Lobby';
import SlotGame from './components/SlotGame';
import LuckyJetGame from './components/LuckyJetGame';
import SplashLoader from './components/SplashLoader';
import { DepositModal, WithdrawModal } from './components/PaymentModals';
import { soundEngine } from './engine/soundEngine';

const STORAGE_BALANCE_KEY = 'monarch_casino_balance_v2';
const STORAGE_MUTED_KEY = 'monarch_casino_muted_v1';
const STORAGE_CLIENT_ID_KEY = 'monarch_casino_client_id_v1';
const STORAGE_PROCESSED_TX_KEY = 'monarch_casino_processed_tx_v2';
const STORAGE_ACCOUNT_STATS_KEY = 'monarch_casino_account_stats_v1';
const INITIAL_BALANCE = 0.0;
const TELEGRAM_BOT_URL = 'https://t.me/monarchcasinogame_bot';

// Clean up any legacy demo balance keys from older versions
try {
  localStorage.removeItem('monarch_casino_balance_v1');
  localStorage.removeItem('monarch_casino_wager_v1');
} catch {
  // Ignore storage errors
}

function getOrCreateClientId() {
  let id = localStorage.getItem(STORAGE_CLIENT_ID_KEY);
  if (!id) {
    id = `MC-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    localStorage.setItem(STORAGE_CLIENT_ID_KEY, id);
  }
  return id;
}

export default function App() {
  const [clientId] = useState(getOrCreateClientId);

  const [balance, setBalance] = useState(() => {
    const saved = localStorage.getItem(STORAGE_BALANCE_KEY);
    const parsed = saved !== null ? Number(saved) : NaN;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : INITIAL_BALANCE;
  });

  const [accountStats, setAccountStats] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_ACCOUNT_STATS_KEY) || '{}');
      return {
        totalDeposited: Math.max(0, Number(raw.totalDeposited) || 0),
        totalWithdrawn: Math.max(0, Number(raw.totalWithdrawn) || 0),
        totalWagered: Math.max(0, Number(raw.totalWagered) || 0),
        totalWon: Math.max(0, Number(raw.totalWon) || 0),
      };
    } catch {
      return { totalDeposited: 0, totalWithdrawn: 0, totalWagered: 0, totalWon: 0 };
    }
  });

  const [activeGame, setActiveGame] = useState(null);
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_MUTED_KEY) === 'true');
  const [paymentModal, setPaymentModal] = useState(null); // null | 'deposit' | 'withdraw'
  const [splashState, setSplashState] = useState({
    visible: true,
    key: 0,
    subtitle: 'Platforma hazırlanır...',
  });
  const [toastMsg, setToastMsg] = useState('');

  const processedTxRef = useRef(
    new Set(JSON.parse(localStorage.getItem(STORAGE_PROCESSED_TX_KEY) || '[]'))
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_BALANCE_KEY, balance.toFixed(2));
  }, [balance]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACCOUNT_STATS_KEY, JSON.stringify(accountStats));
    } catch {
      // Ignore storage errors
    }
  }, [accountStats]);

  useEffect(() => {
    soundEngine.setMuted(muted);
    localStorage.setItem(STORAGE_MUTED_KEY, String(muted));
  }, [muted]);

  // Sync admin-approved deposits & admin-rejected withdrawal refunds every 3 seconds + on tab focus
  useEffect(() => {
    let active = true;
    const syncTx = async () => {
      try {
        const res = await fetch(
          `/api/client-requests?clientId=${encodeURIComponent(clientId)}&_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const rawText = await res.text();
        let data;
        try {
          data = JSON.parse(rawText);
        } catch {
          return;
        }
        if (!active || !data?.ok) return;

        let approvedDepositDelta = 0;
        let refundedWithdrawDelta = 0;
        let serverTotalDeposited = 0;
        let serverTotalWithdrawn = 0;
        let changed = false;

        for (const dep of data.deposits || []) {
          const st = String(dep.status || '').toLowerCase();
          const depAmt = Number(dep.amount) || 0;
          if (st === 'approved') {
            serverTotalDeposited += depAmt;
          }
          const reqKey = `dep_approved_${dep.requestId || dep.id}`;
          if (st === 'approved' && !processedTxRef.current.has(reqKey)) {
            processedTxRef.current.add(reqKey);
            approvedDepositDelta += depAmt;
            changed = true;
          }
        }

        for (const wdr of data.withdrawals || []) {
          const st = String(wdr.status || '').toLowerCase();
          const wdrAmt = Number(wdr.amount) || 0;
          if (st === 'approved') {
            serverTotalWithdrawn += wdrAmt;
          }
          const reqKey = `wdr_rejected_${wdr.requestId || wdr.id}`;
          if (st === 'rejected' && !processedTxRef.current.has(reqKey)) {
            processedTxRef.current.add(reqKey);
            refundedWithdrawDelta += wdrAmt;
            changed = true;
          }
        }

        if (serverTotalDeposited > 0 || serverTotalWithdrawn > 0) {
          setAccountStats((prev) => {
            const nextDeposited = Number(
              Math.max(prev.totalDeposited, serverTotalDeposited).toFixed(2)
            );
            const nextWithdrawn = Number(
              Math.max(prev.totalWithdrawn, serverTotalWithdrawn).toFixed(2)
            );
            if (
              nextDeposited === prev.totalDeposited &&
              nextWithdrawn === prev.totalWithdrawn
            ) {
              return prev;
            }
            return {
              ...prev,
              totalDeposited: nextDeposited,
              totalWithdrawn: nextWithdrawn,
            };
          });
        }

        if (changed) {
          localStorage.setItem(
            STORAGE_PROCESSED_TX_KEY,
            JSON.stringify(Array.from(processedTxRef.current))
          );
          const totalDelta = Number((approvedDepositDelta + refundedWithdrawDelta).toFixed(2));
          if (totalDelta > 0) {
            setBalance((prev) => {
              const next = Number((prev + totalDelta).toFixed(2));
              localStorage.setItem(STORAGE_BALANCE_KEY, next.toFixed(2));
              return next;
            });
            if (approvedDepositDelta > 0) {
              setToastMsg(
                `Depozitiniz qəbul edildi! +${approvedDepositDelta.toFixed(2)} AZN balansınıza əlavə olundu.`
              );
              setTimeout(() => setToastMsg(''), 6000);
            }
          }
        }
      } catch {
        // Ignore transient network errors
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncTx();
    };

    syncTx();
    const interval = setInterval(syncTx, 3000);
    window.addEventListener('focus', syncTx);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      active = false;
      clearInterval(interval);
      window.removeEventListener('focus', syncTx);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [clientId]);

  function handleDeductBet(amount) {
    const val = Math.max(0, Number(amount) || 0);
    setBalance((prev) => Number(Math.max(0, prev - val).toFixed(2)));
    if (val > 0) {
      setAccountStats((prev) => ({
        ...prev,
        totalWagered: Number((prev.totalWagered + val).toFixed(2)),
      }));
    }
  }

  function handleDeductWithdraw(amount) {
    const val = Math.max(0, Number(amount) || 0);
    setBalance((prev) => Number(Math.max(0, prev - val).toFixed(2)));
  }

  function handleCreditWin(amount) {
    const val = Math.max(0, Number(amount) || 0);
    setBalance((prev) => Number((prev + val).toFixed(2)));
    if (val > 0) {
      setAccountStats((prev) => ({
        ...prev,
        totalWon: Number((prev.totalWon + val).toFixed(2)),
      }));
    }
  }

  function handleSelectGame(game) {
    setActiveGame(game);
    setSplashState((prev) => ({
      visible: true,
      key: prev.key + 1,
      subtitle: `${game.name} açılır...`,
    }));
  }

  function handleExitGame() {
    soundEngine.click();
    setActiveGame(null);
  }

  return (
    <div className={`app-shell ${activeGame ? 'in-game-mode' : ''}`}>
      {/* 5-Second MONARCH CASINO Logo + Name Splash Screen (Site Load & Game Launch) */}
      {splashState.visible && (
        <SplashLoader
          key={splashState.key}
          durationMs={5000}
          subtitle={splashState.subtitle}
          onComplete={() => setSplashState((prev) => ({ ...prev, visible: false }))}
        />
      )}

      {toastMsg && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 120,
            padding: '12px 20px',
            borderRadius: 12,
            background:
              'linear-gradient(180deg, rgba(16, 185, 129, 0.96) 0%, rgba(5, 150, 105, 0.98) 100%)',
            border: '1px solid #86efac',
            color: '#022c22',
            fontWeight: 800,
            fontSize: '0.86rem',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.55)',
          }}
        >
          {toastMsg}
        </div>
      )}

      {/* Lobby View (Header + Games + Cloud Telegram Footer) */}
      {!activeGame ? (
        <>
          <header className="vip-header">
            <div className="vip-header-stacked">
              {/* Row 1: Centered Logo + MONARCH CASINO side-by-side at matching scale */}
              <div className="header-brand-row">
                <div className="header-brand-center">
                  <img
                    src="/assets/branding/logo.png"
                    alt="MONARCH CASINO"
                    className="header-brand-logo"
                    draggable={false}
                  />
                  <span className="header-brand-name">MONARCH CASINO</span>
                </div>

                <button
                  type="button"
                  className="icon-btn header-mute-btn"
                  onClick={() => setMuted((prev) => !prev)}
                  aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
                  title={muted ? 'Səsi aç' : 'Səsi bağla'}
                >
                  {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                </button>
              </div>

              {/* Row 2: Left = Balance, Right = Deposit & Withdraw */}
              <div className="header-wallet-row">
                <div className="stat-pill header-balance-pill">
                  <Wallet size={17} color="#f5c542" />
                  <div className="balance-text-group">
                    <span className="stat-pill-label">Balans</span>
                    <span className="stat-pill-value">{balance.toFixed(2)} AZN</span>
                  </div>
                </div>

                <div className="header-payment-actions">
                  <button
                    type="button"
                    className="gold-btn header-action-btn"
                    onClick={() => {
                      soundEngine.click();
                      setPaymentModal('deposit');
                    }}
                  >
                    <ArrowDownCircle size={15} />
                    <span>Depozit</span>
                  </button>

                  <button
                    type="button"
                    className="outline-btn header-action-btn"
                    onClick={() => {
                      soundEngine.click();
                      setPaymentModal('withdraw');
                    }}
                  >
                    <ArrowUpCircle size={15} />
                    <span>Çıxarış</span>
                  </button>
                </div>
              </div>
            </div>
          </header>

          <main className="main-content">
            <Lobby onSelectGame={handleSelectGame} />
          </main>

          {/* Bottom Cloud Telegram Button */}
          <footer className="vip-footer">
            <div className="vip-footer-cloud-wrap">
              <a
                href={TELEGRAM_BOT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="telegram-cloud-btn"
                title="MONARCH CASINO Telegram"
              >
                <span className="telegram-cloud-icon-wrap" aria-hidden="true">
                  <Cloud size={26} className="telegram-cloud-bg" />
                  <Send size={12} className="telegram-cloud-plane" />
                </span>
                <span className="telegram-cloud-label">Telegram</span>
              </a>
            </div>
          </footer>
        </>
      ) : (
        /* Fullscreen Dedicated Game View (No Deposit/Withdraw Header, No Double Frame) */
        <div className="fullscreen-game-view">
          {activeGame.type === 'crash' ? (
            <LuckyJetGame
              balance={balance}
              onDeductBet={handleDeductBet}
              onCreditWin={handleCreditWin}
              onBack={handleExitGame}
            />
          ) : (
            <SlotGame
              game={activeGame}
              balance={balance}
              accountStats={accountStats}
              onDeductBet={handleDeductBet}
              onCreditWin={handleCreditWin}
              onBack={handleExitGame}
            />
          )}
        </div>
      )}

      {/* Account-Free Deposit & Withdraw Modals */}
      {paymentModal === 'deposit' && (
        <DepositModal clientId={clientId} onClose={() => setPaymentModal(null)} />
      )}

      {paymentModal === 'withdraw' && (
        <WithdrawModal
          clientId={clientId}
          balance={balance}
          onDeductWithdraw={handleDeductWithdraw}
          onClose={() => setPaymentModal(null)}
        />
      )}
    </div>
  );
}

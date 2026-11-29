import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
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
const INITIAL_BALANCE = 0.0;
const SUPPORT_TELEGRAM_URL = 'https://t.me/egotavanrent';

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

  const [activeGame, setActiveGame] = useState(null);
  const [muted, setMuted] = useState(() => localStorage.getItem(STORAGE_MUTED_KEY) === 'true');
  const [paymentModal, setPaymentModal] = useState(null); // null | 'deposit' | 'withdraw'
  const [isLoadingSplash, setIsLoadingSplash] = useState(true);
  const [toastMsg, setToastMsg] = useState('');

  const processedTxRef = useRef(
    new Set(JSON.parse(localStorage.getItem(STORAGE_PROCESSED_TX_KEY) || '[]'))
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_BALANCE_KEY, balance.toFixed(2));
  }, [balance]);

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
        let changed = false;

        for (const dep of data.deposits || []) {
          const st = String(dep.status || '').toLowerCase();
          const reqKey = `dep_approved_${dep.requestId || dep.id}`;
          if (st === 'approved' && !processedTxRef.current.has(reqKey)) {
            processedTxRef.current.add(reqKey);
            approvedDepositDelta += Number(dep.amount) || 0;
            changed = true;
          }
        }

        for (const wdr of data.withdrawals || []) {
          const st = String(wdr.status || '').toLowerCase();
          const reqKey = `wdr_rejected_${wdr.requestId || wdr.id}`;
          if (st === 'rejected' && !processedTxRef.current.has(reqKey)) {
            processedTxRef.current.add(reqKey);
            refundedWithdrawDelta += Number(wdr.amount) || 0;
            changed = true;
          }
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
    setBalance((prev) => Number(Math.max(0, prev - amount).toFixed(2)));
  }

  function handleCreditWin(amount) {
    setBalance((prev) => Number((prev + amount).toFixed(2)));
  }

  return (
    <div className="app-shell">
      {isLoadingSplash && <SplashLoader onComplete={() => setIsLoadingSplash(false)} />}

      {/* Persistent VIP Header */}
      {toastMsg && (
        <div
          role="status"
          style={{
            position: 'fixed',
            top: 78,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 120,
            padding: '12px 20px',
            borderRadius: 12,
            background: 'linear-gradient(180deg, rgba(16, 185, 129, 0.96) 0%, rgba(5, 150, 105, 0.98) 100%)',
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
      <header className="vip-header">
        <div className="vip-header-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => {
              soundEngine.click();
              setActiveGame(null);
            }}
          >
            <div className="brand-logo-wrap">
              <img
                src="/assets/branding/logo.png"
                alt="MONARCH CASINO"
                className="brand-logo-img"
                draggable={false}
              />
            </div>
            <div className="brand-text">
              <span className="brand-title">MONARCH CASINO</span>
              <span className="brand-subtitle">VIP ROYAL GAMING</span>
            </div>
          </button>

          <div className="header-controls">
            <div className="stat-pill">
              <Wallet size={17} color="#f5c542" />
              <div>
                <span className="stat-pill-label">BALANS</span>
                <span className="stat-pill-value">{balance.toFixed(2)} AZN</span>
              </div>
            </div>

            <button
              type="button"
              className="gold-btn"
              onClick={() => {
                soundEngine.click();
                setPaymentModal('deposit');
              }}
            >
              <ArrowDownCircle size={15} />
              <span>DEPOZİT</span>
            </button>

            <button
              type="button"
              className="outline-btn header-withdraw-btn"
              onClick={() => {
                soundEngine.click();
                setPaymentModal('withdraw');
              }}
            >
              <ArrowUpCircle size={15} />
              <span>ÇIXARIŞ</span>
            </button>

            <a
              href={SUPPORT_TELEGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="telegram-support-btn"
              title="Telegram Dəstək (@egotavanrent)"
            >
              <Send size={15} />
              <span>Dəstək</span>
            </a>

            <button
              type="button"
              className="icon-btn"
              onClick={() => setMuted((prev) => !prev)}
              aria-label={muted ? 'Səsi aç' : 'Səsi bağla'}
              title={muted ? 'Səsi aç' : 'Səsi bağla'}
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="main-content">
        {!activeGame ? (
          <Lobby onSelectGame={setActiveGame} />
        ) : activeGame.type === 'crash' ? (
          <LuckyJetGame
            balance={balance}
            onDeductBet={handleDeductBet}
            onCreditWin={handleCreditWin}
            onBack={() => {
              soundEngine.click();
              setActiveGame(null);
            }}
          />
        ) : (
          <SlotGame
            game={activeGame}
            balance={balance}
            onDeductBet={handleDeductBet}
            onCreditWin={handleCreditWin}
            onBack={() => {
              soundEngine.click();
              setActiveGame(null);
            }}
          />
        )}
      </main>

      {/* Footer */}
      <footer className="vip-footer">
        <div className="vip-footer-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <img
              src="/assets/branding/logo.png"
              alt="MONARCH CASINO"
              style={{ width: 28, height: 28, objectFit: 'contain' }}
            />
            <span className="font-display" style={{ color: '#fde68a', fontWeight: 700 }}>
              MONARCH CASINO
            </span>
          </div>

          <a
            href={SUPPORT_TELEGRAM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="telegram-support-link"
          >
            <Send size={14} />
            <span>Telegram Dəstək: @egotavanrent</span>
          </a>
        </div>
      </footer>

      {/* Account-Free Deposit & Withdraw Modals */}
      {paymentModal === 'deposit' && (
        <DepositModal clientId={clientId} onClose={() => setPaymentModal(null)} />
      )}

      {paymentModal === 'withdraw' && (
        <WithdrawModal
          clientId={clientId}
          balance={balance}
          onDeductWithdraw={handleDeductBet}
          onClose={() => setPaymentModal(null)}
        />
      )}
    </div>
  );
}

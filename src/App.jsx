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

const STORAGE_BALANCE_KEY = 'monarch_casino_balance_v1';
const STORAGE_MUTED_KEY = 'monarch_casino_muted_v1';
const STORAGE_CLIENT_ID_KEY = 'monarch_casino_client_id_v1';
const STORAGE_PROCESSED_TX_KEY = 'monarch_casino_processed_tx_v1';
const INITIAL_BALANCE = 1000.0;
const SUPPORT_TELEGRAM_URL = 'https://t.me/egotavanrent';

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

  // Sync admin-approved deposits & admin-rejected withdrawal refunds automatically
  useEffect(() => {
    let active = true;
    const syncTx = async () => {
      try {
        const res = await fetch(`/api/client-requests?clientId=${encodeURIComponent(clientId)}`);
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data?.ok) return;

        let balanceDelta = 0;
        let changed = false;

        for (const dep of data.deposits || []) {
          const txKey = `dep_approved_${dep.id}`;
          if (dep.status === 'APPROVED' && !processedTxRef.current.has(txKey)) {
            processedTxRef.current.add(txKey);
            balanceDelta += Number(dep.amount) || 0;
            changed = true;
          }
        }

        for (const wdr of data.withdrawals || []) {
          const txKey = `wdr_rejected_${wdr.id}`;
          if (wdr.status === 'REJECTED' && !processedTxRef.current.has(txKey)) {
            processedTxRef.current.add(txKey);
            balanceDelta += Number(wdr.amount) || 0;
            changed = true;
          }
        }

        if (changed) {
          localStorage.setItem(
            STORAGE_PROCESSED_TX_KEY,
            JSON.stringify(Array.from(processedTxRef.current))
          );
          if (balanceDelta > 0) {
            setBalance((prev) => Number((prev + balanceDelta).toFixed(2)));
          }
        }
      } catch {
        // Backend offline — ignore silently
      }
    };

    syncTx();
    const interval = setInterval(syncTx, 5000);
    return () => {
      active = false;
      clearInterval(interval);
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

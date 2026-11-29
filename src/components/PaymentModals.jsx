import React, { useEffect, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  Copy,
  CreditCard,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { soundEngine } from '../engine/soundEngine.js';

const DEFAULT_PAYMENT = {
  cardNumber: '5243754450595705',
  bankName: 'UNİBANK',
};

const MIN_DEPOSIT_AZN = 10;

function formatCardGroups(num) {
  const digits = String(num || '').replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/**
 * Safely parses HTTP response without throwing "Unexpected token ... is not valid JSON"
 */
async function parseJsonSafe(res) {
  const rawText = await res.text();
  try {
    return JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error:
        res.status === 404
          ? 'API xidməti tapılmadı. Zəhmət olmasa server parametrlərini yoxlayın.'
          : 'Serverdən düzgün cavab alınmadı. Zəhmət olmasa bir az sonra yenidən cəhd edin.',
    };
  }
}

/**
 * Compresses receipt photo in the browser (max 1080px, JPEG 0.78) so uploads are fast
 * and always stay well under serverless payload limits.
 */
function compressReceiptImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || !file.type.startsWith('image/')) {
        resolve(dataUrl);
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 1080;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function DepositModal({ clientId, onClose }) {
  const [payment, setPayment] = useState(DEFAULT_PAYMENT);
  const [copied, setCopied] = useState(false);

  const [amount, setAmount] = useState(String(MIN_DEPOSIT_AZN));
  const [note, setNote] = useState('');
  const [receiptFile, setReceiptFile] = useState(null);
  const [receiptDataUrl, setReceiptDataUrl] = useState('');

  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMsg, setPromoMsg] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/payment-settings')
      .then((r) => parseJsonSafe(r))
      .then((data) => {
        if (active && data?.ok) {
          setPayment({
            cardNumber: data.cardNumber || DEFAULT_PAYMENT.cardNumber,
            bankName: data.bankName || DEFAULT_PAYMENT.bankName,
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handleCopyCard() {
    soundEngine.click();
    navigator.clipboard?.writeText(payment.cardNumber).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setReceiptFile(file);
    const compressed = await compressReceiptImage(file);
    setReceiptDataUrl(compressed);
  }

  function handleApplyPromo() {
    soundEngine.click();
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo('');
      setPromoMsg('');
      return;
    }
    setAppliedPromo(code);
    setPromoMsg(`Promokod "${code}" depozit sorğusuna əlavə edildi.`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const numAmount = Number(amount);

    if (!Number.isFinite(numAmount) || numAmount < MIN_DEPOSIT_AZN) {
      setFeedback({ type: 'err', text: 'Minimum depozit məbləği 10 AZN-dir.' });
      return;
    }
    if (!receiptDataUrl) {
      setFeedback({ type: 'err', text: 'Zəhmət olmasa ödəniş qəbzinin şəklini yükləyin.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/deposit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          amount: numAmount,
          note: note.trim(),
          promoCode: appliedPromo || promoInput.trim().toUpperCase(),
          receiptDataUrl,
          receiptName: receiptFile?.name || 'receipt.jpg',
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Sorğu göndərilmədi.');
      }
      setFeedback({
        type: 'ok',
        text: `Depozit sorğunuz (#${data.deposit.id}) adminə göndərildi. Təsdiqləndikdən sonra balansınız avtomatik yenilənəcək.`,
      });
      setAmount(String(MIN_DEPOSIT_AZN));
      setNote('');
      setReceiptFile(null);
      setReceiptDataUrl('');
    } catch (err) {
      setFeedback({ type: 'err', text: err.message || 'Serverlə əlaqə xətası.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card payment-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ArrowDownCircle size={22} color="#f5c542" />
            <h2 className="font-display" style={{ fontSize: '1.15rem', color: '#fde68a' }}>
              DEPOZİT
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Bağla">
            <X size={18} />
          </button>
        </div>

        {/* Card & Bank Info Box */}
        <div className="payment-card-box">
          <div className="payment-card-row">
            <span className="payment-card-label">KART NÖMRƏSİ</span>
            <button type="button" className="copy-card-btn" onClick={handleCopyCard}>
              {copied ? <Check size={14} /> : <Copy size={14} />}
              <span>{copied ? 'Kopyalandı' : 'Kopyala'}</span>
            </button>
          </div>
          <div className="payment-card-number font-mono">
            {formatCardGroups(payment.cardNumber)}
          </div>
          <div className="payment-bank-row">
            <span className="payment-card-label">BANK:</span>
            <span className="payment-bank-value">{payment.bankName}</span>
          </div>
        </div>

        <form className="payment-form" onSubmit={handleSubmit} noValidate>
          <div className="payment-field">
            <label className="payment-label">MƏBLƏĞ (AZN) — MİNİMUM 10 AZN</label>
            <input
              type="number"
              min={MIN_DEPOSIT_AZN}
              step="1"
              className="payment-input font-mono"
              placeholder="Minimum 10 AZN"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          <div className="payment-field">
            <label className="payment-label">QƏBZ YERLƏŞDİR (ŞƏKİL / FAYL)</label>
            <label className="receipt-upload-zone">
              <Upload size={18} color="#f5c542" />
              <span>
                {receiptFile ? receiptFile.name : 'Ödəniş qəbzini seçin (PNG / JPG)'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
            </label>
          </div>

          <div className="payment-field">
            <label className="payment-label">QEYD (İSTƏYƏ BAĞLI)</label>
            <input
              type="text"
              className="payment-input"
              placeholder="Əlavə qeydiniz varsa yazın..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>

          {/* Promo Code Section */}
          <div className="payment-field">
            <label className="payment-label">PROMOKOD</label>
            <div className="promo-row">
              <div className="promo-input-wrap">
                <Tag size={15} color="#f5c542" />
                <input
                  type="text"
                  className="payment-input promo-input"
                  placeholder="Promokod daxil edin"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                />
              </div>
              <button
                type="button"
                className="outline-btn promo-apply-btn"
                onClick={handleApplyPromo}
              >
                Tətbiq et
              </button>
            </div>
            {promoMsg && <div className="promo-applied-msg">{promoMsg}</div>}
          </div>

          {feedback && (
            <div className={`payment-feedback ${feedback.type === 'ok' ? 'ok' : 'err'}`}>
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            className="gold-btn"
            style={{ width: '100%', padding: '13px 18px', fontSize: '0.9rem' }}
            disabled={submitting}
          >
            {submitting ? 'GÖNDƏRİLİR...' : 'DEPOZİT SORĞUSU GÖNDƏR'}
          </button>
        </form>
      </div>
    </div>
  );
}

export function WithdrawModal({ clientId, balance, onDeductWithdraw, onClose }) {
  const [cardNumber, setCardNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [cardHolder, setCardHolder] = useState('');
  const [amount, setAmount] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    const digits = cardNumber.replace(/\D/g, '');
    const numAmount = Number(amount);

    if (digits.length !== 16) {
      setFeedback({ type: 'err', text: 'Kartın 16 rəqəmini tam və düzgün daxil edin.' });
      return;
    }
    if (bankName.trim().length < 2) {
      setFeedback({ type: 'err', text: 'Hansı bank olduğunu mütləq qeyd edin.' });
      return;
    }
    if (cardHolder.trim().length < 3) {
      setFeedback({ type: 'err', text: 'Kartın kimin adına olduğunu (Ad Soyad) daxil edin.' });
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFeedback({ type: 'err', text: 'Düzgün çıxarış məbləği daxil edin.' });
      return;
    }
    if (numAmount > balance) {
      setFeedback({ type: 'err', text: 'Balansınız kifayət etmir.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/withdraw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId,
          cardNumber: digits,
          bankName: bankName.trim(),
          cardHolder: cardHolder.trim(),
          amount: numAmount,
        }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok || !data.ok) {
        throw new Error(data.error || 'Sorğu göndərilmədi.');
      }
      onDeductWithdraw(numAmount);
      setFeedback({
        type: 'ok',
        text: `Çıxarış sorğunuz (#${data.withdrawal.id}) adminə göndərildi.`,
      });
      setCardNumber('');
      setBankName('');
      setCardHolder('');
      setAmount('');
    } catch (err) {
      setFeedback({ type: 'err', text: err.message || 'Serverlə əlaqə xətası.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card payment-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ArrowUpCircle size={22} color="#38bdf8" />
            <h2 className="font-display" style={{ fontSize: '1.15rem', color: '#fde68a' }}>
              ÇIXARIŞ
            </h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Bağla">
            <X size={18} />
          </button>
        </div>

        <div className="withdraw-balance-bar">
          <span>CARİ BALANS</span>
          <strong className="font-mono">{balance.toFixed(2)} AZN</strong>
        </div>

        <form className="payment-form" onSubmit={handleSubmit} noValidate>
          <div className="payment-field">
            <label className="payment-label">KARTIN 16 RƏQƏMİ *</label>
            <div className="promo-input-wrap">
              <CreditCard size={16} color="#38bdf8" />
              <input
                type="text"
                inputMode="numeric"
                maxLength={19}
                className="payment-input promo-input font-mono"
                placeholder="0000 0000 0000 0000"
                value={formatCardGroups(cardNumber)}
                onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
                required
              />
            </div>
          </div>

          <div className="payment-field">
            <label className="payment-label">HANSI BANKDIR *</label>
            <input
              type="text"
              className="payment-input"
              placeholder="Məs: Kapital Bank, ABB, Unibank, LeoBank"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              required
            />
          </div>

          <div className="payment-field">
            <label className="payment-label">KARTIN KİMİN ADINA OLDUĞU (AD SOYAD) *</label>
            <input
              type="text"
              className="payment-input"
              placeholder="Məs: Əli Məmmədov"
              value={cardHolder}
              onChange={(e) => setCardHolder(e.target.value)}
              required
            />
          </div>

          <div className="payment-field">
            <label className="payment-label">ÇIXARIŞ MƏBLƏĞİ (AZN) *</label>
            <input
              type="number"
              min="1"
              step="0.01"
              max={balance}
              className="payment-input font-mono"
              placeholder="Məs: 50"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          </div>

          {feedback && (
            <div className={`payment-feedback ${feedback.type === 'ok' ? 'ok' : 'err'}`}>
              {feedback.text}
            </div>
          )}

          <button
            type="submit"
            className="gold-btn"
            style={{ width: '100%', padding: '13px 18px', fontSize: '0.9rem' }}
            disabled={submitting}
          >
            {submitting ? 'GÖNDƏRİLİR...' : 'ÇIXARIŞ SORĞUSU GÖNDƏR'}
          </button>
        </form>
      </div>
    </div>
  );
}

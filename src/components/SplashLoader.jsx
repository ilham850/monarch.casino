import React, { useEffect, useRef, useState } from 'react';
import { SYMBOL_LIST } from '../data/games.js';

const CRITICAL_ASSETS = [
  { url: '/assets/branding/logo.png', label: 'Brend loqosu' },
  ...SYMBOL_LIST.map((sym) => ({
    url: sym.image,
    label: `${sym.azName} simvolu`,
  })),
];

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Real Network & Resource-Driven Splash Loader
 * Tracks actual fetch() ReadableStream byte progress, Image decode/onload,
 * and document.fonts.ready — never fakes completion with setTimeout.
 */
export default function SplashLoader({ onComplete }) {
  const [progress, setProgress] = useState(0);
  const [statusLabel, setStatusLabel] = useState('Resurslar qoşulur...');
  const [loadedStats, setLoadedStats] = useState({
    filesDone: 0,
    filesTotal: CRITICAL_ASSETS.length,
    bytesLoaded: 0,
  });
  const [isExiting, setIsExiting] = useState(false);

  const completedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const objectUrls = [];

    // Track per-asset fractional progress (0..1) and real bytes transferred
    const assetFractions = new Array(CRITICAL_ASSETS.length).fill(0);
    const assetBytes = new Array(CRITICAL_ASSETS.length).fill(0);
    let fontsFraction = 0;
    let docReadyFraction = document.readyState === 'complete' ? 1 : 0.25;
    let filesDoneCount = 0;

    const recalcProgress = () => {
      if (cancelled) return;
      const assetsAvg =
        assetFractions.reduce((sum, v) => sum + v, 0) / CRITICAL_ASSETS.length;
      // 85% weight: real PNG byte streaming + decode, 10%: web fonts, 5%: document load
      const totalPct = Math.min(
        100,
        Math.round(assetsAvg * 85 + fontsFraction * 10 + docReadyFraction * 5)
      );
      const totalBytes = assetBytes.reduce((sum, b) => sum + b, 0);

      setProgress((prev) => Math.max(prev, totalPct));
      setLoadedStats({
        filesDone: filesDoneCount,
        filesTotal: CRITICAL_ASSETS.length,
        bytesLoaded: totalBytes,
      });
    };

    const handleWindowLoad = () => {
      docReadyFraction = 1;
      recalcProgress();
    };
    if (document.readyState !== 'complete') {
      window.addEventListener('load', handleWindowLoad, { once: true });
    }

    const loadSingleAsset = async (asset, index) => {
      try {
        const res = await fetch(asset.url, { cache: 'default' });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const contentLengthHeader = res.headers.get('content-length');
        const totalExpected = contentLengthHeader ? parseInt(contentLengthHeader, 10) : 0;

        let blob;
        if (res.body && typeof res.body.getReader === 'function') {
          const reader = res.body.getReader();
          const chunks = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (cancelled) {
              reader.cancel().catch(() => {});
              return;
            }
            chunks.push(value);
            received += value.byteLength;
            assetBytes[index] = received;

            if (totalExpected > 0) {
              // Reserve final 12% of this asset for browser image decoding
              assetFractions[index] = Math.min(0.88, (received / totalExpected) * 0.88);
            } else {
              // Asymptotic curve when server omits Content-Length
              assetFractions[index] = Math.min(0.82, 1 - Math.exp(-received / 65536));
            }
            recalcProgress();
          }
          blob = new Blob(chunks, { type: res.headers.get('content-type') || 'image/png' });
        } else {
          blob = await res.blob();
          assetBytes[index] = blob.size;
          assetFractions[index] = 0.88;
          recalcProgress();
        }

        // Decode image into browser memory so first frame has zero flicker
        const objUrl = URL.createObjectURL(blob);
        objectUrls.push(objUrl);

        await new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            if (typeof img.decode === 'function') {
              img.decode().catch(() => {}).finally(resolve);
            } else {
              resolve();
            }
          };
          img.onerror = resolve;
          img.src = objUrl;
        });

        assetFractions[index] = 1;
        filesDoneCount += 1;
        if (!cancelled) {
          setStatusLabel(`${asset.label} yükləndi`);
          recalcProgress();
        }
      } catch {
        // Fallback: direct Image onload if fetch fails
        await new Promise((resolve) => {
          const img = new Image();
          img.onload = resolve;
          img.onerror = resolve;
          img.src = asset.url;
        });
        assetFractions[index] = 1;
        filesDoneCount += 1;
        recalcProgress();
      }
    };

    const loadFonts = async () => {
      try {
        if (document.fonts && document.fonts.ready) {
          await document.fonts.ready;
        }
      } catch {
        // Ignore font API errors
      }
      fontsFraction = 1;
      recalcProgress();
    };

    const runAll = async () => {
      recalcProgress();
      await Promise.all([
        loadFonts(),
        ...CRITICAL_ASSETS.map((asset, idx) => loadSingleAsset(asset, idx)),
      ]);

      // Ensure document readyState is complete as well
      docReadyFraction = 1;
      recalcProgress();

      if (!cancelled && !completedRef.current) {
        completedRef.current = true;
        setProgress(100);
        setStatusLabel('Lobbi hazırlanır...');
        // Smooth CSS exit transition once 100% is genuinely complete
        requestAnimationFrame(() => {
          setIsExiting(true);
        });
      }
    };

    runAll();

    return () => {
      cancelled = true;
      window.removeEventListener('load', handleWindowLoad);
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleTransitionEnd = (e) => {
    if (e.target === e.currentTarget && isExiting) {
      onComplete();
    }
  };

  return (
    <div
      className={`splash-screen ${isExiting ? 'splash-exit' : ''}`}
      onTransitionEnd={handleTransitionEnd}
      role="status"
      aria-live="polite"
    >
      {/* Ornate VIP Corner Frame */}
      <div className="splash-frame-border" aria-hidden="true">
        <span className="splash-corner tl" />
        <span className="splash-corner tr" />
        <span className="splash-corner bl" />
        <span className="splash-corner br" />
      </div>

      {/* Subtle Ambient Sparkles */}
      <div className="splash-sparkles" aria-hidden="true">
        <span className="sparkle s1" />
        <span className="sparkle s2" />
        <span className="sparkle s3" />
        <span className="sparkle s4" />
        <span className="sparkle s5" />
        <span className="sparkle s6" />
      </div>

      <div className="splash-center">
        <div className="splash-logo-wrap">
          <img
            src="/assets/branding/logo.png"
            alt="MONARCH CASINO"
            className="splash-logo-img"
            draggable={false}
          />
        </div>

        {/* Ornate Royal Gold Progress Bar */}
        <div className="splash-bar-outer">
          <div className="splash-bar-inner">
            <div
              className="splash-bar-fill"
              style={{ width: `${progress}%` }}
            >
              <span className="splash-bar-tip" />
            </div>
          </div>
        </div>

        {/* Loading Caption & Real Network Telemetry */}
        <div className="splash-caption-row">
          <span className="splash-star-dot" />
          <span className="splash-title">YÜKLƏNİR...</span>
          <span className="splash-star-dot" />
        </div>

        <div className="splash-meta">
          <span className="font-mono splash-percent">{progress}%</span>
          <span className="splash-divider">•</span>
          <span>
            {loadedStats.filesDone}/{loadedStats.filesTotal} resurs
          </span>
          {loadedStats.bytesLoaded > 0 && (
            <>
              <span className="splash-divider">•</span>
              <span className="font-mono">{formatBytes(loadedStats.bytesLoaded)}</span>
            </>
          )}
        </div>

        <div className="splash-sublabel">{statusLabel}</div>
      </div>
    </div>
  );
}

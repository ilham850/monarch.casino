import React, { useEffect, useRef, useState } from 'react';
import { SYMBOL_LIST } from '../data/games.js';

const CRITICAL_ASSETS = [
  '/assets/branding/logo.png',
  ...SYMBOL_LIST.map((sym) => sym.image),
];

/**
 * 5-Second (5000ms) MONARCH CASINO Splash Screen
 * Shown on initial site entry and whenever entering a game.
 * Preloads critical assets in the background while displaying the
 * MONARCH CASINO logo + brand title for the full 5000 ms duration.
 */
export default function SplashLoader({
  onComplete,
  durationMs = 5000,
  subtitle = 'Yüklənir...',
}) {
  const [progress, setProgress] = useState(0);
  const [isExiting, setIsExiting] = useState(false);

  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    let cancelled = false;
    let rafId = null;
    let exitFallbackTimer = null;

    // Warm browser image cache in parallel
    CRITICAL_ASSETS.forEach((src) => {
      const img = new Image();
      img.src = src;
    });

    const startTime = performance.now();

    const finishSplash = () => {
      if (cancelled || completedRef.current) return;
      completedRef.current = true;
      setProgress(100);
      setIsExiting(true);
      // Fallback in case transitionend doesn't fire
      exitFallbackTimer = setTimeout(() => {
        if (!cancelled) onCompleteRef.current?.();
      }, 520);
    };

    const tick = (now) => {
      if (cancelled) return;
      const elapsed = now - startTime;
      const ratio = Math.min(1, elapsed / durationMs);
      setProgress(Math.round(ratio * 100));

      if (ratio >= 1) {
        finishSplash();
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (exitFallbackTimer) clearTimeout(exitFallbackTimer);
    };
  }, [durationMs]);

  const handleTransitionEnd = (e) => {
    if (e.target === e.currentTarget && isExiting) {
      onCompleteRef.current?.();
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

        <h1 className="splash-brand-name">MONARCH CASINO</h1>

        {/* Ornate Royal Gold Progress Bar */}
        <div className="splash-bar-outer">
          <div className="splash-bar-inner">
            <div className="splash-bar-fill" style={{ width: `${progress}%` }}>
              <span className="splash-bar-tip" />
            </div>
          </div>
        </div>

        <div className="splash-caption-row">
          <span className="splash-star-dot" />
          <span className="splash-title">{progress}%</span>
          <span className="splash-star-dot" />
        </div>

        <div className="splash-sublabel">{subtitle}</div>
      </div>
    </div>
  );
}

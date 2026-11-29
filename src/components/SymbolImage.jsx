import React, { useEffect, useState } from 'react';
import { SYMBOLS } from '../data/games.js';

// In-memory cache of per-game asset paths known to be absent so fallback is instant with zero flicker
const missingGameAssets = new Set();

export function toAssetFolder(gameId) {
  if (!gameId) return '';
  return gameId.replace(/-/g, '_');
}

export function getGameSymbolPaths(gameId, symbolId) {
  const fallback = SYMBOLS[symbolId]?.image || `/assets/symbols/${symbolId}.png`;
  if (!gameId) {
    return { primary: fallback, fallback };
  }
  const folder = toAssetFolder(gameId);
  const primary = `/assets/games/${folder}/${symbolId}.png`;
  return { primary, fallback };
}

/**
 * Renders a slot symbol PNG by checking `/assets/games/<gameId>/<symbolId>.png` first,
 * and seamlessly falling back to `/assets/symbols/<symbolId>.png` when not present.
 */
export default function SymbolImage({ gameId, symbolId, alt, className, style }) {
  const { primary, fallback } = getGameSymbolPaths(gameId, symbolId);
  const initialSrc = missingGameAssets.has(primary) ? fallback : primary;

  const [src, setSrc] = useState(initialSrc);

  useEffect(() => {
    const nextPaths = getGameSymbolPaths(gameId, symbolId);
    setSrc(missingGameAssets.has(nextPaths.primary) ? nextPaths.fallback : nextPaths.primary);
  }, [gameId, symbolId]);

  const handleError = () => {
    if (src !== fallback) {
      missingGameAssets.add(primary);
      setSrc(fallback);
    }
  };

  return (
    <img
      src={src}
      alt={alt || SYMBOLS[symbolId]?.name || symbolId}
      className={className}
      style={style}
      draggable={false}
      onError={handleError}
    />
  );
}

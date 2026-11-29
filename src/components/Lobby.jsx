import React, { useMemo, useState } from 'react';
import { Crown, Flame, Play, ShieldCheck, Sparkles, TrendingUp } from 'lucide-react';
import { GAMES, SYMBOLS } from '../data/games.js';
import { soundEngine } from '../engine/soundEngine.js';
import SymbolImage from './SymbolImage.jsx';

export default function Lobby({ onSelectGame }) {
  const [filter, setFilter] = useState('ALL'); // ALL | SLOTS | CRASH

  const filteredGames = useMemo(() => {
    if (filter === 'SLOTS') return GAMES.filter((g) => g.type === 'slot');
    if (filter === 'CRASH') return GAMES.filter((g) => g.type === 'crash');
    return GAMES;
  }, [filter]);

  const luckyJetGame = GAMES.find((g) => g.id === 'lucky-jet');
  const monarchSlot = GAMES.find((g) => g.id === 'monarch-777');

  return (
    <div>
      {/* VIP Hero Banner */}
      <section className="lobby-hero">
        <div>
          <div className="hero-badge">
            <Crown size={14} />
            <span>VIP ROYAL CASINO LOBBY</span>
          </div>

          <h1 className="hero-heading">
            MONARCH CASINO — KLASSİK 20 XƏTTLİ SLOTLAR &amp; LUCKY JET
          </h1>

          <p className="hero-desc">
            9 klassik 3x5 (20 lines) yüksək volatillikli slot oyunu və canlı çarpanlı Lucky Jet
            crash arenası bir platformada. Səliqəli VIP interfeys, ani fırlatma və real vaxt
            uduş hesablaması.
          </p>

          <div className="hero-actions">
            <button
              type="button"
              className="gold-btn"
              onClick={() => {
                soundEngine.click();
                onSelectGame(monarchSlot);
              }}
            >
              <Play size={16} fill="currentColor" />
              <span>Monarch 777 Oyna</span>
            </button>

            <button
              type="button"
              className="outline-btn"
              onClick={() => {
                soundEngine.click();
                onSelectGame(luckyJetGame);
              }}
            >
              <TrendingUp size={16} />
              <span>Lucky Jet Arenası</span>
            </button>
          </div>
        </div>

        <div className="hero-brand-stage">
          <img
            src="/assets/branding/logo.png"
            alt="MONARCH CASINO"
            className="hero-logo-large"
            draggable={false}
          />
        </div>
      </section>

      {/* Lobby Toolbar & Filter Tabs */}
      <div className="lobby-toolbar">
        <div className="section-heading">
          <Sparkles size={20} color="#f5c542" />
          <h2>OYUN ZALI</h2>
          <span className="section-count">{filteredGames.length} OYUN</span>
        </div>

        <div className="filter-tabs">
          {[
            { id: 'ALL', label: 'Hamısı (10)' },
            { id: 'SLOTS', label: 'Klassik Slotlar (9)' },
            { id: 'CRASH', label: 'Lucky Jet (1)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`filter-tab ${filter === tab.id ? 'active' : ''}`}
              onClick={() => {
                soundEngine.click();
                setFilter(tab.id);
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 10 Games Grid */}
      <div className="games-grid">
        {filteredGames.map((game) => {
          const heroSym = SYMBOLS[game.heroSymbol] || SYMBOLS.seven;
          const leftSym = SYMBOLS[game.secondarySymbols?.[0]] || SYMBOLS.cherry;
          const rightSym = SYMBOLS[game.secondarySymbols?.[1]] || SYMBOLS.scatter;

          return (
            <button
              key={game.id}
              type="button"
              className="game-card"
              onClick={() => {
                soundEngine.click();
                onSelectGame(game);
              }}
            >
              <div
                className="game-card-stage"
                style={{ background: game.cardGradient }}
              >
                <span className="game-card-tag">{game.category}</span>
                <span className="game-card-maxwin">MAX {game.maxWin}</span>

                {game.type === 'crash' ? (
                  <div className="jet-card-visual">
                    <img
                      src="/assets/games/lucky_jet/jetman.png"
                      alt="Lucky Jet"
                      className="jet-card-pilot-img"
                      draggable={false}
                    />
                    <div className="jet-card-mult">LIVE x</div>
                  </div>
                ) : (
                  <div className="card-symbols-composition">
                    <SymbolImage
                      gameId={game.id}
                      symbolId={leftSym.id}
                      alt={leftSym.name}
                      className="card-symbol-side card-symbol-left"
                    />
                    <SymbolImage
                      gameId={game.id}
                      symbolId={heroSym.id}
                      alt={heroSym.name}
                      className="card-symbol-main"
                    />
                    <SymbolImage
                      gameId={game.id}
                      symbolId={rightSym.id}
                      alt={rightSym.name}
                      className="card-symbol-side card-symbol-right"
                    />
                  </div>
                )}
              </div>

              <div className="game-card-body">
                <div>
                  <div className="game-card-title">{game.name}</div>
                  <div className="game-card-sub">{game.subtitle}</div>
                </div>

                <div className="game-card-footer">
                  <span className="game-card-rtp">
                    {game.type === 'crash' ? 'CANLI CRASH' : '20 XƏTT'}
                  </span>
                  <span className="play-pill">
                    <Play size={11} fill="currentColor" />
                    <span>OYNA</span>
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Info Strip */}
      <div
        style={{
          marginTop: 28,
          padding: '16px 20px',
          borderRadius: 16,
          background: 'rgba(11, 22, 51, 0.72)',
          border: '1px solid rgba(245, 197, 66, 0.2)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          fontSize: '0.8rem',
          color: '#cbd5e1',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <ShieldCheck size={18} color="#f5c542" />
          <span>
            <strong>MONARCH CASINO VIP:</strong> Qeydiyyatsız sürətli depozit, çıxarış və 24/7
            Telegram dəstəyi.
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#fde68a' }}>
          <Flame size={16} />
          <span>9 Slot Oyunu + 1 Lucky Jet Crash</span>
        </div>
      </div>
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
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

  return (
    <div className="lobby-clean">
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
    </div>
  );
}

export const CREDITS_PER_AZN = 100; // 100 credits = 1 AZN

export const BET_ROWS = [
  [1, 2, 3, 4, 5],
  [10, 15, 20, 25, 30],
  [40, 50, 100],
];

export const BET_OPTIONS = BET_ROWS.flat();

export const LINE_ROWS = [
  [1, 2, 3, 4, 5],
  [6, 7, 8, 9, 10],
  [11, 12, 13, 14, 15],
  [16, 17, 18, 19, 20],
];

// All payouts are in CREDITS at Bet = 1 (100 credits = 1 AZN)
// Multiplied by selected Bet value (e.g. Bet = 2 => 2x)
export const SYMBOLS = {
  seven: {
    id: 'seven',
    name: 'Lucky 7',
    azName: 'Qızıl 7',
    image: '/assets/symbols/seven.png',
    minMatch: 3,
    payouts: { 3: 100, 4: 1000, 5: 5000 }, // 1 AZN, 10 AZN, 50 AZN at Bet=1
    tier: 'jackpot',
  },
  watermelon: {
    id: 'watermelon',
    name: 'Watermelon',
    azName: 'Qarpız',
    image: '/assets/symbols/watermelon.png',
    minMatch: 3,
    payouts: { 3: 50, 4: 200, 5: 500 }, // 0.50 AZN, 2 AZN, 5 AZN at Bet=1
    tier: 'high',
  },
  grape: {
    id: 'grape',
    name: 'Grape',
    azName: 'Üzüm',
    image: '/assets/symbols/grape.png',
    minMatch: 3,
    payouts: { 3: 50, 4: 200, 5: 500 }, // 0.50 AZN, 2 AZN, 5 AZN at Bet=1
    tier: 'high',
  },
  plum: {
    id: 'plum',
    name: 'Plum',
    azName: 'Gavalı',
    image: '/assets/symbols/plum.png',
    minMatch: 3,
    payouts: { 3: 20, 4: 50, 5: 200 }, // 0.20 AZN, 0.50 AZN, 2 AZN at Bet=1
    tier: 'mid',
  },
  orange: {
    id: 'orange',
    name: 'Orange',
    azName: 'Portağal',
    image: '/assets/symbols/orange.png',
    minMatch: 3,
    payouts: { 3: 20, 4: 50, 5: 200 }, // 0.20 AZN, 0.50 AZN, 2 AZN at Bet=1
    tier: 'mid',
  },
  lemon: {
    id: 'lemon',
    name: 'Lemon',
    azName: 'Limon',
    image: '/assets/symbols/lemon.png',
    minMatch: 3,
    payouts: { 3: 20, 4: 50, 5: 200 }, // 0.20 AZN, 0.50 AZN, 2 AZN at Bet=1
    tier: 'low',
  },
  cherry: {
    id: 'cherry',
    name: 'Cherry',
    azName: 'Gilas',
    image: '/assets/symbols/cherry.png',
    minMatch: 2,
    payouts: { 2: 5, 3: 20, 4: 50, 5: 200 }, // 0.05, 0.20, 0.50, 2 AZN at Bet=1
    tier: 'low',
  },
  scatter: {
    id: 'scatter',
    name: 'Star Scatter',
    azName: 'Ulduz Scatter',
    image: '/assets/symbols/scatter.png',
    minMatch: 3,
    payouts: { 3: 20, 4: 100, 5: 500 }, // 0.20 AZN, 1 AZN, 5 AZN at Bet=1 (anywhere)
    tier: 'scatter',
    isScatter: true,
  },
};

export const SYMBOL_LIST = Object.values(SYMBOLS);

export const REGULAR_SYMBOL_IDS = [
  'seven',
  'watermelon',
  'grape',
  'plum',
  'orange',
  'lemon',
  'cherry',
];

// 20 Exact 3x5 Paylines — single source of truth for both payout evaluation & SVG line rendering
// Coordinate format: [row, col], where row: 0=top, 1=middle, 2=bottom; col: 0..4 left-to-right
const RAW_PAYLINES = [
  { id: 1, coords: [[1, 0], [1, 1], [1, 2], [1, 3], [1, 4]], color: '#f5c542' },
  { id: 2, coords: [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], color: '#ff4d5a' },
  { id: 3, coords: [[2, 0], [2, 1], [2, 2], [2, 3], [2, 4]], color: '#38bdf8' },
  { id: 4, coords: [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]], color: '#a855f7' },
  { id: 5, coords: [[2, 0], [1, 1], [0, 2], [1, 3], [2, 4]], color: '#22c55e' },
  { id: 6, coords: [[0, 0], [0, 1], [1, 2], [2, 3], [2, 4]], color: '#fb923c' },
  { id: 7, coords: [[2, 0], [2, 1], [1, 2], [0, 3], [0, 4]], color: '#f472b6' },
  { id: 8, coords: [[1, 0], [2, 1], [2, 2], [2, 3], [1, 4]], color: '#2dd4bf' },
  { id: 9, coords: [[1, 0], [0, 1], [0, 2], [0, 3], [1, 4]], color: '#facc15' },
  { id: 10, coords: [[0, 0], [1, 1], [1, 2], [1, 3], [0, 4]], color: '#818cf8' },
  { id: 11, coords: [[2, 0], [1, 1], [1, 2], [1, 3], [2, 4]], color: '#34d399' },
  { id: 12, coords: [[0, 0], [0, 1], [0, 2], [1, 3], [2, 4]], color: '#fb7185' },
  { id: 13, coords: [[2, 0], [2, 1], [2, 2], [1, 3], [0, 4]], color: '#60a5fa' },
  { id: 14, coords: [[1, 0], [0, 1], [1, 2], [2, 3], [1, 4]], color: '#c084fc' },
  { id: 15, coords: [[1, 0], [2, 1], [1, 2], [0, 3], [1, 4]], color: '#4ade80' },
  { id: 16, coords: [[0, 0], [1, 1], [0, 2], [1, 3], [0, 4]], color: '#fbbf24' },
  { id: 17, coords: [[2, 0], [1, 1], [2, 2], [1, 3], [2, 4]], color: '#f87171' },
  { id: 18, coords: [[1, 0], [1, 1], [0, 2], [2, 3], [2, 4]], color: '#38bdf8' },
  { id: 19, coords: [[1, 0], [1, 1], [2, 2], [0, 3], [0, 4]], color: '#e879f9' },
  { id: 20, coords: [[0, 0], [2, 1], [0, 2], [2, 3], [0, 4]], color: '#fcd34d' },
];

export const PAYLINES = RAW_PAYLINES.map((line) => ({
  ...line,
  rows: line.coords.map(([row]) => row),
}));

export const LINE_BET_OPTIONS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5];

// Reusable visual theme presets matching each slot family
const THEME_INFERNO = {
  cabinetBg:
    'radial-gradient(circle at 50% 0%, rgba(234, 88, 12, 0.26) 0%, transparent 55%), linear-gradient(180deg, #33090e 0%, #1d0609 55%, #110306 100%)',
  cabinetBorder: 'rgba(249, 115, 22, 0.78)',
  cabinetGlow: 'rgba(239, 68, 68, 0.28)',
  reelFrameBg:
    'radial-gradient(circle at 50% 45%, rgba(153, 27, 27, 0.52) 0%, rgba(26, 5, 8, 0.98) 78%)',
  reelFrameBorder: 'rgba(251, 146, 60, 0.68)',
  cellBg:
    'radial-gradient(circle at 50% 35%, rgba(254, 215, 170, 0.15) 0%, rgba(40, 8, 12, 0.9) 74%)',
  cellBorder: 'rgba(251, 146, 60, 0.24)',
  titleGradient: 'linear-gradient(180deg, #fff7ed 0%, #fbbf24 52%, #ea580c 100%)',
};

const THEME_ROYAL_VIP = {
  cabinetBg:
    'radial-gradient(circle at 50% 0%, rgba(245, 197, 66, 0.2) 0%, transparent 55%), linear-gradient(180deg, #0d1d47 0%, #071029 55%, #040917 100%)',
  cabinetBorder: 'rgba(245, 197, 66, 0.72)',
  cabinetGlow: 'rgba(245, 197, 66, 0.2)',
  reelFrameBg:
    'radial-gradient(circle at 50% 45%, rgba(23, 50, 112, 0.68) 0%, rgba(5, 11, 28, 0.98) 78%)',
  reelFrameBorder: 'rgba(245, 197, 66, 0.6)',
  cellBg:
    'radial-gradient(circle at 50% 35%, rgba(254, 249, 195, 0.14) 0%, rgba(9, 20, 48, 0.9) 74%)',
  cellBorder: 'rgba(245, 197, 66, 0.24)',
  titleGradient: 'linear-gradient(180deg, #fffbeb 0%, #f5c542 52%, #b98217 100%)',
};

const THEME_EMERALD_AMETHYST = {
  cabinetBg:
    'radial-gradient(circle at 18% 0%, rgba(168, 85, 247, 0.26) 0%, transparent 52%), radial-gradient(circle at 82% 100%, rgba(16, 185, 129, 0.24) 0%, transparent 52%), linear-gradient(180deg, #1d0c38 0%, #0a2422 60%, #061318 100%)',
  cabinetBorder: 'rgba(52, 211, 153, 0.68)',
  cabinetGlow: 'rgba(168, 85, 247, 0.26)',
  reelFrameBg:
    'radial-gradient(circle at 50% 45%, rgba(88, 28, 135, 0.5) 0%, rgba(6, 32, 28, 0.96) 78%)',
  reelFrameBorder: 'rgba(192, 132, 252, 0.62)',
  cellBg:
    'radial-gradient(circle at 50% 35%, rgba(233, 213, 255, 0.14) 0%, rgba(15, 28, 42, 0.9) 74%)',
  cellBorder: 'rgba(52, 211, 153, 0.26)',
  titleGradient: 'linear-gradient(180deg, #f5f3ff 0%, #6ee7b7 52%, #c084fc 100%)',
};

const THEME_FIRE_WATERMELON = {
  cabinetBg:
    'radial-gradient(circle at 20% 0%, rgba(34, 197, 94, 0.26) 0%, transparent 52%), radial-gradient(circle at 85% 95%, rgba(225, 29, 72, 0.28) 0%, transparent 55%), linear-gradient(180deg, #072919 0%, #1c0b14 60%, #0d060a 100%)',
  cabinetBorder: 'rgba(34, 197, 94, 0.72)',
  cabinetGlow: 'rgba(225, 29, 72, 0.28)',
  reelFrameBg:
    'radial-gradient(circle at 50% 45%, rgba(21, 94, 56, 0.52) 0%, rgba(32, 7, 15, 0.96) 78%)',
  reelFrameBorder: 'rgba(244, 63, 94, 0.68)',
  cellBg:
    'radial-gradient(circle at 50% 35%, rgba(187, 247, 208, 0.13) 0%, rgba(19, 24, 22, 0.9) 74%)',
  cellBorder: 'rgba(34, 197, 94, 0.28)',
  titleGradient: 'linear-gradient(180deg, #dcfce7 0%, #4ade80 48%, #fb7185 100%)',
  highlightSymbol: 'watermelon',
  highlightLabel: 'XÜSUSİ QARPIZ VURĞUSU',
  highlightAccent: '#4ade80',
};

const THEME_GOLDEN_CHERRY = {
  cabinetBg:
    'radial-gradient(circle at 20% 0%, rgba(220, 38, 38, 0.28) 0%, transparent 52%), radial-gradient(circle at 82% 100%, rgba(245, 197, 66, 0.22) 0%, transparent 52%), linear-gradient(180deg, #300712 0%, #1e0a0d 58%, #120608 100%)',
  cabinetBorder: 'rgba(245, 197, 66, 0.78)',
  cabinetGlow: 'rgba(220, 38, 38, 0.3)',
  reelFrameBg:
    'radial-gradient(circle at 50% 45%, rgba(136, 19, 55, 0.54) 0%, rgba(24, 7, 11, 0.97) 78%)',
  reelFrameBorder: 'rgba(251, 191, 36, 0.72)',
  cellBg:
    'radial-gradient(circle at 50% 35%, rgba(254, 240, 138, 0.15) 0%, rgba(36, 9, 16, 0.9) 74%)',
  cellBorder: 'rgba(245, 197, 66, 0.28)',
  titleGradient: 'linear-gradient(180deg, #fef9c3 0%, #f5c542 52%, #f43f5e 100%)',
  highlightSymbol: 'cherry',
  highlightLabel: 'QIZIL GİLAS VURĞUSU',
  highlightAccent: '#fbbf24',
};

export const GAMES = [
  {
    id: 'sevens-on-fire',
    name: 'Sevens on Fire',
    type: 'slot',
    category: 'HOT',
    subtitle: '20 Lines • Crimson Inferno',
    accent: '#ef4444',
    accentSecondary: '#f97316',
    cardGradient: 'linear-gradient(145deg, #3a0910 0%, #1f070c 55%, #0d0306 100%)',
    heroSymbol: 'seven',
    secondarySymbols: ['scatter', 'cherry'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.8%',
    theme: THEME_INFERNO,
  },
  {
    id: 'hot-sevens',
    name: 'Hot Sevens',
    type: 'slot',
    category: 'CLASSIC',
    subtitle: '20 Lines • Blaze Edition',
    accent: '#f97316',
    accentSecondary: '#facc15',
    cardGradient: 'linear-gradient(145deg, #3b1208 0%, #210908 55%, #0e0404 100%)',
    heroSymbol: 'seven',
    secondarySymbols: ['orange', 'lemon'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.6%',
    theme: THEME_INFERNO,
  },
  {
    id: 'rich-fruits',
    name: 'Rich Fruits',
    type: 'slot',
    category: 'VIP',
    subtitle: '20 Lines • Emerald & Amethyst',
    accent: '#10b981',
    accentSecondary: '#a855f7',
    cardGradient: 'linear-gradient(145deg, #072f24 0%, #1c0c36 58%, #070e1a 100%)',
    heroSymbol: 'watermelon',
    secondarySymbols: ['grape', 'scatter'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '95.1%',
    theme: THEME_EMERALD_AMETHYST,
  },
  {
    id: 'monarch-777',
    name: 'Monarch 777',
    type: 'slot',
    category: 'EXCLUSIVE',
    subtitle: '20 Lines • Royal VIP Navy',
    accent: '#f5c542',
    accentSecondary: '#fde68a',
    cardGradient: 'linear-gradient(145deg, #0f2152 0%, #091330 55%, #050a18 100%)',
    heroSymbol: 'seven',
    secondarySymbols: ['scatter', 'watermelon'],
    maxWin: '1000x',
    volatility: 'VERY HIGH',
    rtp: '95.0%',
    theme: THEME_ROYAL_VIP,
  },
  {
    id: 'royal-fruits',
    name: 'Royal Fruits',
    type: 'slot',
    category: 'VIP',
    subtitle: '20 Lines • Amethyst Vault',
    accent: '#a855f7',
    accentSecondary: '#10b981',
    cardGradient: 'linear-gradient(145deg, #270e45 0%, #092622 58%, #070d1a 100%)',
    heroSymbol: 'grape',
    secondarySymbols: ['plum', 'scatter'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.9%',
    theme: THEME_EMERALD_AMETHYST,
  },
  {
    id: 'fire-watermelon',
    name: 'Fire Watermelon',
    type: 'slot',
    category: 'HOT',
    subtitle: '20 Lines • Emerald Ruby Blaze',
    accent: '#22c55e',
    accentSecondary: '#e11d48',
    cardGradient: 'linear-gradient(145deg, #082e1b 0%, #2c0b16 58%, #0c060a 100%)',
    heroSymbol: 'watermelon',
    secondarySymbols: ['cherry', 'seven'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.7%',
    theme: THEME_FIRE_WATERMELON,
  },
  {
    id: 'golden-cherry',
    name: 'Golden Cherry',
    type: 'slot',
    category: 'CLASSIC',
    subtitle: '20 Lines • Ruby Gold Edition',
    accent: '#e11d48',
    accentSecondary: '#f5c542',
    cardGradient: 'linear-gradient(145deg, #360814 0%, #241608 58%, #0f0609 100%)',
    heroSymbol: 'cherry',
    secondarySymbols: ['scatter', 'plum'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.8%',
    theme: THEME_GOLDEN_CHERRY,
  },
  {
    id: 'crown-sevens',
    name: 'Crown Sevens',
    type: 'slot',
    category: 'EXCLUSIVE',
    subtitle: '20 Lines • Sovereign VIP',
    accent: '#f5c542',
    accentSecondary: '#3b82f6',
    cardGradient: 'linear-gradient(145deg, #0c2254 0%, #0a1536 55%, #050a18 100%)',
    heroSymbol: 'scatter',
    secondarySymbols: ['seven', 'orange'],
    maxWin: '1000x',
    volatility: 'VERY HIGH',
    rtp: '94.9%',
    theme: THEME_ROYAL_VIP,
  },
  {
    id: 'super-hot-20',
    name: 'Super Hot 20',
    type: 'slot',
    category: 'HOT',
    subtitle: '20 Lines • Fiery Classic',
    accent: '#f97316',
    accentSecondary: '#ef4444',
    cardGradient: 'linear-gradient(145deg, #3b1307 0%, #24080a 55%, #0e0406 100%)',
    heroSymbol: 'orange',
    secondarySymbols: ['lemon', 'seven'],
    maxWin: '1000x',
    volatility: 'HIGH',
    rtp: '94.7%',
    theme: THEME_INFERNO,
  },
  {
    id: 'lucky-jet',
    name: 'Lucky Jet',
    type: 'crash',
    category: 'CRASH',
    subtitle: 'Live Multiplier • Instant Cashout',
    accent: '#8b5cf6',
    accentSecondary: '#38bdf8',
    cardGradient: 'linear-gradient(145deg, #1b1042 0%, #0d1b3e 55%, #060b1a 100%)',
    heroSymbol: 'scatter',
    secondarySymbols: ['seven'],
    maxWin: '1000x+',
    volatility: 'DYNAMIC',
    rtp: '96.0%',
  },
];

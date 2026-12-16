// Core geometry, physics tuning, original clubs, formations, and match presets for Pitchline.

export const VIEW = {
  width: 1280,
  height: 720,
};

export const PITCH = {
  left: 96,
  right: 1184,
  top: 108,
  bottom: 612,
  width: 1088,
  height: 504,
  cx: 640,
  cy: 360,
  centerRadius: 74,
  penaltyWidth: 162,
  penaltyHeight: 288,
  sixYardWidth: 58,
  sixYardHeight: 168,
  penaltySpotOffset: 116,
  cornerRadius: 18,
  goalDepth: 42,
  goalMouth: 148,
  goalTop: 360 - 74,
  goalBottom: 360 + 74,
  goalHeight: 62,
};

export const PHYSICS = {
  ballRadius: 9,
  playerRadius: 16,
  gravity: 820,
  groundFriction: 0.983,
  airDrag: 0.994,
  bounceRestitution: 0.54,
  spinCurve: 240,
  passSpeedMin: 430,
  passSpeedMax: 640,
  lobSpeed: 490,
  lobVz: 310,
  shotSpeedMin: 560,
  shotSpeedMax: 920,
  shotVzMin: 110,
  shotVzMax: 300,
  baseMoveSpeed: 196,
  sprintMultiplier: 1.44,
  dribbleSpeedFactor: 0.90,
  tackleSpeed: 390,
  tackleDuration: 0.28,
  tackleCooldown: 0.92,
  staminaDrainPerSec: 27,
  staminaRegenMove: 15,
  staminaRegenIdle: 28,
  lowStaminaThreshold: 22,
};

export const CLUBS = [
  {
    id: 'sol',
    code: 'SOL',
    name: 'Solaris City',
    motto: 'High-Tempo Wing Attack',
    primary: '#d9383a',
    secondary: '#991b1b',
    trim: '#f4c44e',
    shorts: '#f8fafc',
    crestKey: 'crest-sol',
    spriteKey: 'player-sol',
    roster: [
      { number: 1, name: 'M. Valen', role: 'GK', pace: 0.94, pass: 0.92, shot: 0.72 },
      { number: 4, name: 'T. Okafor', role: 'DEF', pace: 0.97, pass: 0.96, shot: 0.84 },
      { number: 8, name: 'L. Ferretti', role: 'MID', pace: 1.00, pass: 1.06, shot: 0.94 },
      { number: 7, name: 'K. Sato', role: 'WNG', pace: 1.08, pass: 0.98, shot: 0.96 },
      { number: 9, name: 'E. Lindholm', role: 'FWD', pace: 1.04, pass: 0.94, shot: 1.08 },
    ],
  },
  {
    id: 'hbr',
    code: 'HBR',
    name: 'Harbor Athletic',
    motto: 'Crisp Passing Triangles',
    primary: '#2563eb',
    secondary: '#1d4ed8',
    trim: '#dbeafe',
    shorts: '#1e293b',
    crestKey: 'crest-hbr',
    spriteKey: 'player-hbr',
    roster: [
      { number: 1, name: 'J. Lindner', role: 'GK', pace: 0.95, pass: 0.95, shot: 0.70 },
      { number: 5, name: 'S. Diallo', role: 'DEF', pace: 0.98, pass: 1.00, shot: 0.82 },
      { number: 6, name: 'A. Kowalski', role: 'MID', pace: 0.99, pass: 1.08, shot: 0.92 },
      { number: 11, name: 'N. Perera', role: 'WNG', pace: 1.06, pass: 1.02, shot: 0.95 },
      { number: 10, name: 'C. Morales', role: 'FWD', pace: 1.02, pass: 1.02, shot: 1.06 },
    ],
  },
  {
    id: 'amb',
    code: 'AMB',
    name: 'Amber United',
    motto: 'Counter-Press & Long Shots',
    primary: '#eab308',
    secondary: '#b45309',
    trim: '#1f2937',
    shorts: '#1f2937',
    crestKey: 'crest-amb',
    spriteKey: 'player-amb',
    roster: [
      { number: 1, name: 'P. Novak', role: 'GK', pace: 0.96, pass: 0.90, shot: 0.72 },
      { number: 3, name: 'B. Mensah', role: 'DEF', pace: 1.02, pass: 0.94, shot: 0.88 },
      { number: 8, name: 'H. Lindqvist', role: 'MID', pace: 1.00, pass: 1.02, shot: 1.02 },
      { number: 14, name: 'Y. Tanaka', role: 'WNG', pace: 1.07, pass: 0.98, shot: 0.96 },
      { number: 9, name: 'R. Almeida', role: 'FWD', pace: 1.03, pass: 0.95, shot: 1.09 },
    ],
  },
  {
    id: 'vlt',
    code: 'VLT',
    name: 'Violet Crown',
    motto: 'Technical Midfield Control',
    primary: '#7c3aed',
    secondary: '#5b21b6',
    trim: '#f1f5f9',
    shorts: '#312e81',
    crestKey: 'crest-vlt',
    spriteKey: 'player-vlt',
    roster: [
      { number: 1, name: 'D. Moreau', role: 'GK', pace: 0.95, pass: 0.96, shot: 0.72 },
      { number: 2, name: 'F. Conti', role: 'DEF', pace: 0.98, pass: 1.02, shot: 0.84 },
      { number: 6, name: 'O. Haddad', role: 'MID', pace: 1.01, pass: 1.08, shot: 0.96 },
      { number: 7, name: 'M. Petrov', role: 'WNG', pace: 1.05, pass: 1.03, shot: 0.98 },
      { number: 10, name: 'G. Vance', role: 'FWD', pace: 1.03, pass: 1.02, shot: 1.06 },
    ],
  },
];

// Normalized home-side formation anchors (x in [0..1] left-to-right, y in [0..1] top-to-bottom).
// Away side mirrors x -> 1 - x.
export const FORMATION = {
  GK: { rx: 0.045, ry: 0.50 },
  DEF: { rx: 0.24, ry: 0.50 },
  MID: { rx: 0.42, ry: 0.68 },
  WNG: { rx: 0.45, ry: 0.28 },
  FWD: { rx: 0.62, ry: 0.48 },
};

export const KICKOFF_POS = {
  GK: { rx: 0.045, ry: 0.50 },
  DEF: { rx: 0.22, ry: 0.50 },
  MID: { rx: 0.36, ry: 0.70 },
  WNG: { rx: 0.36, ry: 0.30 },
  FWD: { rx: 0.475, ry: 0.50 },
};

export const DIFFICULTIES = [
  {
    id: 'club',
    label: 'Club',
    aiReaction: 0.42,
    aiPassAccuracy: 0.80,
    aiPressRate: 0.74,
    gkReach: 0.78,
    aiSpeedFactor: 0.88,
  },
  {
    id: 'derby',
    label: 'Derby',
    aiReaction: 0.28,
    aiPassAccuracy: 0.90,
    aiPressRate: 0.92,
    gkReach: 0.92,
    aiSpeedFactor: 0.96,
  },
  {
    id: 'cup',
    label: 'Cup Final',
    aiReaction: 0.18,
    aiPassAccuracy: 0.96,
    aiPressRate: 1.06,
    gkReach: 1.04,
    aiSpeedFactor: 1.03,
  },
];

export const MATCH_LENGTHS = [
  { id: 'fast', label: '90s Blitz', realSeconds: 90 },
  { id: 'standard', label: '2m Match', realSeconds: 120 },
  { id: 'classic', label: '3m Classic', realSeconds: 180 },
];

// 左上の艇の札（v0.13.20。ui/boat-card*）の英語。語の並びと字の大きさは config/hud-card-config の CARD_WORDS。升の幅に収まる短い語（tests/hud-card が幅を見る）。
import type { CardWord } from '../../config/hud-card-config';

export const CARD_WORDS_EN: Readonly<Record<CardWord, string>> = {
  stop: 'Stop', silent: 'Quiet', cruise: 'Cruise', full: 'Full', seen: 'Seen!', lit: 'Lit up!', flare: 'Flare!', hidden: 'In smoke',
  range: 'Spotted at', noShips: 'No targets', wave: 'Next wave', waveNone: 'No waves', air: 'Seen from air', airRadar: 'Radar',
  hp: 'Boat HP', hpShort: 'HP', fuel: 'Fuel', fuelTight: 'Fuel tight', fuelSlow: 'Slow down', fuelOut: 'No fuel', dawn: 'Dawn', raid: 'Raid', rescue: 'Rescue',
  heat: 'Engine', heatWarn: 'Hot', heatFinal: 'Limit', limp: 'Limp', land: 'Unload', landDone: 'Done', landLost: 'Lost', flagHp: 'Flagship', escorts: 'Escorts',
  doManual: 'Manual', doAssault: 'Assault', doStealth: 'Stealth', doDecoy: 'Decoy', doFlank: 'Flank', doWave: 'Waves', doAttack: 'Attack', doLeave: 'Leaving',
  hist: 'Hist.', custom: 'Custom', histCustom: 'Hist. · Custom', auto: 'Auto',
};

// 殴り込みの英語（v0.11.0 S2 は一時停止の全体方針の段。S6 で戦闘の HUD・端の印・ボタン・夜の終わりの板・編成の画面）。
// 名は Raid（全体方針 Doctrine・隊 Squad＝短い形 Sq）。日本語は ui/raid-lines・ui/raid-menu-texts・config/raid-menu-config・config/raid-hud-config のまま（番号＝RAID_DOCTRINE_* の順）。
// data の名（面の名 name_ja・11 面からの step の名・尾の名 tail_name_ja）は日本語の値ごとの表（知らない名は ''＝「Stage N」だけ）。旗艦の型は enemies.json の id ごと。
// 数と単位の間は NBSP（Phaser の折り返しは ASCII の空白だけで切る）。値の import は ./format だけ（R8）。
import { NBSP, SEP, count, plural } from './format';

/** 全体方針の名（RAID_DOCTRINE_JA と同じ並び: 強襲・陽動＋奇襲・包囲連携・波状攻撃・自動） */
export const RAID_DOCTRINE_EN: readonly string[] = ['Assault', 'Decoy + Stealth', 'Envelop', 'Waves', 'Auto'];

/** 全体方針の説明（ui/raid-menu-texts の RAID_DOCTRINE_DESC_JA と同じ並び。編成の画面の 20 px・2 行まで） */
export const RAID_DOCTRINE_DESC_EN: readonly string[] = [
  'All squads close at full speed, fire from medium range, then lay smoke and pull away',
  "1 squad shows itself at long range to draw the enemy's eyes and guns; the others creep in quietly from the far side and fire up close (with 1 squad: stealth)",
  'Squads split up, circle round to both sides of the flagship and all attack at the same time',
  'Waves in turn from our side: wave 1 makes the flagship dodge and hides the next in smoke; the next fires close. Needs many squads and a long night (1 squad: stealth)',
  'Picks for you: Assault near dawn, Waves with many squads, Envelop against a heavy escort, else Decoy + Stealth (to Envelop if stealth squads keep getting spotted)',
];

/** 隊の役と段の語（ui/raid-lines の ROLE_JA・raidSquadDoingJa） */
export const RAID_ROLE_EN = { assault: 'Assault', stealth: 'Stealth', decoy: 'Decoy', flank: 'Flank', wave: 'Waves' } as const;
export const RAID_PHASE_EN = { lost: 'Wiped out', gone: 'Withdrawn', withdraw: 'Withdrawing', attack: 'Attacking' } as const;

/** 護衛の艦種の名詞（core/raid-events の RAID_SHIP_CLASS_IDS の番号＝ESCORT_NOUN_JA と同じ並び） */
export const RAID_ESCORT_NOUN_EN: readonly string[] = ['destroyer', 'light cruiser', 'heavy cruiser', 'battleship', 'seaplane tender'];

/** 面の名（data/raid.json の stages[].name_ja・endless.steps[].name_ja・endless.tail_name_ja の値ごと） */
const STAGE_NAME_EN: Readonly<Record<string, string>> = {
  前衛の艦隊: 'Vanguard fleet',
  厚い護衛: 'Heavy escort',
  快速の旗艦: 'Fast flagship',
  払暁の艦隊: 'Daybreak fleet',
  決戦の本隊: 'Main battle force',
  飛行場砲撃の艦隊: 'Bombardment force',
  二つの戦艦の列: 'Two-battleship column',
  第二遊撃部隊: 'Second Striking Force',
  高速戦艦の夜襲: 'Fast battleship raid',
  大和の艦隊: "Yamato's fleet",
  扶桑の合流: 'Fuso joins',
  前衛の駆逐艦: 'Vanguard destroyer',
  山城の合流: 'Yamashiro joins',
  後衛の駆逐艦: 'Rearguard destroyer',
  最上の合流: 'Mogami joins',
  那智の合流: 'Nachi joins',
  足柄の合流: 'Ashigara joins',
  武蔵の合流: 'Musashi joins',
  大艦隊: 'Grand fleet',
};
/** 面の名の英語（知らない名は ''＝呼ぶ側は「Stage N」だけ） */
export const raidStageNameEnOf = (ja: string): string => STAGE_NAME_EN[ja] ?? '';

/** 旗艦の型（enemies.json の id ごと。編成の画面の面の札。知らない id は Flagship の語だけ） */
const FLAGSHIP_CLASS_EN: Readonly<Record<string, string>> = {
  ijn_battleship_fuso: 'Fuso class',
  ijn_battleship_kongo: 'Kongo class',
  ijn_battleship_yamato: 'Yamato class',
  ijn_cruiser_mogami: 'Mogami class',
  ijn_cruiser_myoko: 'Myoko class',
};
export const raidFlagshipClassEn = (enemyId: string): string => FLAGSHIP_CLASS_EN[enemyId] ?? 'warship';

/** tests だけが読む（表の鍵の一覧） */
export const RAID_EN_KEYS = { stages: Object.keys(STAGE_NAME_EN), flagships: Object.keys(FLAGSHIP_CLASS_EN) } as const;

const kt = (n: number): string => `${n}${NBSP}kt`;
const sq = (n: number): string => `Squad ${n}`;
const dd = (n: number): string => `friendly destroyer ${n}`;
/** v0.13.1 S2: 味方の艦の段の名（段の番号 → destroyer・light cruiser…。知らない番号は destroyer） */
const ALLY_CLASS_EN = ['destroyer', 'light cruiser', 'heavy cruiser', 'battleship', 'seaplane tender'] as const;
const allyShip = (tier: number, n: number): string => `friendly ${ALLY_CLASS_EN[tier] ?? 'destroyer'} ${n}`;

/** 戦闘の HUD（ui/raid-hud・ui/raid-lines-en）: 上中央の 2 行目・4 行目・右下の速さ */
export const RAID_HUD_EN = {
  stage: (n: number, name: string): string => (name === '' ? `Stage ${n}` : `Stage ${n} ${name}`),
  top: (stage: string, doctrine: string, clock: string): string => `${stage}${SEP}Doctrine ${doctrine}${SEP}Dawn in ${clock}`,
  autoDoctrine: (name: string, pickName: string): string => `${name} (${pickName})`,
  noSquad: 'No squad to board',
  squad: (n: number, doing: string, active: number, per: number, torpedoes: number): string =>
    `${sq(n)} ${doing}${SEP}Boats ${active}/${per}${SEP}${torpedoes}${NBSP}${plural(torpedoes, 'torpedo', 'torpedoes')}`,
  manual: 'Manual',
  auto: (doing: string): string => `Auto (${doing})`,
  speed: (k: number, deg3: string): string => `${kt(k)}${SEP}HDG ${deg3}°`,
  /** ?debug の上中央の 1 行目の後ろ（scenes/raid-hud-scene） */
  debug: (version: string | number, timeScale: number, stage: number, durationS: number): string => `data v${version}${SEP}x${timeScale}${SEP}Raid stage ${stage}${SEP}${durationS}${NBSP}s`,
} as const;

/** 3 行目の出来事（ui/raid-lines の raidEventJa と同じ分かれ） */
export const RAID_EVENT_EN = {
  flagHit: (a: number, b: number): string => `Flagship hit ${a}/${b}`,
  flagDud: 'Flagship hit (dud)',
  escortHit: (noun: string): string => `Escort ${noun} hit`,
  escortDud: (noun: string): string => `Escort ${noun} hit (dud)`,
  escortSunk: (magazine: boolean, noun: string): string => `${magazine ? 'Magazine explodes! ' : ''}Escort ${noun} sunk`,
  flagSunkMagazine: 'Magazine explodes! Flagship sunk',
  flagSunk: 'Flagship sunk!',
  boatSunk: (squad: number, left: number): string => `${sq(squad)} boat sunk (${left} left)`,
  allySunk: (n: number, tier = 0): string => (tier === 0 ? `Friendly destroyer ${n} sunk` : `Friendly ${ALLY_CLASS_EN[tier] ?? 'destroyer'} ${n} sunk`),
  shotDown: 'Torpedo destroyed by enemy fire',
  allyLaunch: 'Friendly destroyers fire torpedoes',
  allyLaunchTier: (tier: number): string => `Friendly ${ALLY_CLASS_EN[tier] ?? 'destroyer'} fires torpedoes`,
  launch: (squad: number): string => `${sq(squad)} fires torpedoes`,
  board: (squad: number): string => `Boarded ${sq(squad)} (stick or torpedo to steer)`,
  manual: (squad: number): string => `Steering ${sq(squad)}`,
  auto: (squad: number): string => `${sq(squad)} back on doctrine`,
  autoSwitch: (name: string): string => `Auto: switched to ${name}`,
  enemyTorpedo: 'Enemy destroyers fire torpedoes at friendly destroyers',
  enemyTorpedoMixed: 'Enemy destroyers fire torpedoes at friendly ships',
  allyTorpedoed: (n: number, dud: boolean, tier = 0): string => {
    const who = tier === 0 ? dd(n) : allyShip(tier, n);
    return dud ? `Torpedo hit ${who} (dud)` : `Torpedo hit ${who}`;
  },
  catArrive: 'Black Cats over the enemy fleet (flares and bombs)',
  catRecall: 'Black Cats returning to base',
  tenderAttack: 'Seaplane tender moves in to fire',
  /** v0.13.9: 友軍艦の追加装備（水中聴音・星弾・魚雷艇の誘導） */
  sonar: (n: number): string => `Destroyer ${n} hears a torpedo and turns`,
  star: 'Light cruiser lights the enemy: star shell',
  flagCall: 'Black Cat lights the flagship — attack now',
  doctrineSet: (name: string): string => `Doctrine now ${name} (for squads not yet attacking)`,
  dawnRush: 'Dawn is near: waiting squads attack',
  airLaunch: 'Enemy floatplanes launched (hunting wakes)',
  flare: 'Flare!',
  flareSquad: (squad: number): string => `Flare! ${sq(squad)} lit up`,
  bombHit: 'Floatplane bomb hit',
  bombHitSquad: (squad: number): string => `Floatplane bomb hit ${sq(squad)}`,
  grounded: (planes: number): string => `Floatplane ship sunk (${count(planes, 'plane')} grounded)`,
  airDown: 'Floatplane shot down!',
  bombRun: 'Bomb run! Turn to evade',
} as const;

/** 夜の終わりの板（ui/raid-end-panel・ui/raid-lines-en） */
export const RAID_END_EN = {
  win: 'Victory — Flagship sunk',
  winMagazine: 'Victory — Flagship sunk (magazine)',
  dawn: 'Dawn — The flagship got away',
  spent: 'Out of torpedoes — Flagship afloat',
  wiped: 'Wiped out',
  /** v0.13.1 S2: 戦艦・重巡の砲の魚雷 1 本ぶんを足して「(N by gunfire)」・v0.13.9: 大型弾頭の分があれば「(N by gunfire, M by big warheads)」（沈む本数を超えて見せない） */
  flagHits: (a: number, b: number, gun = 0, bombs = false, warhead = 0): string => {
    const guns = `${gun} by ${bombs ? 'guns/bombs' : 'gunfire'}`;
    if (warhead > 0) return `Flagship hits ${Math.min(a + gun + warhead, b)}/${b} (${gun > 0 ? `${guns}, ` : ''}${warhead} by big warheads)`;
    return gun > 0 ? `Flagship hits ${a + gun}/${b} (${guns})` : `Flagship hits ${a}/${b}`;
  },
  torpedoes: (fired: number, hits: number, shotDown: number): string => `Torpedoes fired ${fired}${SEP}Hits ${hits}${SEP}Destroyed by enemy fire ${shotDown}`,
  escorts: (a: number, b: number): string => `Escorts sunk ${a}/${b}`,
  boats: (a: number, b: number): string => `Boats lost ${a}/${b}`,
  allies: (a: number, b: number, mixed = false): string => `${SEP}${mixed ? 'Ships' : 'Destroyers'} lost ${a}/${b}`,
  /** v0.13.1 S2: ブラックキャットの航過（沈んだ艇の行の後ろ） */
  catRuns: (n: number, hits = 0): string => `${SEP}Black Cat runs ${n} (${hits} hit)`,
  air: (flares: number, bombs: number, hits: number, downed: number, byShips = 0): string =>
    byShips > 0 // v0.13.9: 重巡の VT 信管が落とした夜（日本語と同じく短い形＝板の幅へ 0.8 倍まで縮めて収まる）
      ? `Planes: ${count(flares, 'flare')}${SEP}${count(bombs, 'bomb')} (${hits} hit)${SEP}downed ${downed} (ships ${byShips})`
      : `Floatplanes: ${count(flares, 'flare')}${SEP}${count(bombs, 'bomb')} (${hits} hit)${SEP}${downed} shot down`,
  /** v0.13.9: 友軍艦の追加装備が働いた数（0 でない物だけ。どれも 0 なら ''） */
  gear: (turns: number, stars: number, calls: number): string => {
    const parts: string[] = [];
    if (turns > 0) parts.push(count(turns, 'evasive turn'));
    if (stars > 0) parts.push(count(stars, 'star shell'));
    if (calls > 0) parts.push(`flagship lit ${calls}×`);
    return parts.length > 0 ? `Gear: ${parts.join(SEP)}` : '';
  },
  tail: (stage: string, doctrine: string, clock: string): string => `${stage}${SEP}${doctrine}${SEP}${clock}`,
  /** 面の進みの行（題のすぐ下） */
  opened: (stage: number): string => `Stage ${stage} unlocked`,
  won: (reached: number): string => `Victory (reached stage ${reached})`,
  lost: (reached: number): string => `Reached stage ${reached} (try again)`,
  memory: `${SEP}Trial (not saved)`,
  saveFailed: `${SEP}Could not save`,
  /** ボタン */
  toMenu: 'Setup',
  retry: 'Retry',
  next: 'Next stage',
} as const;

/** 画面の端の印と旗艦の札（ui/raid-markers・systems/raid-flag-label）と右のボタン（ui/raid-panel） */
export const RAID_MARK_EN = {
  flagship: 'Flagship',
  squad: (n: number): string => `Sq ${n}`,
  switchTo: (n: number): string => `Switch\nSq ${n}`,
  switchAuto: 'Switch\nAuto',
} as const;

/** 編成の画面（scenes/raid-menu-scene・ui/raid-menu-texts-en） */
export const RAID_MENU_EN = {
  lead: 'Sink the flagship to open the next stage',
  back: '← Title',
  sortie: 'Sortie',
  addAllies: 'Add allies',
  doctrineLabel: `Doctrine${SEP}can also be changed on the pause screen`,
  meta: (n: number): string => `Raid stage ${n}`,
  won: 'Won',
  notWon: 'Open',
  plus: '+',
  flag: (flagClass: string): string => `Flagship ${flagClass}`,
  flagship: 'Flagship',
  decoy: 'Decoy',
  /** 数の升（題は 2 行にならない短い語） */
  stat: { hits: 'Hits to sink', escorts: 'Escorts', speed: 'Speed', dawn: 'Dawn in' } as const,
  threat: { dawn: 'Dawn is close', radar: 'Enemy radar', planes: (n: number): string => count(n, 'enemy seaplane') } as const,
  /** 魚雷艇と友軍艦の見出し */
  squads: (n: number, boats: number, owned: number): string => `${count(n, 'PT squad')} (${boats} boats)${n < owned ? `${SEP}owned ${owned}` : ''}`,
  ships: (n: number, owned: number, upgrades: string): string => (owned === 0 ? 'Allied ships: none based yet' : `${count(n, 'allied ship')}${n < owned ? `${SEP}owned ${owned}` : ''}${upgrades}`),
  upgrades: (names: readonly string[], more: number): string => (names.length > 0 ? `${SEP}${names.join(', ')}${more > 0 ? ` +${more}` : ''}` : more > 0 ? `${SEP}${count(more, 'upgrade')}` : ''),
  /** v0.13.1 S1: ドックの札の題（艦の級の記号）・まだのドック */
  dockClass: { dd: 'DD', cl: 'CL', ca: 'CA', bb: 'BB', av: 'AV' } as const,
  dockEmpty: 'Empty',
  /** 自動の札の 2 行目は方針の名だけ（一番長い「Decoy + Stealth」が 1,280 の札に 16 px で収まる） */
  auto: (name: string): string => name,
} as const;

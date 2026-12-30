// 任務の共通の HUD の英語（v0.11.0 S3a）: 上中央の 2 行目（平常・呼びかけ・味方機・敵の水上機・暴風・浅瀬・魚雷の決着待ち・漂流・夜明けの空襲）・3 行目（敵影と発見・
// 見つかる距離）・左上の時計・艇の HP と燃料・速力段と針路・兵装の上の合図・夜明けの帯・操作のボタン・端の印・世界の札（帰投地点・暴風・浅瀬）・左上の印と ?debug の行。
// 日本語は ui/hud-lines・ui/dawn-lines・ui/boat-hud ほかのまま（使う所で isEn() ? 英語 : 日本語 か pick）。値の import は ./format と ./briefing だけ（R8）。
// 長さ（tests/i18n-hud）: ボタン・札・左上の時計・燃料と HP の札は同じ所の日本語の幅（または置き場の上限）を超えない。上中央の行は日本語と同じく lineFitScale で縮む。
// 任務の固有の文（大発・僚艇・米PT・輸送隊・揚陸・退避・救助・報告など）は S4・S5（呼ぶ側はそれまで日本語の関数のまま）。
import type { SpeedStep } from '../../core/boat-motion';
import { dirEn } from './briefing';
import { NBSP, SEP, count } from './format';

const m = (n: number): string => `${n}${NBSP}m`;
const kt = (n: number): string => `${n}${NBSP}kt`;
const sec = (n: number): string => `${n}${NBSP}s`;

// ---------- 速力段・3 行目（ui/hud-lines の STEP_LABEL・STATUS_LABEL、ui/boat-hud） ----------

/** 速力段（静音は Briefing の quiet と同じ語） */
export const STEP_LABEL_EN: Readonly<Record<SpeedStep, string>> = { stop: 'Stop', silent: 'Quiet', cruise: 'Cruise', full: 'Full' };

/** 敵影×発見の 4 つ（日本語の STATUS_BASE と同じ並び: bit0 敵影・bit1 発見） */
const STATUS_BASE_EN = ['No contact · Unseen', 'Contact · Unseen', 'No contact · Seen!', 'Contact · Seen!'] as const;
const STATUS_LIT_EN: readonly string[] = [
  ...STATUS_BASE_EN,
  ...STATUS_BASE_EN.map((s) => `${s} · Searchlight!`),
  ...STATUS_BASE_EN.map((s) => `${s} · Flare!`),
  ...STATUS_BASE_EN.map((s) => `${s} · Flare!`),
];
/** 3 行目の 32 状態（日本語の STATUS_LABEL と同じ番号: bit2 探照灯・bit3 照明弾・bit4 煙幕に隠れている） */
export const STATUS_LABEL_EN: readonly string[] = [...STATUS_LIT_EN, ...STATUS_LIT_EN.map((_, i) => `${STATUS_BASE_EN[i & 3]!} · In smoke`)];
/** 3 行目の文（日本語の statusLineJa）: 状態・見つかる距離（Briefing の「Spotted at N m」と同じ語）・雨 */
export const statusLineEn = (status: number, detectM: number, rain: boolean): string => `${STATUS_LABEL_EN[status] ?? ''}${SEP}Spotted at ${m(detectM)}${rain ? ' (rain)' : ''}`;
/** 撃沈の後の 3 行目 */
export const STATUS_SUNK_EN = 'Destroyer sunk';
/** 針路（右下の速力の上） */
export const headingEn = (deg3: string): string => `HDG ${deg3}°`;

// ---------- 2 行目の呼びかけ（ui/hud-lines の CALL_LABEL・callLabel、ui/dawn-lines の dawnCallLabel・callLineText） ----------

export const CALL_EN = {
  fuel: 'Low fuel · ',
  dawn: 'Dawn soon · ',
  sunk: 'Sunk! ',
  expended: 'No torpedoes · ',
  /** 大発の任務（撃破のノルマ・大発なし） */
  gunSunk: 'Quota met! ',
  gunExpended: 'No barges left · ',
  /** 夜明けの後の頭（敵の制空下・味方の制空下） */
  raid: 'Air raid · ',
  dawnOwn: 'Dawn · ',
} as const;
/** 「帰投せよ  N m」（輪の縁まで） */
export const returnHomeEn = (meters: number): string => `Return home  ${m(meters)}`;
/** 平常の行の頭（夜明けの後・敵の制空下） */
export const AIR_RAID_TAG_EN = 'Air raid · ';

// ---------- 平常の行（ui/hud-lines の normalLineJa） ----------

export const hitsEn = (n: number): string => `Hits ${n}`;
export const shipsSunkEn = (a: number, b: number): string => `${SEP}Sunk ${a}/${b}`;
export const transportEn = (sunk: boolean): string => `${SEP}Transport ${sunk ? 'sunk' : 'afloat'}`;
export const stormForecastEn = (north: boolean, meters: number): string => `${SEP}Storm ${m(meters)} to the ${north ? 'north' : 'south'}`;
export const bargesEn = (a: number, b: number): string => `Barges ${a}/${b}`;

// ---------- 味方機・警告・暴風・浅瀬・待ち・漂流（ui/hud-lines） ----------

export const FRIENDLY_EN = {
  identified: 'Identified · Friendly plane leaving',
  strafed: 'Friendly fire! · Show ID',
} as const;
export const friendlyAgainEn = (n: number): string => `Friendly plane back · Show ID ${n}`;
export const friendlyNearEn = (n: number): string => `Friendly plane inbound · Show ID ${n}`;
export const friendlyGoneEn = (n: number): string => `Friendly plane gone · Friendly fire ${n}×`;

/** 攻撃中・識別中の行の後ろの警告 */
export const WARN_EN = { shoreGuns: `${SEP}Shore guns!`, shoreArc: `${SEP}Shore-gun arc` } as const;
export const warnShoalNearEn = (meters: number): string => `${SEP}Shoal ${m(meters)}, slow`;
export const warnShoalInEn = (k: number): string => `${SEP}Shoal: max ${kt(k)}`;
export const warnStormEn = (k: number): string => `${SEP}Storm: max ${kt(k)}`;

export const stormNearFastEn = (meters: number, k: number): string => `Storm ${m(meters)} away · Slow to ${kt(k)}!`;
export const stormInFastEn = (k: number): string => `Storm · Slow to ${kt(k)}! Waves cause damage`;
export const stormNearEn = (meters: number, k: number): string => `Storm ${m(meters)} away · Keep to ${kt(k)} or less`;
export const stormInEn = (k: number): string => `Storm · Max ${kt(k)} · Turns are sluggish`;

export const shoalNearEn = (meters: number, k: number): string => `Shoal ${m(meters)} ahead · Slow to ${kt(k)}!`;
export const shoalInEn = (k: number): string => `Shoal · Max ${kt(k)}`;
export const AGROUND_EN = 'Aground!';
export const WAITING_EN = 'Home — Waiting on torpedoes';
export const ADRIFT_EN = 'Out of fuel — Adrift';

// ---------- 夜の水上機（ui/hud-lines の seaplaneLine） ----------

export const planeWakeEn = (meters: number, k: number): string => `Plane ${m(meters)} · Wake seen · Slow to ${kt(k)}!`;
export const planeNoWakeEn = (meters: number): string => `Plane ${m(meters)} · No wake · Stay quiet`;
export const planeLeavingEn = (dropped: number, hit: number): string => `Plane leaving · Bombs ${dropped}, hits ${hit}`;
export const planeSpottedEn = (meters: number): string => `Plane spotted you! ${m(meters)} · Expect flare and bombs`;
export const PLANE_EN = {
  lost: 'Plane lost you · Leaving',
  bombAway: 'Bomb away! Turn!',
  bombRun: 'Bomb run! Turn or slow to dodge',
  circling: 'Plane circling · Turn on its next run',
  flareSunk: 'Flare! · Bombs coming · Ready to turn',
  flare: 'Flare! The destroyer can see you · Leave the light or smoke',
  spotted: 'Plane spotted you! · Expect flare and bombs',
} as const;

// ---------- 夜明けの空襲・時計・帯（ui/dawn-lines） ----------

/** 自艇を狙う爆撃の避け方（日本語の STRIKE_DODGE_RULE_JA。夜明けの帯） */
export const STRIKE_DODGE_RULE_EN = 'Turn at the drop (reverse if turning)';
/**
 * 爆撃進路の行の避け方（設計の既定: 英語は「投下で転舵」だけ。旋回中は逆へは落下の行「Turn the other way!」と夜明けの帯が言う。
 * 僚艇の HP と浅瀬の警告が重なった行が W 1280 で 16 px より縮まないように＝tests/i18n-hud）
 */
const STRIKE_RUN_RULE_EN = 'Turn at the drop';
/** 方角の短い字（空襲の接近の行。日本語の 8 方位ごと） */
const DIR_SHORT_EN: Readonly<Record<string, string>> = { 北: 'N', 北東: 'NE', 東: 'E', 南東: 'SE', 南: 'S', 南西: 'SW', 西: 'W', 北西: 'NW' };
/** 方角の短い字（日本語の 8 方位。知らない語は ''。v0.11.0 S4a で米PT・輸送隊・哨戒機の行にも使う） */
export const dirShortEn = (ja: string): string => DIR_SHORT_EN[ja] ?? '';
/** 8 方位の日本語の語（長い順＝「北東」を「北」より先に読む） */
const DIR_SHORT_KEYS: readonly string[] = Object.keys(DIR_SHORT_EN).sort((a, b) => b.length - a.length);
/** 日本語の方角の並び（「北と東」「北・東・北東」）に書いてある 8 方位を、書いてある順に短い字で（i18n/en/landing の PT の来る方角） */
export function dirsShortInOrderEn(ja: string): string[] {
  const found: string[] = [];
  for (let i = 0; i < ja.length; ) {
    const k = DIR_SHORT_KEYS.find((d) => ja.startsWith(d, i));
    if (k) {
      found.push(DIR_SHORT_EN[k]!);
      i += k.length;
    } else i++;
  }
  return found;
}
/** 旋回・爆撃進路・落下（plane は 0 始まり） */
export const strikeOrbitEn = (plane: number, left: number): string => `Circling · Plane ${plane + 1} next · ${count(left, 'bomb')} left`;
export const strikeRunEn = (plane: number): string => `Bomb run · Plane ${plane + 1} · ${STRIKE_RUN_RULE_EN}`;
export const strikeFallEn = (arc: boolean): string => (arc ? 'Bomb away! Turn the other way!' : 'Bomb away! Turn!');
export const STRIKE_ESCORT_FALL_EN = 'Bomb at the VIP boat! Turn, lead it clear';
export const strikeEscortRunEn = (plane: number): string => `Run on VIP boat · Plane ${plane + 1} · Turn at drop`;
/** 接近（fromJa は日本語の 8 方位＝短い字。昼の任務は隠れ場所へ） */
export const strikeInboundEn = (count: number, fromJa: string, meters: number, day: boolean): string =>
  day ? `Pursuit! ${count} planes from ${DIR_SHORT_EN[fromJa] ?? ''} ${m(meters)} · Get to a cave or cover` : `Air raid! ${count} planes from ${DIR_SHORT_EN[fromJa] ?? ''} ${m(meters)} · Go home`;
export const strikeRestEn = (s: number): string => `Planes leaving · Next raid in ${sec(s)} · Go home`;
export const strikeEscortTagEn = (hit: boolean, hp: number): string => (hit ? `${SEP}VIP boat hit! HP ${hp}` : `${SEP}VIP boat HP ${hp}`);
export const bargesToShoreEn = (n: number): string => `${SEP}Barges to shore ${n}`;
export const bargesLandedEn = (n: number): string => `${SEP}Barges landed ${n}`;

/** 左上の時計（20 px で 184 px の内＝15 字まで）: 夜明け前・夜明けの後、昼の任務（jp_03）の空襲の残り・空襲の後（m:ss の文は呼ぶ側から） */
export const dawnClockBeforeEn = (s: number): string => `Dawn in ${sec(s)}`;
export const dawnClockAfterEn = (s: number): string => `Dawn +${sec(s)}`;
export const raidClockLeftEn = (mss: string): string => `Raid ${mss} left`;
export const raidClockAfterEn = (mss: string): string => `Raid +${mss}`;

/** 夜明けの帯の見出し */
export const DAWN_BANNER_EN = { raid: 'Dawn — Air raid', plain: 'Dawn', escort: 'The VIP boat is a target too · It follows your turns', hideBarges: 'Barges hiding ashore · Return home' } as const;
/** 帯の空襲の行（名・機数・方角） */
export const dawnRaidSubEn = (nameJa: string, count: number, fromJa: string): string => `${planeNameEn(nameJa)} ×${count} from the ${dirEn(fromJa)}${SEP}${STRIKE_DODGE_RULE_EN}`;
/** 帯の「敵機は来ない」（label は日本語の空の文。home は「帰投せよ」まで） */
export const dawnNoPlanesEn = (labelJa: string, home: boolean): string => `${dawnLabelEn(labelJa)}${SEP}No enemy planes${home ? `${SEP}Return home` : ''}`;
/** 夜明けに退く敵（追うか帰投か） */
export const dawnRetireEn = (forceJa: string, dirJa: string, chase: boolean): string => `${forceEn(forceJa)} withdrawing ${dirEn(dirJa)}${SEP}${chase ? 'Chase or go home?' : 'Return home'}`;
/** 退いて狙う艦がいなくなった後の 3 行目 */
export const shipsGoneEn = (forceJa: string, dirJa: string): string => `${forceEn(forceJa)} withdrew ${dirEn(dirJa)}${SEP}No ships to target`;

/** 夜明けの空の文（missions_seed の dawn_air.label_ja の値ごと） */
const DAWN_LABEL_EN: Readonly<Record<string, string>> = {
  '昼の空は敵（日本の水上機）': 'Enemy skies by day (Japanese floatplanes)',
  '昼の空は味方（ヘンダーソン基地）': 'Friendly skies by day (Henderson Field)',
  '昼の空は争奪（日本機の昼の空襲）': 'Contested skies by day (Japanese day raids)',
  '昼の空は争奪（日本の水上機の空襲）': 'Contested skies by day (Japanese floatplane raids)',
  '昼の空は味方（護衛空母）': 'Friendly skies by day (escort carriers)',
  '昼の空は争奪（日本機の空襲）': 'Contested skies by day (Japanese air raids)',
  '昼の空は味方（連合軍）': 'Friendly skies by day (Allied air)',
  '昼の空は敵（ヘンダーソン基地）': 'Enemy skies by day (Henderson Field)',
  '昼の空は敵（米の飛行艇）': 'Enemy skies by day (US flying boats)',
  '昼の空は敵（第38任務部隊）': 'Enemy skies by day (Task Force 38)',
  '昼の空は敵（タクロバンのコルセア）': 'Enemy skies by day (Corsairs from Tacloban)',
  '昼の空はおおむね味方（ラバウルの零戦）': 'Mostly friendly skies by day (Zeros from Rabaul)',
  '昼の空は敵（米艦載機）': 'Enemy skies by day (US carrier aircraft)',
};
/** 夜明けに退く敵の呼び名（missions_seed の dawn_withdraw.force_ja の値ごと。文の頭） */
const FORCE_EN: Readonly<Record<string, string>> = {
  東京急行: 'The Tokyo Express',
  日本の艦隊: 'The Japanese fleet',
  日本の艦: 'The Japanese ships',
};
/** 夜明けの空襲の機の名（enemies.json の空襲の機の name_ja の値ごと。Briefing の ENEMIES_EN と同じ語） */
const PLANE_NAME_EN: Readonly<Record<string, string>> = {
  零式水上観測機: 'Observation floatplane',
  二式水上戦闘機: 'Floatplane fighter',
  '米艦載機（F6F 相当）': 'US carrier aircraft',
  '米陸上機（F4F／SBD 相当）': 'US land-based aircraft',
  '米飛行艇（PB2Y 相当）': 'US flying boat',
  '米陸上機（F4U 相当）': 'US land-based aircraft',
};
/** 表に無い値は日本語を出さずに一般の語（tests/i18n-hud が data の値を全部持つかを見る）。方角（dirEn）は bearingJa・retireDirJa の出す 8 方位だけ＝tests/i18n-hud が全部を確かめる */
export const dawnLabelEn = (ja: string): string => DAWN_LABEL_EN[ja] ?? 'Daylight';
export const forceEn = (ja: string): string => FORCE_EN[ja] ?? 'The enemy';
export const planeNameEn = (ja: string): string => PLANE_NAME_EN[ja] ?? 'Enemy aircraft';
/** tests だけが読む（表の鍵の一覧） */
export const HUD_EN_KEYS = { dawnLabels: Object.keys(DAWN_LABEL_EN), forces: Object.keys(FORCE_EN), planes: Object.keys(PLANE_NAME_EN) } as const;

// ---------- 艇の HP・乗員・燃料（ui/hp-bar・ui/fuel-gauge。18 px） ----------

export const hpEn = (hp: number): string => `HP ${hp}`;
/** 火災・機関損傷（0 なし・1 火災・2 機関・3 両方） */
export const HP_FLAGS_EN: readonly string[] = ['', 'Fire!', 'Engine hit', 'Fire! Engine hit'];
export const crewEn = (alive: number, total: number, lost: number): string => `Crew ${alive}/${total}${lost > 0 ? ` -${lost}` : ''}`;
export const fuelEn = (pct: number): string => `Fuel ${pct}%`;
/** 燃料の札（0 なし・1 帰投ぎりぎり・2 全速では届かない・3 燃料切れ。日本語の FLAG_LABEL と同じ並び） */
export const FUEL_FLAGS_EN: readonly string[] = ['', 'Fuel tight', 'Too far: slow down', 'Out of fuel'];

// ---------- 兵装の上の合図（ui/arms-lines の armsCueJa。22 px で幅 264 px の帯） ----------

export const CUE_EN = {
  noShip: 'No ship to target',
  floatplaneDown: 'Floatplane down!',
  patrolDown: 'Patrol plane down!',
  noTorpedoes: 'No torpedoes left',
  arc: 'Out of arc · turn',
  noTarget: 'No enemy in range',
  smoke: 'Smoke blocks view',
} as const;
export const cuePlaneDownEn = (left: number): string => `Plane down! ${left} left`;
export const cueReloadEn = (n: number): string => `Reloading · ${sec(n)}`;
/** 近すぎて船体の下を通過（ui/under-lines） */
export const UNDER_EN = 'Too close · Passed under the hull';

// ---------- 操作のボタン（systems/torpedo-button・spread-button・ui/weapon-panel・config/hud-layout-config・control-toggle-config・ui-config） ----------

export const torpedoLabelEn = (n: number): string => `Torpedo\n${n}`;
export const salvoEn = (n: number): string => `Salvo ${n}`;
/** 扇の広さ（狭・中・広） */
export const SPREAD_LABELS_EN = ['Tight', 'Mid', 'Wide'] as const;
export const spreadLabelEn = (word: string, deg: number): string => `${word} ${deg}°`;
/** 機銃（押し続け）と弾倉交換 */
export const GUN_BUTTON_EN = 'Gun\nHold';
export const gunReloadLabelEn = (n: number): string => `Reload\n${n}`;
/** 技能のボタン（煙幕・消火・見張り・識別・切替） */
export const SKILL_LABELS_EN = { smoke: 'Smoke', extinguish: 'Douse', lookout: 'Lookout', identify: 'ID', switch: 'Switch' } as const;
export const SMOKE_ACTIVE_EN = 'Smoke\nactive';
export const smokeCooldownEn = (n: number): string => `Smoke\n${n}`;
export const douseEn = (s1: string): string => `Douse\n${s1}s`;
export const identifyEn = (n: number): string => `ID\n${n}`;
/** 一時停止の丸（日本語は 2 行の「一時／停止」） */
export const PAUSE_BUTTON_EN = 'Pause';
/** 拡大・静音・倍速・全景の丸（16 px・直径 56 px の内＝5 字まで）と、追加パックが無い時の知らせ */
export const CONTROL_TOGGLE_LABELS_EN = {
  zoom: { off: 'Zoom', on: 'Zoom\n2×', long: 'Zoom\n3×' }, silent: { off: 'Quiet', on: 'Quiet' }, fast: { off: 'Fast', on: 'Fast\n2×', long: 'Fast\n3×' }, pano: { off: 'Map', on: 'Map' },
} as const;
export const CONTROL_LOCK_NOTE_EN = { pano: 'Map view comes with any add-on pack', fast: '3× speed comes with any add-on pack' } as const;

// ---------- 端の印と世界の札 ----------

export const MARKER_EN = { enemy: 'Enemy', home: 'Home', plane: 'Plane', barge: 'Barge', coast: 'Shore' } as const;
/** 名のある PT の隊の印（1 隻を指すので単数。Briefing の ptNameEn は複数形。enemies.json の id ごと＝us_07 の S ボート） */
const PT_MARKER_NAME_EN: Readonly<Record<string, string>> = { de_sboat_enemy: 'S-boat' };
export const ptMarkerNameEn = (enemyId: string): string => PT_MARKER_NAME_EN[enemyId] ?? 'PT';
/** 帰投の輪の札・暴風の帯の札 */
export const HOME_LABEL_EN = 'Home';
export const STORM_LABEL_EN = 'Storm';
/** 浅瀬の札（missions_seed の shallows[].label_ja の値と既定の「浅瀬」） */
const SHOAL_LABEL_EN: Readonly<Record<string, string>> = { 浅瀬: 'Shoal', サンゴ礁: 'Reef', 礁: 'Reef', '浅瀬（岸沿い）': 'Shoal (inshore)', '浅瀬（干潟）': 'Shoal (tidal flat)' };
export const shoalLabelEn = (ja: string): string => SHOAL_LABEL_EN[ja] ?? 'Shoal';
export const SHOAL_LABEL_KEYS: readonly string[] = Object.keys(SHOAL_LABEL_EN);
/** 岸の陸の名（missions_seed の v0_1_prototype.coast.label_ja の値。v0.11.0 S4a。表に無ければ一般の語） */
const COAST_LABEL_EN: Readonly<Record<string, string>> = {
  フォン半島: 'Huon Peninsula',
  'レイテ島（パロンポン）': 'Leyte (Palompon)',
  'コタンタン半島（サン＝マルクフ〜ユタ・ビーチ）': 'Cotentin (St-Marcouf to Utah Beach)',
  'ガダルカナル島（カミンボ）': 'Guadalcanal (Kamimbo)',
  ウェーク島: 'Wake Island',
  '本部半島（運天）': 'Motobu Peninsula (Unten)',
};
export const coastLabelEn = (ja: string): string => COAST_LABEL_EN[ja] ?? 'Coast';
export const COAST_LABEL_KEYS: readonly string[] = Object.keys(COAST_LABEL_EN);
/** 見越し点の秒 */
export const leadTimeEn = (s: number): string => sec(s);

// ---------- 左上の印と ?debug の行（scenes/hud-scene） ----------

export const HUD_BADGE_EN = { hist: '[Hist.]', custom: '[Custom]', histCustom: '[Hist. · Custom]' } as const;
export const debugSummaryEn = (version: string | number, timeScale: number, gal: number, dawnS: number, hitScale: number): string =>
  `data v${version}${SEP}x${timeScale}${SEP}${gal}${NBSP}gal${SEP}${sec(dawnS)}${Number.isFinite(hitScale) ? `${SEP}hitbox x${hitScale}` : ''}`;

// ---------- 輸送船を砲で沈める出来事（ui/gunfire-lines。重い組の砲＝us_02・us_06 の Elco 80 と us_01 のストアの砲） ----------

export const GUNFIRE_EN = { fire: 'Transport on fire! Keep firing', blast: 'Transport fuel exploded! Sunk', burnt: 'Transport engulfed in flames! Sunk' } as const;

// ---------- 史実モードの 2 行目（ui/barrage-lines・ui/torpedo-defense-lines。v0.11.0 S5） ----------

/** 煙の中へ乱射されている（BARRAGE_LINE_JA） */
export const BARRAGE_EN = 'Enemy firing blind into your smoke';
/** 魚雷が敵の銃撃で爆発（TORPEDO_DEFENSE_LINE_JA。Result の torpedoDefenseResultEn と同じ語） */
export const TORPEDO_DEFENSE_EN = 'Torpedo destroyed by enemy fire';

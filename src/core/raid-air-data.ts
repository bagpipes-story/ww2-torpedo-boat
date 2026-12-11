// 殴り込みモードの夜の水上機（v0.10.4 S2。ユーザーの決め U-A12: 空母と艦載機は出さず、艦隊の水上機が夜に照明弾と爆弾で隊を襲う）の data の形（V-G1 の続き）。
// data/raid.json の enemy.air（全部の面で同じ: 機の記録・照明弾で見つかる距離・隊の回避）と stages[].floatplanes（面ごと: 積む艦と発進の数・同時に飛ぶ数・発進の秒。無い面は null）。
// 読みの補助（鍵の表・数の範囲）は core/raid-data の物を受け取る（循環の import をしない）。ほかの記録との突き合わせ（V-G9）は config/raid-data。Phaser 非依存。
type Rec = Record<string, unknown>;

/** core/raid-data の読みの補助（block は鍵がちょうど表のとおり・source は design で始まる文） */
export interface RaidDataReader {
  block(parent: Rec, key: string, keys: readonly string[], path: string): Rec;
  num(r: Rec, k: string, path: string, min: number, max?: number, int?: boolean): number;
  pos(r: Rec, k: string, path: string): number;
  str(r: Rec, k: string, path: string): string;
  bad(msg: string): never;
}

/** 全部の面で同じ水上機の規則（機は enemies.json の plane_id・段階と時間は risk_events.json の event_id の params＝任務と同じ凍結の core/seaplane） */
export interface RaidAirRule {
  readonly planeId: string;
  readonly eventId: string;
  /** 照明弾の光の中の艇を艦が見つける距離 m（任務の記録の reveal_m 6,000 は海域のどこでも＝殴り込みでは奇襲の円より内に縮める） */
  readonly flareRevealM: number;
  /** AI の隊の回避: 爆撃進路に入られた隊が回避する確率・反応の秒・針路を振る度・振っている秒・その間の速さの下限（0〜1） */
  readonly dodgeChance: number;
  readonly dodgeReactS: number;
  readonly dodgeTurnDeg: number;
  readonly dodgeHoldS: number;
  readonly dodgeSpeed01: number;
  /** v0.10.4 IP4（ユーザーの決め U-A15「900mでお願いします」→ 同じ日に「やっぱり800mにしてください」）: 乗っている隊の機銃が水上機を先に撃つ距離 m（任務の対空 hit_rate_model.json の anti_aircraft.range_m の代わり＝殴り込みだけ） */
  readonly aaRangeM: number;
}

/** 水上機を積む艦（escort は 0＝旗艦・1〜＝護衛の番号）と、その艦の発進の数 */
export interface RaidFloatplaneSource {
  readonly escort: number;
  readonly sorties: number;
}

/** 面の水上機: 積む艦・同時に飛ぶ数の上限・最初の発進の実秒・発進の間の実秒 */
export interface RaidFloatplaneRule {
  readonly sources: readonly RaidFloatplaneSource[];
  readonly airborneMax: number;
  readonly firstLaunchS: number;
  readonly launchGapS: number;
}

export const RAID_AIR_KEYS = ['plane_id', 'event_id', 'flare_reveal_m', 'dodge_chance', 'dodge_react_s', 'dodge_turn_deg', 'dodge_hold_s', 'dodge_speed01', 'aa_range_m', 'source'] as const;
const FLOATPLANE_KEYS = ['sources', 'airborne_max', 'first_launch_s', 'launch_gap_s'] as const;
/** 1 夜の発進の上限（V-G1。プールの長さ。v0.10.4 S2b で 8 → 16＝11 面からの伸び） */
export const RAID_AIR_SORTIES_MAX = 16;

/**
 * v0.10.4 S2b（ユーザーの答え 2026-12-10「とりあえず機は10面はそのままで面が進むにつれて機が増えていけばいいんじゃないかな」）: 11 面からの水上機の伸び（data の endless）。
 * 発進は面ごとに sortiesAdd（積む艦へ 1 機ずつ順に）で sortiesMax まで・同時に飛ぶ数は airborneEvery 面ごとに 1 機ずつ airborneMax まで（発進の数を超えない）
 */
export interface RaidFloatplaneGrowth {
  readonly sortiesAdd: number;
  readonly sortiesMax: number;
  readonly airborneEvery: number;
  readonly airborneMax: number;
}

/** enemy.air（V-G1） */
export function raidAirRuleFromData(rd: RaidDataReader, en: Rec): RaidAirRule {
  const a = rd.block(en, 'air', RAID_AIR_KEYS, 'enemy.air');
  const p = 'enemy.air';
  return {
    planeId: rd.str(a, 'plane_id', p), eventId: rd.str(a, 'event_id', p), flareRevealM: rd.pos(a, 'flare_reveal_m', p),
    dodgeChance: rd.num(a, 'dodge_chance', p, 0, 1), dodgeReactS: rd.num(a, 'dodge_react_s', p, 0, 10), dodgeTurnDeg: rd.num(a, 'dodge_turn_deg', p, 1, 90), dodgeHoldS: rd.pos(a, 'dodge_hold_s', p), dodgeSpeed01: rd.num(a, 'dodge_speed01', p, 0, 1),
    aaRangeM: rd.pos(a, 'aa_range_m', p),
  };
}

/** stages[i].floatplanes（V-G1: null か、積む艦の番号は面の艦の内で重ならない・発進は 1〜8・同時に飛ぶ数は 1〜発進の数） */
export function raidFloatplanesFromData(rd: RaidDataReader, st: Rec, path: string, escorts: number): RaidFloatplaneRule | null {
  if (st['floatplanes'] === null) return null;
  const f = rd.block(st, 'floatplanes', FLOATPLANE_KEYS, `${path}.floatplanes`);
  const fp = `${path}.floatplanes`;
  const raw = f['sources'];
  if (!(Array.isArray(raw) && raw.length > 0)) return rd.bad(`${fp}.sources は 1 つ以上`);
  const seen = new Set<number>();
  let total = 0;
  const sources = raw.map((s, k): RaidFloatplaneSource => {
    const r = rd.block({ s }, 's', ['escort', 'sorties'], `${fp}.sources[${k}]`);
    const escort = rd.num(r, 'escort', `${fp}.sources[${k}]`, 0, escorts, true);
    if (seen.has(escort)) rd.bad(`${fp}.sources の escort ${escort} が重なる`);
    seen.add(escort);
    const sorties = rd.num(r, 'sorties', `${fp}.sources[${k}]`, 1, RAID_AIR_SORTIES_MAX, true);
    total += sorties;
    return { escort, sorties };
  });
  if (total > RAID_AIR_SORTIES_MAX) rd.bad(`${fp} の発進の数の和（${total}）は ${RAID_AIR_SORTIES_MAX} 以下`);
  return { sources, airborneMax: rd.num(f, 'airborne_max', fp, 1, total, true), firstLaunchS: rd.num(f, 'first_launch_s', fp, 0), launchGapS: rd.num(f, 'launch_gap_s', fp, 0) };
}

/** v0.10.4 S2b: 最後の手作りの面から k 面先の水上機（無い面は null のまま・k ≤ 0 はそのまま） */
export function raidFloatplanesGrow(base: RaidFloatplaneRule | null, k: number, g: RaidFloatplaneGrowth): RaidFloatplaneRule | null {
  if (base === null || k <= 0) return base;
  const sorties = base.sources.map((s) => s.sorties);
  let total = 0;
  for (const n of sorties) total += n;
  const extra = Math.max(0, Math.min(g.sortiesAdd * k, g.sortiesMax - total));
  for (let i = 0; i < extra; i++) sorties[i % sorties.length]!++;
  total += extra;
  const airborne = Math.min(total, Math.max(base.airborneMax, Math.min(g.airborneMax, base.airborneMax + Math.floor(k / g.airborneEvery))));
  return { ...base, sources: base.sources.map((s, i) => ({ escort: s.escort, sorties: sorties[i]! })), airborneMax: airborne };
}

/** 発進の順（積む艦の番号を 1 機ずつ交互に: 大和 2・金剛 1・妙高 1 なら 大和 → 金剛 → 妙高 → 大和） */
export function raidSortieShips(rule: RaidFloatplaneRule): number[] {
  const out: number[] = [];
  let most = 0;
  for (const s of rule.sources) most = Math.max(most, s.sorties);
  for (let k = 0; k < most; k++) for (const s of rule.sources) if (s.sorties > k) out.push(s.escort);
  return out;
}

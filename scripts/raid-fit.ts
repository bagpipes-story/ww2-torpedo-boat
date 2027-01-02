// 殴り込みの友軍艦の追加装備（v0.13.9。ユーザーの要望 2026-12-24「…追加装備を各３つ足してそれぞれ５つの追加装備があるようにしてください」）の較正の表。本当の出撃の道（config/raid-loadout の raidSortieData＝
// 魚雷艇の補強 → 友軍艦の補強）で data を組み、同じ seed の夜を組み合わせごとに回して、1 つ目の組み合わせとの差（夜ごとに引いた差の平均 ± 標準誤差）を出す。
// 帯と 11 面からの曲線（追加装備を持たない戦力）は scripts/raid-sim.ts のまま＝分けたのは 300 行を超えるため。
// 環境変数:
//   FLEET（味方の艦。dd4・cl4・ca4・bb4・av4・mix1＝駆軽重戦・mix2＝軽重戦母・bb3av・bb2clav、または段の番号の並び 0〜4 例 3334。, 区切りで続けて。既定 dd4）
//   STAGES（面の , 区切り。既定 14,18）・SQUADS（隊の数。既定 8）・N（夜。既定 400）・SEED（最初の seed。既定 1）・DOC（全体方針。既定 auto）・GEAR=none（魚雷艇の補強なし。既定は raid.json の sim.gear）
//   UPS（組み合わせの並び ; 区切り。1 つ目が比べの元）: 語は , 区切りで none・old（友軍艦の前からの 40 品）・new（追加装備 44 品）・all（友軍艦のみな）・pt.2（魚雷艇の 5 本を 2 段目まで。v0.14.0）・
//     鎖と段 raid_dd_sonar.2（1〜2 段目を持つ）・艦級の 3 本 dd.3（その艦級の追加装備を 3 段目まで。戦艦の水中防御は 2 段目まで）・補強の id そのまま。例 UPS="old;old,dd.1;old,dd.3"
//     1 本ずつの表は UPS=chains:dd（old と、その艦級の追加装備の鎖ごと・段ごと）・艦級の組は UPS=sets:dd（old と 3 本の 1〜3 段目）。既定 old;all
//   SET（v0.14.0: raid.json の数の上書き。点で区切った鍵=値 を , 区切り。例 SET=player.rockets.range_m=2000,player.rockets.damage=10。買った段の値〔salvos など〕はその後に当たる）
//   STEP（1 ステップの秒の倍。既定 1＝本当の刻み。探りは 2 で約 2 倍速い）・OUT（夜ごとの数を JSON に書く）・IN（OUT の , 区切り。同じ行の夜をつなげて表を出す＝seed を分けて並べて回す時）
// 列: 勝ち %・旗艦が受けた命中（沈む本数まで）・沈んだ友軍艦（うち九三式）・沈めた護衛・沈んだ艇・点（倍率の前。ユーザーの決め U-A7・U-A24）と、装備の数え（転舵・弾頭で余計に数えた本数・星弾・重巡が落とした機・隊の上の照明弾・
//   ポンプで戻った船体 %・両用砲の別の組の発・旗艦を照らした回数・爆弾の命中・ロケット弾の斉射と命中と、灯と砲を止めた回数）。0 の数えは出さない。差は 2 標準誤差を超えたら *
// 実行: npx esbuild scripts/raid-fit.ts --bundle --platform=node --format=esm --outfile=<scratch>/raid-fit.mjs && FLEET=dd4 UPS=chains:dd N=400 node <scratch>/raid-fit.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { gameData as data0, type GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { raidSimGear, raidSortieData } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { RAID_TIER_UPGRADE_KINDS, raidNightCountsOf, raidNightScore, raidUpgradeChains, type RaidAlly } from '../src/core/raid-allies';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { RAID_END_NONE, RAID_END_WIN, RAID_FLAGSHIP, type RaidFx, type RaidSetup } from '../src/core/raid-types';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const env = (k: string): string | undefined => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
/** SET を当てた data（base は書き換えない） */
function withSets(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const raid = JSON.parse(JSON.stringify(d.raid)) as Record<string, unknown>;
  for (const kv of sets.split(',')) {
    const [path = '', v = ''] = kv.split('=');
    const ks = path.split('.');
    let o = raid;
    for (const k of ks.slice(0, -1)) o = (o[k] ?? {}) as Record<string, unknown>;
    if (typeof o[ks[ks.length - 1]!] !== 'number' || !Number.isFinite(Number(v || NaN))) throw new Error(`SET の ${kv} は raid.json の数の 鍵=値`);
    o[ks[ks.length - 1]!] = Number(v);
  }
  return { ...d, raid } as unknown as GameData;
}
const gameData = withSets(data0, env('SET'));
const n = Number(env('N') ?? 400);
const seed0 = Number(env('SEED') ?? 1);
const squads = Number(env('SQUADS') ?? 8);
const step = Number(env('STEP') ?? 1);
const doctrine = env('DOC') ?? 'auto';
const catalogue = getRaidAllyCatalogue(gameData);
const gear = env('GEAR') === 'none' ? [] : raidSimGear(gameData);
const upgrades = catalogue.allies.filter((a) => a.kind === 'upgrade');
const ships = upgrades.filter((a) => a.cls !== 'pt');
const chains = raidUpgradeChains(catalogue.allies);
const fitChains = (t: RaidTierId): (readonly RaidAlly[])[] => chains.filter((c) => c[0]!.tier === t && RAID_TIER_UPGRADE_KINDS[t].indexOf(c[0]!.effect!.kind) >= 2);
const isNew = (a: RaidAlly): boolean => a.tier !== null && RAID_TIER_UPGRADE_KINDS[a.tier].indexOf(a.effect!.kind) >= 2;
const FLEETS: Readonly<Record<string, readonly number[]>> = {
  none: [], dd4: [0, 0, 0, 0], cl4: [1, 1, 1, 1], ca4: [2, 2, 2, 2], bb4: [3, 3, 3, 3], av4: [4, 4, 4, 4], mix1: [0, 1, 2, 3], mix2: [1, 2, 3, 4], bb3av: [3, 3, 3, 4], bb2clav: [3, 3, 1, 4],
};

function fleetOf(name: string): readonly number[] {
  const f = FLEETS[name] ?? (/^[0-4]{1,4}$/.test(name) ? [...name].map(Number) : undefined);
  if (!f) throw new Error(`FLEET の ${name} は無い（${Object.keys(FLEETS).join('・')} か段の番号 0〜4 の並び）`);
  return f;
}
const upTo = (c: readonly RaidAlly[], level: number): string[] => c.slice(0, level).map((a) => a.id);
/** UPS の 1 つの組み合わせ → 持っている補強の id（表に無い語は止まる） */
function idsOf(spec: string): string[] {
  const out = new Set<string>();
  for (const w of spec.split(',')) {
    const [head, lv] = w.split('.') as [string, string | undefined];
    const level = lv === undefined ? Infinity : Number(lv);
    let ids: string[];
    if (w === 'none') ids = [];
    else if (w === 'all') ids = ships.map((a) => a.id);
    else if (w === 'old') ids = ships.filter((a) => !isNew(a)).map((a) => a.id);
    else if (head === 'new') ids = RAID_TIER_IDS.flatMap((t) => fitChains(t).flatMap((c) => upTo(c, level)));
    else if (head === 'pt') ids = chains.filter((c) => c[0]!.cls === 'pt').flatMap((c) => upTo(c, level));
    else if ((RAID_TIER_IDS as readonly string[]).includes(head)) ids = fitChains(head as RaidTierId).flatMap((c) => upTo(c, level));
    else if (lv !== undefined) ids = upTo(chains.find((c) => c[0]!.id === head) ?? [], level);
    else ids = upgrades.some((a) => a.id === w) ? [w] : [];
    if (ids.length === 0 && w !== 'none') throw new Error(`UPS の ${w} は無い（none・old・new・all・艦級.段・鎖.段・補強の id）`);
    for (const id of ids) out.add(id);
  }
  return [...out];
}
/** UPS 全体 → 組み合わせの並び（chains:艦級・sets:艦級 は old からの表） */
function specsOf(ups: string): string[] {
  const m = /^(chains|sets):([a-z]{2})$/.exec(ups);
  if (!m) return ups.split(';');
  const t = m[2] as RaidTierId;
  if (!(RAID_TIER_IDS as readonly string[]).includes(t)) throw new Error(`UPS の艦級 ${t} は ${RAID_TIER_IDS.join('・')}`);
  if (m[1] === 'sets') return ['old', `old,${t}.1`, `old,${t}.2`, `old,${t}.3`];
  return ['old', ...fitChains(t).flatMap((c) => c.map((_, k) => `old,${c[0]!.id}.${k + 1}`))];
}

/** 1 夜の数（この並びで持つ） */
const COLS = ['win', 'flag', 'lost', 't93', 'esc', 'boats', 'pts', 'turns', 'whx', 'stars', 'aa', 'flares', 'heal', 'bat', 'calls', 'bombs', 'rkt', 'rkh', 'hush'] as const;
const LABEL: Readonly<Record<(typeof COLS)[number], string>> = {
  win: '勝ち', flag: '旗艦命中', lost: '友軍艦沈', t93: '九三式', esc: '護沈', boats: '艇沈', pts: '点', turns: '転舵', whx: '弾頭+', stars: '星弾', aa: 'VT撃墜', flares: '照明弾', heal: 'ポンプ%', bat: '別の組 発', calls: '旗艦照明', bombs: '爆弾命中', rkt: 'ロケット斉射', rkh: '同 命中', hush: '止めた艦',
};
interface Row {
  readonly key: string;
  readonly nights: number[][];
}
const MUTE: RaidFx = {
  onShellFire: () => undefined, onShellImpact: () => undefined, onTorpedoHit: () => undefined, onShipSinking: () => undefined, onUnitSunk: () => undefined, onTorpedoLaunch: () => undefined, onTorpedoShotDown: () => undefined,
  onGroupFire: () => undefined, onGroupImpact: () => undefined, onEnemyTorpedoLaunch: () => undefined, onAllyTorpedoed: () => undefined,
};

function night(setup: RaidSetup, tiers: readonly number[], seed: number): number[] {
  let bat = 0;
  const w = createRaidWorld(setup, raidForceOf(squads, tiers.length, doctrine, tiers.map((_, i) => i + 1), tiers), seed, { ...MUTE, onAllyBatteryFire: () => void bat++ });
  const pumps = w.allies.filter((a) => setup.allyTiers[a.tier]!.fit.pumpHullPerS > 0);
  const hp = pumps.map((a) => a.hp);
  let heal = 0;
  const max = Math.ceil((setup.stage.durationS / setup.stepS) * 2);
  for (let i = 0; i < max && stepRaidWorld(w) === RAID_END_NONE; i++) {
    pumps.forEach((a, k) => {
      if (a.hp > hp[k]!) heal += (100 * (a.hp - hp[k]!)) / a.maxHp; // 同じステップの被弾と打ち消した分は数えない（小さい）
      hp[k] = a.hp;
    });
  }
  let lost = 0;
  let t93 = 0;
  for (const a of w.allies) {
    if (a.afloat) continue;
    lost++;
    if (a.torpedoHitsTaken >= setup.allyTiers[a.tier]!.torpedoHitsToSink) t93++;
  }
  const boats = w.boats.filter((b) => !b.afloat).length;
  return [
    w.end === RAID_END_WIN ? 1 : 0, w.ships[RAID_FLAGSHIP]!.hitsTaken, lost, t93, w.escortsSunk, boats, raidNightScore(catalogue.points, raidNightCountsOf(w)), w.sonarTurns, w.flagWarheadExtra, w.starShells, w.shipAaDowned, w.air?.flares ?? 0,
    Math.round(heal * 10) / 10, bat, w.cats?.flagCalls ?? 0, w.cats?.bombHits ?? 0, w.rockets?.salvosFired ?? 0, w.rockets?.hits ?? 0, w.rockets?.suppressions ?? 0,
  ];
}

const mean = (xs: readonly number[]): number => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
/** 平均の標準誤差（夜が 1 つなら NaN） */
const se = (xs: readonly number[]): number => {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) * (b - m), 0) / (xs.length - 1) / xs.length);
};
const fx = (x: number, d: number): string => (Number.isFinite(x) ? x.toFixed(d) : '—');
const DEC: Readonly<Partial<Record<(typeof COLS)[number], number>>> = { win: 1, pts: 0, bat: 0, heal: 0 };

/** 行の並び（面 × 艦隊ごとの組。組の 1 行目が比べの元）を表に。差は同じ番目の夜どうし */
function print(rows: readonly Row[]): void {
  let group = '';
  let base: Row | null = null;
  for (const r of rows) {
    const [stage, fleet, spec] = r.key.split('|') as [string, string, string];
    if (`${stage}|${fleet}` !== group) {
      group = `${stage}|${fleet}`;
      base = r;
      console.log(`-- ${stage} 面・${fleet}（${fleetOf(fleet).map((t) => RAID_TIER_IDS[t]).join('+') || '友軍艦なし'}）・${squads} 隊・${doctrine}・N ${r.nights.length}・刻み ×${step}`);
    }
    const cells = COLS.map((c, i) => {
      const k = c === 'win' ? 100 : 1;
      const xs = r.nights.map((v) => v[i]! * k);
      const d = DEC[c] ?? 2;
      const m = mean(xs);
      if (i >= 7 && m === 0) return '';
      let out = `${LABEL[c]} ${fx(m, d)}${c === 'win' ? `±${fx(se(xs), 1)}` : ''}`;
      if (base !== null && base !== r && base.nights.length === r.nights.length && i < 7) {
        const ds = xs.map((x, q) => x - base!.nights[q]![i]! * k);
        const [dm, de] = [mean(ds), se(ds)];
        out += ` (${dm >= 0 ? '+' : ''}${fx(dm, d)}±${fx(de, d)}${Math.abs(dm) > 2 * de ? '*' : ''})`;
      }
      return out;
    });
    console.log(`${spec.padEnd(24)} ${cells.filter((x) => x !== '').join(' ・ ')}`);
  }
}

const merged = env('IN')?.split(',');
const rows: Row[] = [];
if (merged) {
  for (const file of merged) for (const r of JSON.parse(readFileSync(file, 'utf8')) as Row[]) {
    const have = rows.find((x) => x.key === r.key);
    if (have) have.nights.push(...r.nights);
    else rows.push({ key: r.key, nights: [...r.nights] });
  }
} else {
  const specs = specsOf(env('UPS') ?? 'old;all');
  for (const stage of (env('STAGES') ?? '14,18').split(',').map(Number)) {
    for (const fleet of (env('FLEET') ?? 'dd4').split(',')) {
      const tiers = fleetOf(fleet);
      const part: Row[] = specs.map((spec) => {
        const data = raidSortieData(gameData, [...gear, ...idsOf(spec)]);
        const s0 = buildRaidSetup(data, stage, validateRaid(data));
        const setup: RaidSetup = step === 1 ? s0 : { ...s0, stepS: s0.stepS * step };
        return { key: `${stage}|${fleet}|${spec}`, nights: Array.from({ length: n }, (_, i) => night(setup, tiers, seed0 + i)) };
      });
      print(part);
      rows.push(...part);
    }
  }
}
if (merged) print(rows);
const out = env('OUT');
if (out) writeFileSync(out, JSON.stringify(rows));

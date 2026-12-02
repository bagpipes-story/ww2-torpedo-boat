// 37mm・40mm で輸送船を沈める（v0.9.1 IP1。core/transport-gunfire）の強さを測るオフライン模擬（Phaser 非依存。src/core と data だけ）: 艇は止まって（または輸送船と並んで同じ速さで）
// 輸送船の舷側を向け、距離 d m から機銃を押し続ける。砲は凍結の core/gun-battery の stepGunBatteryOf（systems/ship-gun と同じ: 標的は輸送船 1 隻・船体の半分は実寸 × ship_hit_scale）と
// core/magazine（交換中は押していない扱い）。重い組（ship_effective）の命中だけ core/transport-gunfire へ（seed+50）。輸送船は撃ち返さない・護衛はいない（閃光で見つかるのは今どおり＝ここでは数えない）。
// 出すのは距離ごとの沈むまでの体感秒（平均・中央値・10〜90%）・燃料の誘爆で沈んだ割合・炎上までの秒・重い組の命中率。SEEDS（既定 400）回。時計は体感秒（feelDt。time_scale 倍が世界の秒）。
// 装備: E80（Elco 80 の既定＝us_02・us_06）・E80+40（ストアの 40mm）・E77+37（us_01 にストアの 37mm）・E77+both（37mm と 40mm）。
// 実行: npx esbuild scripts/transport-gunfire-sim.ts --bundle --platform=node --format=esm --outfile=/tmp/tg-sim.mjs && node /tmp/tg-sim.mjs
import boats from '../data/boats.json';
import enemies from '../data/enemies.json';
import hitRateModel from '../data/hit_rate_model.json';
import store from '../data/store.json';
import type { BoatState } from '../src/core/boat-motion';
import { createGunBattery, gunBatteryParamsFromData, isGunBatteryDataRecord, stepGunBatteryOf, type GunBatteryDataRecord, type GunBatteryParams, type GunEvents } from '../src/core/gun-battery';
import { createMagazine, magazineSpend, magazineTick } from '../src/core/magazine';
import { SeededRng } from '../src/core/rng';
import { TG_BLAST, TG_FIRE, TG_NONE, TRANSPORT_GUNFIRE_SEED_OFFSET, createTransportGunfire, hitTransportWithGun, transportGunfireParamsFromData } from '../src/core/transport-gunfire';

const SEEDS = Number(process.env['SEEDS'] ?? 400);
const MAX_S = Number(process.env['MAX_S'] ?? 400);
const TS = hitRateModel.world.time_scale;
const REAL = 1 / 60;
const tr = enemies.enemies.find((e) => e.id === 'ijn_transport') as unknown as Record<string, unknown> & { length_m: number; beam_m: number; speed_typical_kt: number };
const TP = transportGunfireParamsFromData(process.env['TG'] ? { ...(tr['gun_sinking'] as object), ...JSON.parse(process.env['TG']) } : tr['gun_sinking'], 'ijn_transport'); // TG='{"fire_damage":…}' で掃く
if (!TP) throw new Error('ijn_transport に gun_sinking が無い');
const HS = hitRateModel.world.ship_hit_scale;
const HALF_L = (tr.length_m * HS) / 2;
const HALF_B = (tr.beam_m * HS) / 2;

type Rec = Record<string, unknown>;
const items = (store as unknown as { items: Array<{ id: string; effect: Rec }> }).items;
/** custom-loadout の withHeavyGun の写し（重い砲の品を艇の砲の記録に足す） */
function withItem(gun: Rec, id: string): Rec {
  const e = items.find((x) => x.id === id)!.effect;
  const g = e['group'] as Rec;
  const groups = gun['groups'] as Rec[];
  const merge = e['merge_into'] === null ? -1 : groups.findIndex((x) => x['id'] === e['merge_into']);
  const next = merge >= 0 ? groups.map((x, i) => (i === merge ? { ...x, rounds_per_min: (x['rounds_per_min'] as number) + (g['rounds_per_min'] as number) } : x)) : [{ ...g }, ...groups];
  const mag = gun['magazine'] as Rec;
  return { ...gun, groups: next, magazine: { ...mag, rounds: (mag['rounds'] as number) + (e['magazine_add'] as number) } };
}
/** 砲の params と組ごとの重い組の印（config/loadout-data の getBoatShipEffective と同じ読み方） */
function gunOf(boat: string, add: readonly string[]): [GunBatteryParams, boolean[]] {
  let g = (boats.boats.find((b) => b.id === boat) as unknown as Rec)['gun_battery'] as Rec;
  for (const id of add) g = withItem(g, id);
  if (!isGunBatteryDataRecord(g)) throw new Error(boat);
  return [gunBatteryParamsFromData(g as GunBatteryDataRecord), (g['groups'] as Rec[]).map((x) => x['ship_effective'] === true)];
}
const KITS: Array<[string, [GunBatteryParams, boolean[]]]> = [
  ['E80', gunOf('us_elco80', [])],
  ['E80+40', gunOf('us_elco80', ['gun_40mm'])],
  ['E77+37', gunOf('us_elco77', ['gun_37mm'])],
  ['E77+both', gunOf('us_elco77', ['gun_37mm', 'gun_40mm'])],
  ['E77', gunOf('us_elco77', [])],
];

const live = (): boolean => true;
const notBlocked = (): boolean => false;

interface Night { sunkS: number; blast: boolean; fireS: number; heavyShots: number; heavyHits: number }
function night([gun, eff]: [GunBatteryParams, boolean[]], rangeM: number, moving: boolean, seed: number): Night {
  const g = createGunBattery(gun, 64);
  const mag = createMagazine(gun.magazine!);
  const rng = new SeededRng((seed + 25) >>> 0);
  const trng = new SeededRng((seed + TRANSPORT_GUNFIRE_SEED_OFFSET) >>> 0);
  const st = createTransportGunfire();
  const v = moving ? tr.speed_typical_kt * 0.514444 * TS : 0;
  const boat: BoatState = { x: 0, y: 0, headingDeg: 90, speedMps: v };
  const ship: BoatState = { x: 0, y: -rangeM, headingDeg: 90, speedMps: v };
  const ships = [ship];
  const r = { sunkS: NaN, blast: false, fireS: NaN, heavyShots: 0, heavyHits: 0 };
  let t = 0;
  let shotsBefore = 0;
  const ev: GunEvents = {
    onFire: () => {},
    onMiss: () => {},
    onHit: (_i, gi) => {
      if (!eff[gi] || !Number.isNaN(r.sunkS)) return;
      r.heavyHits++;
      const d = Math.hypot(ship.x - boat.x, ship.y - boat.y);
      const k = hitTransportWithGun(st, TP!, gun.groups[gi]!.damage, d, trng);
      if (k === TG_FIRE) r.fireS = t;
      else if (k !== TG_NONE) {
        r.sunkS = t;
        r.blast = k === TG_BLAST;
      }
    },
  };
  const cd0 = new Float64Array(gun.groups.length);
  while (t < MAX_S && Number.isNaN(r.sunkS)) {
    t += REAL;
    const dt = REAL * TS;
    boat.x += v * dt;
    ship.x += v * dt;
    magazineTick(mag, gun.magazine!, REAL);
    const reloading = mag.reloadLeftS > 0;
    for (let i = 0; i < cd0.length; i++) cd0[i] = g.cooldownS[i]!;
    shotsBefore = g.shots;
    stepGunBatteryOf(g, gun, boat, moving ? 'silent' : 'stop', !reloading, true, ships, live, notBlocked, HALF_L, HALF_B, Infinity, rng, REAL, dt, ev);
    for (let i = 0; i < cd0.length; i++) if (eff[i] && g.cooldownS[i]! > cd0[i]!) r.heavyShots++; // 重い組の発（発射で冷却が 60 / 発/分 増える）
    magazineSpend(mag, gun.magazine!, g.shots - shotsBefore);
  }
  return r;
}

const pct = (a: number[], q: number): number => a[Math.min(a.length - 1, Math.floor(q * a.length))]!;
const RANGES = (process.env['RANGES'] ?? '300,400,500,600').split(',').map(Number);
const ONLY = process.env['KITS'] ? process.env['KITS'].split(',') : null;
console.log(`gun_sinking ${JSON.stringify(TP)} ・ 船体の半分 ${HALF_L} × ${HALF_B} m ・ SEEDS ${SEEDS} ・ 体感秒（世界の秒は ×${TS}）`);
console.log('装備       距離   平均  中央  10%   90%   誘爆%  炎上秒  炎上→沈む: 平均  ≤2秒%  ≤5秒%  重い命中率  沈まず');
for (const [name, gun] of KITS) {
  if (ONLY && !ONLY.includes(name)) continue;
  for (const d of RANGES) {
    const times: number[] = [];
    const gaps: number[] = [];
    let blast = 0;
    let fire = 0;
    let fireN = 0;
    let hs = 0;
    let hh = 0;
    let never = 0;
    for (let s = 1; s <= SEEDS; s++) {
      const n = night(gun, d, false, s);
      hs += n.heavyShots;
      hh += n.heavyHits;
      if (!Number.isNaN(n.fireS)) {
        fire += n.fireS;
        fireN++;
      }
      if (Number.isNaN(n.sunkS)) {
        never++;
        continue;
      }
      times.push(n.sunkS);
      gaps.push(Number.isNaN(n.fireS) ? 0 : n.sunkS - n.fireS); // 炎上の前に沈んだ（天井と炎上が同じ命中）なら 0
      if (n.blast) blast++;
    }
    times.sort((a, b) => a - b);
    const mean = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length);
    const gm = gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length);
    const le = (x: number): string => ((100 * gaps.filter((g) => g <= x).length) / Math.max(1, gaps.length)).toFixed(1).padStart(5);
    const f = (x: number): string => (Number.isFinite(x) ? x.toFixed(1).padStart(5) : '    -');
    console.log(`${name.padEnd(9)} ${String(d).padStart(5)}  ${f(mean)} ${f(pct(times, 0.5))} ${f(pct(times, 0.1))} ${f(pct(times, 0.9))}  ${((100 * blast) / Math.max(1, times.length)).toFixed(0).padStart(4)}  ${f(fire / Math.max(1, fireN))}          ${f(gm)}  ${le(2)}  ${le(5)}     ${(hs ? (100 * hh) / hs : 0).toFixed(0).padStart(5)}%     ${never}`);
  }
}

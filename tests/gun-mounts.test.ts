// v0.10.1 IP1（ユーザーの実機の感想 2026-12-04「各艦艇機銃や砲撃の射出元が艦の中心から全部出ているため不自然です。」）: 砲座の表（config/gun-mount-art-config）・砲座の選び方と砲口の点
// （core/gun-mounts）・弾の絵の砲口からのずれ（core/shell-muzzles）。
// - 表の砲座は絵の部品の上（駆逐艦・駆潜艇は destroyerPlan の砲と機銃の台、戦艦・重巡は capitalPlan の砲郭・高角砲・25 mm、艇は BOAT_ART_LAYOUTS の銃座）。絵に砲の無い物は船体の内。
// - data の砲の id（敵の記録の guns・close_guns、艇の gun_battery の組、ストアの砲の組）は形の表の組に載っている（表に無い id の行き先の規則に頼らない）。
// - 選び方: 射界に入る砲座を順に回す（前の的は前の砲塔・後ろの的は後ろの 2 基を交互・正横は 3 基を順に）、両舷の機銃は的の側、入る物が無ければ的の側へ一番出ている砲座。砲口は砲座から的の方へ砲口までの長さ。
// - 弾の絵: 撃った時に砲口へのずれを付け、残りの飛ぶ秒に比例して 0 へ（砲口から着弾の点へ真っ直ぐ・同じ秒で着く）。撃ち直しの枠は付け直す。世界の弾には書かない。
// - 作法: 毎フレーム・毎ステップの本体に確保なし（作る関数を除く）。config は何も import しない。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capitalPlan, isCapitalKind } from '../src/assets/capital-plan';
import { hullHalfWidthAt } from '../src/assets/boat-shape';
import { destroyerPlan, type DestroyerPart } from '../src/assets/destroyer-plan';
import { BOAT_ART_LAYOUTS, type BoatArtKind } from '../src/config/boat-art-config';
import { BOAT_PAINT_DETAILS } from '../src/config/boat-paint-config';
import { gameData } from '../src/config/game-data';
import { GUN_MOUNT_GROUPS, MOUNT_ARCS, type GunMountKind } from '../src/config/gun-mount-art-config';
import { SHIP_ART_LAYOUTS } from '../src/config/ship-art-config';
import { GunMounts, buildGunMountTable, mountGroupOf, type MountPoint } from '../src/core/gun-mounts';
import { ShellMuzzles } from '../src/core/shell-muzzles';
import { advanceShell, createShells, launchShell } from '../src/core/shells';
import { SeededRng } from '../src/core/rng';
import { code } from './core-rules-kit';

const SS = gameData.hitRateModel.world.sprite_scale;
type Rec = Record<string, unknown>;
const boatRec = (id: string): Rec => (gameData.boats.boats as readonly Rec[]).find((b) => b['id'] === id)!;
/** 形 → 絵の大きさ（記録 × sprite_scale）の元の記録 */
const SHIP_REC: Readonly<Record<'kagero' | 'fletcher' | 'mutsuki' | 'subchaser' | 'transport' | 'fuso' | 'mogami' | 'kongo' | 'yamato' | 'myoko' | 'nagara' | 'nisshin' | 'cleveland' | 'neworleans' | 'northcarolina' | 'curtiss', string>> = {
  kagero: 'ijn_destroyer', fletcher: 'us_destroyer', mutsuki: 'ijn_destroyer_mutsuki', subchaser: 'ijn_subchaser', transport: 'ijn_transport', fuso: 'ijn_battleship_fuso', mogami: 'ijn_cruiser_mogami',
  kongo: 'ijn_battleship_kongo', yamato: 'ijn_battleship_yamato', myoko: 'ijn_cruiser_myoko', nagara: 'ijn_cruiser_nagara', // v0.10.4 S1（殴り込み）
  nisshin: 'ijn_seaplane_tender_nisshin', // v0.10.4 S2c（殴り込みの水上機母艦）
  cleveland: 'us_cruiser_cleveland', neworleans: 'us_cruiser_new_orleans', northcarolina: 'us_battleship_north_carolina', curtiss: 'us_seaplane_tender_curtiss', // v0.13.1 S2（殴り込みの友軍艦）
};
const BOAT_REC: Readonly<Record<Exclude<BoatArtKind, 'sboat'>, string>> = { elco80: 'us_elco80', elco77: 'us_elco77', higgins78: 'us_higgins78', t38: 'jp_t38', t14: 'jp_t14', h38: 'jp_h38_hayabusa' };
const enemyRec = (id: string): Rec => (gameData.enemies.enemies as readonly Rec[]).find((e) => e['id'] === id)!;
function dims(kind: GunMountKind): { L: number; B: number } {
  const r = kind in SHIP_REC ? enemyRec(SHIP_REC[kind as keyof typeof SHIP_REC]) : kind === 'barge' ? enemyRec('daihatsu_barge') : boatRec(kind === 'sboat' ? 'de_s100' : BOAT_REC[kind as keyof typeof BOAT_REC]);
  return { L: (r['length_m'] as number) * SS, B: (r['beam_m'] as number) * SS };
}

/** 絵の部品の砲の点（世界単位。艦首が上・x は B/2 が中心線）: 砲塔・高角砲・機銃の台・25 mm・砲郭の 1 門ずつ */
function drawnGunPoints(parts: readonly DestroyerPart[]): [number, number][] {
  const out: [number, number][] = [];
  for (const p of parts) {
    if (p.t === 'gun' || p.t === 'tub' || p.t === 'aa') out.push([p.cx, p.cy]);
    else if (p.t === 'casemate') for (let j = 0; j < p.n; j++) out.push([p.cx, p.cy - p.len / 2 + (p.len * (j + 0.5)) / p.n]);
  }
  return out;
}

describe('砲座の表は絵の部品の上（config/gun-mount-art-config）', () => {
  it.each(['kagero', 'fletcher', 'mutsuki', 'subchaser', 'fuso', 'mogami', 'kongo', 'yamato', 'myoko', 'nagara', 'nisshin', 'cleveland', 'neworleans', 'northcarolina', 'curtiss'] as const)('%s: どの砲座も描いた砲・砲郭・機銃の台の中心から 0.6 単位の内', (kind) => {
    const { L, B } = dims(kind);
    const plan = isCapitalKind(kind) ? capitalPlan(kind, L, B) : destroyerPlan(kind, L, B);
    const drawn = drawnGunPoints(plan.parts);
    for (const g of GUN_MOUNT_GROUPS[kind]) {
      for (const [f, x] of g.mounts) {
        const px = B / 2 + x * B;
        const py = f * L;
        const near = Math.min(...drawn.map(([dx, dy]) => Math.hypot(dx - px, dy - py)));
        expect(near, `${kind} ${g.guns[0]} [${f}, ${x}]`).toBeLessThan(0.6);
      }
    }
  });
  it('駆潜艇の艦尾の中心線の台（爆雷の投射機）は撃たない', () => {
    const tubs = SHIP_ART_LAYOUTS.subchaser.tubs;
    expect(tubs).toContainEqual([0.74, 0]);
    for (const g of GUN_MOUNT_GROUPS.subchaser) for (const [f, x] of g.mounts) expect([f, x]).not.toEqual([0.74, 0]);
  });
  it.each(Object.keys(BOAT_REC).concat('sboat') as (keyof typeof BOAT_REC | 'sboat')[])('%s: 絵の銃座（爆雷の樽を除く）の上。絵に無いのはストアで積む砲（Elco 77 の 37mm・40mm）だけ', (kind) => {
    const lay = BOAT_ART_LAYOUTS[kind];
    const styles = BOAT_PAINT_DETAILS[kind].guns;
    const drawn = lay.guns.filter((_, i) => styles[i] !== 'dc');
    for (const g of GUN_MOUNT_GROUPS[kind]) {
      const storeOnly = kind === 'elco77' && g.guns.some((id) => id === '37mm_m4' || id === '40mm_bofors');
      for (const [f, x] of g.mounts) {
        const on = drawn.some(([gf, gx]) => Math.abs(gf - f) < 1e-9 && Math.abs(gx - x) < 1e-9);
        expect(on, `${kind} ${g.guns[0]} [${f}, ${x}]`).toBe(!storeOnly);
      }
    }
  });
  it('絵に砲の無い輸送船・大発・Elco 77 のストアの砲は船体の内（輸送船の絵は砲台でない＝砲を描かない）', () => {
    expect(SHIP_ART_LAYOUTS.transport.mounts).toHaveLength(0);
    const hullOf = (k: GunMountKind) => (k === 'transport' ? SHIP_ART_LAYOUTS.transport.hull : k === 'barge' ? null : BOAT_ART_LAYOUTS.elco77.hull);
    for (const k of ['transport', 'barge', 'elco77'] as const) {
      const { B } = dims(k);
      const hull = hullOf(k);
      for (const g of GUN_MOUNT_GROUPS[k]) for (const [f, x] of g.mounts) {
        expect(f).toBeGreaterThan(0);
        expect(f).toBeLessThan(1);
        const half = hull ? hullHalfWidthAt(hull, f, B) : B / 2;
        expect(Math.abs(x) * B, `${k} [${f}, ${x}]`).toBeLessThan(half);
      }
    }
  });
  it('射界は舷の側と合う（右舷 x > 0 は stbd・左舷は port、中心線は前後か全周）・砲口までの長さは正', () => {
    for (const [kind, groups] of Object.entries(GUN_MOUNT_GROUPS)) {
      for (const g of groups) for (const [, x, arc, reach] of g.mounts) {
        expect(reach, kind).toBeGreaterThan(0);
        if (x > 0) expect(['stbd', 'stbdBeam'], `${kind} ${x}`).toContain(arc);
        else if (x < 0) expect(['port', 'portBeam'], `${kind} ${x}`).toContain(arc);
        else expect(['bow', 'stern', 'all'], kind).toContain(arc);
      }
    }
    for (const [mid, half] of Object.values(MOUNT_ARCS)) expect(Math.abs(mid) <= 180 && half > 0 && half <= 180).toBe(true);
  });
});

describe('data の砲の id は形の表に載っている（行き先の規則に頼らない）', () => {
  const enemyKind: Readonly<Record<string, GunMountKind>> = {
    ijn_destroyer: 'kagero', us_destroyer: 'fletcher', ijn_destroyer_mutsuki: 'mutsuki', ijn_destroyer_mutsuki_enemy: 'mutsuki', ijn_subchaser: 'subchaser', ijn_transport: 'transport',
    ijn_battleship_fuso: 'fuso', ijn_cruiser_mogami: 'mogami', daihatsu_barge: 'barge', us_pt_enemy: 'elco80', de_sboat_enemy: 'sboat',
    // 殴り込みだけの艦（v0.10.4 S1 の 4 艦と S2c の水上機母艦 日進）
    ijn_battleship_kongo: 'kongo', ijn_battleship_yamato: 'yamato', ijn_cruiser_myoko: 'myoko', ijn_cruiser_nagara: 'nagara', ijn_seaplane_tender_nisshin: 'nisshin',
    // 殴り込みの友軍艦の改装の段（v0.13.1 S2）
    us_cruiser_cleveland: 'cleveland', us_cruiser_new_orleans: 'neworleans', us_battleship_north_carolina: 'northcarolina', us_seaplane_tender_curtiss: 'curtiss',
  };
  it.each(Object.entries(enemyKind))('敵 %s（%s）: guns と close_guns と ship_guns（v0.10.1 IP2 の主砲）', (id, kind) => {
    const r = enemyRec(id);
    const guns = [...((r['guns'] as Rec[] | undefined) ?? []), ...((r['close_guns'] as Rec[] | undefined) ?? []), ...((r['ship_guns'] as Rec[] | undefined) ?? [])];
    expect(guns.length).toBeGreaterThan(0);
    for (const g of guns) expect(GUN_MOUNT_GROUPS[kind].some((m) => m.guns.includes(g['id'] as string)), `${id} ${String(g['id'])}`).toBe(true);
  });
  it.each(Object.entries(BOAT_REC))('艇 %s: gun_battery の組（米の艇はストアの 37mm・40mm も）', (kind, id) => {
    const gb = boatRec(id)['gun_battery'] as Rec;
    const ids = (gb['groups'] as Rec[]).map((g) => g['id'] as string);
    if (id.startsWith('us_')) for (const it of (gameData.store as unknown as { items: Rec[] }).items) {
      const e = (it['effect'] as Rec | undefined) ?? {};
      if (e['kind'] === 'boat_gun_heavy') ids.push(((e['group'] as Rec)['id'] as string));
    }
    for (const g of ids) expect(GUN_MOUNT_GROUPS[kind as GunMountKind].some((m) => m.guns.includes(g)), `${id} ${g}`).toBe(true);
  });
});

/** 陽炎型（236 × 21.6 単位）の 127mm・25mm の表 */
const KAGERO = dims('kagero');
const kTable = buildGunMountTable(GUN_MOUNT_GROUPS.kagero, ['main_127mm', 'aa_25mm'], KAGERO.L, KAGERO.B);
const pose = { x: 1000, y: 1000, headingDeg: 0 };

describe('core/gun-mounts: 表を解く・砲座を選ぶ・砲口', () => {
  it('組の行き先: id が載っていれば その組、無ければ 0 番の砲は最初の組・ほかは最後の組', () => {
    const g = GUN_MOUNT_GROUPS.fuso; // v0.10.1 IP2 で主砲塔の組を先頭に足した（0 番の主砲・1 番の副砲・2 番の高角砲・3 番の 25 mm）
    expect(mountGroupOf(g, 'aa_127mm', 0)).toBe(2);
    expect(mountGroupOf(g, 'main_356mm', 0)).toBe(0);
    expect(mountGroupOf(g, 'xx', 0)).toBe(0);
    expect(mountGroupOf(g, 'xx', 1)).toBe(3);
    expect(mountGroupOf([], 'xx', 0)).toBe(-1);
  });
  it('割合 → 世界の m（艦首へ＋・右舷へ＋）と射界', () => {
    expect(Array.from(kTable.from)).toEqual([0, 3]);
    expect(Array.from(kTable.count)).toEqual([3, 2]);
    expect(kTable.along[0]).toBeCloseTo((0.5 - 0.15) * KAGERO.L, 3);
    expect(kTable.along[1]).toBeCloseTo((0.5 - 0.78) * KAGERO.L, 3);
    expect(kTable.across[3]).toBeCloseTo(0.22 * KAGERO.B, 3);
    expect(kTable.across[4]).toBeCloseTo(-0.22 * KAGERO.B, 3);
    expect([kTable.arcMid[0], kTable.arcHalf[0], kTable.arcMid[1]]).toEqual([0, 150, 180]);
  });
  it('前の的は前の砲塔・後ろの的は後ろの 2 基を交互・正横は 3 基を順に（一斉射が何基かから出る）', () => {
    const m = new GunMounts(kTable);
    const out: MountPoint = { x: 0, y: 0 };
    const fore = (0.5 - 0.15) * KAGERO.L;
    m.muzzle(out, 0, 0, pose, 1000, -3000);
    expect(out.x).toBeCloseTo(1000, 3);
    expect(out.y).toBeCloseTo(1000 - fore - 12, 3); // 砲塔の中心から的の方（北）へ砲口までの長さ 12
    const aft: number[] = [];
    for (let k = 0; k < 4; k++) aft.push(Math.round(m.muzzle(out, 0, 0, pose, 1000, 5000).y));
    expect(new Set(aft).size).toBe(2);
    expect(aft[0]).not.toBe(aft[1]);
    expect(aft[0]).toBe(aft[2]);
    const beam = new Set<number>();
    for (let k = 0; k < 3; k++) beam.add(Math.round(m.muzzle(out, 0, 0, pose, 5000, 1000).y));
    expect(beam.size).toBe(3);
  });
  it('両舷の機銃は的の側（右舷の的は右舷の台・左舷の的は左舷の台）。向きを回すと世界の点も回る', () => {
    const m = new GunMounts(kTable);
    const out: MountPoint = { x: 0, y: 0 };
    for (let k = 0; k < 3; k++) expect(m.muzzle(out, 0, 1, pose, 4000, 1000).x).toBeGreaterThan(1000); // 北向き: 右舷は東
    for (let k = 0; k < 3; k++) expect(m.muzzle(out, 0, 1, pose, -2000, 1000).x).toBeLessThan(1000);
    // 東向き（90°）: 艦首は東・右舷は南。前の的（東）は前の砲塔＝中心の東
    const east = { x: 0, y: 0, headingDeg: 90 };
    m.muzzle(out, 0, 0, east, 3000, 0);
    expect(out.x).toBeCloseTo((0.5 - 0.15) * KAGERO.L + 12, 3);
    expect(out.y).toBeCloseTo(0, 3);
    m.muzzle(out, 0, 1, east, 0, 3000); // 南＝右舷の台
    expect(out.y).toBeGreaterThan(0);
  });
  it('射界に入る砲座が無ければ的の側へ一番出ている砲座（扶桑型の副砲に真正面の的＝一番前の砲郭）', () => {
    const F = dims('fuso');
    const t = buildGunMountTable(GUN_MOUNT_GROUPS.fuso, ['sec_152mm', 'aa_127mm', 'aa_25mm'], F.L, F.B);
    const m = new GunMounts(t);
    const out: MountPoint = { x: 0, y: 0 };
    m.muzzle(out, 0, 0, pose, 1000, -5000);
    const frontAlong = (0.5 - (0.22 + 0.38 / 14)) * F.L;
    expect(1000 - out.y).toBeGreaterThan(frontAlong); // 一番前の砲郭（から北へ砲口まで）
    expect(Math.abs(out.x - 1000)).toBeLessThan(0.45 * F.B);
  });
  it('撃ち手ごとに回す番を持つ（米PT の隊・大発）。範囲の外の砲・表の無い砲は船体の中心', () => {
    const E = dims('elco80');
    const t = buildGunMountTable(GUN_MOUNT_GROUPS.elco80, ['pt_50cal_20mm'], E.L, E.B);
    const m = new GunMounts(t, 2);
    const out: MountPoint = { x: 0, y: 0 };
    const a0 = m.muzzle(out, 0, 0, pose, 1000, -3000).x; // 前の的: 3 つ（両舷の .50 は ±100° で前も入る・艇首の 20 mm）を順に
    const b0 = m.muzzle(out, 1, 0, pose, 1000, -3000).x; // 撃ち手 1 は自分の番の最初から
    expect(b0).toBeCloseTo(a0, 6);
    expect(m.muzzle(out, 0, 5, pose, 0, 0)).toEqual({ x: 1000, y: 1000 });
    expect(new GunMounts(buildGunMountTable([], ['x'], 10, 2)).muzzle(out, 0, 0, pose, 0, 0)).toEqual({ x: 1000, y: 1000 });
  });
});

describe('core/shell-muzzles: 弾の絵は砲口から着弾の点へ（世界の弾は今のまま）', () => {
  const setup = (): { shells: ReturnType<typeof createShells>; sm: ShellMuzzles; out: MountPoint } => {
    const shells = createShells(4);
    return { shells, sm: new ShellMuzzles(4, new GunMounts(kTable)), out: { x: 0, y: 0 } };
  };
  it('撃った時（知らせの中）に出たばかりの弾へ口を付け、砲口を返す。絵は砲口から始まり、残りの秒で世界の弾へ寄り、着く点は同じ', () => {
    const { shells, sm, out } = setup();
    const rng = new SeededRng(3);
    launchShell(shells[1]!, pose.x, pose.y, 1000, -2000, 0, 0, 400, 0, 0, rng);
    const before = JSON.stringify(shells);
    const mz = { ...sm.fire(out, shells, pose.x, pose.y, 0, pose) };
    expect(JSON.stringify(shells)).toBe(before); // 世界の弾に書かない
    expect(mz.y).toBeLessThan(1000 - 50); // 前の砲塔の砲口
    expect(sm.draw(out, 1, shells[1]!, 0, null)).toBeCloseTo(0, 6); // 北へ（向き 0°）
    expect(out).toEqual(mz);
    const s = shells[1]!;
    const total = s.leftS;
    const ix = s.impactX;
    const iy = s.impactY;
    let last = { x: mz.x, y: mz.y };
    for (let k = 1; k < 40 && s.active; k++) {
      if (advanceShell(s, total / 40)) break;
      sm.draw(out, 1, s, 0, null);
      // 砲口と着弾の点を結ぶ線の上を、着弾の点へ近づく
      const cross = (out.x - mz.x) * (iy - mz.y) - (out.y - mz.y) * (ix - mz.x);
      expect(Math.abs(cross)).toBeLessThan(1e-3 * Math.hypot(ix - mz.x, iy - mz.y) * 10);
      expect(Math.hypot(ix - out.x, iy - out.y)).toBeLessThan(Math.hypot(ix - last.x, iy - last.y));
      last = { x: out.x, y: out.y };
    }
    expect(Math.hypot(ix - last.x, iy - last.y)).toBeLessThan(Math.hypot(ix - mz.x, iy - mz.y) / 20);
  });
  it('2 つの砲が同じステップに撃てば順に別の弾へ。撃ち直した枠は付け直す', () => {
    const { shells, sm, out } = setup();
    const rng = new SeededRng(5);
    launchShell(shells[0]!, pose.x, pose.y, 3000, 1000, 0, 0, 400, 0, 0, rng);
    sm.fire(out, shells, pose.x, pose.y, 0, pose);
    launchShell(shells[2]!, pose.x, pose.y, 3000, 1000, 0, 0, 400, 30, 1, rng);
    sm.fire(out, shells, pose.x, pose.y, 0, pose);
    expect(sm.tagged(0, shells[0]!) && sm.tagged(2, shells[2]!)).toBe(true);
    shells[0]!.active = false;
    launchShell(shells[0]!, pose.x, pose.y, 1000, 3000, 0, 0, 400, 30, 0, rng);
    expect(sm.tagged(0, shells[0]!)).toBe(false);
    sm.fire(out, shells, pose.x, pose.y, 0, pose);
    expect(sm.tagged(0, shells[0]!)).toBe(true);
  });
  it('知らせの無い弾は毎フレームの draw で pose から口を付ける（閃光なし）。表も pose も無ければ世界の弾の位置と向き', () => {
    const { shells, sm, out } = setup();
    const rng = new SeededRng(7);
    launchShell(shells[3]!, pose.x, pose.y, 1000, 4000, 0, 0, 400, 0, 0, rng);
    advanceShell(shells[3]!, 0.1);
    sm.draw(out, 3, shells[3]!, 0, pose);
    expect(out.y).toBeGreaterThan(1000 + 50); // 後ろの砲塔の砲口から
    const plain = new ShellMuzzles(4);
    const ang = plain.draw(out, 3, shells[3]!, 0, pose);
    expect(out).toEqual({ x: shells[3]!.x, y: shells[3]!.y });
    expect(ang).toBeCloseTo(180, 6);
  });
});

describe('作法', () => {
  /** クラスのメソッドの本体（頭から次の 2 字下げのメソッドまで） */
  const methodBody = (src: string, head: string): string => {
    const i = src.indexOf(head);
    expect(i, head).toBeGreaterThanOrEqual(0);
    const rest = src.slice(i + head.length);
    const j = rest.search(/\n {2}(?:private |readonly |get |constructor|[a-zA-Z]+\()/);
    return j < 0 ? rest : rest.slice(0, j);
  };
  it('毎フレーム・毎ステップの口（muzzle・fire・draw・tagged・set）は確保しない', () => {
    const gm = code('src/core/gun-mounts.ts');
    const sm = code('src/core/shell-muzzles.ts');
    for (const [src, head] of [[gm, '  muzzle('], [sm, '  fire('], [sm, '  draw('], [sm, '  tagged('], [sm, '  private set(']] as const) {
      const b = methodBody(src, head);
      for (const bad of [/\bnew\s/, /\.(map|filter|slice|concat|push|forEach)\(/, /\{\s*\w+\s*:/, /=>/, /\.\.\./, /(?:[=(,:?]|\breturn)\s*\[/]) expect(b, `${head}: ${String(bad)}`).not.toMatch(bad);
    }
  });
  it('config/gun-mount-art-config は何も import しない・core は phaser を読まない', () => {
    expect(readFileSync('src/config/gun-mount-art-config.ts', 'utf8')).not.toMatch(/^import /m);
    for (const f of ['src/core/gun-mounts.ts', 'src/core/shell-muzzles.ts']) expect(readFileSync(f, 'utf8')).not.toMatch(/from 'phaser'/);
  });
});

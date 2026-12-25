// 殴り込みの水上機母艦のブラックキャット（v0.13.1 S2。ユーザーの決め U-A20〔2026-12-17。問い「殴り込みのドックの最終段で「水上機母艦」を選んだ時、その艦は夜に何をしますか？」への答え
// 「照明弾と嫌がらせ（推奨）」＝その案の言葉「母艦は後ろに残って戦わない（沈みにくい）。ブラックキャット 2 機が敵艦隊の上を回り、照明弾と爆弾で敵の見張りと砲を引きつける＝味方の隊が
// 見つかりにくくなる（空の陽動）。味方の艦の砲の観測もして命中が上がる。史実の働きどおり（戦艦の艦隊を相手にするのだけゲームの想定）。」〕）。
// 水上機母艦（段 RAID_TIER_AV）1 隻ごとに black_cats 機が、夜の launch_s の後に stagger_s おきに母艦から飛び立ち、旗艦の周りの orbit_m の輪へ向かう（往き）→ 輪を回る →
// harass_gap_s おきに護衛か旗艦の 1 隻へ航過（drop_m の内で照明弾と爆弾を落とす＝爆弾は当てない。その艦の見張りは distract_s の間 distract_lookout_factor 倍・照明弾の光は flare_s の間）
// → 輪へ戻る。1 機でも輪に着いた後は、敵の艦がみな艇を見つける距離 × fleet_lookout_factor（core/raid-enemy）・味方の艦の砲の散布 × spot_dispersion_factor（core/raid-ally）。
// v0.13.1 IP2（ユーザーの言葉「ブラックキャットは照明弾だけでなく、爆撃するようにしてください」）: 航過ごとに bombs 発の爆弾を落とし、bomb_fall_s の後に 1 発ずつ bomb_hit_p で
// 的の艦に当たる（被害 bomb_damage＝core/raid-ally の raidAllyDamageShip。旗艦は魚雷の本数へ）。当たりの乱数も seed+65 の続き（照明弾の後に引く）。
// 機は撃ち落とされない（史実で夜の PBY の損失はまれ）・母艦が飛び立つ前に沈めば機は出ない。乱数は seed+65（航過の的。水上機母艦のいる夜だけ＝ほかの夜は 1 ビットも同じ）。
// v0.13.1 IP4（ユーザーの要望 2026-12-20「ブラックキャットは水上機母艦がいなくなったら画面外にフェードアウトするようにしてください。（基地に帰投）」）: 飛んでいる機は母艦が沈むと
//   嫌がらせをやめて基地へ帰る（段 RTB。旗艦から機への向きの延長が海の縁を出る点の rtb_out_m 先へ＝艦隊の上を越えて帰らない）。輪に着いていた機は onStation から外れ、
//   その母艦の機がみな帰れば艦隊の見張りと味方の艦の砲の観測の倍率も終わる。落ちている爆弾はそのまま着く・まだ飛び立っていない機は出ない（段 GONE）。乱数は引かない。
// v0.13.9（追加装備の魚雷艇の誘導）: 買った夜は、最初の機が輪に着いてから flag_call_s の内の一時を引き（決まった秒にすると Lv1 から効きすぎた）、その後 flag_call_s おきに次の航過の的を
//   旗艦に替える＝照らされて見張りを引かれた旗艦は distract_s の間 艇を目標にせず、艇から逃げもしない＝突撃の好機。艦隊で 1 つの時計（母艦と機を増やしても回数は増えない）。
//   的の乱数は今までどおり先に引く（買った夜だけ +65 を 1 回多く引く）。対水上レーダーと 1,000 ポンド爆弾は launch_s・speed_mps・bomb_damage の写しだけ。
// 速さは世界の m/s（dt は game の秒）・時刻は実秒。Phaser 非依存・毎ステップ確保しない。
import { SeededRng } from './rng';
import { raidAllyDamageShip } from './raid-ally';
import { RAID_TIER_AV, type RaidBlackCatRule } from './raid-refit';
import { RAID_FLAGSHIP, RAID_SEED_BLACK_CAT, type RaidAlly, type RaidSetup, type RaidWorld } from './raid-types';

/** 機の段: 0＝まだ母艦の上・1＝輪へ向かう・2＝輪を回る・3＝航過・4＝母艦が沈んで基地へ帰る・5＝帰った（海の外で消えた）か飛ばずに終わった（v0.13.1 IP4） */
export const CAT_PH_WAIT = 0;
export const CAT_PH_TRANSIT = 1;
export const CAT_PH_ORBIT = 2;
export const CAT_PH_RUN = 3;
export const CAT_PH_RTB = 4;
export const CAT_PH_GONE = 5;

export interface RaidCat {
  /** 母艦（味方の艦の番号） */
  readonly tender: number;
  /** 飛び立つ実秒 */
  readonly launchS: number;
  phase: number;
  x: number;
  y: number;
  headingDeg: number;
  /** 輪の上の角（旗艦から見た方位のラジアン） */
  angle: number;
  /** 航過の的の艦（無ければ -1） */
  target: number;
  /** 次の航過の実秒 */
  nextRunS: number;
  /** 一度でも輪に着いた */
  arrived: boolean;
  /** v0.13.1 IP2: 落とした爆弾が着く実秒（落ちていなければ NaN）と的の艦 */
  bombAtS: number;
  bombShip: number;
  /** v0.13.1 IP4: 基地へ帰る時の行き先（海の縁の外の点。帰り始めるまでは 0） */
  exitX: number;
  exitY: number;
  /** v0.13.9: 艇の求めで旗艦へ向かっている航過 */
  called: boolean;
}

export interface RaidCats {
  readonly cats: RaidCat[];
  /** 輪に着いた機の数（着いた後は航過・戻りの間も数える。v0.13.1 IP4: 母艦が沈んで基地へ帰る機は外す） */
  onStation: number;
  /** 航過の数（照明弾と爆弾を落とした数） */
  runs: number;
  /** v0.13.1 IP2: 敵の艦に当たった爆弾の数 */
  bombHits: number;
  /** 母艦 1 隻の機の数（艦隊の見張りの倍率を母艦ごとに重ねる数え方。v0.13.1 S2） */
  readonly perTender: number;
  /** v0.13.9（魚雷艇の誘導）: 次に旗艦を照らしに行く秒（買っていなければ読まない）・呼ばれて旗艦へ行った数 */
  nextFlagS: number;
  flagCalls: number;
  readonly rng: SeededRng;
}

/** 水上機母艦のいる夜だけ作る（いなければ null＝乱数 +65 を引かない）。機は母艦の順・母艦ごとに black_cats 機 */
export function createRaidCats(setup: RaidSetup, allies: readonly RaidAlly[], seed: number): RaidCats | null {
  const per = setup.allyTiers[RAID_TIER_AV]?.blackCats ?? 0;
  const bc = setup.blackCat;
  const cats: RaidCat[] = [];
  for (let i = 0; i < allies.length; i++) {
    const a = allies[i]!;
    if (a.tier !== RAID_TIER_AV) continue;
    for (let k = 0; k < per; k++) {
      cats.push({ tender: i, launchS: bc.launchS + cats.length * bc.staggerS, phase: CAT_PH_WAIT, x: a.state.x, y: a.state.y, headingDeg: a.state.headingDeg, angle: 0, target: -1, nextRunS: 0, arrived: false, bombAtS: NaN, bombShip: -1, exitX: 0, exitY: 0, called: false });
    }
  }
  if (cats.length === 0) return null;
  return { cats, onStation: 0, runs: 0, bombHits: 0, perTender: per, nextFlagS: 0, flagCalls: 0, rng: new SeededRng((seed + RAID_SEED_BLACK_CAT) >>> 0) };
}

/** (x, y) から (tx, ty) へ step m 進む。着けば true */
function moveToward(c: RaidCat, tx: number, ty: number, step: number): boolean {
  const dx = tx - c.x;
  const dy = ty - c.y;
  const d = Math.sqrt(dx * dx + dy * dy);
  if (d > 1e-6) c.headingDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (d <= step) {
    c.x = tx;
    c.y = ty;
    return true;
  }
  c.x += (dx / d) * step;
  c.y += (dy / d) * step;
  return false;
}

/** 航過の的（沈み始めていない艦から一様に 1 隻。無ければ -1）。乱数は 1 回 */
function pickTarget(w: RaidWorld, rng: SeededRng): number {
  let n = 0;
  for (let i = 0; i < w.ships.length; i++) if (!w.ships[i]!.sinking) n++;
  if (n === 0) return -1;
  let k = Math.floor(rng.next() * n);
  for (let i = 0; i < w.ships.length; i++) {
    if (w.ships[i]!.sinking) continue;
    if (k === 0) return i;
    k--;
  }
  return -1;
}

/** v0.13.1 IP2: 落とした爆弾が着いた（1 発ずつ当たりを引く。的が沈み始めていれば外れ＝乱数は同じ数だけ引く） */
function landBombs(w: RaidWorld, cs: RaidCats, i: number, c: RaidCat): void {
  const bc = w.setup.blackCat;
  const s = w.ships[c.bombShip]!;
  for (let k = 0; k < bc.bombs; k++) {
    const hit = cs.rng.next() < bc.bombHitP && !s.sinking;
    if (hit) {
      cs.bombHits++;
      raidAllyDamageShip(w, s, bc.bombDamage);
    }
    w.fx?.onCatBomb?.(i, c.bombShip, k, hit);
  }
  c.bombAtS = NaN;
  c.bombShip = -1;
}

/**
 * v0.13.1 IP4: 母艦が沈んだ機を基地へ帰す（輪に着いていれば onStation から外す・的を捨てる・行き先は旗艦 (fx, fy) から機への向きの延長が海の縁を出る点の
 * rtb_out_m 先＝もう海の外なら今の点の rtb_out_m 先）。機が旗艦の真上なら今の向きへ
 */
function recallCat(w: RaidWorld, cs: RaidCats, i: number, c: RaidCat, fx: number, fy: number): void {
  if (c.arrived) cs.onStation--;
  c.target = -1;
  c.called = false; // v0.13.9: 旗艦へ呼ばれた航過も捨てる（照らしていない＝数えない）
  c.phase = CAT_PH_RTB;
  let ux = c.x - fx;
  let uy = c.y - fy;
  const ul = Math.sqrt(ux * ux + uy * uy);
  if (ul > 1e-6) {
    ux /= ul;
    uy /= ul;
  } else {
    const h = (c.headingDeg * Math.PI) / 180;
    ux = Math.sin(h);
    uy = -Math.cos(h);
  }
  const b = w.setup.bounds;
  let t = Infinity;
  if (ux > 1e-9) t = Math.min(t, (b.width - c.x) / ux);
  else if (ux < -1e-9) t = Math.min(t, -c.x / ux);
  if (uy > 1e-9) t = Math.min(t, (b.height - c.y) / uy);
  else if (uy < -1e-9) t = Math.min(t, -c.y / uy);
  const out = Math.max(0, t) + w.setup.blackCat.rtbOutM;
  c.exitX = c.x + ux * out;
  c.exitY = c.y + uy * out;
  w.fx?.onCatRecall?.(i);
}

/** v0.13.1 IP4: 基地へ帰る機の濃さ 0〜1（行き先までの残りが outM 以上なら 1・行き先で 0。絵は systems/raid-cat-view が刻む） */
export function raidCatFade(c: RaidCat, outM: number): number {
  const dx = c.exitX - c.x;
  const dy = c.exitY - c.y;
  return Math.min(1, Math.sqrt(dx * dx + dy * dy) / outM);
}

/** ブラックキャットの 1 ステップ（味方の艦の後・敵の艦隊の前。dt は game の秒・realDt は実秒） */
export function stepRaidCats(w: RaidWorld, dt: number): void {
  const cs = w.cats;
  if (cs === null) return;
  const bc = w.setup.blackCat;
  const f = w.ships[RAID_FLAGSHIP]!.state;
  const step = bc.speedMps * dt;
  for (let i = 0; i < cs.cats.length; i++) {
    const c = cs.cats[i]!;
    if (c.bombAtS <= w.nowS) landBombs(w, cs, i, c);
    if (c.phase === CAT_PH_GONE) continue;
    if (c.phase !== CAT_PH_RTB && !w.allies[c.tender]!.afloat) {
      // v0.13.1 IP4: 母艦が沈んだ。飛び立つ前なら出ない（GONE）・飛んでいれば基地へ帰る
      if (c.phase === CAT_PH_WAIT) {
        c.phase = CAT_PH_GONE;
        continue;
      }
      recallCat(w, cs, i, c, f.x, f.y);
    }
    if (c.phase === CAT_PH_RTB) {
      if (moveToward(c, c.exitX, c.exitY, step)) c.phase = CAT_PH_GONE;
      continue;
    }
    if (c.phase === CAT_PH_WAIT) {
      if (w.nowS < c.launchS) continue;
      const t = w.allies[c.tender]!;
      c.x = t.state.x;
      c.y = t.state.y;
      c.phase = CAT_PH_TRANSIT;
      w.fx?.onCatLaunch?.(i);
    }
    if (c.phase === CAT_PH_TRANSIT) {
      // 輪の上の、旗艦から見て今の機の方位の点へ
      const dx = c.x - f.x;
      const dy = c.y - f.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const ux = d > 1e-6 ? dx / d : 0;
      const uy = d > 1e-6 ? dy / d : -1;
      if (moveToward(c, f.x + ux * bc.orbitM, f.y + uy * bc.orbitM, step)) {
        c.phase = CAT_PH_ORBIT;
        c.angle = Math.atan2(ux, -uy);
        if (!c.arrived) {
          c.arrived = true;
          cs.onStation++;
          c.nextRunS = w.nowS + bc.harassGapS;
          const callS = w.setup.rules.allies.fittings.flagCallS;
          if (callS > 0 && cs.nextFlagS === 0) cs.nextFlagS = w.nowS + callS * cs.rng.next(); // v0.13.9: 最初の求めは、最初の機が輪に着いてから間隔の内の夜ごとの一時（買った夜だけ +65 を 1 回多く引く）
          w.fx?.onCatArrive?.(i);
        }
      }
      continue;
    }
    if (c.phase === CAT_PH_ORBIT) {
      c.angle += step / bc.orbitM;
      c.x = f.x + Math.sin(c.angle) * bc.orbitM;
      c.y = f.y - Math.cos(c.angle) * bc.orbitM;
      c.headingDeg = (c.angle * 180) / Math.PI + 90;
      if (w.nowS >= c.nextRunS) {
        c.target = pickTarget(w, cs.rng);
        const callS = w.setup.rules.allies.fittings.flagCallS;
        if (callS > 0 && w.nowS >= cs.nextFlagS && !w.ships[RAID_FLAGSHIP]!.sinking) {
          c.target = RAID_FLAGSHIP; // v0.13.9: 艇の求めで旗艦へ（艦隊で 1 つの時計＝母艦の数に依らない。的の乱数は引いた後）
          cs.nextFlagS = w.nowS + callS;
          c.called = true;
        }
        if (c.target >= 0) c.phase = CAT_PH_RUN;
        else c.nextRunS = w.nowS + bc.harassGapS;
      }
      continue;
    }
    // 航過: 的の艦の上へ。drop_m の内で照明弾と爆弾（見張りが落ち、照明弾の光の中＝味方の艦の砲が見て撃てる）
    const s = w.ships[c.target]!;
    if (s.sinking) {
      c.phase = CAT_PH_TRANSIT;
      c.target = -1;
      continue;
    }
    const ddx = s.state.x - c.x;
    const ddy = s.state.y - c.y;
    moveToward(c, s.state.x, s.state.y, step);
    if (ddx * ddx + ddy * ddy <= bc.dropM * bc.dropM) {
      s.distractUntilS = w.nowS + bc.distractS;
      s.flareUntilS = w.nowS + bc.flareS;
      cs.runs++;
      w.fx?.onCatDrop?.(i, c.target, c.x, c.y);
      if (c.called) {
        c.called = false;
        cs.flagCalls++;
        w.fx?.onFlagCall?.(i);
      }
      c.bombAtS = w.nowS + bc.bombFallS;
      c.bombShip = c.target;
      c.target = -1;
      c.nextRunS = w.nowS + bc.harassGapS;
      c.phase = CAT_PH_TRANSIT;
    }
  }
}

/**
 * 艦 s が艇を見つける距離の倍率（ブラックキャットのいる夜だけ呼ぶ。輪に着いた機がいれば艦隊の倍率・嫌がらせの間はさらに distract の倍率）。
 * 艦隊の倍率は母艦ごとに重ねる（輪に着いた機の数 ÷ 母艦 1 隻の機の数の切り上げ乗。母艦 1 隻なら今までと同じ＝2 隻目の母艦も効く。v0.13.1 S2 の較正）
 */
export function raidCatLookoutFactor(w: RaidWorld, shipIndex: number): number {
  const cs = w.cats;
  if (cs === null) return 1;
  const bc = w.setup.blackCat;
  const n = cs.onStation > 0 ? Math.ceil(cs.onStation / cs.perTender) : 0;
  let f = n > 0 ? Math.pow(bc.fleetLookoutFactor, n) : 1;
  if (w.ships[shipIndex]!.distractUntilS > w.nowS) f *= bc.distractLookoutFactor;
  return f;
}

/**
 * 窓 windowS（世界の秒）の内に着きうる爆弾の数の上限（v0.13.1 IP3 の見直し: systems/raid-art が爆弾の外れの水柱の枠を夜ごとにこの数で作る＝見えている柱を使い直さない）。
 * 1 機の投下は harass_gap_s より密にならない（投下の後の航過は nextRunS＝投下 ＋ harass_gap_s から・着くのはいつも投下の bomb_fall_s 後）ので、半開きの窓の内の 1 機の着弾は
 * ceil(windowS ÷ harass_gap_s) 回まで・1 回に bombs 発。機がみな同じ時に落とす夜も含む上限（外れも当たりも数える）。乱数を引かない
 */
export function raidCatBombsWithin(cats: number, bc: RaidBlackCatRule, windowS: number): number {
  return cats * bc.bombs * Math.ceil(windowS / bc.harassGapS);
}

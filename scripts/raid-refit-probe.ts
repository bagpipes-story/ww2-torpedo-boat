// v0.13.1 S2 の探り（改装の段の効き）。実行: npx esbuild scripts/raid-refit-probe.ts --bundle --platform=node --format=esm --outfile=<scratch>/probe.mjs && STAGES=1,10,14 TIERS=0,0,0,0 node <scratch>/probe.mjs
// STAGES（面の , 区切り）・TIERS（味方の艦ごとの段 0〜4 の , 区切り。空で艦なし）・SQ（隊の数・既定 8）・N（夜の数・既定 100）・SET（raid.json の上書き＝鍵=値 の , 区切り）
// v0.13.1 IP3: UPS（補強の id の , 区切り。既定 raid_dd_far,raid_dd_repair＝sim.endless と同じ。艦級の補強の id もそのまま測れる＝表に無い id は止まる）・
//   UPS=none で補強なし・列 pts（1 夜の殴り込みの点の平均＝倍率の前。core/raid-allies の raidNightScore）。SET・SETJ・SETE の鍵が無ければ止まる（scripts/raid-sim と同じ）
//   IP3-2c: 列 pts+gun（旗艦への砲と爆弾の魚雷 1 本ぶん w.flagGunTorpedoes も命中として数えた時の点＝その時の規則〔U-A7。魚雷の命中だけ〕では数えなかった。射撃レーダーと
//   ブラックキャットは旗艦の撃沈を魚雷から砲へ移すので pts が下がりえた＝値段の帯を pts で決める時に、数えるかをユーザーに聞く材料。IP3-3b で pts に入った）
//   IP3-3b（ユーザーの決め U-A24「砲撃と爆弾も数える」）: 列 pts は新しい点（raidNightScore が旗艦への砲と爆弾の魚雷 1 本ぶんも命中に数える）・比べの列 torp-only は
//   前の点（魚雷の命中だけ）。列 tender sunk は沈んだ水上機母艦（U-A25 の応急修理の段の効き）。DUMP（ファイルの道）で 1 夜ずつの行（seed・勝ち・点・前の点・沈んだ味方・沈んだ母艦）を書く
// v0.13.1 IP4: 水上機母艦のいる夜は列 tender near（母艦ごとの、浮いている間の敵の艦〔沈み始めていない〕への一番近い距離の平均 m と、2 km の内へ入った母艦の割合 %）
// v0.13.1 IP5: near と <2km は着いていく間（友軍艦が尽きて砲撃に向かう前）だけ。列 follow-sunk（着いていく間に沈んだ母艦）・attack（砲撃に向かった母艦 %・その後に沈んだ母艦・撃った弾の命中）・
//   in-threat（着いていく間に、どれかの艦の脅威の輪〔core/raid-tender の raidShipThreatM〕の内にいた時間の割合 %）・clr（着いていく間の脅威の輪への一番近い距離の平均 m。負は輪の内）・
//   corner（着いていく間に縁の内の長方形の角から 1 km の内にいた時間の割合 %）
// v0.13.1 IP5b（ユーザーの決め U-A27「友軍の近くを優先」）: 列 t-near（着いていく間の敵の艦への一番近い距離の時間の平均 m）・min（全部の夜の一番近い距離の最小 m）・
//   anc（着いていく間の友軍の錨〔core/raid-tender の raidTenderAnchor〕への距離の時間の平均 m）
import { gameData, type GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { applyRaidGear, applyRaidUpgrades, raidSimGear, raidUpgradeIds } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { raidNightCountsOf, raidNightScore } from '../src/core/raid-allies';
import { appendFileSync, writeFileSync } from 'node:fs';
import { RAID_TIER_AV } from '../src/core/raid-refit';
import { raidTenderAnchor, raidTenderMargin } from '../src/core/raid-tender';
import { raidShipThreatM } from '../src/core/raid-tender-risk';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RAID_END_NONE, RAID_END_WIN, type RaidWorld } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const env = (k: string): string | undefined => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
type Rec = Record<string, unknown>;
/** 点で区切った鍵の親（途中の鍵が無ければ止まる＝scripts/raid-sim の withSets と同じ確かめ） */
function parentOf(root: Rec, keys: readonly string[], what: string): Rec {
  let o = root;
  for (const k of keys.slice(0, -1)) {
    if (typeof o[k] !== 'object' || o[k] === null) throw new Error(`${what} は無い`);
    o = o[k] as Rec;
  }
  if (!(keys[keys.length - 1]! in o)) throw new Error(`${what} は無い`);
  return o;
}
function withSets(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const raid = JSON.parse(JSON.stringify(d.raid)) as Rec;
  for (const kv of sets.split(',')) {
    const [p, v] = kv.split('=');
    if (!p || v === undefined) throw new Error(`SET の ${kv} は 鍵=値`);
    const ks = p.split('.');
    parentOf(raid, ks, `SET の ${p}`)[ks[ks.length - 1]!] = Number(v);
  }
  return { ...d, raid } as unknown as GameData;
}
function withJson(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const raid = JSON.parse(JSON.stringify(d.raid)) as Rec;
  for (const kv of sets.split(';')) {
    const i = kv.indexOf('=');
    if (i < 0) throw new Error(`SETJ の ${kv} は 鍵=JSON`);
    const ks = kv.slice(0, i).split('.');
    parentOf(raid, ks, `SETJ の ${kv.slice(0, i)}`)[ks[ks.length - 1]!] = JSON.parse(kv.slice(i + 1));
  }
  return { ...d, raid } as unknown as GameData;
}
function withEnemies(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const enemies = JSON.parse(JSON.stringify(d.enemies)) as { enemies: Rec[] };
  for (const kv of sets.split(',')) {
    const [p, v] = kv.split('=');
    if (!p || v === undefined) throw new Error(`SETE の ${kv} は 鍵=値`);
    const ks = p.split('.');
    const rec = enemies.enemies.find((e) => e['id'] === ks[0]);
    if (!rec) throw new Error(`SETE の ${ks[0]} は enemies.json に無い`);
    parentOf(rec, ks.slice(1), `SETE の ${p}`)[ks[ks.length - 1]!] = Number(v);
  }
  return { ...d, enemies } as unknown as GameData;
}
const base = withEnemies(withJson(withSets(gameData, env('SET')), env('SETJ')), env('SETE'));
const upsEnv = env('UPS') ?? 'raid_dd_far,raid_dd_repair';
const upsWanted = upsEnv === 'none' ? [] : upsEnv.split(',');
const ups = raidUpgradeIds(base, upsWanted);
const unknown = upsWanted.filter((id) => !ups.includes(id));
if (unknown.length > 0) throw new Error(`UPS の ${unknown.join('・')} は store.json の補強に無い`);
const pointsRule = getRaidAllyCatalogue(base).points;
const data = applyRaidUpgrades(applyRaidGear(base, raidSimGear(base)), ups);
const rules = validateRaid(data);
const stages = (env('STAGES') ?? '1,10,14').split(',').map(Number);
const tiers = (process.env['TIERS'] ?? '0,0,0,0').split(',').filter((x) => x !== '').map(Number);
const sq = Number(env('SQ') ?? 8);
const n = Number(env('N') ?? 100);
const dump = env('DUMP');
/** 着いていく間の母艦の数え（IP5）: 浮いて着いていくステップ・脅威の輪の内のステップ・角から 1 km の内のステップ */
const follow = { steps: 0, inThreat: 0, corner: 0, nearSum: 0, nearMin: Infinity, ancSum: 0, ancN: 0 };
const anc = { x: 0, y: 0 };
/** 母艦ごとの敵の艦への一番近い距離 m と脅威の輪への一番近い距離 m（着いていく間・沈み始めていない艦）を near・clr へ */
function trackTenders(w: RaidWorld, near: Float64Array, clr: Float64Array): void {
  for (let j = 0; j < w.allies.length; j++) {
    const a = w.allies[j]!;
    if (a.tier !== RAID_TIER_AV || !a.afloat || a.tenderAttack) continue;
    follow.steps++;
    let inside = false;
    let nearNow = Infinity;
    for (const s of w.ships) {
      if (s.sinking) continue;
      const d = Math.hypot(s.state.x - a.state.x, s.state.y - a.state.y);
      if (d < nearNow) nearNow = d;
      if (d < near[j]!) near[j] = d;
      const c = d - raidShipThreatM(w, s);
      if (c < clr[j]!) clr[j] = c;
      if (c < 0) inside = true;
    }
    if (inside) follow.inThreat++;
    if (nearNow < Infinity) {
      follow.nearSum += nearNow;
      if (nearNow < follow.nearMin) follow.nearMin = nearNow;
    }
    if (raidTenderAnchor(w, anc)) {
      follow.ancSum += Math.hypot(anc.x - a.state.x, anc.y - a.state.y);
      follow.ancN++;
    }
    const m = raidTenderMargin(a, w.setup.allyTiers[a.tier]!);
    const cx = Math.max(0, Math.min(a.state.x - m, w.setup.bounds.width - m - a.state.x));
    const cy = Math.max(0, Math.min(a.state.y - m, w.setup.bounds.height - m - a.state.y));
    if (Math.hypot(cx, cy) < 1000) follow.corner++;
  }
}
if (dump) writeFileSync(dump, 'stage,seed,win,pts,torp_only,allies_sunk,tender_sunk\n'); // 面の全部の行を 1 つのファイルへ
for (const st of stages) {
  const setup = buildRaidSetup(data, st, rules);
  const force = raidForceOf(sq, tiers.length, env('DOC') ?? 'auto', tiers.map((_, i) => i + 1), tiers);
  let win = 0, gunT = 0, allySunk = 0, avSunk = 0, endS = 0, runs = 0, escorts = 0, hits = 0, boatsSunk = 0, bombHits = 0, pts = 0, ptsT = 0, nearSum = 0, near2 = 0;
  let avFollowSunk = 0, avAttack = 0, avAttackSunk = 0, avGunHits = 0, clrSum = 0;
  follow.steps = 0;
  follow.inThreat = 0;
  follow.corner = 0;
  follow.nearSum = 0;
  follow.nearMin = Infinity;
  follow.ancSum = 0;
  follow.ancN = 0;
  const near = new Float64Array(tiers.length);
  const clr = new Float64Array(tiers.length);
  for (let i = 0; i < n; i++) {
    const w = createRaidWorld(setup, force, 1 + i);
    near.fill(Infinity);
    clr.fill(Infinity);
    while (stepRaidWorld(w) === RAID_END_NONE) trackTenders(w, near, clr);
    for (let j = 0; j < tiers.length; j++) {
      if (tiers[j] !== RAID_TIER_AV) continue;
      nearSum += near[j]!;
      clrSum += clr[j]!;
      if (near[j]! < 2000) near2++;
      const a = w.allies[j]!;
      if (a.tenderAttack) {
        avAttack++;
        avGunHits += a.gunHits;
        if (!a.afloat) avAttackSunk++;
      } else if (!a.afloat) avFollowSunk++;
    }
    if (w.end === RAID_END_WIN) win++;
    gunT += w.flagGunTorpedoes;
    endS += w.endS;
    escorts += w.escortsSunk;
    hits += w.flagshipHits;
    let sunk = 0, avs = 0;
    for (const a of w.allies) {
      if (a.afloat) continue;
      sunk++;
      if (a.tier === RAID_TIER_AV) avs++;
    }
    allySunk += sunk;
    avSunk += avs;
    for (const b of w.boats) if (!b.afloat) boatsSunk++;
    runs += w.cats?.runs ?? 0;
    bombHits += w.cats?.bombHits ?? 0;
    const c = raidNightCountsOf(w);
    const p = raidNightScore(pointsRule, c);
    const pT = raidNightScore(pointsRule, { ...c, gunHits: 0 });
    pts += p;
    ptsT += pT;
    if (dump) appendFileSync(dump, `${st},${1 + i},${w.end === RAID_END_WIN ? 1 : 0},${p},${pT},${sunk},${avs}\n`);
  }
  const avN = tiers.filter((t) => t === RAID_TIER_AV).length;
  const tn = n * avN;
  const fs = Math.max(1, follow.steps);
  const tender = avN > 0
    ? ` · tender sunk ${(avSunk / n).toFixed(2)}/${avN} near ${(nearSum / tn).toFixed(0)} m <2km ${((100 * near2) / tn).toFixed(0)}% · follow-sunk ${((100 * avFollowSunk) / tn).toFixed(0)}% in-threat ${((100 * follow.inThreat) / fs).toFixed(0)}% clr ${(clrSum / tn).toFixed(0)} m corner ${((100 * follow.corner) / fs).toFixed(1)}% t-near ${(follow.nearSum / fs).toFixed(0)} m min ${follow.nearMin.toFixed(0)} m anc ${(follow.ancSum / Math.max(1, follow.ancN)).toFixed(0)} m · attack ${((100 * avAttack) / tn).toFixed(0)}% (sunk ${avAttackSunk} hits ${avGunHits})`
    : '';
  console.log(`stage ${st} tiers [${tiers.join(',')}] sq ${sq}: win ${((100 * win) / n).toFixed(1)}% · flag torp hits ${(hits / n).toFixed(1)} + gun ${(gunT / n).toFixed(2)} (need ${setup.stage.kits[0]!.hitsToSink}) · escorts sunk ${(escorts / n).toFixed(2)} · allies sunk ${(allySunk / n).toFixed(2)}/${tiers.length}${tender} · boats sunk ${(boatsSunk / n).toFixed(1)} · end ${(endS / n).toFixed(0)} s · cat runs ${(runs / n).toFixed(1)} bomb hits ${(bombHits / n).toFixed(2)} · pts ${(pts / n).toFixed(0)} (torp-only ${(ptsT / n).toFixed(0)})`);
}

// 殴り込みモードの模擬の表（v0.10.0 S0・S0b で面 × 全体方針 × 編成。CLAUDE.md §2「殴り込みモード」）。中身は src/core/raid-*.ts・src/systems/raid-setup.ts・raid-calibration.ts（tests/raid-sim-* と同じ）。
// TABLE=1（既定）: 面ごとに 方針 5 つ × 編成 4 つ（手持ち・2 隊・3 隊・全戦力）の表。TABLE=2: 表と ✓/✗（1 面の帯 R1〜R4・面の狙い G・面ごとに難しくなる M・方針の設計の狙い T1〜T3。✗ があれば終了コード 1）と表の md5。
// PERF=1: 1 ステップの node の秒（1 面の手持ちと、最後の手作りの面の全戦力・REPS 夜）。DEFENSE=1: 魚雷への射撃の効き（射撃の率を 0 にした同じ seed の夜と旗艦への命中を比べる）。
// 環境変数: N（1 行の夜。既定 400）・SEED（最初の seed。既定 1）・STAGES（面の , 区切り。既定 1,2,3,4,5,6,8＝手作りの 5 面と伸びの 2 面。6 面からは全戦力だけ）・FULL=1（どの面も全戦力だけ）・
//   OUT（結果を JSON に書く）・IN（OUT の , 区切りを順に合わせて ✓/✗ と md5＝面ごとに並べて回す時）・
//   ROWS（行の id の頭の , 区切り。例 ROWS=S1:auto,S3:envelop）・SET（data/raid.json の値の上書き。点で区切った鍵=値 を , 区切り。配列は番号。例 SET=stages.0.zigzag_deg=30,doctrines.flank.fire_range_m=1200。
//   頭が hrm: なら hit_rate_model.json＝例 hrm:historical_mode.torpedo_defense.kill_rate_per_s=0.05。較正の探り用＝検査 V-G は通る値だけ）。
//   GEAR（v0.10.3 U-A10: 帯は raid.json の sim.gear の装備を持った艇で測る＝既定。GEAR=none で装備なし・GEAR=<品の id の , 区切り> でその装備）。
//   SETJ（v0.10.3 IP1: 鍵=JSON を ; 区切り＝配列や object をまるごと替える探り用。例 SETJ=stages.1.escorts=[...]）。
//   FORCES（v0.10.3 IP1: 編成の並び。例 FORCES=4+2,6+2,8+3＝買い足しの進みの表。DOCTRINES=auto などで方針を絞る）。UPS（補強の id の , 区切り。例 UPS=raid_dd_far,raid_dd_repair）。
// ENDLESS=1（v0.10.4 S3）: 11 面からの曲線（sim.endless の編成・方針・補強。STAGES 既定 10〜18・TABLE=2 で E1〜E3・UPS=none で補強なし）。
// AIR=1（v0.10.4 S2。ユーザーの決め U-A12）: 夜の水上機の効き（同じ seed の夜を水上機なし＝面の floatplanes を null・あり で回す。STAGES 既定 10,11・FORCES 既定 4+2,8+3・DOCTRINES 既定 auto）。
//   列: 勝ち（なし → あり）・差・照明弾の夜 %・照明弾/夜・爆弾/夜・爆弾の命中 %（艇に当たった爆弾 ÷ 投下）・爆弾で沈んだ艇 %（÷ 艇の数）・回避 %（回避 ÷ 爆撃進路）・発進/夜
// 友軍艦の追加装備（v0.13.9）の表（艦隊 × 面 × 持っている補強の組）は scripts/raid-fit.ts。
// 列: 勝ち・夜明け・撃尽（撃ち尽くした）・全滅・誘爆（弾薬庫で勝った）・旗命（旗艦への命中の平均と p10-中-p90）・撃（撃った本数）・命中%・壊（魚雷への射撃で壊された本数と 壊÷(壊＋命中)%）・艇沈%・駆沈・護沈・終秒・替（自動が方針を替えた夜 %）
// 実行: npx esbuild scripts/raid-sim.ts --bundle --platform=node --format=esm --outfile=<scratch>/raid-sim.mjs && TABLE=2 node <scratch>/raid-sim.mjs
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { gameData, type GameData } from '../src/config/game-data';
import { raidDataNoAir, validateRaid } from '../src/config/raid-data';
import { applyRaidGear, applyRaidUpgrades, raidEffectiveGear, raidSimGear, raidUpgradeIds } from '../src/config/raid-loadout';
import { runRaidNight, type RaidTrial } from '../src/core/raid-sim';
import { raidCellOf, type RaidCell } from '../src/core/raid-sim-cell';
import type { RaidSetup } from '../src/core/raid-types';
import { raidBandChecks, raidEndlessChecks, raidEndlessRow, raidRowId, raidRows, raidStageChecks, raidStandardForce, type RaidRow } from '../src/systems/raid-calibration';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const env = (k: string): string | undefined => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
const n = Number(env('N') ?? 400);
const seed0 = Number(env('SEED') ?? 1);

/** SET の上書きを当てた data の写し（base は書き換えない） */
function withSets(data: GameData, sets: string | undefined): GameData {
  if (!sets) return data;
  const raid = JSON.parse(JSON.stringify(data.raid)) as Record<string, unknown>;
  const hrm = JSON.parse(JSON.stringify(data.hitRateModel)) as Record<string, unknown>;
  for (const kv of sets.split(',')) {
    const [rawPath, raw] = kv.split('=');
    if (!rawPath || raw === undefined) throw new Error(`SET の ${kv} は 鍵=値`);
    const inHrm = rawPath.startsWith('hrm:');
    const keys = (inHrm ? rawPath.slice(4) : rawPath).split('.');
    let o = inHrm ? hrm : raid;
    for (const k of keys.slice(0, -1)) {
      if (typeof o[k] !== 'object' || o[k] === null) throw new Error(`SET の ${rawPath} は無い`);
      o = o[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1]!;
    if (!(last in o)) throw new Error(`SET の ${rawPath} は無い`);
    o[last] = raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : Number.isNaN(Number(raw)) ? raw : Number(raw);
  }
  return { ...data, raid, hitRateModel: hrm } as unknown as GameData;
}

/** SETJ（v0.10.3 IP1。較正の探り用）: 鍵=JSON を ; 区切り（配列や object をまるごと替える。例 SETJ=stages.1.escorts=[...]）。base は書き換えない */
function withJsonSets(data: GameData, sets: string | undefined): GameData {
  if (!sets) return data;
  const raid = JSON.parse(JSON.stringify(data.raid)) as Record<string, unknown>;
  for (const kv of sets.split(';')) {
    const i = kv.indexOf('=');
    if (i < 0) throw new Error(`SETJ の ${kv} は 鍵=JSON`);
    const keys = kv.slice(0, i).split('.');
    let o = raid;
    for (const k of keys.slice(0, -1)) {
      if (typeof o[k] !== 'object' || o[k] === null) throw new Error(`SETJ の ${kv.slice(0, i)} は無い`);
      o = o[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1]!;
    if (!(last in o)) throw new Error(`SETJ の ${kv.slice(0, i)} は無い`);
    o[last] = JSON.parse(kv.slice(i + 1)) as unknown;
  }
  return { ...data, raid } as unknown as GameData;
}

const base = withJsonSets(withSets(gameData, env('SET')), env('SETJ'));
const gearEnv = env('GEAR');
const gear = gearEnv === 'none' ? [] : gearEnv ? raidEffectiveGear(base, gearEnv.split(',')) : raidSimGear(base);
// v0.10.4 S3: ENDLESS=1 は既定で sim.endless の補強（UPS=none で補強なし）
const upsEnv = env('UPS') ?? (env('ENDLESS') === '1' ? validateRaid(base).simEndless.upgrades.join(',') : '');
const ups = upsEnv === 'none' ? [] : raidUpgradeIds(base, upsEnv.split(','));
const data = applyRaidUpgrades(applyRaidGear(base, gear), ups);
const rules = validateRaid(data);
const setups = new Map<number, RaidSetup>();
const setupOf = (stage: number, d: GameData = data): RaidSetup => {
  if (d !== data) return buildRaidSetup(d, stage);
  let s = setups.get(stage);
  if (!s) setups.set(stage, (s = buildRaidSetup(data, stage, rules)));
  return s;
};
const pct = (x: number): string => (Number.isFinite(x) ? `${x.toFixed(1)}%` : '—');
const fx = (x: number, d: number): string => (Number.isFinite(x) ? x.toFixed(d) : '—');
const [fullSq, fullDd] = raidStandardForce(rules);

if (env('AIR') === '1') {
  const off = raidDataNoAir(data);
  const offRules = validateRaid(off);
  const offSetups = new Map<number, RaidSetup>();
  const offOf = (stage: number): RaidSetup => {
    let s = offSetups.get(stage);
    if (!s) offSetups.set(stage, (s = buildRaidSetup(off, stage, offRules)));
    return s;
  };
  const forces = (env('FORCES') ?? '4+2,8+3').split(',').map((f) => f.split('+').map(Number) as [number, number]);
  console.log(`[夜の水上機の効き N ${n}（seed ${seed0}〜${seed0 + n - 1}）]`);
  console.log(`${'行'.padEnd(20)}勝ち(なし→あり)     差      照明弾の夜 照明/夜 爆弾/夜 爆命%  爆沈%  回避%  発進/夜`);
  for (const stage of (env('STAGES') ?? `${rules.stages.length},${rules.stages.length + 1}`).split(',').map(Number)) {
    for (const doctrine of (env('DOCTRINES') ?? 'auto').split(',')) {
      for (const [sq, dd] of forces) {
        const force = raidForceOf(sq, dd, doctrine);
        let winA = 0;
        let winB = 0;
        let flareNights = 0;
        let flares = 0;
        let bombs = 0;
        let bombHits = 0;
        let sunk = 0;
        let boats = 0;
        let runs = 0;
        let dodges = 0;
        let launched = 0;
        for (let i = 0; i < n; i++) {
          if (runRaidNight(offOf(stage), force, seed0 + i).win) winA++;
          const t = runRaidNight(setupOf(stage), force, seed0 + i);
          if (t.win) winB++;
          const a = t.air;
          if (a === null) throw new Error(`${stage} 面に水上機が無い`);
          if (a.flares > 0) flareNights++;
          flares += a.flares;
          bombs += a.bombsDropped;
          bombHits += a.bombsHitting;
          sunk += a.boatsSunk;
          boats += t.boats;
          runs += a.runs;
          dodges += a.dodges;
          launched += a.launched;
        }
        const wa = (100 * winA) / n;
        const wb = (100 * winB) / n;
        console.log(
          `S${stage}:${doctrine}×${sq}+DD${dd}`.padEnd(21) + `${pct(wa)} → ${pct(wb)}`.padEnd(20) + `${(wb - wa).toFixed(1)}`.padEnd(8) + pct((100 * flareNights) / n).padEnd(11) + fx(flares / n, 2).padEnd(8) + fx(bombs / n, 2).padEnd(8) +
            pct((100 * bombHits) / Math.max(1, bombs)).padEnd(7) + pct((100 * sunk) / Math.max(1, boats)).padEnd(7) + pct((100 * dodges) / Math.max(1, runs)).padEnd(7) + fx(launched / n, 2),
        );
      }
    }
  }
} else if (env('ENDLESS') === '1') {
  // v0.10.4 S3: 11 面からの曲線（sim.endless の編成と方針。STAGES 既定 10〜18。TABLE=2 で E1〜E3 の ✓/✗ と md5。OUT/IN は下の表と同じ）
  const stages = (env('STAGES') ?? Array.from({ length: rules.endless.ships.steps.length + 1 }, (_, i) => rules.stages.length + i).join(',')).split(',').map(Number);
  const lines: string[] = [];
  const say = (x: string): void => {
    lines.push(x);
    console.log(x);
  };
  const cells = new Map<string, RaidCell>();
  const merged = env('IN')?.split(',');
  if (merged) {
    for (const file of merged) {
      const part = JSON.parse(readFileSync(file, 'utf8')) as { lines: string[]; cells: [string, RaidCell][] };
      part.lines.forEach((l, i) => (i === 0 && lines.length > 0 ? undefined : say(l)));
      for (const [id, c] of part.cells) cells.set(id, c);
    }
  } else {
    say(`[殴り込み 11 面からの曲線 N ${n}（seed ${seed0}〜${seed0 + n - 1}）・装備 ${gear.length > 0 ? gear.join('・') : 'なし'}・補強 ${ups.length > 0 ? ups.join('・') : 'なし'}${env('SET') ? ` SET ${env('SET')}` : ''}${env('SETJ') ? ' SETJ あり' : ''}]`);
    for (const stage of stages) {
      const setup = setupOf(stage);
      const sg = setup.stage;
      let mouths = 0;
      for (const m of sg.engagements) mouths += m;
      const bb = sg.kits.slice(1).filter((k) => k.enemyId.startsWith('ijn_battleship_')).length;
      const row = raidEndlessRow(rules, stage);
      const force = raidForceOf(row.squads, row.destroyers, row.doctrine);
      const ts: RaidTrial[] = [];
      for (let i = 0; i < n; i++) ts.push(runRaidNight(setup, force, seed0 + i));
      const c = raidCellOf(ts);
      cells.set(row.id, c);
      say(
        `${row.id.padEnd(22)} N ${String(c.n).padEnd(4)} 勝ち ${pct(c.winPct).padEnd(7)}旗命 ${fx(c.flagHitsMean, 2)}/${sg.kits[0]!.hitsToSink}`.padEnd(48) + ` 撃 ${fx(c.firedMean, 1)} 命中 ${pct(c.hitPct)} 壊 ${pct(c.firedMean > 0 ? (100 * c.shotDownMean) / c.firedMean : 0)}（撃ったうち） 艇沈 ${pct(c.boatsSunkPct)} 駆沈 ${fx(c.alliesSunkMean, 2)} 護沈 ${fx(c.escortsSunkMean, 2)}` +
          ` | 艦 ${sg.kits.length}（戦艦 ${bb}）口 ${mouths} 率 ${fx(sg.defense.killRatePerS, 4)}`,
      );
    }
    const out = env('OUT');
    if (out) writeFileSync(out, JSON.stringify({ lines, cells: [...cells.entries()] }));
  }
  if (env('TABLE') === '2') {
    // IN で合わせた時は表にある面、それ以外は頼んだ面（行が無ければ E0 の ✗）
    const have = merged ? [...new Set([...cells.keys()].map((id) => Number(id.slice(1, id.indexOf(':')))))].sort((x, y) => x - y) : stages;
    const checks = raidEndlessChecks(rules, cells, have);
    say(`11 面からの曲線（${merged ? '行ごとの N は上の表' : `N ${n}`}）:\n  ${checks.map((x) => `${x.id} ${x.text} ${x.ok ? '✓' : '✗'}`).join('\n  ')}`);
    const bad = checks.filter((x) => !x.ok);
    say(bad.length === 0 ? '11 面からの曲線: すべて ✓' : `11 面からの曲線: ✗ ${bad.length} 件（${bad.map((x) => x.id).join('・')}）`);
    console.log(`md5 ${createHash('md5').update(lines.join('\n')).digest('hex')}`);
    if (bad.length > 0) process.exitCode = 1;
  }
} else if (env('PERF') === '1') {
  const reps = Number(env('REPS') ?? 50);
  for (const [stage, sq, dd] of [[1, 1, 0], [rules.stages.length, fullSq, fullDd]] as const) {
    const t0 = performance.now();
    let steps = 0;
    for (let i = 0; i < reps; i++) steps += runRaidNight(setupOf(stage), raidForceOf(sq, dd), seed0 + i).steps;
    const ms = performance.now() - t0;
    console.log(`[殴り込み ${stage} 面・自動 ${sq} 隊＋駆逐艦 ${dd} × ${reps} 夜] 1 夜 ${(ms / reps).toFixed(1)} ms・1 ステップ ${((ms * 1000) / steps).toFixed(2)} μs（${steps} ステップ）`);
  }
} else if (env('DEFENSE') === '1') {
  // 魚雷への射撃の効き: 同じ seed の夜を射撃あり・なし（率 0）で回し、旗艦への命中の平均を比べる（当たるはずの魚雷のうち壊された割合の見積もり）
  const off = withSets(data, `${env('SET') ? `${env('SET')},` : ''}hrm:historical_mode.torpedo_defense.kill_rate_per_s=0`);
  console.log(`[魚雷への射撃の効き N ${n}（seed ${seed0}〜${seed0 + n - 1}）。旗命＝旗艦への命中の平均（勝った夜は沈む本数で止まる）]`);
  console.log(`${'行'.padEnd(26)}旗命(なし) 旗命(あり) 減り    壊(本/夜) 壊÷(壊＋命中) 勝ち(なし→あり)`);
  for (const stage of (env('STAGES') ?? '1').split(',').map(Number)) {
    for (const doctrine of (env('DOCTRINES') ?? 'assault,decoy_stealth,envelop').split(',')) {
      for (const [sq, dd] of [[1, 0], [fullSq, fullDd]] as const) {
        const force = raidForceOf(sq, dd, doctrine);
        const a: RaidTrial[] = [];
        const b: RaidTrial[] = [];
        for (let i = 0; i < n; i++) {
          a.push(runRaidNight(setupOf(stage, off), force, seed0 + i));
          b.push(runRaidNight(setupOf(stage), force, seed0 + i));
        }
        const ca = raidCellOf(a);
        const cb = raidCellOf(b);
        console.log(`S${stage}:${doctrine}×${sq}${dd ? `+DD${dd}` : ''}`.padEnd(27) + fx(ca.flagHitsMean, 2).padEnd(11) + fx(cb.flagHitsMean, 2).padEnd(11) + pct(100 * (1 - cb.flagHitsMean / ca.flagHitsMean)).padEnd(8) + fx(cb.shotDownMean, 2).padEnd(10) + pct(cb.shotDownPct).padEnd(14) + `${pct(ca.winPct)} → ${pct(cb.winPct)}`);
      }
    }
  }
} else {
  const stages = (env('STAGES') ?? `${rules.stages.map((s) => s.id).join(',')},${rules.stages.length + 1},${rules.stages.length + 3}`).split(',').map(Number);
  const only = env('ROWS')?.split(',');
  const lines: string[] = [];
  const say = (s: string): void => {
    lines.push(s);
    console.log(s);
  };
  const cells = new Map<string, RaidCell>();
  const merged = env('IN')?.split(',');
  if (merged) {
    // IN: 面ごとに並べて回した結果（OUT）を順に合わせる（行は同じ・md5 は合わせた行）
    for (const file of merged) {
      const part = JSON.parse(readFileSync(file, 'utf8')) as { lines: string[]; cells: [string, RaidCell][] };
      part.lines.forEach((l, i) => (i === 0 && lines.length > 0 ? undefined : say(l)));
      for (const [id, c] of part.cells) cells.set(id, c);
    }
  } else {
    say(`[殴り込み N ${n}（seed ${seed0}〜${seed0 + n - 1}）・装備 ${gear.length > 0 ? gear.join('・') : 'なし'}${ups.length > 0 ? `・補強 ${ups.join('・')}` : ''}${env('SET') ? ` SET ${env('SET')}` : ''}]`);
    for (const stage of stages) {
      const setup = setupOf(stage);
      const sg = setup.stage;
      const flag = sg.kits[0]!;
      say(`-- ${stage} 面: 旗艦 ${flag.enemyId}（沈む本数 ${flag.hitsToSink}）・護衛 ${sg.kits.length - 1} 隻・艦隊 ${fx(sg.fleetSpeedMps / 0.5144, 1)} kt・之字 ±${sg.zigzagDeg}°/${fx(sg.zigzagS, 1)} 秒・見張り ×${fx(sg.detectionMultiplier, 2)}・目標を持つ艦の見張り ×${sg.engagedLookoutFactor}・レーダー ${sg.radarShip >= 0 ? `${sg.radarRangeM} m` : 'なし'}・夜明け ${sg.durationS} 秒・魚雷への射撃 ${fx(sg.defense.killRatePerS, 4)}/秒（口 ${sg.engagements.join('/')}）`);
      say(`${'行'.padEnd(26)}勝ち    夜明け 撃尽   全滅   誘爆   旗命(p10-中-p90)  撃    命中%  壊(本・%)    艇沈%  駆沈  護沈  終秒  替`);
      let rows: RaidRow[] = raidRows(rules, stage, env('FULL') === '1' || stage > rules.stages.length);
      // FORCES（v0.10.3 IP1。例 FORCES=4+2,6+2,8+3）: 編成をこの並びに替える（買い足しの進みの表。DOCTRINES で方針を絞れる）
      const forcesEnv = env('FORCES');
      if (forcesEnv) {
        const ds = (env('DOCTRINES') ?? 'assault,decoy_stealth,envelop,waves,auto').split(',');
        rows = [];
        for (const d of ds) for (const f of forcesEnv.split(',')) {
          const [sq, dd] = f.split('+').map(Number) as [number, number | undefined];
          rows.push({ id: raidRowId(stage, d, sq, dd ?? 0), stage, squads: sq, destroyers: dd ?? 0, doctrine: d });
        }
      }
      if (only) rows = rows.filter((r) => only.some((o) => r.id.startsWith(o)));
      for (const r of rows) {
        const force = raidForceOf(r.squads, r.destroyers, r.doctrine);
        const ts: RaidTrial[] = [];
        for (let i = 0; i < n; i++) ts.push(runRaidNight(setup, force, seed0 + i));
        const c = raidCellOf(ts);
        cells.set(r.id, c);
        say(
          r.id.padEnd(27) + pct(c.winPct).padEnd(8) + pct(c.dawnPct).padEnd(7) + pct(c.spentPct).padEnd(7) + pct(c.wipedPct).padEnd(7) + pct(c.magazinePct).padEnd(7) +
            `${fx(c.flagHitsMean, 2)}(${c.flagHitsP10}-${c.flagHitsMed}-${c.flagHitsP90})`.padEnd(18) + fx(c.firedMean, 1).padEnd(6) + pct(c.hitPct).padEnd(7) + `${fx(c.shotDownMean, 2)}・${pct(c.shotDownPct)}`.padEnd(13) + pct(c.boatsSunkPct).padEnd(7) +
            fx(c.alliesSunkMean, 2).padEnd(6) + fx(c.escortsSunkMean, 2).padEnd(6) + fx(c.endMedS, 0).padEnd(6) + (r.doctrine === 'auto' ? pct(c.autoSwitchedPct) : ''),
        );
      }
    }
    const out = env('OUT');
    if (out) writeFileSync(out, JSON.stringify({ lines, cells: [...cells.entries()] }));
  }
  if (env('TABLE') === '2') {
    const have = [...new Set([...cells.keys()].map((id) => Number(id.slice(1, id.indexOf(':')))))].sort((x, y) => x - y);
    const checks = [...raidBandChecks(rules, cells), ...raidStageChecks(rules, cells, have)];
    say(`帯と狙い（N ${n}）:\n  ${checks.map((x) => `${x.id} ${x.text} ${x.ok ? '✓' : '✗'}`).join('\n  ')}`);
    const bad = checks.filter((x) => !x.ok);
    say(bad.length === 0 ? '帯と狙い: すべて ✓' : `帯と狙い: ✗ ${bad.length} 件（${bad.map((x) => x.id).join('・')}）`);
    console.log(`md5 ${createHash('md5').update(lines.join('\n')).digest('hex')}`);
    if (bad.length > 0) process.exitCode = 1;
  }
}

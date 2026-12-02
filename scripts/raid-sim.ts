// 殴り込みモードの模擬の表（v0.10.0 S0。CLAUDE.md §2「殴り込みモード」）。中身は src/core/raid-*.ts・src/systems/raid-setup.ts・raid-calibration.ts（tests/raid-sim-* と同じ）。
// TABLE=1（既定）: 行（編成と方針の組）ごとの表。TABLE=2: 表と帯の ✓/✗（data/raid.json の sim.bands と陽動の効き D1・D2・方針の違い P1〜P4。✗ があれば終了コード 1）と表の md5（回帰の印）。
// PERF=1: 1 ステップの node の秒（最大の編成 4 隊＋駆逐艦 2・REPS 夜）。
// 環境変数: N（1 行の夜。既定 400）・SEED（最初の seed。既定 1）・ROWS（行の id の , 区切り。既定は全部）・FORCE（「隊,駆逐艦,方針/方針…」の 1 行を足す。例 FORCE=3,1,decoy/stealth/assault）・
//   SET（data/raid.json の値の上書き。点で区切った鍵=値 を , 区切り。例 SET=enemy.zigzag_deg=30,policies.decoy.orbit_m=3000。較正の探り用＝検査 V-G は通る値だけ）。
// 列: 勝ち・夜明け・撃尽（撃ち尽くした）・全滅・誘爆（弾薬庫で勝った）・旗命（旗艦への命中の平均と p10-中-p90）・撃（撃った本数）・命中%・艇沈%・駆沈（味方の駆逐艦）・護沈（沈めた護衛）・終秒・
//   攻める隊（陽動の輪を回らなかった隊）1 隊あたりの 撃・命・沈、撃つ前に見つかった %、撃ち始めの距離の中央・陽動の隊 1 隊あたりの 沈・命。
// 実行: npx esbuild scripts/raid-sim.ts --bundle --platform=node --format=esm --outfile=<scratch>/raid-sim.mjs && TABLE=2 node <scratch>/raid-sim.mjs
import { createHash } from 'node:crypto';
import { gameData, type GameData } from '../src/config/game-data';
import { runRaidNight, type RaidTrial } from '../src/core/raid-sim';
import { raidCellOf, type RaidCell } from '../src/core/raid-sim-cell';
import { raidBandChecks, raidRows, type RaidRow } from '../src/systems/raid-calibration';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const env = (k: string): string | undefined => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
const n = Number(env('N') ?? 400);
const seed0 = Number(env('SEED') ?? 1);

/** SET の上書きを当てた data の写し（base は書き換えない） */
function withSets(data: GameData, sets: string | undefined): GameData {
  if (!sets) return data;
  const raid = JSON.parse(JSON.stringify(data.raid)) as Record<string, unknown>;
  for (const kv of sets.split(',')) {
    const [path, raw] = kv.split('=');
    if (!path || raw === undefined) throw new Error(`SET の ${kv} は 鍵=値`);
    const keys = path.split('.');
    let o = raid;
    for (const k of keys.slice(0, -1)) {
      if (typeof o[k] !== 'object' || o[k] === null) throw new Error(`SET の ${path} は raid.json に無い`);
      o = o[k] as Record<string, unknown>;
    }
    const last = keys[keys.length - 1]!;
    if (!(last in o)) throw new Error(`SET の ${path} は raid.json に無い`);
    o[last] = raw === 'null' ? null : raw === 'true' ? true : raw === 'false' ? false : Number.isNaN(Number(raw)) ? raw : Number(raw);
  }
  return { ...data, raid } as unknown as GameData;
}

const setup = buildRaidSetup(withSets(gameData, env('SET')));
const rules = setup.rules;
const pct = (x: number): string => (Number.isFinite(x) ? `${x.toFixed(1)}%` : '—');
const fx = (x: number, d: number): string => (Number.isFinite(x) ? x.toFixed(d) : '—');

if (env('PERF') === '1') {
  const reps = Number(env('REPS') ?? 50);
  for (const [sq, dd] of [[1, 0], [rules.player.squadsMax, rules.allies.destroyersMax]] as const) {
    const force = raidForceOf(rules, sq, dd);
    const t0 = performance.now();
    let steps = 0;
    for (let i = 0; i < reps; i++) steps += runRaidNight(setup, force, seed0 + i).steps;
    const ms = performance.now() - t0;
    console.log(`[殴り込み 自動 ${sq} 隊＋駆逐艦 ${dd} × ${reps} 夜] 1 夜 ${(ms / reps).toFixed(1)} ms・1 ステップ ${((ms * 1000) / steps).toFixed(2)} μs（${steps} ステップ）`);
  }
} else {
  let rows: RaidRow[] = raidRows(rules);
  const only = env('ROWS')?.split(',');
  if (only) rows = rows.filter((r) => only.some((o) => r.id === o || r.id.startsWith(`${o}:`)));
  const extra = env('FORCE')?.split(',');
  if (extra) rows.push({ id: `FORCE ${extra.join(',')}`, squads: Number(extra[0]), destroyers: Number(extra[1] ?? 0), policies: (extra[2] ?? 'auto').split('/') });
  const lines: string[] = [];
  const say = (s: string): void => {
    lines.push(s);
    console.log(s);
  };
  const e = rules.enemy;
  say(`[殴り込み N ${n}（seed ${seed0}〜${seed0 + n - 1}）${env('SET') ? ` SET ${env('SET')}` : ''}]`);
  say(`旗艦 ${e.flagship.enemyId}（沈む本数 ${setup.flagship.hitsToSink}）・護衛 ${e.escorts.length} 隻・艦隊 ${e.fleetSpeedKt} kt・之字 ±${e.zigzagDeg}°/${e.zigzagS} 秒・見張り ×${e.detectionMultiplier}・月 ${rules.sea.moon}・夜明け ${rules.sea.durationS} 秒・艇 ${rules.player.boatId}（魚雷 ${setup.torpedoCount} 本 ${rules.player.torpedoId}）`);
  say(`${'行'.padEnd(22)}勝ち    夜明け 撃尽   全滅   誘爆   旗命(p10-中-p90)  撃    命中%  艇沈%  駆沈  護沈  終秒  | 攻: 撃   命   沈   見つかる 距離  | 陽: 沈   命`);
  const cells = new Map<string, RaidCell>();
  for (const r of rows) {
    const force = raidForceOf(rules, r.squads, r.destroyers, r.policies);
    const ts: RaidTrial[] = [];
    for (let i = 0; i < n; i++) ts.push(runRaidNight(setup, force, seed0 + i));
    const c = raidCellOf(ts);
    cells.set(r.id, c);
    say(
      r.id.padEnd(23) + pct(c.winPct).padEnd(8) + pct(c.dawnPct).padEnd(7) + pct(c.spentPct).padEnd(7) + pct(c.wipedPct).padEnd(7) + pct(c.magazinePct).padEnd(7) +
        `${fx(c.flagHitsMean, 2)}(${c.flagHitsP10}-${c.flagHitsMed}-${c.flagHitsP90})`.padEnd(18) + fx(c.firedMean, 1).padEnd(6) + pct(c.hitPct).padEnd(7) + pct(c.boatsSunkPct).padEnd(7) +
        fx(c.alliesSunkMean, 2).padEnd(6) + fx(c.escortsSunkMean, 2).padEnd(6) + fx(c.endMedS, 0).padEnd(6) + '|     ' + fx(c.atkFiredMean, 1).padEnd(5) + fx(c.atkHitsMean, 2).padEnd(5) + fx(c.atkSunkMean, 2).padEnd(5) +
        pct(c.atkDetectedPct).padEnd(9) + fx(c.atkRangeMedM, 0).padEnd(6) + '|     ' + fx(c.decoySunkMean, 2).padEnd(5) + fx(c.decoyHitsMean, 2),
    );
  }
  if (env('TABLE') === '2') {
    const checks = raidBandChecks(rules, cells);
    say(`帯（N ${n}）:\n  ${checks.map((x) => `${x.id} ${x.text} ${x.ok ? '✓' : '✗'}`).join('\n  ')}`);
    const bad = checks.filter((x) => !x.ok);
    say(bad.length === 0 ? '帯: すべて ✓' : `帯: ✗ ${bad.length} 件`);
    console.log(`md5 ${createHash('md5').update(lines.join('\n')).digest('hex')}`);
    if (bad.length > 0) process.exitCode = 1;
  }
}

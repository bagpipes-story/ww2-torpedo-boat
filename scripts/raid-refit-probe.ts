// v0.13.1 S2 の探り（改装の段の効き）。実行: npx esbuild scripts/raid-refit-probe.ts --bundle --platform=node --format=esm --outfile=<scratch>/probe.mjs && STAGES=1,10,14 TIERS=0,0,0,0 node <scratch>/probe.mjs
// STAGES（面の , 区切り）・TIERS（味方の艦ごとの段 0〜4 の , 区切り。空で艦なし）・SQ（隊の数・既定 8）・N（夜の数・既定 100）・SET（raid.json の上書き＝鍵=値 の , 区切り）
import { gameData, type GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { applyRaidGear, applyRaidUpgrades, raidSimGear, raidUpgradeIds } from '../src/config/raid-loadout';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RAID_END_NONE, RAID_END_WIN } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

const env = (k: string): string | undefined => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : undefined);
function withSets(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const raid = JSON.parse(JSON.stringify(d.raid)) as Record<string, unknown>;
  for (const kv of sets.split(',')) {
    const [p, v] = kv.split('=');
    const ks = p!.split('.');
    let o = raid as Record<string, unknown>;
    for (const k of ks.slice(0, -1)) o = o[k] as Record<string, unknown>;
    o[ks[ks.length - 1]!] = Number(v);
  }
  return { ...d, raid } as unknown as GameData;
}
function withJson(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const raid = JSON.parse(JSON.stringify(d.raid)) as Record<string, unknown>;
  for (const kv of sets.split(';')) {
    const i = kv.indexOf('=');
    const ks = kv.slice(0, i).split('.');
    let o = raid as Record<string, unknown>;
    for (const k of ks.slice(0, -1)) o = o[k] as Record<string, unknown>;
    o[ks[ks.length - 1]!] = JSON.parse(kv.slice(i + 1));
  }
  return { ...d, raid } as unknown as GameData;
}
function withEnemies(d: GameData, sets: string | undefined): GameData {
  if (!sets) return d;
  const enemies = JSON.parse(JSON.stringify(d.enemies)) as { enemies: Record<string, unknown>[] };
  for (const kv of sets.split(',')) {
    const [p, v] = kv.split('=');
    const ks = p!.split('.');
    let o = enemies.enemies.find((e) => e['id'] === ks[0]) as Record<string, unknown>;
    for (const k of ks.slice(1, -1)) o = o[k] as Record<string, unknown>;
    o[ks[ks.length - 1]!] = Number(v);
  }
  return { ...d, enemies } as unknown as GameData;
}
const base = withEnemies(withJson(withSets(gameData, env('SET')), env('SETJ')), env('SETE'));
const ups = raidUpgradeIds(base, (env('UPS') ?? 'raid_dd_far,raid_dd_repair').split(','));
const data = applyRaidUpgrades(applyRaidGear(base, raidSimGear(base)), ups);
const rules = validateRaid(data);
const stages = (env('STAGES') ?? '1,10,14').split(',').map(Number);
const tiers = (process.env['TIERS'] ?? '0,0,0,0').split(',').filter((x) => x !== '').map(Number);
const sq = Number(env('SQ') ?? 8);
const n = Number(env('N') ?? 100);
for (const st of stages) {
  const setup = buildRaidSetup(data, st, rules);
  const force = raidForceOf(sq, tiers.length, env('DOC') ?? 'auto', tiers.map((_, i) => i + 1), tiers);
  let win = 0, gunT = 0, allySunk = 0, endS = 0, runs = 0, escorts = 0, hits = 0, boatsSunk = 0, bombHits = 0;
  for (let i = 0; i < n; i++) {
    const w = createRaidWorld(setup, force, 1 + i);
    while (stepRaidWorld(w) === RAID_END_NONE);
    if (w.end === RAID_END_WIN) win++;
    gunT += w.flagGunTorpedoes;
    endS += w.endS;
    escorts += w.escortsSunk;
    hits += w.flagshipHits;
    for (const a of w.allies) if (!a.afloat) allySunk++;
    for (const b of w.boats) if (!b.afloat) boatsSunk++;
    runs += w.cats?.runs ?? 0;
    bombHits += w.cats?.bombHits ?? 0;
  }
  console.log(`stage ${st} tiers [${tiers.join(',')}] sq ${sq}: win ${((100 * win) / n).toFixed(1)}% · flag torp hits ${(hits / n).toFixed(1)} + gun ${(gunT / n).toFixed(2)} (need ${setup.stage.kits[0]!.hitsToSink}) · escorts sunk ${(escorts / n).toFixed(2)} · allies sunk ${(allySunk / n).toFixed(2)}/${tiers.length} · boats sunk ${(boatsSunk / n).toFixed(1)} · end ${(endS / n).toFixed(0)} s · cat runs ${(runs / n).toFixed(1)} bomb hits ${(bombHits / n).toFixed(2)}`);
}

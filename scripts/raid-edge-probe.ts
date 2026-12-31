// 殴り込みの「縁を押し続ける」の探り（v0.13.20 IP1。ユーザーの感想 2026-12-31「味方の艦艇が壁にしばらくぶつかり続けます」）: 艦・艇ごとに、縁に止められたまま外へ向いている秒を数える。
// 実行: npx esbuild scripts/raid-edge-probe.ts --bundle --platform=node --format=esm --outfile=<scratch>/edge.mjs && STAGES=1,10 TIERS=0,0,0,0 WIDTH=18000 node <scratch>/edge.mjs
// STAGES・TIERS（段 0〜4 の , 区切り。空で艦なし）・SQ（隊・既定 8）・N（夜・既定 60）・DOC（既定 auto）・WIDTH（海の幅 m。出発点は真ん中に寄せたまま。既定は data のまま）・SET（raid.json の上書き 鍵=値）
// 列: 勝ち %・終秒・味方の艦の縁の秒（1 隻 1 夜の平均・最長の続き・10 秒以上続いた隻の %）・縁から 300 m の内の時間 %・敵の艦の同じ物・艇の同じ物
import { gameData, type GameData } from '../src/config/game-data';
import { validateRaid } from '../src/config/raid-data';
import { applyRaidGear, applyRaidUpgrades, raidSimGear, raidUpgradeIds } from '../src/config/raid-loadout';
import { createRaidWorld, stepRaidWorld } from '../src/core/raid-world';
import { RAID_END_NONE, RAID_END_WIN } from '../src/core/raid-types';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

type Rec = Record<string, unknown>;
const env = (k: string): string | undefined => (process.env[k] ? process.env[k] : undefined);
const raid = JSON.parse(JSON.stringify(gameData.raid)) as { sea: { width_m: number }; player: { start_x_m: number[] }; allies: { start_x_m: number[] }; enemy: { start: { x_m: number } } };
const wide = Number(env('WIDTH') ?? raid.sea.width_m);
const shift = (wide - raid.sea.width_m) / 2;
raid.sea.width_m = wide;
raid.player.start_x_m = raid.player.start_x_m.map((x) => x + shift);
raid.allies.start_x_m = raid.allies.start_x_m.map((x) => x + shift);
raid.enemy.start.x_m += shift;
for (const kv of (env('SET') ?? '').split(',').filter(Boolean)) {
  const [p, v] = kv.split('=');
  const ks = p!.split('.');
  let o = raid as unknown as Rec;
  for (const k of ks.slice(0, -1)) o = o[k] as Rec;
  o[ks[ks.length - 1]!] = Number(v);
}
const base = { ...gameData, raid } as unknown as GameData;
const data = applyRaidUpgrades(applyRaidGear(base, raidSimGear(base)), raidUpgradeIds(base, (env('UPS') ?? 'raid_dd_far,raid_dd_repair').split(',')));
const rules = validateRaid(data);
const tiers = (process.env['TIERS'] ?? '0,0,0,0').split(',').filter((x) => x !== '').map(Number);
const n = Number(env('N') ?? 60);

class Rub {
  private readonly run = new Map<string, number>();
  private readonly max = new Map<string, number>();
  units = 0; pressS = 0; longest = 0; long10 = 0; near = 0; steps = 0;
  see(id: string, x: number, y: number, h: number, m: number, w: number, hh: number, dt: number): void {
    this.steps++;
    const r = (h * Math.PI) / 180;
    const vx = Math.sin(r);
    const vy = -Math.cos(r);
    const out = Math.max(x <= m + 1 ? -vx : -1, x >= w - m - 1 ? vx : -1, y <= m + 1 ? -vy : -1, y >= hh - m - 1 ? vy : -1);
    if (Math.min(x, w - x, y, hh - y) < m + 300) this.near++;
    const t = out > 0.09 ? (this.run.get(id) ?? 0) + dt : 0;
    if (out > 0.09) this.pressS += dt;
    this.run.set(id, t);
    if (t > (this.max.get(id) ?? 0)) this.max.set(id, t);
  }
  night(count: number): void {
    this.units += count;
    for (const v of this.max.values()) {
      if (v > this.longest) this.longest = v;
      if (v >= 10) this.long10++;
    }
    this.run.clear();
    this.max.clear();
  }
  row(): string {
    return `${(this.pressS / this.units).toFixed(1)}s max${this.longest.toFixed(0)} >10s ${((100 * this.long10) / this.units).toFixed(0)}% near${((100 * this.near) / Math.max(1, this.steps)).toFixed(0)}%`;
  }
}
for (const st of (env('STAGES') ?? '1,10').split(',').map(Number)) {
  const setup = buildRaidSetup(data, st, rules);
  const force = raidForceOf(Number(env('SQ') ?? 8), tiers.length, env('DOC') ?? 'auto', tiers.map((_, i) => i + 1), tiers);
  const ally = new Rub();
  const foe = new Rub();
  const boat = new Rub();
  let win = 0;
  let endS = 0;
  const why = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const w = createRaidWorld(setup, force, 1 + i);
    const { width, height } = setup.bounds;
    while (stepRaidWorld(w) === RAID_END_NONE) {
      if (env('WHY')) {
        for (const a of w.allies) {
          const m = a.kit.boundsMarginM + 1;
          const r = (a.state.headingDeg * Math.PI) / 180;
          if (!a.afloat || a.gone) continue;
          const side = a.state.x <= m && Math.sin(r) < -0.09 ? 'W' : a.state.x >= width - m && Math.sin(r) > 0.09 ? 'E' : a.state.y <= m && Math.cos(r) > 0.09 ? 'N' : a.state.y >= height - m && Math.cos(r) < -0.09 ? 'S' : '';
          if (side === '') continue;
          const k = `t${a.tier}${a.tenderAttack ? '*' : ''}${side}${w.boats.some((b) => b.afloat && !b.gone) ? '' : ' after'}`;
          why.set(k, (why.get(k) ?? 0) + setup.stepS);
        }
      }
      for (const a of w.allies) if (a.afloat && !a.gone) ally.see(`a${a.unit}`, a.state.x, a.state.y, a.state.headingDeg, a.kit.boundsMarginM, width, height, setup.stepS);
      for (const s of w.ships) if (!s.sinking) foe.see(`s${s.index}`, s.state.x, s.state.y, s.state.headingDeg, s.kit.boundsMarginM, width, height, setup.stepS);
      for (const b of w.boats) if (b.afloat && !b.gone) boat.see(`b${b.unit}`, b.state.x, b.state.y, b.state.headingDeg, setup.boatMarginM, width, height, setup.stepS);
    }
    if (w.end === RAID_END_WIN) win++;
    endS += w.endS;
    ally.night(w.allies.length);
    foe.night(w.ships.length);
    boat.night(w.boats.length);
  }
  console.log(`S${st} w${wide} [${tiers.join('')}] win ${((100 * win) / n).toFixed(1)} end ${(endS / n).toFixed(0)}s | ally ${tiers.length ? ally.row() : '-'}${env('WHY') ? ` {${[...why].map(([k, v]) => `${k} ${v.toFixed(0)}s`).join(', ')}}` : ''} | foe ${foe.row()} | boat ${boat.row()}`);
}

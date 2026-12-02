// 輸送船の近くの機銃（v0.9.1 IP2。enemies.json の ijn_transport の close_guns・config/transport-mg-data）の強さを測るオフライン模擬（Phaser 非依存。src/core と data だけ）:
// 自艇（BOAT、既定 us_elco80）が輸送船の舷側 d m に止まり（見つけられていて煙幕なし＝照らされていなくても撃つ）、SECS（既定 50）体感秒のあいだ近くの機銃に撃たれる。
// 砲は凍結でない core/gunnery の updateGuns（世界の EnemyFire と同じ。見越し・散布・着弾・水柱の半径）、被害は applyShellHit と stepDamage（火災は消さない＝重い側。
// 消す人は火災 1 回で約 2 HP）。乗員の死傷は HP 10 ごとに 1 名（boats.json の casualties_per_hp）。出すのは距離ごとの HP の減り（平均・10〜90%）・死傷・火災・機関・沈んだ夜。SEEDS（既定 1000）回。
// 実行: npx esbuild scripts/transport-mg-sim.ts --bundle --platform=node --format=esm --outfile=/tmp/tmg-sim.mjs && node /tmp/tmg-sim.mjs
import { gameData } from '../src/config/game-data';
import { getTransportCloseGuns } from '../src/config/transport-mg-data';
import type { BoatState } from '../src/core/boat-motion';
import { applyShellHit, createDamageState, createGunneryState, stepDamage, updateGuns, type GunneryParams, type HitOutcome } from '../src/core/gunnery';
import { SeededRng } from '../src/core/rng';
import { buildWorldSetup } from '../src/systems/world-setup';

const SEEDS = Number(process.env['SEEDS'] ?? 1000);
const SECS = Number(process.env['SECS'] ?? 50);
const s = buildWorldSetup(gameData, 'us_02');
const close = getTransportCloseGuns(gameData, 'ijn_transport');
const GP: GunneryParams = { ...s.transport!.gunnery, guns: close };
const DT = 1 / 60;
const CAS = 0.1;
console.log(`close_guns ${JSON.stringify(close.map((g) => [g.id, g.count, g.roundsPerMinPerGun, g.damage, g.dispersionM, g.effectiveM]))} ・ 艇の船体の半分 ${s.boatHalfLengthM} × ${s.boatHalfBeamM} m ・ ${SECS} 秒 ・ SEEDS ${SEEDS}`);
console.log('距離  HP減 平均  10%  90%  死傷 平均  火災%  機関%  沈んだ%  発  命中%');
for (const d of [100, 200, 250, 300, 350]) {
  const loss: number[] = [];
  let fires = 0, engines = 0, sunk = 0, shots = 0, hits = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rng = new SeededRng((seed + 1) >>> 0);
    const g = createGunneryState(GP, 64, 90);
    const dmg = createDamageState(s.damageParams);
    const boat: BoatState = { x: 0, y: 0, headingDeg: 90, speedMps: 0 };
    const ship: BoatState = { x: 0, y: -d, headingDeg: 90, speedMps: 0 };
    const out: HitOutcome = { destroyed: false, startedFire: false, engineHit: false };
    let fired = false, eng = false;
    const ev = {
      onFire: () => { shots++; },
      onImpact: (gi: number, _x: number, _y: number, hit: boolean) => {
        if (!hit || dmg.hp <= 0) return;
        hits++;
        applyShellHit(dmg, GP.guns[gi]!, s.damageParams, rng, out);
        if (out.startedFire) fired = true;
        if (out.engineHit) eng = true;
      },
    };
    for (let t = 0; t < SECS && dmg.hp > 0; t += DT) {
      updateGuns(g, ship, boat, true, s.boatHalfLengthM, s.boatHalfBeamM, GP, rng, DT, DT * s.timeScale, ev, true);
      stepDamage(dmg, s.damageParams, DT);
    }
    loss.push(s.damageParams.maxHp - dmg.hp);
    if (fired) fires++;
    if (eng) engines++;
    if (dmg.hp <= 0) sunk++;
  }
  loss.sort((a, b) => a - b);
  const m = loss.reduce((a, b) => a + b, 0) / loss.length;
  const p = (q: number): number => loss[Math.floor(q * loss.length)]!;
  console.log(`${String(d).padStart(4)}  ${m.toFixed(1).padStart(8)} ${p(0.1).toFixed(0).padStart(4)} ${p(0.9).toFixed(0).padStart(4)}  ${(m * CAS).toFixed(1).padStart(8)}  ${((100 * fires) / SEEDS).toFixed(0).padStart(5)}  ${((100 * engines) / SEEDS).toFixed(0).padStart(5)}  ${((100 * sunk) / SEEDS).toFixed(1).padStart(6)}  ${(shots / SEEDS).toFixed(0).padStart(3)}  ${((100 * hits) / Math.max(1, shots)).toFixed(0).padStart(4)}`);
}

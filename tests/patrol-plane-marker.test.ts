// v0.6.7 レビューの直し（ux:ux-2・ux:ux-5）: 夜の哨戒機の任務の「敵機 N m」の矢印。
// ux-2: 付近の捜索の 900 m・接近の始まりの 4200 m（v0.6.7 実機 1 回目に 6000 m から）・出撃の旋回の 600 m のちょうどの半径で hypot が 1 ulp 上に出て、切り上げのラベルが「1000 m」と行き来した（8 秒で 168 回の setText）→ µm に丸める。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AircraftPose } from '../src/core/friendly';
import { PA_ORBIT, PA_PASS, createPatrolAir, patrolPose } from '../src/core/patrol-air';
import { snappedDistM } from '../src/ui/edge-marker-screen';
import { S02 } from './patrol-world-kit';

const G = S02.patrolAir!.gate;
const STEP = 100;
const label = (d: number): number => Math.ceil(d / STEP) * STEP;

describe('ラベルの距離（snappedDistM。ux:ux-2）', () => {
  it('ちょうどの半径（900・4200・600 m）では、どの方位でもラベルは半径のまま（丸めない hypot は 1 ulp 上で 100 m 上に跳ぶ方位がある）', () => {
    for (const r of [G.nearM, G.wakeDetectM, S02.patrolAir!.sortie.runRadiusM]) {
      let raw = 0;
      for (let i = 0; i < 3600; i++) {
        const b = (i / 10) * (Math.PI / 180);
        const dx = r * Math.sin(b);
        const dy = -r * Math.cos(b);
        if (label(Math.hypot(dx, dy)) !== r) raw++;
        expect(label(snappedDistM(dx, dy)), `${r} m ${i / 10}°`).toBe(r);
      }
      expect(raw, `${r} m`).toBeGreaterThan(100); // 直す前の跳び（レビューの 706・683・476 / 3600 と同じ桁）
    }
  });
  it('本物の門番の付近の捜索 8 秒（60 fps・隊形のずれ −10°）で、1 番機のラベルは 900 m のまま 1 度も変わらない', () => {
    const s = createPatrolAir();
    const out: AircraftPose = { dx: 0, dy: 0, headingDeg: 0, alpha: 0 };
    s.phase = PA_ORBIT;
    s.r = G.nearM;
    s.bearingDeg = 146;
    const labels = new Set<number>();
    for (let i = 0; i <= 8 * 60; i++) {
      s.bearingDeg = (146 + G.orbitDegPerS * (i / 60)) % 360;
      const q = patrolPose(s, G, S02.patrolAir!.sortie.spawnOffsetsDeg[0]!, out);
      labels.add(label(snappedDistM(q.dx, q.dy)));
    }
    expect([...labels]).toEqual([900]);
    // 接近の始まり（r ちょうど 4200）も 2 行目と同じ 4200 m
    s.phase = PA_PASS;
    s.r = G.wakeDetectM;
    const q = patrolPose(s, G, -10, out);
    expect(label(snappedDistM(q.dx, q.dy))).toBe(4200);
    // 半径の内側の普通の距離は丸めても同じ刻み
    expect(label(snappedDistM(300, 400))).toBe(500);
    expect(label(snappedDistM(1234.5, 0))).toBe(1300);
  });
});

describe('配線（ui/hud-markers のソース）', () => {
  it('µm に丸めた距離を渡すのは夜の哨戒機の任務だけ', () => {
    expect(readFileSync('src/ui/hud-markers.ts', 'utf8')).toContain('t.patrol.enabled && near ? snappedDistM(t.planeDx, t.planeDy) : undefined');
  });
});

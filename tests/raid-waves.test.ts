// 殴り込みモード（v0.13.13）の波状攻撃＝縦深の波（core/raid-waves）: 波の割り振り・波の間・前の波の煙の幕・待ちぼうけ・待つ間に照らされる・前の波が沈む・軸・謎の U ターン・人の乗り降り・方針の切り替え・夜明けの近い面。
import { describe, expect, it } from 'vitest';
import { RAID_ROLE_FLANK, RAID_ROLE_STEALTH, RAID_ROLE_WAVE, raidDoctrineIndex } from '../src/core/raid-data';
import { raidSetDoctrine } from '../src/core/raid-doctrine';
import { RAID_END_NONE, RAID_END_WIPED, RAID_FLAGSHIP, RAID_PH_APPROACH, RAID_PH_ATTACK, RAID_PH_RUN_IN, RAID_PH_WITHDRAW, type RaidSquad, type RaidWorld } from '../src/core/raid-types';
import { raidSetManual, raidSinkBoat, raidSquadActive, raidSquadTorpedoes } from '../src/core/raid-units';
import { bearingDeg } from '../src/core/ship-ai';
import { wrapDeg180 } from '../src/core/units';
import { RAID_SETUP, raidRun, raidSetup, raidWorld } from './raid-kit';

const wv = RAID_SETUP.rules.doctrines.waves;
const sizes = (w: RaidWorld): number[] => {
  const n: number[] = [];
  for (const q of w.squads) n[q.wave] = (n[q.wave] ?? 0) + 1;
  return n;
};
const finite = (w: RaidWorld): boolean => w.boats.every((b) => Number.isFinite(b.state.x) && Number.isFinite(b.state.y) && Number.isFinite(b.state.headingDeg));

describe('波の割り振り', () => {
  it('波の数は隊 ÷ wave_size の切り上げで 2 隊以上なら 2 つ以上・近い隊ほど前の波・後ろの波は左右へ spread_deg おき', () => {
    expect(wv.waveSize).toBe(3);
    for (const [n, want] of [[2, [1, 1]], [3, [2, 1]], [4, [2, 2]], [5, [3, 2]], [6, [3, 3]], [7, [3, 3, 1]], [8, [3, 3, 2]]] as const) {
      const w = raidWorld(n, 0, 'waves', 1);
      raidRun(w, 0.1);
      expect(w.squads.every((q) => q.role === RAID_ROLE_WAVE)).toBe(true);
      expect(sizes(w), `${n} 隊`).toEqual(want);
      if (n < 6) continue;
      const side = w.squads.filter((q) => q.wave === 1).map((q) => wrapDeg180(q.sideDeg - w.waveAxisDeg)).sort((a, b) => a - b);
      expect(side.map((x) => Math.round(x))).toEqual([-wv.spreadDeg, 0, wv.spreadDeg]);
    }
    // 1 隊だけの夜は重ねる波が無い＝奇襲（陽動＋奇襲の 1 隊と同じ）
    const one = raidWorld(1, 0, 'waves', 1);
    raidRun(one, 0.1);
    expect(one.squads[0]!.role).toBe(RAID_ROLE_STEALTH);
  });
});

describe('波の間と煙の幕', () => {
  it('前の波は遠め・後ろの波は近くで撃ち、波どうしは interval_s ほど離れ、波の中はほぼ同時。回り込まない（撃つ方位は味方の側から 90° の内）', () => {
    let within = 0;
    let gaps = 0;
    let nights = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = raidWorld(8, 3, 'waves', seed, raidSetup(5));
      const off = new Map<number, number>();
      let curtain = 0;
      raidRun(w, 200, () => {
        const f = w.ships[RAID_FLAGSHIP]!.state;
        for (const q of w.squads) {
          if (q.leader < 0) continue;
          const b = q.boats[q.leader]!.state;
          if (q.phase === RAID_PH_ATTACK && !off.has(q.index)) off.set(q.index, Math.abs(wrapDeg180(bearingDeg(f.x, f.y, b.x, b.y) - w.waveAxisDeg)));
          // 前の波は撃った後、旗艦から遠ざかる針路でなく横切る（煙を張りながら）
          if (q.wave === 0 && q.phase === RAID_PH_WITHDRAW && w.nowS - q.firstFireS > 2 && w.nowS - q.firstFireS < wv.crossS && q.smokeLive) {
            if (Math.abs(wrapDeg180(b.headingDeg - bearingDeg(f.x, f.y, b.x, b.y))) > 60) curtain++;
          }
        }
      });
      const first = (k: number): number[] => w.squads.filter((q) => q.wave === k && q.firstFireS >= 0).map((q) => q.firstFireS);
      for (const q of w.squads) if (q.firstFireS >= 0) expect(q.firstFireRangeM, `seed ${seed}`).toBeLessThanOrEqual(q.wave === 0 ? wv.frontFireRangeM : wv.fireRangeM);
      for (const o of off.values()) expect(o, `seed ${seed}`).toBeLessThan(100);
      expect(curtain, `seed ${seed}`).toBeGreaterThan(0);
      if (first(0).length === 0 || first(1).length === 0) continue;
      nights++;
      gaps += Math.min(...first(1)) - Math.min(...first(0));
      within += Math.max(...first(0)) - Math.min(...first(0));
    }
    expect(nights).toBeGreaterThan(8);
    expect(gaps / nights).toBeGreaterThan(wv.intervalS * 0.7);
    expect(gaps / nights).toBeLessThan(wv.intervalS * 1.5);
    expect(within / nights).toBeLessThan(wv.intervalS / 2);
  }, 120_000);

  it('前の波の煙は寄った道の筋でなく、旗艦の前を横切る 1 枚の幕（v0.13.14）: 煙は撃った後だけ・煙の間に大きなすき間なし・旗艦から見て奥行きより横に長い', () => {
    const spans: number[][] = [];
    for (const seed of [1, 2, 3]) {
      const w = raidWorld(8, 3, 'waves', seed, raidSetup(5));
      raidRun(w, 200, () => {
        for (const q of w.squads) if (q.wave === 0 && q.phase <= RAID_PH_ATTACK) expect(q.smokeLive, `seed ${seed} 第 ${q.index + 1} 隊`).toBe(false);
        const front = w.squads.filter((q) => q.wave === 0 && q.leader >= 0 && q.firstFireS >= 0);
        if (front.length < 3 || w.nowS - Math.max(...front.map((q) => q.firstFireS)) < wv.crossS + 1 || front.some((q) => q.phase !== RAID_PH_WITHDRAW)) return;
        const f = w.ships[RAID_FLAGSHIP]!.state;
        const a = (w.waveAxisDeg * Math.PI) / 180;
        const pts = front.flatMap((q) => q.smoke.puffs.filter((p) => p.active)).map((p) => ({ across: (p.x - f.x) * Math.cos(a) + (p.y - f.y) * Math.sin(a), deep: (p.x - f.x) * Math.sin(a) - (p.y - f.y) * Math.cos(a) }));
        const across = pts.map((p) => p.across).sort((x, y) => x - y);
        const deep = pts.map((p) => p.deep);
        const width = across[across.length - 1]! - across[0]!;
        spans.push([width, Math.max(...deep) - Math.min(...deep), Math.max(...across.slice(1).map((x, i) => x - across[i]!))]);
        w.end = RAID_END_WIPED; // ここで見終わり
      });
    }
    expect(spans.length).toBe(3);
    for (const [width, depth, gap] of spans) {
      expect(width).toBeGreaterThan(1000);
      expect(width).toBeGreaterThan(depth! * 1.5);
      expect(gap).toBeLessThan(RAID_SETUP.smoke.puffRadiusM * 4); // 煙の中心どうし（すき間は煙 1 つぶんまで）
    }
  }, 60_000);

  it('前の波は撃った後みな同じ向きへ転舵する（1 枚の煙の幕）・乱数は強襲と同じ系列だけ（同じ seed は同じ夜）', () => {
    const a = raidWorld(8, 0, 'waves', 3);
    const b = raidWorld(8, 0, 'waves', 3);
    raidRun(a, 420);
    raidRun(b, 420);
    expect([a.nowS, a.torpedoHits, a.torpedoesFired]).toEqual([b.nowS, b.torpedoHits, b.torpedoesFired]);
    expect(Math.abs(a.waveTurnSign)).toBe(1);
  });
});

describe('どの編成・どの面でも魚雷を持ったまま待ちぼうけにならず、謎の U ターンも無い', () => {
  it('1〜8 隊 × 1・4（夜明けまで 111 秒）・5・10 面（レーダー）: 夜明けに浮いている隊は撃っている・灯りの外で寄る隊が 6 秒の内に艇首を 150° 返さない・位置は数', () => {
    let turns = 0;
    for (const stage of [1, 4, 5, 10]) {
      const su = raidSetup(stage);
      for (let n = 1; n <= 8; n++) {
        const seed = stage * 10 + n;
        const w = raidWorld(n, n % 4, 'waves', seed, su);
        const hist: number[][] = w.squads.map(() => []);
        const every = 6;
        raidRun(w, su.stage.durationS + 1, () => {
          if (w.steps % every !== 0) return;
          for (const q of w.squads) {
            const h = hist[q.index]!;
            if (q.leader < 0 || q.lit || q.phase >= RAID_PH_ATTACK || q.boats[q.leader]!.state.speedMps < 1) {
              h.length = 0;
              continue;
            }
            const hd = q.boats[q.leader]!.state.headingDeg;
            if (h.some((x) => Math.abs(wrapDeg180(x - hd)) >= 150)) {
              turns++;
              h.length = 0;
            }
            h.push(hd);
            if (h.length > 6 / (su.stepS * every)) h.shift();
          }
        });
        expect(w.end).not.toBe(RAID_END_NONE);
        expect(finite(w), `${stage} 面 ${n} 隊`).toBe(true);
        if (w.dawn) for (const q of w.squads) if (raidSquadActive(q) > 0) expect(q.fired, `${stage} 面 ${n} 隊 第 ${q.index + 1} 隊`).toBeGreaterThan(0);
      }
    }
    expect(turns).toBe(0);
  }, 240_000);
});

describe('待つ波の守り', () => {
  /** 後ろの波がまだ待っている秒（前の波が撃つ前） */
  const waitingRear = (w: RaidWorld): RaidSquad[] => w.squads.filter((q) => q.wave > 0 && q.phase === RAID_PH_APPROACH && q.leader >= 0);

  it('待つ間に照らされた隊は、止まって撃たれずにすぐ全速で出る', () => {
    const w = raidWorld(8, 0, 'waves', 1);
    raidRun(w, 10);
    const q = waitingRear(w)[0]!;
    expect(q.released).toBe(false);
    q.lit = true;
    raidRun(w, 0.02);
    expect(q.phase).toBe(RAID_PH_RUN_IN);
    expect(waitingRear(w).length).toBeGreaterThan(0); // ほかの待つ隊は合図のまま
  });

  it('前の波が沈んでも、後ろの波は待ちぼうけにならずに撃つ', () => {
    for (const seed of [1, 2, 3]) {
      const w = raidWorld(6, 0, 'waves', seed);
      raidRun(w, 8);
      for (const q of w.squads) if (q.wave === 0) for (const b of q.boats) raidSinkBoat(w, b);
      raidRun(w, 120);
      const rear = w.squads.filter((q) => q.wave === 1);
      expect(rear.length).toBe(3);
      expect(rear.some((q) => q.firstFireS >= 0), `seed ${seed}`).toBe(true);
      for (const q of rear) if (raidSquadActive(q) > 0) expect(q.fired, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('軸: 1 隊が加わる（人が降りる）だけなら待つほかの波の軸は回らない・方針を替えて始めるならその時の味方の側へ取り直す', () => {
    const w = raidWorld(8, 0, 'waves', 2);
    raidRun(w, 5);
    const axis = w.waveAxisDeg;
    const q = waitingRear(w)[0]!;
    raidSetManual(w, q.index, true);
    raidRun(w, 1);
    raidSetManual(w, q.index, false);
    raidRun(w, 0.1);
    expect(q.wave).toBeGreaterThanOrEqual(0);
    expect(w.waveAxisDeg).toBe(axis);
    // 同じ方針を選び直しても（自動 → 波状攻撃など）波も軸も替わらない
    const waves = w.squads.map((x) => x.wave);
    raidSetDoctrine(w, raidDoctrineIndex('waves'));
    raidRun(w, 0.1);
    expect(w.squads.map((x) => x.wave)).toEqual(waves);
    expect(w.waveAxisDeg).toBe(axis);
    const e = raidWorld(4, 0, 'envelop', 2);
    raidRun(e, 40);
    raidSetDoctrine(e, raidDoctrineIndex('waves'));
    raidRun(e, 0.02);
    const f = e.ships[RAID_FLAGSHIP]!.state;
    const mine = e.squads.filter((x) => x.role === RAID_ROLE_WAVE && x.wave >= 0);
    expect(mine.length).toBeGreaterThan(1);
    let x = 0;
    let y = 0;
    for (const m of mine) {
      x += m.boats[m.leader]!.state.x / mine.length;
      y += m.boats[m.leader]!.state.y / mine.length;
    }
    expect(Math.abs(wrapDeg180(bearingDeg(f.x, f.y, x, y) - e.waveAxisDeg))).toBeLessThan(1);
  });
});

describe('人の乗り降りと方針の切り替え', () => {
  const pendingSide = (q: RaidSquad): boolean => q.wave >= 0 && Number.isFinite(q.sideDeg);

  it('前の波の隊に人が乗っても後ろの波は出る。降りた隊は波を割り振り直されて撃つ', () => {
    for (const seed of [1, 2, 3, 4]) {
      const w = raidWorld(6, 0, 'waves', seed);
      raidRun(w, 5);
      const front = w.squads.filter((q) => q.wave === 0);
      for (const q of front) raidSetManual(w, q.index, true); // 止まったまま（人が何もしない）
      raidRun(w, 90);
      expect(w.squads.filter((q) => q.wave === 1 && q.firstFireS >= 0).length, `seed ${seed}`).toBeGreaterThan(0);
      if (w.end !== RAID_END_NONE) continue;
      const back = front.find((q) => raidSquadActive(q) > 0 && raidSquadTorpedoes(q) > 0);
      if (!back) continue;
      raidSetManual(w, back.index, false);
      raidRun(w, 0.1);
      expect(pendingSide(back), `seed ${seed}`).toBe(true);
      raidRun(w, 200);
      expect(back.fired > 0 || raidSquadActive(back) === 0 || w.end !== RAID_END_NONE, `seed ${seed}`).toBe(true);
      expect(finite(w)).toBe(true);
    }
  }, 60_000);

  it('遠くで人が降りても、待つほかの隊の波と寄る方位は替わらず、その隊を待って止まらない（v0.13.14）', () => {
    for (const seed of [1, 2, 3]) {
      const w = raidWorld(8, 2, 'waves', seed, raidSetup(8));
      raidRun(w, 5);
      const mine = w.squads.filter((q) => q.wave === 0)[0]!;
      raidSetManual(w, mine.index, true); // 止まったまま＝ほかの隊より遠くに残る
      raidRun(w, 25);
      const others = w.squads.filter((q) => q !== mine && q.phase === RAID_PH_APPROACH && !q.released && q.leader >= 0);
      expect(others.length, `seed ${seed}`).toBeGreaterThan(0);
      const before = others.map((q) => [q.wave, q.sideDeg]);
      const last = Math.max(...w.squads.filter((q) => q !== mine).map((q) => q.wave));
      raidSetManual(w, mine.index, false);
      raidRun(w, 0.02);
      expect(others.map((q) => [q.wave, q.sideDeg]), `seed ${seed}`).toEqual(before);
      expect(mine.wave).toBe(last + 1);
      expect(Number.isFinite(mine.sideDeg)).toBe(true);
    }
  });

  it('撃つ距離の内で人が降りた隊は、止まって艇首を返さずにすぐ撃つ段へ進む（v0.13.14）', () => {
    for (const seed of [1, 2, 3]) {
      const w = raidWorld(8, 0, 'waves', seed, raidSetup(5));
      raidRun(w, 20);
      const q = w.squads.find((x) => x.phase === RAID_PH_APPROACH && !x.released && x.leader >= 0)!;
      raidSetManual(w, q.index, true);
      const f = w.ships[RAID_FLAGSHIP]!.state;
      const lb = q.boats[q.leader]!.state;
      const d = Math.hypot(lb.x - f.x, lb.y - f.y);
      const k = 1 - (wv.fireRangeM - 100) / d;
      const dx = (f.x - lb.x) * k;
      const dy = (f.y - lb.y) * k;
      for (const b of q.boats) {
        b.state.x += dx;
        b.state.y += dy;
      }
      raidSetManual(w, q.index, false);
      raidRun(w, 0.1);
      expect(q.phase, `seed ${seed}`).toBeGreaterThanOrEqual(RAID_PH_ATTACK);
      raidRun(w, 15);
      if (raidSquadActive(q) > 0) expect(q.fired, `seed ${seed}`).toBeGreaterThan(0);
    }
  });

  it('夜の途中で 包囲連携 → 波状攻撃・波状攻撃 → 包囲連携 に替えても、寄る前の隊は新しい役になり、出た隊はそのまま撃つ', () => {
    for (const seed of [1, 2, 3, 4]) {
      for (const [from, to, role] of [['envelop', 'waves', RAID_ROLE_WAVE], ['waves', 'envelop', RAID_ROLE_FLANK]] as const) {
        const w = raidWorld(8, 2, from, seed, raidSetup(2));
        raidRun(w, 25);
        const waiting = w.squads.filter((q) => q.phase === RAID_PH_APPROACH && q.leader >= 0);
        const gone = w.squads.filter((q) => q.phase === RAID_PH_RUN_IN);
        const keep = gone.map((q) => q.role);
        raidSetDoctrine(w, raidDoctrineIndex(to));
        raidRun(w, 0.1);
        for (const q of waiting) expect(q.role, `${from} → ${to} seed ${seed}`).toBe(role);
        expect(gone.map((q) => q.role)).toEqual(keep);
        raidRun(w, 420);
        expect(w.end).not.toBe(RAID_END_NONE);
        expect(finite(w)).toBe(true);
        if (w.dawn) for (const q of w.squads) if (raidSquadActive(q) > 0) expect(q.fired).toBeGreaterThan(0);
      }
    }
  }, 120_000);
});

// 扇の間隔の選びと、一緒に撃つ艇（v0.13.20。systems/fan-choice・raid-shooters）: 触った升がそのまま選ばれる（0 狭・1 中・2 広）。選びは端末に覚え、前の版の鍵のまま読む＝遊んでいる人の選びが消えない。
// 覚えられない端末（保存を断る）でも撃てる。殴り込みで一緒に撃つのは、乗っている隊の戦える艇のうち魚雷の残る艇だけ。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { gameData } from '../src/config/game-data';
import { createRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

// 画面の側の型（window・絵）へつながるので、型の検査（tsconfig.node）に載せずに読む
const load = async (m: string): Promise<Record<string, unknown>> => (await import(/* @vite-ignore */ ['..', 'src', 'systems', m].join('/'))) as Record<string, unknown>;
const { FanChoice } = (await load('fan-choice')) as unknown as { FanChoice: new (scene: unknown, spread: unknown, deg: number, choices: readonly number[]) => { readonly index: number; select(i: number): void } };
const { raidSquadShooters } = (await load('raid-shooters')) as unknown as { raidSquadShooters(b: unknown, armed?: boolean): () => readonly unknown[] };

const KEY = 'night-hunters.salvo-spacing-deg';
const store = new Map<string, string>();
const local = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
const scene = () => {
  const reg = new Map<string, unknown>();
  return { registry: { get: (k: string) => reg.get(k), set: (k: string, v: unknown) => void reg.set(k, v) } };
};
const make = (s = scene()) => {
  const spread = { spacingDeg: NaN } as { spacingDeg: number };
  return { fan: new FanChoice(s, spread, 3, [2, 3, 5]), spread, s };
};

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', local);
});

describe('扇の間隔（systems/fan-choice）', () => {
  it('はじめは data の値で、触った升が選ばれる（同じ升をもう一度触っても替わらない）', () => {
    const { fan, spread } = make();
    expect([fan.index, spread.spacingDeg]).toEqual([1, 3]);
    const seen: number[] = [];
    for (const i of [2, 2, 0, 1, 0]) {
      fan.select(i);
      seen.push(spread.spacingDeg);
    }
    expect(seen).toEqual([5, 5, 2, 3, 2]);
    expect(fan.index).toBe(0);
  });
  it('選びは端末に覚え、次の出撃でも同じ（前の版と同じ鍵）', () => {
    const a = make();
    a.fan.select(2);
    expect(store.get(KEY)).toBe('5');
    expect(make(a.s).spread.spacingDeg).toBe(5);
    expect(make().spread.spacingDeg).toBe(5);
    store.set(KEY, '2');
    expect(make().spread.spacingDeg).toBe(2);
  });
  it('知らない値・保存を断る端末は data の値で始まり、押せば替わる', () => {
    store.set(KEY, '7');
    expect(make().spread.spacingDeg).toBe(3);
    const no = () => {
      throw new Error('denied');
    };
    vi.stubGlobal('localStorage', { getItem: no, setItem: no });
    const { fan, spread } = make();
    expect(spread.spacingDeg).toBe(3);
    fan.select(2);
    expect(spread.spacingDeg).toBe(5);
  });
});

describe('殴り込みで一緒に撃つ艇（systems/raid-shooters）', () => {
  it('乗っている隊の、浮いていて魚雷の残る艇だけ。乗る隊が無ければ空', () => {
    const w = createRaidWorld(buildRaidSetup(gameData, 1), raidForceOf(2, 0, 'assault'), 3);
    const b = { w, boarded: 1 };
    const armed = raidSquadShooters(b);
    const all = raidSquadShooters(b, false);
    const boats = w.squads[1]!.boats;
    expect(armed()).toEqual(boats.map((x) => x.state));
    boats[0]!.torpedoesLeft = 0;
    expect(armed()).toEqual(boats.slice(1).map((x) => x.state));
    expect(all().length).toBe(boats.length);
    boats[1]!.afloat = false;
    expect(armed()).toEqual(boats.slice(2).map((x) => x.state));
    expect(armed()).toBe(armed()); // 同じ表を使い回す（確保しない）
    b.boarded = -1;
    expect(armed()).toEqual([]);
  });
});

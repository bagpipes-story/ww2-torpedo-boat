// 殴り込みの画面の端の「旗艦 N m」（v0.13.9 水上機母艦の追加装備「魚雷艇の誘導」。ユーザーの要望 2026-12-24 の追加装備 15 品の見え方）: ブラックキャットが旗艦を照らしている間（data の distract_s）だけ金色
// ＝突撃の好機が、旗艦が画面の外でも分かる（知らせの行は 4 秒で消える）。終われば元の色・持っていない夜は一度も替わらない・色を塗り直すのは替わる時だけ（§7）・13 任務の印は使わない。
// ui/raid-markers は game-config（window を読む）を import するので、tests/raid-night-fittings と同じく計算したパスで読む（tsconfig.node.json の型検査が DOM の型を辿らない）。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { RAID_CALL_MARK, RAID_CALL_TINT } from '../src/config/raid-art-config';
import { applyRaidUpgrades } from '../src/config/raid-loadout';
import { RAID_TIER_AV } from '../src/core/raid-refit';
import { RAID_FLAGSHIP, type RaidWorld } from '../src/core/raid-types';
import { createRaidWorld } from '../src/core/raid-world';
import { buildRaidSetup, raidForceOf } from '../src/systems/raid-setup';

/** 絵と字の偽物: 色の呼び出しを数える */
class FakeObj {
  tint: number | null = null;
  tints = 0;
  colors: string[] = [];
  visible = false;
  x = 0;
  y = 0;
  width = 100;
  height = 20;
  readonly style: { color: string };
  constructor(color = '') { this.style = { color }; }
  setTintFill(c: number): this { this.tint = c; this.tints++; return this; }
  clearTint(): this { this.tint = null; this.tints++; return this; }
  setColor(c: string): this { this.style.color = c; this.colors.push(c); return this; }
  setVisible(v: boolean): this { this.visible = v; return this; }
  setPosition(x: number, y: number): this { this.x = x; this.y = y; return this; }
  setScale(): this { return this; }
  setDepth(): this { return this; }
  setOrigin(): this { return this; }
  setAngle(): this { return this; }
  setText(): this { return this; }
}
interface Markers { refresh(): void }
type MarkersClass = new (scene: unknown, b: unknown, cam: unknown) => Markers;
const { RaidMarkers } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'raid-markers'].join('/'))) as { RaidMarkers: MarkersClass };

function mount(ups: readonly string[]): { w: RaidWorld; m: Markers; arrow: FakeObj; label: FakeObj } {
  const w = createRaidWorld(buildRaidSetup(applyRaidUpgrades(gameData, ups), 10), raidForceOf(2, 1, 'auto', [1], [RAID_TIER_AV]), 1);
  const made: FakeObj[] = [];
  const make = (o: FakeObj): FakeObj => (made.push(o), o);
  const scene = { add: { image: () => make(new FakeObj()), text: (_x: number, _y: number, _t: string, s: { color: string }) => make(new FakeObj(s.color)) } };
  const lead = w.boats[0]!.state;
  const m = new RaidMarkers(scene, { w, boarded: 0, anchor: lead }, { headingDeg: 0, cameraZoom: 0.75, centerX: lead.x, centerY: lead.y });
  return { w, m, arrow: made[0]!, label: made[1]! }; // 旗艦の印は最初に作る
}

describe('旗艦の印の金色（魚雷艇の誘導）', () => {
  it('照らした時から distract_s の間だけ金色・終われば元の色。塗り直すのは替わる時だけ', () => {
    const { w, m, arrow, label } = mount(['raid_av_call']);
    const base = label.style.color;
    m.refresh();
    expect([arrow.visible, arrow.tint, arrow.tints, label.colors.length]).toEqual([true, null, 0, 0]);
    const flag = w.ships[RAID_FLAGSHIP]!;
    flag.distractUntilS = w.nowS + w.setup.blackCat.distractS; // 求めでない航過（数は増えない）は色を替えない
    m.refresh();
    expect(arrow.tint).toBeNull();
    w.cats!.flagCalls++;
    for (let i = 0; i < 5; i++) m.refresh();
    expect([arrow.tint, arrow.tints, label.colors]).toEqual([RAID_CALL_TINT, 1, [RAID_CALL_MARK.text]]);
    const until = flag.distractUntilS;
    flag.distractUntilS = until + 99; // 後の航過が見張りを引き続けても、求めの分は光と同じ長さで終わる
    w.nowS = until - 0.01;
    m.refresh();
    expect(arrow.tint).toBe(RAID_CALL_TINT);
    w.nowS = until;
    for (let i = 0; i < 5; i++) m.refresh();
    expect([arrow.tint, arrow.tints, label.style.color, label.colors.length]).toEqual([null, 2, base, 2]);
  });
  it('持っていない夜は一度も替わらない（ブラックキャットが旗艦を爆撃しても）', () => {
    const { w, m, arrow, label } = mount([]);
    w.ships[RAID_FLAGSHIP]!.distractUntilS = w.nowS + 15;
    for (let i = 0; i < 5; i++) m.refresh();
    expect([arrow.tints, label.colors.length]).toEqual([0, 0]);
  });
  it('字の色と光の色は同じ金色・ひとときの色を使うのは殴り込みの旗艦の印だけ（13 任務の印は今のまま）', () => {
    expect(RAID_CALL_MARK.text).toBe(`#${RAID_CALL_TINT.toString(16)}`);
    const users = readdirSync('src/ui').filter((f) => readFileSync(`src/ui/${f}`, 'utf8').includes('setHighlight('));
    expect(users.sort()).toEqual(['edge-marker.ts', 'raid-markers.ts']);
  });
});

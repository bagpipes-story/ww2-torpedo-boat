// 殴り込みの画面の端の「旗艦 N m」（v0.13.9 水上機母艦の追加装備「魚雷艇の誘導」。ユーザーの要望 2026-12-24 の追加装備 15 品の見え方）: ブラックキャットが旗艦を照らしている間（data の distract_s）だけ金色
// ＝突撃の好機が、旗艦が画面の外でも分かる（知らせの行は 4 秒で消える）。終われば元の色・持っていない夜は一度も替わらない・13 任務の印は使わない。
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

type Mark = typeof RAID_CALL_MARK | null;
interface Flag { highlight: Mark }
interface Markers { refresh(): void; readonly flag: Flag }
type MarkersClass = new (scene: unknown, b: unknown, cam: unknown) => Markers;
const { RaidMarkers } = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'raid-markers'].join('/'))) as { RaidMarkers: MarkersClass };

/** 描く層の無い場面（ui/marker-host が無ければ印は絵を持たず、見せるかと色だけを決める） */
function mount(ups: readonly string[]): { w: RaidWorld; m: Markers } {
  const w = createRaidWorld(buildRaidSetup(applyRaidUpgrades(gameData, ups), 10), raidForceOf(2, 1, 'auto', [1], [RAID_TIER_AV]), 1);
  const lead = w.boats[0]!.state;
  return { w, m: new RaidMarkers({}, { w, boarded: 0, anchor: lead }, { headingDeg: 0, cameraZoom: 0.75, centerX: lead.x, centerY: lead.y }) };
}

describe('旗艦の印の金色（魚雷艇の誘導）', () => {
  it('照らした時から distract_s の間だけ金色・終われば元の色', () => {
    const { w, m } = mount(['raid_av_call']);
    m.refresh();
    expect(m.flag.highlight).toBeNull();
    const flag = w.ships[RAID_FLAGSHIP]!;
    flag.distractUntilS = w.nowS + w.setup.blackCat.distractS; // 求めでない航過（数は増えない）は色を替えない
    m.refresh();
    expect(m.flag.highlight).toBeNull();
    w.cats!.flagCalls++;
    for (let i = 0; i < 5; i++) m.refresh();
    expect(m.flag.highlight).toBe(RAID_CALL_MARK);
    const until = flag.distractUntilS;
    flag.distractUntilS = until + 99; // 後の航過が見張りを引き続けても、求めの分は光と同じ長さで終わる
    w.nowS = until - 0.01;
    m.refresh();
    expect(m.flag.highlight).toBe(RAID_CALL_MARK);
    w.nowS = until;
    for (let i = 0; i < 5; i++) m.refresh();
    expect(m.flag.highlight).toBeNull();
  });
  it('持っていない夜は一度も替わらない（ブラックキャットが旗艦を爆撃しても）', () => {
    const { w, m } = mount([]);
    w.ships[RAID_FLAGSHIP]!.distractUntilS = w.nowS + 15;
    for (let i = 0; i < 5; i++) {
      m.refresh();
      expect(m.flag.highlight).toBeNull();
    }
  });
  it('字の色と光の色は同じ金色・ひとときの色を使うのは殴り込みの旗艦の印だけ（13 任務の印は今のまま）', () => {
    expect(RAID_CALL_MARK.text).toBe(`#${RAID_CALL_TINT.toString(16)}`);
    const users = readdirSync('src/ui').filter((f) => readFileSync(`src/ui/${f}`, 'utf8').includes('setHighlight('));
    expect(users.sort()).toEqual(['edge-marker.ts', 'raid-markers.ts']);
  });
});

// ストアの殴り込みのタブの見せ方の振る舞い（v0.13.1 IP3-4c。見直し「IP3-4b の動き〔点・照らし・影・点滅・交換の瞬間〕はソースの pin だけで、壊れても試験が通る」の直し）:
// ui/store-raid-panel・store-track-row・store-dock を偽のシーン（tests/store-fake-scene）で動かし、scenes/store-scene の選び（品の順の選べる物へ setSelected・主ボタンの取り消し preview(−1)）と
// 1 回目の押し（preview(値段)）を同じ順で呼ぶ。押す枠（ui/menu-ui の MenuButton＝Phaser を読む）は FakeButton に置き換える。
// 見る物: 取り消しで 2 行とも点滅と青が戻る（繰り返しの tween が 0）・選んだドックは薄くならない（照らしの規則を乱数の持ち物で）・入渠の途中に照らしが替わっても艦が字と同じ薄さ・
// 交換の後の見せ方は registry の値段を作る時に読んで消し、保存できた交換だけ（storeRaidFxPrice）・隊の札の光は隊の札だけ・点のあるタブは交換できる艦級と同じ・改装の値段の色。
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/menu-ui', async () => {
  const kit = await import('./store-fake-scene');
  return { MenuButton: kit.FakeButton, fitTextEn: (): void => undefined };
});

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { allyTierTextureKey } from '../src/config/ally-tier-art-config';
import { gameData, getEnemyRecord } from '../src/config/game-data';
import { raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { DOCK_GHOST_ALPHA } from '../src/config/store-dock-config';
import { storeDockRect } from '../src/config/store-layout-config';
import {
  STORE_RAID_ARRIVE_MS, STORE_RAID_BLINK_ALPHA, STORE_RAID_DIM_SHIP_ALPHA, STORE_RAID_DIM_TEXT_ALPHA, STORE_RAID_FOCUS_TEXT, STORE_RAID_FX_KEY, STORE_RAID_SHINE_TINT, STORE_RAID_SPENT_MS, STORE_RAID_SQUAD_H, storeRaidSquadRect,
} from '../src/config/store-raid-config';
import { RAID_TIER_IDS, type RaidTierId } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { storeDockGhostTier, storeEntriesOf, storeEntryBuyable, storeEntryState, storeRaidFxPrice, storeRaidFxRead, storeRaidFxValue, type StoreEntry } from '../src/ui/store-entries';
import { storeEntriesOfEn, storeEntryStateEn } from '../src/ui/store-entries-en';
import { FakeButton, FakeScene, type FakeObj } from './store-fake-scene';

// 左の列とドックの行は game-config・menu-ui（DOM と import.meta.env）を読む＝tsconfig.node.json の型検査に入れないよう、名を組んで動的に読む（tests/ally-tier-art と同じ作法）
interface StorePick {
  setSelected(v: boolean): void;
}
interface StoreDockShip {
  readonly key: string;
  readonly lengthM: number;
  readonly beamM: number;
}
interface StoreDockRow {
  setFocus(f: number): void;
}
interface StoreRaidPanel {
  readonly chips: unknown[];
  readonly rows: { readonly btn: unknown }[];
  trackPick(i: number, e: StoreEntry, state: string, stateColor: string): StorePick;
  dockPick(row: StoreDockRow, e: StoreEntry): StorePick;
  preview(price: number, k: 0 | 1): void;
}
const PANEL = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'store-raid-panel'].join('/'))) as {
  StoreRaidPanel: new (
    scene: unknown, data: typeof gameData, width: number, entries: readonly StoreEntry[], state: StoreState, selected: number, onPick: (i: number) => void, onSwitch?: (t: RaidTierId | null) => void,
  ) => StoreRaidPanel;
};
const DOCK = (await import(/* @vite-ignore */ ['..', 'src', 'ui', 'store-dock'].join('/'))) as {
  StoreDockRow: new (scene: unknown, spec: object, onTap: () => void) => StoreDockRow;
  DOCK_FOCUS_NONE: number;
  DOCK_FOCUS_DIM: number;
  DOCK_FOCUS_ON: number;
};
const { DOCK_FOCUS_NONE, DOCK_FOCUS_DIM, DOCK_FOCUS_ON } = DOCK;

const W = 1280;
const P = { done: 0, total: 0 };
const RULES = getRaidRules(gameData);
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const IDS = ALLIES.map((a) => a.id);
/** 字のふだんの色（config/ui-config は game-config〔DOM〕を読む＝型検査に入れないようソースから） */
const HUD_COLOR = /export const HUD_COLOR = '([^']+)';/.exec(readFileSync(join(__dirname, '..', 'src', 'config', 'ui-config.ts'), 'utf8'))![1]!;

/** 偽のシーンに殴り込みのタブを組む（scenes/store-scene の create・select・resetAction・onAction の 1 回目と同じ順） */
interface Mounted {
  readonly scene: FakeScene;
  readonly panel: StoreRaidPanel;
  readonly entries: readonly StoreEntry[];
  readonly docks: StoreDockRow[];
  /** 品を選ぶ（select: 全部へ setSelected → 主ボタンの取り消し preview(−1)） */
  select(i: number): void;
  /** 主ボタンの 1 回目（resetAction → preview(値段)） */
  press(k?: 0 | 1): void;
  /** 3 秒が過ぎた（resetAction だけ） */
  lapse(): void;
  /** IP4-1: 艦級のタブが渡した替える先（scene の armSwitch＝resetAction の preview(−1) も呼ぶ） */
  readonly switches: (RaidTierId | null)[];
  /** select が呼ばれた札の番号（艦級のタブが行を選んだか） */
  readonly picked: number[];
}
function mount(owned: readonly string[], points: number, selected = 0, fx?: unknown, off: readonly string[] = []): Mounted {
  const scene = new FakeScene();
  if (fx !== undefined) scene.registry.set(STORE_RAID_FX_KEY, fx);
  const entries = storeEntriesOf(gameData, 'ally', owned, off);
  const state: StoreState = { ...emptyStoreState(), owned: [...owned], off: [...off], points };
  const switches: (RaidTierId | null)[] = [];
  const picked: number[] = [];
  const picks: StorePick[] = [];
  const docks: StoreDockRow[] = [];
  let sel = selected;
  const select = (i: number): void => {
    sel = i;
    picked.push(i);
    picks.forEach((p, k) => p.setSelected(k === i));
    panel.preview(-1, 0);
  };
  const onSwitch = (t: RaidTierId | null): void => {
    switches.push(t);
    panel.preview(-1, 0);
  };
  const panel = new PANEL.StoreRaidPanel(scene, gameData, W, entries, state, selected, select, onSwitch);
  const art = (t: RaidTierId | null): StoreDockShip | null => {
    if (t === null) return null;
    const rec = getEnemyRecord(gameData, raidTierRecordId(RULES, t));
    return { key: allyTierTextureKey(t), lengthM: rec.length_m, beamM: rec.beam_m };
  };
  entries.forEach((e, i) => {
    const st = storeEntryState(state, e, P);
    if (e.dock > 0) {
      const spec = { rect: storeDockRect(e.dock - 1, W), n: e.dock, cls: String(e.fit), state: st.text, stateColor: '#fff', ship: art(e.fit), ghost: art(storeDockGhostTier(e)), spriteScale: gameData.hitRateModel.world.sprite_scale as number };
      const row = new DOCK.StoreDockRow(scene, spec, () => select(i));
      docks.push(row);
      picks.push(panel.dockPick(row, e));
      return;
    }
    if (e.track) {
      picks.push(panel.trackPick(i, e, st.text, '#fff'));
      return;
    }
    picks.push(new FakeButton(scene, { ...storeRaidSquadRect(W), name: 'squad' }, () => select(i)));
  });
  select(selected);
  return {
    scene,
    panel,
    entries,
    docks,
    select,
    press: (k: 0 | 1 = 0) => {
      const e = entries[sel]!;
      panel.preview(-1, 0);
      panel.preview(k === 1 ? e.alt!.price : e.price, k);
    },
    lapse: () => panel.preview(-1, 0),
    switches,
    picked,
  };
}
type RowView = { blinkJ: number; delta: FakeObj; flash: FakeObj; pips: FakeObj[] };
type DockView = { focus: number; art: FakeObj; texts: FakeObj[]; cls: FakeObj; ghost: FakeObj | null; btn: FakeButton; shipScale: number };
const rowOf = (m: Mounted, s: number): RowView => m.panel.rows[s] as unknown as RowView;
const dockOf = (m: Mounted, j: number): DockView => m.docks[j] as unknown as DockView;
const noteOf = (m: Mounted): FakeObj => (m.panel as unknown as { note: FakeObj }).note;
const tap = (b: unknown): void => (b as FakeButton).tap();
const trackAt = (m: Mounted, t: RaidTierId, slot: number): number => m.entries.findIndex((e) => e.track?.tier === t && e.track.slot === slot);
const dockAt = (m: Mounted, n: number): number => m.entries.findIndex((e) => e.dock === n);

describe('確かめる前の見せ方（1 回目の押し）は取り消しで 2 行とも戻る', () => {
  const CL = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl'];
  const cleared = (m: Mounted, why: string): void => {
    for (const s of [0, 1]) {
      expect(rowOf(m, s).blinkJ, `${why} 行 ${s}`).toBe(-1);
      expect(rowOf(m, s).delta.color, `${why} 行 ${s}`).toBe(HUD_COLOR);
    }
    expect(m.scene.tweens.alive(true), `${why} 繰り返しの tween`).toBe(0);
    expect(noteOf(m).visible, `${why} 財布の下`).toBe(false);
  };
  it('同じ艦級のもう一方の行・隊の札・同じ艦級のドック・別の艦級のタブ・3 秒の後（見直しの probe: 前の行の点滅が残り続けた）', () => {
    const m = mount(CL, 200_000);
    const cl0 = trackAt(m, 'cl', 0);
    const cl1 = trackAt(m, 'cl', 1);
    m.select(cl0);
    m.press();
    expect(rowOf(m, 0).blinkJ).toBe(0);
    expect(rowOf(m, 0).delta.color).toBe(STORE_RAID_FOCUS_TEXT);
    expect(m.scene.tweens.alive(true)).toBe(1);
    expect(noteOf(m).visible).toBe(true);
    tap(m.panel.rows[1]!.btn); // 同じ艦級のもう一方の行
    expect(m.entries[cl1]!.track!.slot).toBe(1);
    cleared(m, 'もう一方の行');
    m.scene.advance(5_000);
    cleared(m, '5 秒の後');
    m.press(); // 行 1 の 1 回目 → 隊の札
    expect(rowOf(m, 1).blinkJ).toBe(0);
    m.select(0);
    cleared(m, '隊の札');
    m.select(cl0);
    m.press(); // → 同じ艦級（軽巡）のドック
    m.select(dockAt(m, 1));
    cleared(m, '同じ艦級のドック');
    m.select(cl0);
    m.press(); // → 別の艦級のタブ
    tap(m.panel.chips[0]);
    cleared(m, '駆逐艦のタブ');
    m.select(cl0);
    m.press();
    m.lapse(); // 3 秒が過ぎた
    cleared(m, '3 秒の後');
  });
  it('ドックの影の点滅も選びを替えると止まる（配備の後の影の現れの途中に押しても、点滅はいつもの α から）', () => {
    const m = mount(CL, 200_000, dockAt(mount(CL, 0), 2), 15_500);
    expect(dockOf(m, 1).ghost?.visible).toBe(true);
    m.scene.advance(100); // 影の現れ（delay 600）の途中＝影の α は 0
    m.press();
    expect(m.scene.tweens.alive(true)).toBe(1);
    let lo = 1;
    for (let k = 0; k < 40; k++) {
      m.scene.advance(50);
      lo = Math.min(lo, dockOf(m, 1).ghost!.alpha);
    }
    expect(lo).toBeGreaterThanOrEqual(DOCK_GHOST_ALPHA * STORE_RAID_BLINK_ALPHA - 1e-9); // 点滅はいつもの α から（0 からではない）
    m.select(0);
    expect(m.scene.tweens.alive(true)).toBe(0);
    expect(dockOf(m, 1).ghost?.visible).toBe(false);
  });
});

describe('照らし: 選んだドックは薄くならない', () => {
  const expectFocus = (m: Mounted, i: number, why: string): void => {
    const e = m.entries[i]!;
    const ships = m.entries.filter((x) => x.dock > 0).map((x) => x.ship);
    const picked = e.track !== null || e.dock > 0;
    const t: RaidTierId = e.track ? e.track.tier : e.ship ?? 'dd';
    const any = picked && ships.includes(t);
    ships.forEach((s, j) => {
      const want = !any ? DOCK_FOCUS_NONE : s === t ? DOCK_FOCUS_ON : e.dock === j + 1 ? DOCK_FOCUS_NONE : DOCK_FOCUS_DIM;
      const d = dockOf(m, j);
      expect(d.focus, `${why} ドック ${j + 1}`).toBe(want);
      expect(d.art.alpha, `${why} ドック ${j + 1} の艦`).toBe(want === DOCK_FOCUS_DIM ? STORE_RAID_DIM_SHIP_ALPHA : 1);
      for (const x of d.texts) expect(x.alpha, `${why} ドック ${j + 1} の字`).toBe(want === DOCK_FOCUS_DIM ? STORE_RAID_DIM_TEXT_ALPHA : 1);
      if (e.dock === j + 1) expect(d.focus, `${why} 選んだドック`).not.toBe(DOCK_FOCUS_DIM);
    });
  };
  it('第 1 ドックに駆逐艦・第 2 ドックを押す（見直しの probe: 選んだ第 2 ドックが α 0.4 になった）', () => {
    const m = mount(['raid_destroyer_1'], 0);
    m.select(dockAt(m, 2));
    expect(dockOf(m, 1).focus).toBe(DOCK_FOCUS_NONE);
    expect(dockOf(m, 1).art.alpha).toBe(1);
    expect(dockOf(m, 0).focus).toBe(DOCK_FOCUS_ON);
    expect([dockOf(m, 2).focus, dockOf(m, 3).focus]).toEqual([DOCK_FOCUS_DIM, DOCK_FOCUS_DIM]);
  });
  it('乱数の持ち物 60 × どの札を選んでも規則のとおり（隊の札は元のまま・その艦級がドックにいなければ元のまま）', () => {
    const r = new SeededRng(61);
    for (let n = 0; n < 60; n++) {
      const owned = IDS.filter(() => r.next() < 0.45);
      const m = mount(owned, 50_000);
      for (let i = 0; i < m.entries.length; i++) {
        m.select(i);
        expectFocus(m, i, `${n} ${m.entries[i]!.id}`);
      }
    }
  });
  it('配備の入渠の途中に艦級を替えても、艦は字と同じ薄さになる（見直しの probe: 入渠の tween が α を 1 へ運び、薄い字の横で艦だけ明るく残った）', () => {
    const owned = ['raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl'];
    const m = mount(owned, 50_000, dockAt(mount(owned, 0), 2), 15_500);
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    m.scene.advance(100);
    expect(dockOf(m, 1).art.alpha).toBeGreaterThan(0);
    expect(dockOf(m, 1).art.alpha).toBeLessThan(1);
    m.select(trackAt(m, 'cl', 0)); // 軽巡を見る: 第 1 ドック（軽巡）が青・第 2 ドック（いま入った駆逐艦）は薄く
    expect(dockOf(m, 1).focus).toBe(DOCK_FOCUS_DIM);
    m.scene.advance(STORE_RAID_ARRIVE_MS + 400);
    expect(dockOf(m, 1).art.alpha).toBeCloseTo(STORE_RAID_DIM_SHIP_ALPHA, 6);
    expect(dockOf(m, 1).texts.map((x) => x.alpha)).toEqual([STORE_RAID_DIM_TEXT_ALPHA, STORE_RAID_DIM_TEXT_ALPHA, STORE_RAID_DIM_TEXT_ALPHA]);
    m.select(trackAt(m, 'dd', 0));
    expect(dockOf(m, 1).art.alpha).toBe(1);
    expect(m.scene.tweens.alive()).toBe(0);
  });
});

describe('交換の後の見せ方（registry の値段・保存できた交換だけ）', () => {
  it('storeRaidFxPrice: 味方の品を交換して保存できた時だけ値段・保存できない・断られた・艇の装備は null', () => {
    const ally = storeEntriesOf(gameData, 'ally', [])[0]!;
    const gear = storeEntriesOf(gameData, 'gear')[0]!;
    expect(storeRaidFxPrice({ ok: true, saved: true }, ally, 7_500)).toBe(7_500);
    expect(storeRaidFxPrice({ ok: true, saved: false }, ally, 7_500)).toBeNull();
    expect(storeRaidFxPrice({ ok: false }, ally, 7_500)).toBeNull();
    expect(storeRaidFxPrice({ ok: true, saved: true }, gear, 3_000)).toBeNull();
    // ストアの画面は保存できた交換だけ registry に置く（見直しの probe: 保存できなかった交換で「−12,000 点」と光が出た）
    const s = readFileSync(join(__dirname, '..', 'src', 'scenes', 'store-scene.ts'), 'utf8');
    expect(s).toContain('    const fx = storeRaidFxPrice(r, e, price);');
    expect(s).toContain('    if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, storeRaidFxValue(fx, e));'); // IP4-1b: ドックは出ていた艦の級も
    // IP4-1: 艦を替えた時も保存できた時だけ（storeDockSwitchFx）＝registry に置くのは交換と替えるの 2 か所
    expect(s).toContain('      const fx = storeDockSwitchFx(r, e.fit);\n      if (fx !== null) this.registry.set(STORE_RAID_FX_KEY, fx);');
    expect(s.match(/registry\.set\(STORE_RAID_FX_KEY/g)?.length).toBe(2);
  });
  it('値段が無ければ何も起きない・あれば作る時に読んで消し、財布の下の「−N 点」は昇って消え tween は残らない', () => {
    const owned = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_cl_repair'];
    const plain = mount(owned, 0, trackAt(mount(owned, 0), 'cl', 1));
    expect(noteOf(plain).visible).toBe(false);
    expect(rowOf(plain, 1).flash.visible).toBe(false);
    expect(plain.scene.tweens.list.length).toBe(0);
    const m = mount(owned, 0, trackAt(mount(owned, 0), 'cl', 1), 12_000);
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    expect(noteOf(m).visible).toBe(true);
    expect(noteOf(m).text).toBe('−12,000 点');
    expect(rowOf(m, 1).flash.visible).toBe(true);
    expect(rowOf(m, 1).pips[0]!.scale).toBeGreaterThan(1); // 持った段（Lv1）の印が跳ねる
    expect(dockOf(m, 0).art.tint).toBe(STORE_RAID_SHINE_TINT); // 軽巡のドックが光る
    m.scene.advance(STORE_RAID_SPENT_MS + 200);
    expect([noteOf(m).visible, rowOf(m, 1).flash.visible, dockOf(m, 0).art.tint, rowOf(m, 1).pips[0]!.scale]).toEqual([false, false, null, 1]);
    expect(m.scene.tweens.alive()).toBe(0);
  });
  it('隊の札の光は隊の札だけ（見直しの probe: 未配備のドックに値段が付くと、幅 0 の隊の札の四角が画面の外 x −609 に光った）', () => {
    const squad = mount([], 0, 0, 7_500);
    const flashes = (m: Mounted): FakeObj[] => m.scene.objects.filter((o) => o.kind === 'rect' && o.h === STORE_RAID_SQUAD_H && o.y === storeRaidSquadRect(W).y); // 強化の行の光も 64 px
    expect(flashes(squad).map((o) => [o.x, o.y])).toEqual([[storeRaidSquadRect(W).x, storeRaidSquadRect(W).y]]);
    const m = mount(['raid_destroyer_1'], 0, dockAt(mount(['raid_destroyer_1'], 0), 2), 15_500);
    expect(m.entries[dockAt(m, 2)]!.ship).toBeNull();
    expect(flashes(m)).toEqual([]);
    expect(m.scene.objects.every((o) => o.x >= 0)).toBe(true);
  });
});

describe('交換できる点・改装の値段の色', () => {
  it('点のあるタブは、その艦級の強化の行のどれかが今の点で交換できる艦級と同じ（乱数の持ち物 120 × 点 3 つ）', () => {
    const r = new SeededRng(67);
    for (let n = 0; n < 120; n++) {
      const owned = IDS.filter(() => r.next() < 0.4);
      for (const points of [0, 14_000, 999_999]) {
        const m = mount(owned, points);
        const st: StoreState = { ...emptyStoreState(), owned: [...owned], points };
        const want = RAID_TIER_IDS.filter((t) => m.entries.some((e) => e.track?.tier === t && storeEntryBuyable(st, e)));
        const got = RAID_TIER_IDS.filter((t) => m.scene.named(`class-dot-${t}`) !== undefined);
        expect(got, `${n} ${points}`).toEqual(want);
      }
    }
  });
  it('値段の色が赤（poor）なら交換できず、値段の色（price）なら交換できる（日本語と英語・乱数の持ち物 300）。重巡のドックは水上機母艦が交換できれば赤にしない', () => {
    const r = new SeededRng(71);
    for (let n = 0; n < 300; n++) {
      const owned = IDS.filter(() => r.next() < 0.45);
      const st: StoreState = { ...emptyStoreState(), owned: [...owned], points: Math.floor(r.next() * 60_000) };
      const en = storeEntriesOfEn(gameData, 'ally', owned);
      storeEntriesOf(gameData, 'ally', owned).forEach((e, k) => {
        for (const tone of [storeEntryState(st, e, P).tone, storeEntryStateEn(st, en[k]!, P).tone]) {
          if (tone === 'price' || tone === 'poor') expect(tone === 'price', `${e.id} ${st.points}`).toBe(storeEntryBuyable(st, e));
        }
      });
    }
    const ca = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca'];
    const st: StoreState = { ...emptyStoreState(), owned: ca, points: 35_000 };
    const dock = storeEntriesOf(gameData, 'ally', ca).find((e) => e.dock === 1)!;
    expect([dock.ship, dock.price, dock.alt?.price]).toEqual(['ca', 42_000, 30_000]);
    expect(storeEntryState(st, dock, P).tone).toBe('price');
    expect(storeEntryStateEn(st, storeEntriesOfEn(gameData, 'ally', ca).find((e) => e.dock === 1)!, P).tone).toBe('price');
    expect(storeEntryState({ ...st, points: 29_999 }, dock, P).tone).toBe('poor');
  });
});

describe('ドックの艦を替える艦級のタブ（v0.13.1 IP4-1）', () => {
  const OWN = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_destroyer_2'];
  const fillX = (m: Mounted): number => (m.panel as unknown as { fill: FakeObj }).fill.x;
  const chipX = (m: Mounted, t: RaidTierId): number => (m.panel.chips[RAID_TIER_IDS.indexOf(t)] as FakeButton).spec.x;
  it('ドックを選んで持っている艦級のタブ: 替える先を渡し、ドックは選んだまま・塗りはその艦級へ・影は隠れたまま（取り消しの preview の後も）', () => {
    const m = mount(OWN, 999_999);
    const d1 = dockAt(m, 1);
    m.select(d1);
    expect(dockOf(m, 0).ghost?.visible).toBe(true); // 重巡のドック＝次の改装（戦艦）の影
    const n = m.picked.length;
    tap(m.panel.chips[0]); // 駆逐艦
    expect(m.switches).toEqual(['dd']);
    expect(m.picked.length).toBe(n); // 行を選ばない（select は呼ばない）
    expect(dockOf(m, 0).btn.selected).toBe(true);
    expect(fillX(m)).toBe(chipX(m, 'dd'));
    expect(dockOf(m, 0).ghost?.visible).toBe(false);
    expect(dockOf(m, 0).focus).not.toBe(DOCK_FOCUS_DIM); // 選んだドックは薄くしない（駆逐艦の第 2 ドックが青）
    expect(dockOf(m, 1).focus).toBe(DOCK_FOCUS_ON);
    tap(m.panel.chips[1]); // 軽巡（持っている）
    expect(m.switches).toEqual(['dd', 'cl']);
    expect(dockOf(m, 0).ghost?.visible).toBe(false);
    tap(m.panel.chips[2]); // 重巡＝今の艦は取り消し
    expect(m.switches).toEqual(['dd', 'cl', null]);
    expect(dockOf(m, 0).ghost?.visible).toBe(true);
    expect(fillX(m)).toBe(chipX(m, 'ca'));
    expect(m.picked.length).toBe(n);
  });
  it('持っていない艦級・ドックを選んでいない・選んでいたドックから行へ移る → 今までどおり行を選ぶ（替える先は消える）', () => {
    const m = mount(OWN, 999_999);
    m.select(dockAt(m, 1));
    tap(m.panel.chips[3]); // 戦艦（第 1 ドックはまだ）
    expect(m.switches).toEqual([]);
    expect(m.entries[m.picked[m.picked.length - 1]!]!.track?.tier).toBe('bb');
    m.select(dockAt(m, 2)); // 第 2 ドック（駆逐艦だけ）で軽巡のタブ＝持っていない
    tap(m.panel.chips[1]);
    expect(m.switches).toEqual([]);
    expect(m.entries[m.picked[m.picked.length - 1]!]!.track?.tier).toBe('cl');
    m.select(0); // 隊の札
    tap(m.panel.chips[0]);
    expect(m.switches).toEqual([]);
    expect(m.entries[m.picked[m.picked.length - 1]!]!.track?.tier).toBe('dd');
    m.select(dockAt(m, 1));
    tap(m.panel.chips[0]);
    expect(m.switches).toEqual(['dd']);
    tap(m.panel.rows[1]!.btn); // 行を押すと行を選ぶ＝影はドックを選び直すまで出ない・次のタブは今までどおり
    expect(m.entries[m.picked[m.picked.length - 1]!]!.track?.tier).toBe('dd');
    m.select(dockAt(m, 1));
    expect(dockOf(m, 0).ghost?.visible).toBe(true);
  });
  it('出撃する艦（fit）でドックの絵と照らし: 重巡を持っていて軽巡に替えたドックは軽巡の絵', () => {
    const m = mount(OWN, 0, 0, undefined, ['raid_dock_1_ca']);
    const e = m.entries[dockAt(m, 1)]!;
    expect([e.ship, e.fit, e.fits]).toEqual(['ca', 'cl', ['dd', 'cl', 'ca']]);
    expect(dockOf(m, 0).art.key).toBe(allyTierTextureKey('cl'));
    m.select(trackAt(m, 'cl', 0));
    expect(dockOf(m, 0).focus).toBe(DOCK_FOCUS_ON);
    m.select(trackAt(m, 'ca', 0));
    expect(dockOf(m, 0).focus).toBe(DOCK_FOCUS_NONE); // 重巡の艦はどのドックにもいない
  });
  it('替えた後（registry に前の艦の級の字）: 前の艦の長さから縮み、「−N 点」は出さない・tween は残らない', () => {
    const off = ['raid_dock_1_cl', 'raid_dock_1_ca'];
    const sel = dockAt(mount(OWN, 0, 0, undefined, off), 1);
    const m = mount(OWN, 0, sel, 'ca', off);
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    const d = dockOf(m, 0);
    const k0 = getEnemyRecord(gameData, raidTierRecordId(RULES, 'ca')).length_m / getEnemyRecord(gameData, raidTierRecordId(RULES, 'dd')).length_m;
    expect(d.art.scale / d.shipScale).toBeCloseTo(k0, 6); // 重巡の長さから駆逐艦へ縮む
    expect(noteOf(m).visible).toBe(false);
    m.scene.advance(STORE_RAID_ARRIVE_MS + 800);
    expect(d.art.scale).toBeCloseTo(d.shipScale, 9);
    expect(m.scene.tweens.alive()).toBe(0);
    // 知らない字は何もしない（読んで消すのは値段か艦級の字だけ）
    const z = mount(OWN, 0, sel, 'zz', off);
    expect(z.scene.registry.has(STORE_RAID_FX_KEY)).toBe(true);
    expect(dockOf(z, 0).art.scale).toBe(dockOf(z, 0).shipScale);
  });

  it('IP4-1b 見直し: 今の艦のタブは（替える先が無ければ）今までどおり行を選ぶ・駆逐艦だけのドックは前と同じ', () => {
    const one = mount(['raid_destroyer_1'], 999_999);
    one.select(dockAt(one, 1));
    tap(one.panel.chips[0]); // 駆逐艦＝第 1 ドックの今の艦（fits は駆逐艦だけ）
    expect(one.switches).toEqual([]);
    expect(one.entries[one.picked[one.picked.length - 1]!]!.track?.tier).toBe('dd'); // 強化の行（遠距離雷撃など）を選ぶ
    expect(dockOf(one, 0).btn.selected).toBe(false);
    const m = mount(OWN, 999_999);
    m.select(dockAt(m, 1));
    tap(m.panel.chips[2]); // 重巡＝今の艦・替える先なし
    expect(m.switches).toEqual([]);
    expect(m.entries[m.picked[m.picked.length - 1]!]!.track?.tier).toBe('ca');
    m.select(dockAt(m, 1));
    tap(m.panel.chips[0]); // 駆逐艦へ替える先
    tap(m.panel.chips[2]); // 今の艦＝取り消しだけ（行を選ばない）
    expect(m.switches).toEqual(['dd', null]);
    expect(dockOf(m, 0).btn.selected).toBe(true);
    const n = m.picked.length;
    tap(m.panel.chips[2]); // もう一度＝今度は行を選ぶ
    expect(m.switches).toEqual(['dd', null]);
    expect(m.picked.length).toBe(n + 1);
    expect(m.entries[m.picked[n]!]!.track?.tier).toBe('ca');
  });
  it('IP4-1b 見直し: 駆逐艦へ下げていたドックを戦艦へ改装 → 出ていた駆逐艦の長さから伸び、「−N 点」は出す', () => {
    const off = ['raid_dock_1_cl', 'raid_dock_1_ca'];
    const before = mount(OWN, 999_999, 0, undefined, off);
    const pre = before.entries[dockAt(before, 1)]!;
    expect([pre.ship, pre.fit]).toEqual(['ca', 'dd']);
    const fx = storeRaidFxValue(42_000, pre);
    expect(fx).toEqual({ price: 42_000, from: 'dd' });
    const own = [...OWN, 'raid_dock_1_bb'];
    const sel = dockAt(mount(own, 0, 0, undefined, off), 1);
    const m = mount(own, 0, sel, fx, off);
    expect(m.entries[sel]!.fit).toBe('bb'); // 買った改装は off に無い＝出撃する艦
    expect(m.scene.registry.has(STORE_RAID_FX_KEY)).toBe(false);
    const d = dockOf(m, 0);
    const len = (t: RaidTierId): number => getEnemyRecord(gameData, raidTierRecordId(RULES, t)).length_m;
    expect(d.art.scale / d.shipScale).toBeCloseTo(len('dd') / len('bb'), 6); // 重巡（205 m）でなく駆逐艦から
    expect(noteOf(m).visible).toBe(true);
    expect(noteOf(m).text).toBe('−42,000 点');
    m.scene.advance(STORE_RAID_SPENT_MS + STORE_RAID_ARRIVE_MS + 800);
    expect(d.art.scale).toBeCloseTo(d.shipScale, 9);
    expect(m.scene.tweens.alive()).toBe(0);
  });
  it('storeRaidFxValue・storeRaidFxRead: ドックの出ていた艦だけ {値段, 艦の級}・読みは 3 つの形と知らない値', () => {
    const es = storeEntriesOf(gameData, 'ally', OWN);
    const d1 = es.find((e) => e.dock === 1)!;
    const d3 = es.find((e) => e.dock === 3)!; // 未配備＝fit null
    const sq = es.find((e) => e.dock === 0 && !e.track)!;
    expect(storeRaidFxValue(42_000, d1)).toEqual({ price: 42_000, from: 'ca' });
    expect(storeRaidFxValue(18_500, d3)).toBe(18_500);
    expect(storeRaidFxValue(7_500, sq)).toBe(7_500);
    expect(storeRaidFxRead(7_500)).toEqual({ price: 7_500, from: null });
    expect(storeRaidFxRead('cl')).toEqual({ price: 0, from: 'cl' });
    expect(storeRaidFxRead({ price: 42_000, from: 'dd' })).toEqual({ price: 42_000, from: 'dd' });
    for (const v of [undefined, null, 'zz', {}, { price: 1, from: 'zz' }, { price: '1', from: 'dd' }]) expect(storeRaidFxRead(v)).toBeNull();
  });
});

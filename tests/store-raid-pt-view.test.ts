// ストアの「殴り込み」のタブの魚雷艇（v0.14.0。ユーザーの要望「殴り込みの購入画面は艦艇と同様の作りにしてください」）: 桟橋を押すと強化の札 5 枚が魚雷艇の物に替わる。
// 魚雷艇は改装の道とドックに無い＝▲ は出ず、ドックは光らず薄くもならない。初めから交換できる（手持ちの隊がいつもある）。艦級の側は tests/store-raid-view・store-raid-panel
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/ui/menu-ui', async () => (await import('./store-raid-kit')).mocks.menu);
vi.mock('../src/ui/store-label', async () => (await import('./store-raid-kit')).mocks.label);
vi.mock('../src/ui/store-moment', async () => (await import('./store-raid-kit')).mocks.moment);
vi.mock('../src/assets/store-art-queue', async () => (await import('./store-raid-kit')).mocks.queue);
vi.mock('../src/assets/store-pier-paint', async () => (await import('./store-raid-kit')).mocks.pier);
vi.mock('../src/assets/store-port-paint', async () => (await import('./store-raid-kit')).mocks.port);
vi.mock('../src/assets/store-upgrade-paint', async () => (await import('./store-raid-kit')).mocks.upgrade);
vi.mock('../src/assets/store-path-paint', async () => (await import('./store-raid-kit')).mocks.path);

import { gameData } from '../src/config/game-data';
import { PORT_BARS, portBarRect } from '../src/config/store-port-config';
import { RAID_CLASS_UPGRADE_KINDS, RAID_UPGRADE_CLASSES } from '../src/core/raid-allies';
import { emptyStoreState } from '../src/core/store';
import { STORE_RAID_EN } from '../src/i18n/en/store-raid';
import { setLang } from '../src/i18n/lang';
import { storeEntriesOf, storeEntryBuyable } from '../src/ui/store-entries';
import { amber, chip, dockAt, loadRaidView, mount, trackAt, type Mounted } from './store-raid-kit';

await loadRaidView();
const RICH = 9_000_000;
const BARS = Array.from({ length: PORT_BARS }, (_, i) => i);
const FLEET = ['raid_squad_2', 'raid_destroyer_1', 'raid_dock_1_cl', 'raid_destroyer_2'];
const shown = (m: Mounted): string => RAID_UPGRADE_CLASSES[m.view.raid.shown]!;

afterEach(() => setLang('ja'));

describe('桟橋と魚雷艇の強化 5 枚', () => {
  it('桟橋を押すと機関・大型煙幕・Mk 13・船体・ロケット弾。札を押すとその札が選ばれ、初めから交換できる（日本語と英語）', () => {
    for (const lang of ['ja', 'en'] as const) {
      setLang(lang);
      for (const own of [[], FLEET]) {
        const m = mount(own, { points: RICH });
        m.select(dockAt(m, 1));
        m.view.raid.basin.btn.tap();
        expect([shown(m), amber(m)]).toEqual(['pt', ['squad']]);
        for (const s of BARS) {
          m.view.raid.rows[s]!.btn.tap();
          expect([m.at.sel, amber(m), shown(m)], `${s}`).toEqual([trackAt(m, 'pt', s), [`row${s}`], 'pt']);
          const e = m.entries[m.at.sel]!;
          const kind = RAID_CLASS_UPGRADE_KINDS.pt[s]!;
          expect(m.view.raid.rows[s]!.emblem.img.tex).toBe(`up-${kind}`);
          expect(m.view.raid.rows[s]!.name.text).toBe(lang === 'ja' ? e.nameJa : STORE_RAID_EN.card[kind]);
          expect(m.info[m.info.length - 1]!.name).toBe(e.nameJa);
          expect([e.track!.open, e.track!.gate, storeEntryBuyable({ ...emptyStoreState(), owned: own, points: RICH }, e)]).toEqual([true, null, true]);
          expect(m.view.docks.some((d) => d.dim || d.frame.visible)).toBe(false);
        }
      }
    }
  });
  it('魚雷艇を見せている間は改装の道の ▲ が無く、青い線は強化の札の幅だけ。艦級の札を押すと ▲ が戻る', () => {
    const m = mount(FLEET, { points: RICH, W: 1280 });
    m.view.raid.basin.btn.tap();
    const line = (m.view as unknown as { base: { x: number; width: number } }).base;
    const bar = portBarRect(PORT_BARS - 1, 1280);
    expect([m.view.raid.path.notch.shown, line.x + line.width]).toEqual([false, bar.x + bar.w]);
    chip(m, 'cl').tap();
    expect([shown(m), m.view.raid.path.notch.shown]).toEqual(['cl', true]);
  });
  it('札の並びの後ろの 5 枚（30 枚のうち）: 何も持たなくても開いていて（艦級の 25 枚は「その艦級へ」）、効く艦のドックは無い', () => {
    const t = storeEntriesOf(gameData, 'ally', []).filter((e) => e.track !== null);
    expect(t).toHaveLength(30);
    expect(t.map((e) => [e.track!.cls === 'pt', e.track!.gate, e.track!.docks.length])).toEqual(t.map((_, i) => (i < 25 ? [false, 'class', 0] : [true, null, 0])));
  });
});

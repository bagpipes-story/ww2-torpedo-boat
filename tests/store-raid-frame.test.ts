// ストアの殴り込みのタブの見直しの指摘（v0.13.8）: 水上機母艦だけ足りる点で重巡のドックを選んだ時の 2 択・▲ へつながる青い線は主ボタンと琥珀の枠に触れない・次の隊の値段の札は枠の一部（枠と同じ幅・下の縁・枠が上）で、狭い画面の字も枠の内・保存できなかった一言は第 4 ドックの行を途中で切らない。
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
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { PORT_BARS, PORT_BERTH, PORT_BERTHS, PORT_BERTH_BOATS, portActionRect, portBarRect, portBerthRect, portBoatAt, portDockPlate, portDockRect, portPathRect, portTagRect } from '../src/config/store-port-config';
import { STAGE_M, STAGE_NOTICE, STAGE_NOTICE_DOCK, stageActionRect } from '../src/config/store-stage-config';
import { STORE_SAVE_FAILED_JA, STORE_SAVE_FAILED_TOGGLE_JA } from '../src/config/store-layout-config';
import { RAID_TIER_IDS } from '../src/core/raid-refit';
import { STORE_EN } from '../src/i18n/en/store';
import { setLang } from '../src/i18n/lang';
import { storeNoticeLines } from '../src/ui/store-info-layout';
import { storeBerthPrice } from '../src/ui/store-raid-parts';
import { formatPoints } from '../src/ui/store-texts';
import { amber, chip, dockAt, loadRaidView, mount, trackAt } from './store-raid-kit';
import { est } from './store-stage-kit';

await loadRaidView();
const WIDTHS = Array.from({ length: 39 }, (_, i) => 1280 + i * 8);
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const RICH = 9_000_000;
const SLOTS = Array.from({ length: PORT_BARS }, (_, i) => i);
/** 1: 戦艦・2: 重巡 */
const FLEET = ['raid_squad_2', 'raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_dock_1_bb', 'raid_destroyer_2', 'raid_dock_2_cl', 'raid_dock_2_ca'];
afterEach(() => setLang('ja'));

describe('重巡のドックの 2 択の初め', () => {
  it('水上機母艦だけ足りる点（30,000〜41,999）で重巡のドックを選ぶと、枠・影・説明・ドックの行がみな水上機母艦（▲ と強化の帯は出撃する艦のまま）。替える先を取り消しても同じ', () => {
    for (const [points, t] of [[29_999, 'bb'], [30_000, 'av'], [41_999, 'av'], [42_000, 'bb']] as const) {
      const m = mount(FLEET, { points });
      const all = (): unknown[] => [m.at.branch, amber(m), RAID_TIER_IDS[m.view.raid.shown], m.view.docks[1]!.ghostTier, m.info[m.info.length - 1]!.name];
      const want = [t === 'av' ? 1 : 0, [t], 'ca', t, ['重巡', t === 'av' ? '水上機母艦' : '戦艦']];
      m.select(dockAt(m, 2));
      expect(all(), `${points}`).toEqual(want);
      chip(m, 'dd').tap();
      expect(amber(m)).toEqual(['dd']);
      chip(m, 'ca').tap();
      expect(all(), `${points} 取り消し`).toEqual(want);
      chip(m, 'bb').tap();
      expect([m.at.branch, amber(m), RAID_TIER_IDS[m.view.raid.shown]], `${points}`).toEqual([0, ['bb'], 'bb']);
      m.view.docks[1]!.btn.tap();
      expect(all(), `${points} もう一度ドック`).toEqual(want);
    }
  });
});

describe('線と枠', () => {
  it('青い線は強化の札と改装の道の間だけを通る: 主ボタンの白い枠・選んだ札の琥珀の枠（どれも外へ 2 px）に、どの艦級・2 択のどちらでも触れない。▲ は札の下', () => {
    const FRAME = 2;
    for (const W of [1280, 1334, 1480, 1560, 1584]) {
      const things = [portActionRect(W), ...SLOTS.map((s) => portBarRect(s, W)), ...[0, 1, 2, 3, 4].map((k) => portPathRect(k, W))];
      const m = mount(FLEET, { points: RICH, W });
      const clear = (why: string): void => {
        const l = (m.view as unknown as { base: { x: number; y: number; width: number; height: number } }).base;
        for (const r of things) expect(l.y >= r.y + r.h + FRAME || l.y + l.height <= r.y - FRAME, `${W} ${why} ${r.y}`).toBe(true);
        const n = m.view.raid.path.notch.img;
        expect(n.depth).toBeLessThan(m.view.raid.path.cards[0]!.plate.img.depth);
      };
      clear('隊');
      for (const t of RAID_TIER_IDS) for (const slot of SLOTS) {
        m.select(trackAt(m, t, slot));
        clear(`${t} ${slot}`);
      }
      m.select(dockAt(m, 2));
      for (const t of ['bb', 'av'] as const) {
        chip(m, t).tap();
        clear(t);
        m.press();
        clear(`${t} 確かめ`);
      }
    }
  });
  it('次の隊の値段の札は枠の内: 枠と同じ左右と下の縁・枠より下・字は枠より上（1280 の英語は単位なし）', () => {
    for (const lang of ['ja', 'en'] as const) for (const W of [1280, 1560]) for (const owned of [[], ['raid_squad_2']]) for (const points of [0, RICH]) {
      setLang(lang);
      const m = mount(owned, { points, W, sel: 0 });
      const v = m.view.raid.basin as unknown as { frame: { x: number; y: number; w: number; h: number; depth: number; visible: boolean }; tag: { x: number; y: number; w: number; h: number; depth: number }[]; labels: { text: string; x: number }[] };
      const f = v.frame;
      expect([f.visible, v.tag.length]).toEqual([true, points > 0 ? 2 : 1]);
      const plate = v.tag[0]!;
      expect([plate.x, plate.w, plate.y + plate.h]).toEqual([f.x, f.w, f.y + f.h]);
      for (const t of v.tag) expect(t.depth).toBeLessThan(f.depth);
      const price = v.labels[v.labels.length - 1]!;
      expect(price.x).toBe(f.x + f.w / 2);
      expect(price.text.includes(lang === 'ja' ? '点' : 'pts'), `${lang} ${W} ${price.text}`).toBe(W === 1560 || (lang === 'ja' && owned.length === 0));
    }
  });
});

describe('次の隊の値段の札（枠の下の縁の帯）', () => {
  it('どの幅・どの隊・日本語と英語でも、字は枠（4 px）の内の 16 px 以上・札は枠と同じ幅で下の縁に付く・枠は強化の帯の枠に触れない・下の艇に 1 px しかかからない', () => {
    const squads = ALLIES.filter((a) => a.kind === 'squad');
    for (const W of WIDTHS) {
      for (let s = 2; s <= PORT_BERTHS; s++) {
        const r = portBerthRect(s, W);
        const t = portTagRect(s, W);
        expect([t.x, t.w, t.y + t.h]).toEqual([r.x, r.w, r.y + r.h]);
        expect(r.y + r.h + PORT_BERTH.frame / 2, `${W} ${s}`).toBeLessThanOrEqual(portBarRect(0, W).y - 2 - 2);
        const low = portBoatAt(s, PORT_BERTH_BOATS - 1, W);
        expect(low.y + (low.len * PORT_BERTH.beam) / 2 - t.y, `${W} ${s}`).toBeLessThanOrEqual(1);
        const n = formatPoints(squads[s - 2]!.price);
        for (const full of [`${n} 点`, `${n} pts`]) {
          const { text, px } = storeBerthPrice(full, n, t.w);
          expect([full, n]).toContain(text);
          expect(px).toBeGreaterThanOrEqual(16);
          expect(est(text, px), `${W} ${s} ${text}`).toBeLessThanOrEqual(t.w - PORT_BERTH.frame - 2 * PORT_BERTH.pricePad);
          if (W >= 1480) expect(text, `${W}`).toBe(full); // 広い画面は単位つき
        }
      }
    }
  });
});

describe('保存できなかった一言', () => {
  it('第 4 ドックの番号と艦の級と状態を丸ごと覆い（字を半分だけ残さない）、第 3 ドックと主ボタンに触れない', () => {
    const { y, h, textY } = STAGE_NOTICE_DOCK;
    for (const W of WIDTHS) {
      const p = portDockPlate(3, W);
      const third = portDockRect(2, W);
      expect([y <= p.y, y + h >= p.y + p.h, y - 1 > third.y + third.h, y + h + 1 < stageActionRect(W).y]).toEqual([true, true, true, true]);
      for (const text of [STORE_SAVE_FAILED_JA, STORE_SAVE_FAILED_TOGGLE_JA, STORE_EN.saveFailed, STORE_EN.saveFailedToggle]) {
        const lines = storeNoticeLines(text);
        const left = W - STAGE_M - Math.max(...lines.map((l) => est(l, STAGE_NOTICE.px))) - STAGE_NOTICE.padX;
        expect(left, `${W} ${text}`).toBeLessThanOrEqual(p.x);
        expect(Math.abs(textY + ((lines.length - 1) * STAGE_NOTICE.lineH) / 2 - (y + h / 2))).toBeLessThanOrEqual(1);
      }
    }
  });
});

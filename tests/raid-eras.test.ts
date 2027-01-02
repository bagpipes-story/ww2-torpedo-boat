// 殴り込みの装備の時代（v0.14.0。ユーザーの要望「魚雷6本は30面クリア後にアンロックする装備として…30面＝時代にあったもの、50面＝近代化改修、70面＝レールガンなど未来」）: 時代の表 raid_eras と検査 V-S11・
// 鎖の鍵（艦級, 時代, 効きの形）＝後の時代の品が基本の鎖に成り代わらない・面を勝つまで交換できない（規則 purchaseAlly そのものが断る）・ストアの見え方（見えるが押せない・日本語と英語）・出撃の写しの重ね方。
// 後の時代の品はまだ無い（v0.14.1・v0.14.2 で足す）＝ここでは store.json の写しに試しの品を足して確かめる。魚雷艇の基本の 5 本は tests/raid-boat-upgrades。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { gameData, type GameData } from '../src/config/game-data';
import { raidSortieData } from '../src/config/raid-loadout';
import { getRaidAllyCatalogue, raidAllyById } from '../src/config/raid-store-data';
import { purchaseAlly, raidAllyGate, raidAllyLocked, raidUpgradeChains, raidUpgradesOwned } from '../src/core/raid-allies';
import { RAID_ERA_IDS, raidClearedStage, raidStageLocked } from '../src/core/raid-eras';
import { raidUpgradeTracks } from '../src/core/raid-upgrade-tracks';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { parseRaidProgress } from '../src/core/raid-progress';
import { clearRaidMemory, enableRaidMemory, loadRaidCleared, loadRaidProgress } from '../src/systems/raid-storage';
import { clearStoreMemory, enableStoreMemory, loadStoreState, purchaseStoreAlly } from '../src/systems/store-storage';
import { storeEntriesOf, storeEntryAction, storeEntryState, type StoreEntry } from '../src/ui/store-entries';
import { storeEntryActionEn, storeEntryStateEn } from '../src/ui/store-entries-en';
import type { Rec } from './raid-class-kit';

const PROGRESS = { done: 13, total: 13 };
const storeRec = (): Rec => JSON.parse(JSON.stringify((gameData as unknown as Rec)['store'])) as Rec;
const dataOf = (store: Rec): GameData => ({ ...gameData, store }) as unknown as GameData;
const product = (id: string, tier: string, era: string, requires: string | null, effect: Rec, price = 30000): Rec => ({
  id, kind: 'upgrade', tier, era, name_ja: `試し ${id}`, short_ja: `試し ${id}`, desc_ja: '試しの品', price, requires, effect, source: 'design (tests)',
});
/** 試しの後の時代の品: 魚雷艇の船体（基本の鎖と同じ効き）の大戦末期 2 段と、重巡の超重量弾の近代化 1 段 */
const LATER: readonly Rec[] = [
  product('raid_pt_war_hull', 'pt', 'war', null, { kind: 'pt_hull', hull_hp: 245 }),
  product('raid_pt_war_hull_2', 'pt', 'war', 'raid_pt_war_hull', { kind: 'pt_hull', hull_hp: 285 }),
  product('raid_ca_mod_shell', 'ca', 'modern', null, { kind: 'ally_gun_damage', gun_id: 'main_203mm', factor: 1.5 }),
];
function withLater(mut?: (list: Rec[], store: Rec) => void): GameData {
  const store = storeRec();
  const list = store['allies'] as Rec[];
  list.push(...LATER.map((r) => JSON.parse(JSON.stringify(r)) as Rec));
  mut?.(list, store);
  return dataOf(store);
}
const DATA = withLater();
const CAT = getRaidAllyCatalogue(DATA);
const at = (id: string) => raidAllyById(CAT, id)!;
const wallet = (owned: readonly string[], points = 1_000_000): StoreState => ({ ...emptyStoreState(), points, owned: [...owned] });

afterEach(() => {
  clearRaidMemory();
  clearStoreMemory();
  vi.unstubAllGlobals();
});

describe('時代の表（data/store.json の raid_eras）', () => {
  it('基本 0・大戦末期 30・近代化改修 50・未来 70（ユーザーの要望の面）。品に時代が無ければ基本', () => {
    const cat = getRaidAllyCatalogue(gameData);
    expect(cat.eras.map((e) => [e.id, e.unlockStage, e.nameJa])).toEqual([['base', 0, '基本'], ['war', 30, '大戦末期'], ['modern', 50, '近代化改修'], ['future', 70, '未来']]);
    expect(cat.eras.map((e) => e.id)).toEqual([...RAID_ERA_IDS]);
    expect(new Set(cat.allies.map((a) => `${a.era}/${a.unlockStage}`))).toEqual(new Set(['base/0']));
    expect(LATER.map((r) => [at(r['id'] as string).era, at(r['id'] as string).unlockStage])).toEqual([['war', 30], ['war', 30], ['modern', 50]]);
  });
  it('「30 面を勝った」は届いた面 31 から（勝つと次の面が開く）。壊れた値では開かない', () => {
    expect([1, 2, 30, 31, 32, NaN, 0, -3].map(raidClearedStage)).toEqual([0, 1, 29, 30, 31, 0, 0, 0]);
    expect([29, 30, 31, NaN].map((c) => raidStageLocked(30, c))).toEqual([true, false, false, true]);
    expect([0, NaN].map((c) => raidStageLocked(0, c))).toEqual([false, false]);
  });
  it('壊れた表は止まる（V-S11）: 時代の数と順・開く面が増えない・基本が 0 でない・鍵の余り・知らない時代・基本を名指す・鎖が時代をまたぐ・後の時代の鎖の頭に前の品', () => {
    const eras = (s: Rec): Rec[] => s['raid_eras'] as Rec[];
    const cases: ((l: Rec[], s: Rec) => void)[] = [
      (_, s) => void eras(s).pop(),
      (_, s) => void eras(s).reverse(),
      (_, s) => void (eras(s)[2]!['unlock_stage'] = 30),
      (_, s) => void (eras(s)[1]!['unlock_stage'] = 30.5),
      (_, s) => void (eras(s)[0]!['unlock_stage'] = 1),
      (_, s) => void (eras(s)[3]!['unlock_stage'] = 1000),
      (_, s) => void (eras(s)[1]!['note'] = 'x'),
      (_, s) => void (eras(s)[1]!['name_ja'] = ''),
      (_, s) => void (eras(s)[1]!['source'] = 'historical'),
      (_, s) => void delete s['raid_eras'],
      (l) => void (l[l.length - 3]!['era'] = 'space'),
      (l) => void (l[l.length - 3]!['era'] = 'base'),
      (l) => void (l[l.length - 2]!['era'] = 'modern'), // 前の品は大戦末期
      (l) => void (l[l.length - 3]!['requires'] = 'raid_pt_hull_3'), // 後の時代の鎖の頭
      (l) => void (l[l.length - 1]!['requires'] = 'raid_ca_shell_3'),
    ];
    for (const mut of cases) expect(() => getRaidAllyCatalogue(withLater(mut)), mut.toString()).toThrow('V-S11');
    expect(() => getRaidAllyCatalogue(withLater(() => undefined))).not.toThrow();
  });
  it('後の時代の鎖は艦級と時代ごとに 5 本まで・1 本も無くてよい（基本の 5 本は今のまま。V-S10）', () => {
    const kinds: Rec[] = [
      { kind: 'pt_engine', speed_add_kt: 8, accel_factor: 1.3 }, { kind: 'pt_smoke', duration_s: 14, cooldown_s: 14, puff_pool: 64 }, { kind: 'pt_torpedo', torpedo_id: 'us_mk13', speed_kt: 45 }, { kind: 'pt_rocket', salvos: 4, suppress_s: 12 },
    ];
    expect(() => getRaidAllyCatalogue(withLater((l) => void kinds.forEach((e, k) => l.push(product(`raid_pt_war_${k}`, 'pt', 'war', null, e)))))).not.toThrow();
    const without = withLater((l) => void l.splice(l.findIndex((a) => a['id'] === 'raid_pt_hull'), 3));
    expect(() => getRaidAllyCatalogue(without)).toThrow('V-S10'); // 大戦末期の船体は、基本の船体の代わりにならない
  });
});

describe('鎖の鍵は（艦級, 時代, 効きの形）', () => {
  it('同じ効きの後の時代の品は別の鎖＝基本の鎖の段の数・次の段・一番上の段を変えない。効く段は鎖ごとに 1 つずつ', () => {
    const base = raidUpgradeChains(getRaidAllyCatalogue(gameData).allies);
    const all = raidUpgradeChains(CAT.allies);
    expect(all.slice(0, base.length).map((c) => c.map((a) => a.id))).toEqual(base.map((c) => c.map((a) => a.id)));
    expect(all.slice(base.length).map((c) => c.map((a) => a.id))).toEqual([['raid_pt_war_hull', 'raid_pt_war_hull_2'], ['raid_ca_mod_shell']]);
    const own = ['raid_pt_hull', 'raid_pt_hull_2', 'raid_pt_war_hull'];
    expect(raidUpgradesOwned(own, CAT.allies).map((a) => a.id)).toEqual(['raid_pt_hull_2', 'raid_pt_war_hull']);
    const pt = raidUpgradeTracks(own, CAT.allies, 30).filter((t) => t.cls === 'pt');
    expect(pt.map((t) => [t.era, t.slot, t.chain.length, t.level, t.next?.id ?? null])).toEqual([
      ['base', 0, 3, 0, 'raid_pt_engine'], ['base', 1, 3, 0, 'raid_pt_smoke'], ['base', 2, 3, 0, 'raid_pt_mk13'], ['base', 3, 3, 2, 'raid_pt_hull_3'], ['base', 4, 3, 0, 'raid_pt_rocket'],
      ['war', 0, 2, 1, 'raid_pt_war_hull_2'],
    ]);
  });
  it('出撃の写しは時代の順に重ねる＝後の時代の段が基本の段の上に効く（基本だけの持ち物の写しは、後の時代の品が表にあっても同じ）', () => {
    const hull = (d: GameData): unknown => (d.boats.boats as readonly Rec[]).find((b) => b['id'] === 'us_elco80')!['hull_hp'];
    expect(hull(raidSortieData(DATA, ['raid_pt_hull_3']))).toBe(205);
    expect(hull(raidSortieData(DATA, ['raid_pt_war_hull_2', 'raid_pt_hull_3']))).toBe(285);
    expect(JSON.stringify(raidSortieData(DATA, ['raid_pt_hull_3']).boats)).toBe(JSON.stringify(raidSortieData(gameData, ['raid_pt_hull_3']).boats));
  });
});

describe('面を勝つまで交換できない（規則そのもの）', () => {
  it('purchaseAlly: 29 面までは点があっても断る（stage）・30 面を勝てば買える・次の段は前の段の後。魚雷艇の基本の品は 0 面から', () => {
    const s = wallet([]);
    const head = at('raid_pt_war_hull');
    for (const cleared of [0, 29, NaN]) {
      expect(raidAllyGate([], head, cleared, CAT.allies)).toBe('stage');
      expect(raidAllyLocked([], head, cleared)).toBe(true); // 表を渡さなくても面は見る
      expect(purchaseAlly(s, head, cleared, CAT.allies)).toEqual({ ok: false, reason: 'stage' });
    }
    const r = purchaseAlly(s, head, 30, CAT.allies);
    expect(r.ok && [r.state.points, r.state.owned]).toEqual([970_000, ['raid_pt_war_hull']]);
    expect(purchaseAlly(s, at('raid_pt_war_hull_2'), 30, CAT.allies)).toEqual({ ok: false, reason: 'locked' });
    expect(purchaseAlly(wallet(['raid_pt_war_hull']), at('raid_pt_war_hull_2'), 29, CAT.allies)).toEqual({ ok: false, reason: 'stage' });
    expect(purchaseAlly(s, at('raid_pt_engine'), 0, CAT.allies).ok).toBe(true);
    expect(purchaseAlly(wallet([], 5999), at('raid_pt_engine'), 0, CAT.allies)).toEqual({ ok: false, reason: 'short' });
  });
  it('友軍艦の後の時代: 面が先・艦級が後（50 面を勝っても、重巡へ届いていなければ locked）・持っている物は面に依らず効く', () => {
    const shell = at('raid_ca_mod_shell');
    expect(raidAllyGate([], shell, 49, CAT.allies)).toBe('stage');
    expect(raidAllyGate([], shell, 50, CAT.allies)).toBe('class');
    const ca = CAT.allies.filter((a) => a.kind === 'refit' && a.tier === 'ca').slice(0, 1).map((a) => a.id);
    expect(raidAllyGate(ca, shell, 50, CAT.allies)).toBeNull();
    const gate = (owned: readonly string[], cleared: number): unknown => raidUpgradeTracks(owned, CAT.allies, cleared).filter((t) => t.era === 'modern').map((t) => [t.cls, t.open, t.gate, t.unlockStage]);
    expect([gate([], 0), gate([], 50), gate(ca, 50)]).toEqual([[['ca', false, 'stage', 50]], [['ca', false, 'class', 50]], [['ca', true, null, 50]]]);
    expect(raidUpgradesOwned(['raid_ca_mod_shell'], CAT.allies).map((a) => a.id)).toEqual(['raid_ca_mod_shell']);
  });
  it('保存の口（purchaseStoreAlly）も届いた面で断る: ?debug の写し &raidreached=30 では断り（点も持ち物も変わらない）、31 で買える。画面の見え方に頼らない', () => {
    enableStoreMemory(DATA, 100_000);
    enableRaidMemory(30);
    expect([loadRaidProgress().reached, loadRaidCleared()]).toEqual([30, 29]);
    const before = JSON.stringify(loadStoreState(DATA));
    expect(purchaseStoreAlly(DATA, 'raid_pt_war_hull')).toEqual({ ok: false, reason: 'stage' });
    expect(JSON.stringify(loadStoreState(DATA))).toBe(before);
    enableRaidMemory(31);
    expect(loadRaidCleared()).toBe(30);
    expect(purchaseStoreAlly(DATA, 'raid_pt_war_hull').ok).toBe(true);
    expect(loadStoreState(DATA).owned).toContain('raid_pt_war_hull');
  });
  it('前の版の面の保存（装備の選び loadout つき）も届いた面として読める・&raidreached は保存を書かない', () => {
    const saved = JSON.stringify({ v: 1, reached: 31, stage: 12, doctrine: 'auto', squads: 4, destroyers: 2, loadout: 'default' });
    expect(raidClearedStage(parseRaidProgress(saved).reached)).toBe(30);
    const box = new Map([['night-hunters.raid', saved]]);
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) });
    expect(loadRaidCleared()).toBe(30);
    enableRaidMemory(71);
    expect(loadRaidCleared()).toBe(70);
    expect(box.get('night-hunters.raid')).toBe(saved);
    clearRaidMemory();
    expect(loadRaidCleared()).toBe(30);
  });
});

describe('ストアの見え方（見えるが押せない）', () => {
  const entry = (owned: readonly string[], cleared: number, id: string): StoreEntry => storeEntriesOf(DATA, 'ally', owned, [], cleared).find((e) => e.id === id)!;
  it('開いていない時代の品: 「30 面クリアで開く」・主ボタンは「先に 30 面をクリア」で押せない（英語も）。勝てば値段と「交換する」', () => {
    const s = wallet([]);
    const e = entry([], 29, 'raid_pt_war_hull');
    expect([e.track!.cls, e.track!.era, e.track!.gate, e.track!.unlockStage]).toEqual(['pt', 'war', 'stage', 30]);
    expect(storeEntryState(s, e, PROGRESS)).toEqual({ text: '30 面クリアで開く', tone: 'short' });
    expect(storeEntryAction(s, e, PROGRESS)).toMatchObject({ sub: '先に 30 面をクリア', enabled: false, act: 'none' });
    expect(storeEntryStateEn(s, e, PROGRESS).text).toBe('Clear stage\u00a030 to unlock');
    expect(storeEntryActionEn(s, e, PROGRESS)).toMatchObject({ sub: 'Clear stage\u00a030 first', enabled: false, act: 'none' });
    const open = entry([], 30, 'raid_pt_war_hull');
    expect(storeEntryState(s, open, PROGRESS)).toEqual({ text: '30,000 点', tone: 'price' });
    expect(storeEntryAction(s, open, PROGRESS)).toMatchObject({ enabled: true, act: 'buy' });
  });
  it('友軍艦の後の時代: 面を勝つまではドックへも進まない・勝った後で艦級が無ければ今の艦級の止め方（ドックへ）。基本の札の並びと中身は後の時代の品が増えても同じ', () => {
    const s = wallet([]);
    expect(storeEntryAction(s, entry([], 49, 'raid_ca_mod_shell'), PROGRESS)).toMatchObject({ enabled: false, act: 'none', sub: '先に 50 面をクリア' });
    expect(storeEntryAction(s, entry([], 50, 'raid_ca_mod_shell'), PROGRESS).act).toBe('goto');
    const ids = (d: GameData): string[] => storeEntriesOf(d, 'ally', [], [], 0).map((e) => e.id);
    expect(ids(DATA).filter((id) => !LATER.some((r) => r['id'] === id))).toEqual(ids(gameData));
  });
});

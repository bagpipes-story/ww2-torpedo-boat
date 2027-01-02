// ストアの「殴り込み」のタブの説明の列の中身（v0.13.8。ui/store-raid-info）: ドック・隊・強化の題と数と段の升が data と持ち物から・日本語と英語で同じ分かれと数・砲と船体の失う分を隠さない。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { raidStoreShipStats, raidTierRecordId } from '../src/config/raid-class-upgrades';
import { getRaidRules } from '../src/config/raid-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { PORT_FORK_JA, PORT_GUN_INCH, portRepairNoteJa } from '../src/config/store-port-config';
import { purchaseAlly } from '../src/core/raid-allies';
import { raidTierTorpedoes, RAID_TIER_IDS } from '../src/core/raid-refit';
import { SeededRng } from '../src/core/rng';
import { emptyStoreState, type StoreState } from '../src/core/store';
import { storeEntriesOf, type StoreEntry } from '../src/ui/store-entries';
import { storeEntriesOfEn } from '../src/ui/store-entries-en';
import { raidInfoOf, type RaidInfo } from '../src/ui/store-raid-info';
import { raidInfoOfEn } from '../src/ui/store-raid-info-en';

const ALLIES = getRaidAllyCatalogue(gameData).allies;
const RULES = getRaidRules(gameData);
const st = (owned: string[] = [], off: string[] = []): StoreState => ({ ...emptyStoreState(), owned, off });
const MID = st(['raid_squad_2', 'raid_squad_3', 'raid_destroyer_1', 'raid_destroyer_2', 'raid_dock_1_cl', 'raid_dd_far', 'raid_dd_repair', 'raid_dd_repair_2', 'raid_cl_rapid']);
const entry = (s: StoreState, f: (e: StoreEntry) => boolean): StoreEntry => storeEntriesOf(gameData, 'ally', s.owned, s.off).find(f)!;
const info = (s: StoreState, f: (e: StoreEntry) => boolean, branch: 0 | 1 = 0, swap: (typeof RAID_TIER_IDS)[number] | null = null): RaidInfo => raidInfoOf({ data: gameData, state: s, entry: entry(s, f), branch, swap });
const row = (i: RaidInfo): string => i.stats.map((s) => `${s.label} ${s.from ?? '-'}>${s.to}${s.unit}${s.less ? ' less' : ''}${s.loss ? ' loss' : ''}`).join(' | ');

describe('ドック', () => {
  it('駆逐艦 → 軽巡: 船体は応急修理込み・魚雷は無くなる（隠さない）', () => {
    const i = info(MID, (e) => e.dock === 2);
    expect(i.meta).toBe('第 2 ドック ・ フレッチャー級 → クリーブランド級'); // 買う艦の級の名を先に見せる
    expect(i.name).toEqual(['駆逐艦', '軽巡']);
    expect(row(i)).toBe('船体（強化込み） 600>900 | 主砲 5>6インチ | 魚雷 10>0本 loss');
    expect(i.text).toMatch(/^敵の駆逐艦・軽巡・水上機母艦を砲で撃つ/);
    expect(i.warn).toBe('');
  });
  it('重巡: 札で選んだ最終段（戦艦・水上機母艦）と「どちらか 1 つ」', () => {
    const ca = st(['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_ca_repair']);
    const bb = info(ca, (e) => e.dock === 1);
    expect(bb.name).toEqual(['重巡', '戦艦']);
    expect(bb.meta).toBe('第 1 ドック ・ バルチモア級 → ノースカロライナ級');
    expect(row(bb)).toBe('船体（強化込み） 1320>2200 | 主砲 8>16インチ');
    expect(bb.warn).toBe(PORT_FORK_JA);
    const av = info(ca, (e) => e.dock === 1, 1);
    expect(av.name).toEqual(['重巡', '水上機母艦']);
    expect(av.meta).toBe('第 1 ドック ・ バルチモア級 → 水上機母艦カーチス');
    expect(row(av)).toBe('船体（強化込み） 1320>800 loss | 主砲 8>5インチ loss | 搭載機 0>2機'); // 失う砲も出す
  });
  it('替える先（無料）は注意を出さない・未配備は data の説明・最終段は今の艦の数だけ', () => {
    const ca = st(['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca']);
    const sw = info(ca, (e) => e.dock === 1, 0, 'dd');
    expect(sw.name).toEqual(['重巡', '駆逐艦']);
    expect(row(sw)).toBe('船体 1100>300 loss | 主砲 8>5インチ loss | 魚雷 0>10本');
    expect(sw.warn).toBe('');
    const empty = info(st(), (e) => e.dock === 1);
    expect(empty.meta).toBe('第 1 ドック ・ フレッチャー級');
    expect(empty.name).toEqual(['未配備', '駆逐艦']);
    expect(empty.text).toBe(ALLIES.find((a) => a.id === 'raid_destroyer_1')!.descJa);
    const done = info(st([...ca.owned, 'raid_dock_1_bb']), (e) => e.dock === 1);
    expect(done.name).toBe('戦艦');
    expect(row(done)).toBe('船体 ->2200 | 主砲 ->16インチ');
  });
  it('大きい艦へ改装して船体の数が下がる時だけ、わけ（応急修理は艦級ごと）を働きの下に書く', () => {
    const cl = ['raid_destroyer_1', 'raid_dock_1_cl', 'raid_cl_repair', 'raid_cl_repair_2'];
    const i = info(st(cl), (e) => e.dock === 1);
    expect(row(i)).toBe('船体（強化込み） 1260>1100 loss | 主砲 6>8インチ');
    expect(i.text.split('\n')[1]).toBe(portRepairNoteJa('重巡', 0, '軽巡', 2));
    expect(info(st([...cl, 'raid_ca_repair', 'raid_ca_repair_2']), (e) => e.dock === 1).text).not.toContain('\n');
    // 元から小さい艦（水上機母艦）・無料の入れ替えで小さい艦へ戻す時は書かない
    const ca = st(['raid_destroyer_1', 'raid_dock_1_cl', 'raid_dock_1_ca', 'raid_ca_repair']);
    expect(info(ca, (e) => e.dock === 1, 1).text).not.toContain('\n');
    expect(info(ca, (e) => e.dock === 1, 0, 'dd').text).not.toContain('\n');
  });
  it('口径の表は data の艦の記録の主砲（一番大きい main_NNNmm）と同じ', () => {
    for (const t of RAID_TIER_IDS) {
      const rec = (gameData.enemies.enemies as unknown as readonly { id: string; guns?: readonly { id: string }[]; ship_guns?: readonly { id: string }[] }[]).find((x) => x.id === raidTierRecordId(RULES, t))!;
      const mm = [...(rec.guns ?? []), ...(rec.ship_guns ?? [])].map((g) => Number(/^main_(\d+)mm/.exec(g.id)?.[1] ?? 0));
      expect(Math.round(Math.max(...mm) / 25.4), t).toBe(PORT_GUN_INCH[t]);
    }
  });
});

describe('隊と強化', () => {
  it('隊: 今の数 → 次の数・3 隻ずつ・全部持てば今の数だけ', () => {
    const i = info(MID, (e) => e.ally?.kind === 'squad');
    expect(i.meta).toBe('魚雷艇の隊 ・ 持っている 3/8');
    expect(i.name).toBe('第 4 隊');
    expect(row(i)).toBe('隊 3>4 | 魚雷艇 9>12隻');
    const all = info(st(ALLIES.filter((a) => a.kind === 'squad').map((a) => a.id)), (e) => e.ally?.kind === 'squad');
    expect(all.meta).toBe('魚雷艇の隊 ・ 持っている 8/8');
    expect(row(all)).toBe('隊 ->8 | 魚雷艇 ->24隻');
  });
  it('強化: 今 → 次と段の升（持っている・次・先）・小さいほど良い散布', () => {
    const dd = info(MID, (e) => e.id === 'raid_dd_repair_3');
    expect(dd.meta).toBe('フレッチャー級 ・ ドック 2');
    expect(dd.name).toBe('応急修理');
    expect(row(dd)).toBe('船体 600>750');
    expect(dd.ladder).toEqual([
      { level: 'Lv1', value: '450', state: 'owned' }, { level: 'Lv2', value: '600', state: 'owned' }, { level: 'Lv3', value: '750', state: 'next' }, { level: 'Lv4', value: '900', state: 'later' }, { level: 'Lv5', value: '1,050', state: 'later' },
    ]);
    expect(row(info(MID, (e) => e.id === 'raid_cl_rapid_2'))).toBe('毎分 9>10発/門');
    expect(row(info(MID, (e) => e.id === 'raid_bb_radar'))).toBe('散布 300>276m less');
    expect(info(MID, (e) => e.id === 'raid_bb_radar').meta).toBe('ノースカロライナ級 ・ 戦艦へ改装で開く');
    expect(row(info(MID, (e) => e.id === 'raid_dd_far'))).toBe('雷撃 ->3800m'); // みな持っている
    expect(row(info(MID, (e) => e.id === 'raid_av_cats'))).toBe('搭載 2>3機');
  });
  it('追加装備（v0.13.9）: 15 品の数の名・単位・向き・買うまで無い働きは前の値なし・2 つ目の数は CIC と応急電源と対水上レーダー', () => {
    const at = (id: string, own: string[] = []): string => row(info(st(own), (e) => e.id === id));
    expect(at('raid_dd_sonar')).toBe('魚雷を聞きつける距離 ->800m');
    expect(at('raid_dd_sonar_2', ['raid_dd_sonar'])).toBe('魚雷を聞きつける距離 800>1200m');
    expect(at('raid_dd_cic')).toBe('5 インチ砲の散布 160>136m less | 魚雷の間隔 3>2.8度 less');
    expect(at('raid_dd_cic_3', ['raid_dd_cic', 'raid_dd_cic_2'])).toBe('5 インチ砲の散布 112>96m less | 魚雷の間隔 2.6>2.4度 less');
    expect(at('raid_dd_warhead')).toBe('命中 1 本の数え方 1>1.5本ぶん');
    expect(at('raid_cl_flashless')).toBe('受ける敵弾 100>90% less');
    expect(at('raid_cl_star')).toBe('照らした艦への散布 100>90% less');
    expect(at('raid_cl_reach')).toBe('6 インチ砲の射程 5000>5400m');
    expect(at('raid_ca_ready')).toBe('5 インチ砲 毎分 10>13発/門');
    expect(at('raid_ca_pump')).toBe('1 分に直る船体 ->8%');
    expect(at('raid_ca_vt')).toBe('水上機を撃つ距離 ->2500m');
    expect(at('raid_bb_tds')).toBe('沈むまでの九三式 3>4本');
    expect(at('raid_bb_battery')).toBe('別の的を撃つ両用砲 ->2基');
    expect(at('raid_bb_power')).toBe('大破した時の砲の速さ 40>52% | 大破した時の速力 65>72%');
    expect(at('raid_av_radar')).toBe('開戦から発進まで 20>17秒 less | 速さ 87>93kt');
    expect(at('raid_av_call')).toBe('旗艦を照らす間隔 ->100秒');
    expect(at('raid_av_call_2', ['raid_av_call'])).toBe('旗艦を照らす間隔 100>70秒 less');
    expect(at('raid_av_bomb')).toBe('爆弾の威力 100>150');
    // みな持っていれば今の値だけ（2 つ目も）
    expect(at('raid_bb_power_3', ['raid_bb_power', 'raid_bb_power_2', 'raid_bb_power_3'])).toBe('大破した時の砲の速さ ->70% | 大破した時の速力 ->83%');
  });
  it('水上機母艦の応急修理は沈む九三式の本数も見せる（ユーザーの決め U-A25）。前の段と同じ本数なら前の値は出さない・ほかの艦級は船体だけ', () => {
    const lv = (n: number): string[] => Array.from({ length: n }, (_, k) => (k ? `raid_av_repair_${k + 1}` : 'raid_av_repair'));
    expect(row(info(st(), (e) => e.id === 'raid_av_repair'))).toBe('船体 800>1200 | 沈むまでの九三式 ->2本');
    expect(row(info(st(lv(2)), (e) => e.id === 'raid_av_repair_3'))).toBe('船体 1600>2000 | 沈むまでの九三式 2>3本');
    expect(row(info(st(), (e) => e.id === 'raid_bb_repair'))).toBe('船体 2200>2640');
  });
  it('戦艦の応急修理の説明の「今と同じく N 本で沈む」は、水中防御を持っていればその本数（隣の札と食い違わない）。ほかの艦級と、持っていない時は data の字のまま', () => {
    const at = (own: string[], id: string, en = false): string => {
      const s = st(own);
      const e = (en ? storeEntriesOfEn : storeEntriesOf)(gameData, 'ally', own).find((x) => x.id === id)!;
      return (en ? raidInfoOfEn : raidInfoOf)({ data: gameData, state: s, entry: e, branch: 0, swap: null }).text;
    };
    const plain = ALLIES.find((a) => a.id === 'raid_bb_repair')!.descJa;
    expect(at([], 'raid_bb_repair')).toBe(plain);
    expect(plain).toContain('九三式は今と同じく 3 本で沈む');
    const own = ['raid_bb_tds', 'raid_bb_tds_2'];
    expect(at(own, 'raid_bb_repair')).toBe(plain.replace('今と同じく 3 本', '今と同じく 5 本'));
    expect(at([...own, 'raid_bb_repair'], 'raid_bb_repair_2')).toContain('九三式は今と同じく 5 本で沈む');
    expect([at([], 'raid_bb_repair', true), at(['raid_bb_tds'], 'raid_bb_repair', true)].map((t) => /(\d) Type 93 torpedoes still sink one/.exec(t)?.[1])).toEqual(['3', '4']);
    for (const id of ['raid_dd_repair', 'raid_cl_repair', 'raid_ca_repair', 'raid_av_repair']) expect(at(own, id)).toBe(ALLIES.find((a) => a.id === id)!.descJa);
  });
});

describe('日本語と英語', () => {
  it('乱数の持ち物で、どの札も同じ分かれと数（英語は ASCII と · × → ° だけ・題と本文が空でない）', () => {
    const rng = new SeededRng(11);
    for (let n = 0; n < 40; n++) {
      let s = { ...st(), points: 9_999_999 };
      for (let i = 0; i < Math.floor(rng.next() * 70); i++) {
        const r = purchaseAlly(s, ALLIES[Math.floor(rng.next() * ALLIES.length)], 0, ALLIES);
        if (r.ok) s = { ...r.state, points: 9_999_999 };
      }
      const ja = storeEntriesOf(gameData, 'ally', s.owned, s.off);
      const en = storeEntriesOfEn(gameData, 'ally', s.owned, s.off);
      const ships = raidStoreShipStats(gameData, s.owned, ALLIES, RULES);
      ja.forEach((e, i) => {
        for (const branch of [0, 1] as const) {
          for (const swap of [null, ...e.fits.filter((t) => t !== e.fit)]) {
            const a = raidInfoOf({ data: gameData, state: s, entry: e, branch, swap });
            const b = raidInfoOfEn({ data: gameData, state: s, entry: en[i]!, branch, swap });
            const num = (x: RaidInfo): unknown => ({ s: x.stats.map(({ label: _l, unit: _u, ...v }) => v), l: x.ladder, two: Array.isArray(x.name), warn: x.warn !== '', where: x.where !== '' });
            expect(num(b), e.id).toEqual(num(a));
            expect(JSON.stringify(b)).toMatch(/^[\x20-\x7e\u00a0·×→°]+$/);
            expect(a.stats.length).toBeGreaterThan(0);
            expect(a.stats.length).toBeLessThanOrEqual(3);
            expect(a.text).not.toBe('');
            // ドックの船体は出撃の写しと同じ（応急修理込み）
            if (e.dock > 0 && e.fit && swap === null && (e.ship === 'bb' || e.ship === 'av') && e.fit === e.ship) expect(a.stats[0]!.to).toBe(ships.hull[e.fit]);
          }
        }
      });
    }
    expect(raidTierTorpedoes(RULES.allies, 'dd')).toBe(10);
  });
});

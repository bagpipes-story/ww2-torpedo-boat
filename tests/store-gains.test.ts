// ストアの「艇の装備」の効きの数（v0.13.7。ui/store-gains・config/store-gear-config）: どの品も前 → 後が data と同じ・日本語と英語で同じ数・種類と絵と付く所がある・図の艇は品の付く艇だけ。
import { describe, expect, it } from 'vitest';
import { applyStoreItems, effectiveStoreItems } from '../src/config/custom-loadout';
import { gameData, type GameData } from '../src/config/game-data';
import { getStoreCatalogue, pathValue } from '../src/config/store-data';
import { getRadarData } from '../src/config/radar-mission-data';
import { STORE_BOAT_IDS, STORE_CATEGORY, STORE_CATS, STORE_CAT_JA, STORE_GAIN_JA, STORE_GEAR_ART, STORE_STANDING_GUNS, storeCatIndex, storeGearArt, storeMissionNoJa, storeShownBoat, type StoreGainKey } from '../src/config/store-gear-config';
import type { StoreItem } from '../src/core/store';
import { STORE_GAIN_EN, STORE_STAGE_EN } from '../src/i18n/en/store-stage';
import { menuEntries } from '../src/core/briefing';
import { STORE_DESC_EN } from '../src/i18n/en/store';
import { storeFitCells, storeGainParts, storeGains, storeGearMissions, storeWorkCells } from '../src/ui/store-gains';
import { storeGainsEn } from '../src/ui/store-gains-en';
import { storeMissionText } from '../src/ui/store-info-layout';

const ITEMS = getStoreCatalogue(gameData).items;
const item = (id: string): StoreItem => ITEMS.find((i) => i.id === id)!;
type Rec = Record<string, unknown>;
const boatOf = (d: GameData, id: string): Rec => (d.boats.boats as readonly Rec[]).find((b) => b['id'] === id)!;
const missionOf = (d: GameData, id: string): Rec => (d.missionsSeed.missions as readonly Rec[]).find((m) => m['id'] === id)!;

describe('効きの数', () => {
  it('9 品の前 → 後（設計の表）', () => {
    const row = (id: string): string => storeGains(gameData, item(id)).map((s) => `${s.label} ${s.from ?? '-'}>${s.to}${s.unit}${s.prefix ?? ''}${s.less ? ' less' : ''}${s.loss ? ' loss' : ''}`).join(' | ');
    expect(row('torp_mk13')).toBe('雷速 27>33.5kt | 不発 7>3% less | 射程 12344>5760m loss');
    expect(row('torp_rack6')).toBe('魚雷 4>6本');
    expect(row('gun_37mm')).toBe('重い砲 0>75発/分 | 弾倉 50>80発');
    expect(row('gun_40mm')).toBe('重い砲 ->+75発/分 | 弾倉 ->+30発');
    expect(row('fuel_tank')).toBe('燃料の割当 1>1.25×');
    expect(row('engine_tuned')).toBe('最大速力 39>41kt | 加速 1>1.1×');
    expect(row('smoke_large')).toBe('煙幕 5>8秒 | 次の煙幕まで 20>15秒 less');
    expect(row('radar_so')).toBe('映る距離 ->4000m | 掃引 ->3秒');
    expect(row('crew_veteran')).toBe('弾倉交換 3.2>2秒 less | 消火 1>0.6秒 less');
  });

  it('後の値は品を当てた出撃の data と同じ（効く任務のどれでも）・前の値は当てる前の data と同じ', () => {
    // 升の鍵 → 任務の艇と任務の記録からの値
    const read: Readonly<Record<StoreGainKey, (d: GameData, mission: string) => unknown>> = (() => {
      const boat = (path: string) => (d: GameData, m: string): unknown => pathValue(boatOf(d, missionOf(d, m)['player_boat'] as string), path);
      const torp = (f: (t: GameData['torpedoes']['torpedoes'][number]) => unknown) => (d: GameData, m: string): unknown => f(d.torpedoes.torpedoes.find((t) => t.id === missionOf(d, m)['torpedo_type'])!);
      const model = (key: 'ship_range_m' | 'sweep_s') => (d: GameData, m: string): unknown => {
        const r = (missionOf(d, m)['v0_1_prototype'] as Rec)['radar'] as Rec | undefined;
        return r && getRadarData(d).models[r['model'] as string]![key];
      };
      const heavy = (d: GameData, m: string): number => (boat('gun_battery.groups')(d, m) as readonly Rec[]).filter((g) => (g['damage'] as number) >= 8).reduce((a, g) => a + (g['rounds_per_min'] as number), 0);
      return {
        speed: torp((t) => t.settings[t.default_setting]!.speed_kt), range: torp((t) => t.settings[t.default_setting]!.range_m), duds: torp((t) => Math.round(t.reliability.dud * 1000) / 10),
        torpedoes: boat('torpedoes.count'), heavy, magazine: boat('gun_battery.magazine.rounds'), fuel: (d, m) => (missionOf(d, m)['v0_1_prototype'] as Rec)['fuel_allotment_gal'], top: boat('speed_max_kt'), accel: boat('accel_mps2'),
        smoke: boat('smoke.duration_s'), recharge: boat('smoke.cooldown_s'), ship: model('ship_range_m'), sweep: model('sweep_s'), reload: boat('gun_battery.magazine.reload_s'), douse: boat('damage.extinguish_hold_s'),
      };
    })();
    for (const it of ITEMS) {
      const missions = getStoreCatalogue(gameData).openMissionIds.filter((m) => effectiveStoreItems(gameData, m, [it.id]).length > 0);
      expect(missions.length, it.id).toBeGreaterThan(0);
      for (const m of missions) {
        const after = applyStoreItems(gameData, m, [it.id]);
        for (const g of storeGainParts(gameData, it)) {
          const was = read[g.key](gameData, m) as number;
          const now = read[g.key](after, m) as number;
          const tag = `${it.id} ${m} ${g.key}`;
          if (typeof g.to === 'string') expect(now - was, tag).toBe(Number(g.to));
          else if (g.prefix === '×') expect(now / was, tag).toBeCloseTo(g.to, 9);
          else expect(now, tag).toBeCloseTo(g.to, 9);
          if (g.from !== null && g.prefix !== '×') expect(was, tag).toBeCloseTo(g.from, 9);
          // 良くなる・悪くなるの印は数の向きと同じ
          if (g.from !== null && typeof g.to === 'number') expect(g.loss === true, tag).toBe(g.less ? g.to > g.from : g.to < g.from);
        }
      }
    }
  });

  it('日本語と英語は同じ数・名と単位は表に全部ある', () => {
    for (const it of ITEMS) {
      const strip = (s: ReturnType<typeof storeGains>): unknown[] => s.map(({ label: _l, unit: _u, ...v }) => v);
      expect(strip(storeGainsEn(gameData, it))).toEqual(strip(storeGains(gameData, it)));
      expect(storeGains(gameData, it).length).toBeLessThanOrEqual(3);
    }
    expect(Object.keys(STORE_GAIN_EN)).toEqual(Object.keys(STORE_GAIN_JA));
    for (const [label, unit] of Object.values(STORE_GAIN_EN)) expect(`${label}${unit}`).toMatch(/^[\x20-\x7e]+$/);
  });
});

describe('種類・絵・付く所', () => {
  it('どの品にも種類と名と絵がある・種類の語は日本語と英語で揃う', () => {
    for (const it of ITEMS) {
      const cat = STORE_CATEGORY[it.effect.kind];
      expect(STORE_CATS).toContain(cat);
      expect(storeCatIndex(it)).toBe(STORE_CATS.indexOf(cat));
      expect(STORE_GEAR_ART[it.id], `品 ${it.id} の絵の行が src/config/store-gear-config.ts の STORE_GEAR_ART に無い（描き手が無い間は art: '' ＝木箱）`).toBeDefined();
      expect(storeGearArt(it).art).not.toBe('');
    }
    expect(Object.keys(STORE_GEAR_ART)).toEqual(ITEMS.map((i) => i.id)); // 表の順・余りなし
    expect(Object.keys(STORE_STAGE_EN.cat)).toEqual([...STORE_CATS]);
    expect(Object.keys(STORE_CAT_JA)).toEqual([...STORE_CATS]);
  });
  it('表に無い新しい品は木箱の絵で種類の付く所へ', () => {
    const art = storeGearArt({ id: 'depth_charge', effect: { kind: 'boat_engine', speedAddKt: 1, accelFactor: 1 } });
    expect(art.art).toBe('');
    expect(art.fit.cut).toBe(true);
  });
  it('付く所は艇の内（輪の端まで。艇の長さ 800・マストの上まで）', () => {
    for (const { fit } of Object.values(STORE_GEAR_ART)) {
      expect(fit.x - fit.rx).toBeGreaterThanOrEqual(-10);
      expect(fit.x + fit.rx).toBeLessThanOrEqual(800);
      expect(fit.cy + fit.ry).toBeLessThanOrEqual(280);
      expect(fit.cy - fit.ry).toBeGreaterThanOrEqual(0);
    }
  });
  it('図の艇は品の付く艇だけ（砲は重い砲の無い Elco 77）', () => {
    for (const it of ITEMS) expect(it.boats, it.id).toContain(storeShownBoat(it));
    for (const it of ITEMS) expect(storeShownBoat(it) === 'us_elco77', it.id).toBe(STORE_CATEGORY[it.effect.kind] === 'gun' && it.boats.includes('us_elco77'));
    expect(storeShownBoat({ boats: ['us_higgins78'], effect: item('fuel_tank').effect })).toBe('us_higgins78');
  });
  it('番号は任務の選択画面の札と同じ（core/briefing の menuEntries）', () => {
    expect(storeGearMissions(gameData).map((m) => [m.id, m.no])).toEqual(menuEntries(gameData.missionsSeed.missions, 'us_pt').map((m, i) => [m.id, i + 1]));
  });
  it('立っている重い砲の表は boats.json の装備と同じ（図の艇と一言の「標準装備」）', () => {
    for (const b of STORE_BOAT_IDS) {
      const groups = pathValue(boatOf(gameData, b), 'gun_battery.groups') as readonly { id: string; damage: number }[];
      expect(groups.filter((g) => g.damage >= 8).length > 0, b).toBe(STORE_STANDING_GUNS[b].length > 0);
      const guns = JSON.stringify(boatOf(gameData, b)['guns']);
      for (const g of ['37mm', '40mm'] as const) expect(guns.includes(g), `${b} ${g}`).toBe(STORE_STANDING_GUNS[b].includes(g));
    }
  });
  it('説明の文の任務の id は番号に（括弧の中が id だけなら消す）・画面の説明に id は残らない', () => {
    const no = new Map(storeGearMissions(gameData).map((m) => [m.id, m.no]));
    const ja = (t: string): string => storeMissionText(t, no, storeMissionNoJa);
    const en = (t: string): string => storeMissionText(t, no, STORE_STAGE_EN.missionNo);
    expect(ja('Elco 77（us_01）で効く')).toBe('Elco 77で効く');
    expect(ja('us_05・us_07 は史実で積む')).toBe('任務 5・6 は史実で積む');
    expect(ja('us_01〜us_06 で効く')).toBe('任務 1・2・3・4・6・7 で効く');
    expect(en('For the Elco 77 (us_01), and us_02, us_04.')).toBe('For the Elco 77, and missions 2, 4.');
    expect(en('Good. us_05 to us_07 carry it.')).toBe('Good. Missions 5, 6, 7 carry it.');
    expect(ja('us_99 は表に無い')).toBe('us_99 は表に無い');
    for (const it of ITEMS) for (const t of [ja(it.descJa), en(STORE_DESC_EN[it.id] ?? '')]) expect(t, it.id).not.toMatch(/(us|jp)_\d/);
  });
  it('効く任務と積める艇の升: 米の 7 任務・灯るのは前の「効く任務」の行と同じ', () => {
    for (const it of ITEMS) {
      const cells = storeWorkCells(gameData, it);
      // 並びと番号は任務の選択画面（data の order）＝ us_07「D-Day」は 5 番目
      expect(cells.map((c) => c.id)).toEqual(['us_01', 'us_02', 'us_03', 'us_04', 'us_07', 'us_05', 'us_06']);
      expect(cells.map((c) => c.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
      expect(cells.filter((c) => c.works).map((c) => c.id).sort()).toEqual(getStoreCatalogue(gameData).openMissionIds.filter((m) => effectiveStoreItems(gameData, m, [it.id]).length > 0));
      expect(storeFitCells(it).filter((c) => c.fits).map((c) => c.id)).toEqual(STORE_BOAT_IDS.filter((b) => it.boats.includes(b)));
    }
  });
});

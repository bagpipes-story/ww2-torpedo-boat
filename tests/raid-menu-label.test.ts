// v0.13.1 IP3 の見直し: 殴り込みの編成の画面の見出し「編成（手持ち: … ・ 補強: …）」に出す補強は駆逐艦の段だけ（ui/raid-menu-texts の raidLabelUpgrades。艦級の補強は出撃にはみな入る）。
// scenes/raid-menu-scene は Phaser を読むので source の pin で結ぶ: 見出しの 1 行は日本語と英語の両方の枝で raidLabelUpgrades を通す。幅: 全部を持った時に濾さない並びは
// 一番狭い 1,280 の画面からはみ出し、濾した並びは収まる（はみ出さないのは濾しのおかげ＝濾しを外すと壊れるのが分かる）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAID_MENU_LABEL_PX, RAID_MENU_TITLE_X } from '../src/config/raid-menu-config';
import { raidUpgradesOwned } from '../src/core/raid-allies';
import { raidLabelUpgrades, raidOwnedLabelJa } from '../src/ui/raid-menu-texts';
import { raidOwnedLabelEn } from '../src/ui/raid-menu-texts-en';
import { textWidthPx } from './pt-ui-kit';
import { ALLIES, RULES } from './raid-class-kit';

const W_MIN = 1280;
/** 見出しは左の RAID_MENU_TITLE_X から右の同じ余白まで（tests/i18n-raid-store の編成の札の確かめと同じ） */
const LIMIT = W_MIN - 2 * RAID_MENU_TITLE_X;
const code = readFileSync(join(__dirname, '..', 'src', 'scenes', 'raid-menu-scene.ts'), 'utf8');

describe('編成の画面の見出しの補強（scenes/raid-menu-scene の pin）', () => {
  it('見出しの 1 行は英語の枝も日本語の枝も raidLabelUpgrades(ups) を通す・出撃の upgradeIds は濾さない', () => {
    const lines = code.split('\n').filter((l) => l.includes('const label = isEn() ? '));
    expect(lines.length).toBe(1);
    const line = lines[0]!;
    const at = line.indexOf(' : raidOwnedLabelJa(');
    expect(at).toBeGreaterThan(0);
    const en = line.slice(line.indexOf('isEn() ? '), at);
    const ja = line.slice(at);
    expect(en).toContain('raidOwnedLabelEn(this.owned.squads, this.owned.destroyers, raidLabelUpgrades(ups).map((u) => u.id), mixed)');
    expect(ja).toContain('raidOwnedLabelJa(this.owned.squads, this.owned.destroyers, raidLabelUpgrades(ups).map((u) => u.shortJa), mixed)');
    // 濾さない ups はこの行に無い（ups が出るのは raidLabelUpgrades の引数だけ）
    expect(line.split('raidLabelUpgrades(ups)').join('')).not.toMatch(/\bups\b/);
    // 見出しを組むのはこの行だけ（import の名のほかに呼ぶ所は無い）
    expect(code.split('raidOwnedLabelEn(').length - 1).toBe(1);
    expect(code.split('raidOwnedLabelJa(').length - 1).toBe(1);
    expect(code).toContain('    this.upgradeIds = ups.map((u) => u.id);');
  });
});

describe('見出しの幅（一番狭い 1,280・隊 8・友軍艦 4 隻・全部の補強を持っている）', () => {
  const tops = raidUpgradesOwned(ALLIES.map((a) => a.id), ALLIES);
  const shown = raidLabelUpgrades(tops);
  const S = RULES.player.squadsMax;
  const D = RULES.allies.destroyersMax;
  it('濾すと駆逐艦の 2 本（遠距離雷撃・応急修理 Lv5）だけで収まる（日本語と英語・駆逐艦／友軍艦）', () => {
    expect(tops.length).toBe(10);
    expect(shown.map((u) => u.id)).toEqual(['raid_dd_far', 'raid_dd_repair_5']);
    for (const mixed of [false, true]) {
      const ja = raidOwnedLabelJa(S, D, shown.map((u) => u.shortJa), mixed);
      const en = raidOwnedLabelEn(S, D, shown.map((u) => u.id), mixed);
      expect(textWidthPx(ja, RAID_MENU_LABEL_PX), ja).toBeLessThanOrEqual(LIMIT);
      expect(textWidthPx(en, RAID_MENU_LABEL_PX), en).toBeLessThanOrEqual(LIMIT);
    }
  });
  it('濾さない 10 本（艦級の補強 8 本を足す）ははみ出す（日本語も英語も）＝収まるのは濾しのおかげ', () => {
    for (const mixed of [false, true]) {
      const ja = raidOwnedLabelJa(S, D, tops.map((u) => u.shortJa), mixed);
      const en = raidOwnedLabelEn(S, D, tops.map((u) => u.id), mixed);
      expect(textWidthPx(ja, RAID_MENU_LABEL_PX), ja).toBeGreaterThan(LIMIT);
      expect(textWidthPx(en, RAID_MENU_LABEL_PX), en).toBeGreaterThan(LIMIT);
    }
  });
});

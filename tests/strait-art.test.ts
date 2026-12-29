// v0.8.0 S2（spec-v0800 §4.3・§4.10・§5.2・§7 の 9、brief L15）: 海峡の両岸の字（systems/strait-terrain。陸の絵は v0.13.17 から systems/land-fx＝tests/land-*）。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { buildWorldSetup } from '../src/systems/world-setup';

const code = (p: string): string => readFileSync(`src/${p}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

describe('陸と字（systems/strait-terrain）', () => {
  const s = code('systems/strait-terrain.ts');
  it('字だけ（陸の絵は systems/land-fx。区間は tests/land-place）。毎フレームの口・描き直し・テクスチャ化は無い', () => {
    expect(s).not.toMatch(/\bupdate\w*\(|\.clear\(\)|generateTexture|tweens|scene\.add\.graphics/);
  });
  it('字は島の名・切れ目の名・揚陸の地の名と矢印（us_04 は 5。どれも data の shores・transit から）。字の Text は label の 1 か所だけで作る', () => {
    expect(s.split('scene.add.text(').length - 1).toBe(1);
    const u = buildWorldSetup(gameData, 'us_04', {});
    const sh = u.shores!;
    const n = sh.north.labels.length + sh.south.labels.length + sh.north.gaps.length + sh.south.gaps.length + (u.transit ? 1 : 0);
    expect(n).toBe(5);
    expect([...sh.north.labels, ...sh.south.labels].map((l) => l.labelJa)).toEqual(['コロンバンガラ島', 'ギゾ島', 'アランデル島']);
    expect([sh.south.gapLabelJa, u.transit!.vilaLabelJa, u.transit!.inbound.edge]).toEqual(['ファーガソン水道', 'ビラ', 'west']);
    expect(s).toContain("const text = east ? `${name} ${STRAIT_LANDING_ARROW_EAST_JA}` : `${STRAIT_LANDING_ARROW_WEST_JA} ${name}`;"); // v0.11.0 S5: name は英語なら eastEn（i18n/en/strait）
  });
  it('world-art: 両岸の任務だけ作り（陸の絵の後）、破棄する', () => {
    const w = code('systems/world-art.ts');
    expect(w).toContain('this.strait = w.setup.shores ? new StraitTerrain(scene, w.setup) : null;');
    expect(w.indexOf('this.land = new LandFx(')).toBeLessThan(w.indexOf('this.strait = '));
    expect(w).toContain('this.strait?.destroy();');
  });
});

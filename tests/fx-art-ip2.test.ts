// v0.7.0 IP2（実機 2 回目の直し。ユーザーの U6「砲撃、爆撃で命中した際の爆発エフェクトの大きさ自体はいいのですが、少し眩しく感じるため、フラッシュのような白色や輝度は落ち着かせてください」・
// U7「魚雷の爆発はもっと轟沈感を出すために派手に水柱を立たせてください」）: 爆発の明るさの定数と、魚雷の命中の水柱（systems/torpedo-column-fx・water-spouts）の作法。
// - U6: 閃光は白でなく琥珀・頂の α ≤ 0.6、火球 α ≤ 0.85、2 つ目の閃光は ADD をやめた、水柱・柱・衝撃波は白でなく α を下げた、砲口炎の絵の芯 < 1、昼の海は ADD を下げる（world-art が段を渡す）。大きさと長さは IP1b のまま。
// - U7: 柱の絵と時刻は v0.13.16 の水の絵（tests/water-art）。ここは経路と作法だけ。
// - 経路: mission-scene の onTorpedoHit だけが 'torpedo' を渡す（見た目だけの引数。論理と呼ぶ順は同じ）。確保は constructor だけ・乱数は絵だけの種・300 行。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ART_SEED_SPARK, ART_SEED_SINK, ART_SEED_BATTERY } from '../src/config/blast-art-config';
import { ART_SEED_WATER } from '../src/config/water-art-config';
import {
  EXPLOSION_DAY_ADD_DIM, EXPLOSION_FIRE_ALPHA, EXPLOSION_FIRE_RADIUS_M, EXPLOSION_FLASH_ALPHA, EXPLOSION_FLASH_RADIUS_M, EXPLOSION_FLASH_S, EXPLOSION_FLASH_TINT, EXPLOSION_SPLASH_ALPHA, EXPLOSION_SPLASH_TINT,
  MUZZLE_CORE_ALPHA, MUZZLE_RAY_ALPHA, ART_SEED_FX,
} from '../src/config/fx-art-config';
import { FIRE_RAMP, LIGHT_AIR_SHARE, LIGHT_AIR_TINT, LIGHT_BLAST, LIGHT_FIRE, LIGHT_GUN } from '../src/config/fire-art-config';
import { FIRE_GROW } from '../src/assets/fx-shape';

const read = (f: string): string => readFileSync(f, 'utf8');
const code = (f: string): string => read(f).replace(/\/\/[^\n]*/g, '');

describe('U6: 砲撃・爆撃の命中の爆発を眩しくしない（大きさと長さはそのまま）', () => {
  it('閃光は琥珀（青が赤の半分以下＝白でない）・頂の α ≤ 0.6、火球 α ≤ 0.85、水柱は白でなく α ≤ 0.75、大きさと長さは IP1b のまま', () => {
    const r = (EXPLOSION_FLASH_TINT >> 16) & 255; const b = EXPLOSION_FLASH_TINT & 255;
    expect(b).toBeLessThanOrEqual(r / 2);
    expect(EXPLOSION_FLASH_ALPHA).toBeLessThanOrEqual(0.6);
    expect(EXPLOSION_FIRE_ALPHA).toBeLessThanOrEqual(0.85);
    expect(FIRE_GROW.alpha0).toBe(EXPLOSION_FIRE_ALPHA);
    expect(EXPLOSION_SPLASH_TINT).not.toBe(0xffffff);
    expect(EXPLOSION_SPLASH_ALPHA).toBeLessThanOrEqual(0.75);
    expect([EXPLOSION_FLASH_RADIUS_M, EXPLOSION_FLASH_S, EXPLOSION_FIRE_RADIUS_M]).toEqual([100, 0.2, 64]);
    expect(Math.max(...MUZZLE_CORE_ALPHA)).toBeLessThan(1);
    expect(MUZZLE_RAY_ALPHA).toBeLessThan(0.95);
    expect(EXPLOSION_DAY_ADD_DIM).toBeGreaterThan(0);
    expect(EXPLOSION_DAY_ADD_DIM).toBeLessThan(1);
  });
  it('v0.13.16: 火の玉も光も ADD を使わず、光は頂に上限（海 0.8・船体はその 0.4 倍まで）・色は暖色だけ（青 ≤ 赤の 0.55）・炎の頂は白でない。昼の海の割合は world-art が夜明けの段から毎フレーム渡す', () => {
    for (const f of ['src/systems/explosion-fx.ts', 'src/systems/fire-kit.ts', 'src/systems/light-fx.ts', 'src/systems/flipbook-pool.ts']) expect(code(f), f).not.toContain('BLEND_ADD');
    for (const m of code('src/systems/explosion-fx.ts').matchAll(/light\.flash\([^;]*?LIGHT_\w+, ([0-9.]+)/g)) expect(Number(m[1])).toBeLessThanOrEqual(0.8);
    expect(LIGHT_AIR_SHARE).toBeLessThanOrEqual(0.4);
    for (const c of [LIGHT_GUN, LIGHT_BLAST, LIGHT_FIRE, LIGHT_AIR_TINT]) expect(c & 255).toBeLessThanOrEqual(((c >> 16) & 255) * 0.55);
    expect(FIRE_RAMP[FIRE_RAMP.length - 1]![3]).toBeLessThan(200);
    const wa = code('src/systems/world-art.ts');
    expect(wa).toContain('this.explosions.setDaylight(w.dawn.lightStep / SEA_LIGHT_STEPS);');
    expect(wa.indexOf('setDaylight(')).toBeLessThan(wa.indexOf('this.explosions.update(realDt);'));
    const ef = code('src/systems/explosion-fx.ts');
    expect(ef).toContain('this.kit.light.setDim(1 - EXPLOSION_DAY_ADD_DIM');
  });
});

describe('U7: 魚雷の命中の水柱', () => {
  it('経路: mission-scene の onTorpedoHit だけが playExplosion に \'torpedo\' を渡す。explosion-fx は不発でない魚雷の命中だけ水柱を立て、白い水柱の柱と爆発の水滴は出さない', () => {
    const ms = read('src/scenes/mission-scene.ts');
    expect(ms.split("dud, 'torpedo')").length - 1).toBe(1);
    expect(ms).toContain("onTorpedoHit: (x, y, dud) => {\n      playExplosion(this, x, y, dud, 'torpedo');");
    const ef = code('src/systems/explosion-fx.ts');
    expect(ef).toContain('if (dud) this.small(x, y);\n    else if (torpedo) this.torpedo(x, y, size);'); // v0.13.9: size は殴り込みの大型弾頭だけ 1 でない
    expect(ef.split('this.column.play(x, y, size);').length - 1).toBe(1); // 水柱は torpedo() の中だけ
    expect(ef.slice(ef.indexOf('private torpedo('), ef.indexOf('private pillar('))).toContain('this.column.play(x, y, size);');
    expect(ef).not.toContain('sparks.drops(');
  });
  it('IP4: jp_04 の輸送船が魚雷で沈む時も大きな水柱（世界の onSunk に見た目の印 \'torpedo\' だけ。命中スロー・揺れ・呼ぶ順は今のまま）。ほかの撃破は blast のまま', () => {
    const wl = read('src/systems/world-landing.ts');
    expect(wl).toContain("    this.ship.sink();\n    this.onSunk(x, y, 'torpedo');");
    expect(wl.split("'torpedo')").length - 1).toBe(1);
    const mw = read('src/systems/mission-world.ts');
    expect(mw).toContain("const onSunk = (x: number, y: number, look: ExplosionLook = 'craft'): void => { if (!s.evac) this.slowMoLeftS = s.slowMoSeconds; this.events.onTargetDestroyed(x, y, look); };");
    const ms = read('src/scenes/mission-scene.ts');
    expect(ms).toContain('onTargetDestroyed: (x, y, look) => {\n      playExplosion(this, x, y, false, look);\n      this.shakeCamera();');
    for (const f of ['convoy', 'barge-hunt', 'pt-squadron', 'gunboat', 'world-arms']) expect(read(`src/systems/${f}.ts`)).not.toContain("'torpedo')");
  });
  it('作法: 確保は constructor だけ（play・update に new・add なし）・乱数は絵だけの新しい種・300 行以下', () => {
    const s = code('src/systems/torpedo-column-fx.ts');
    const ctor = s.slice(s.indexOf('  constructor('), s.indexOf('  play('));
    const rest = s.slice(s.indexOf('  play('), s.indexOf('  destroy('));
    expect(ctor).toContain('this.spouts = new WaterSpouts('); // 柱の絵は systems/water-spouts の層 2 枚（柱ごとに Image を作らない）
    expect(rest).not.toMatch(/\bnew\s|tweens\.add|scene\.add\.|\.map\(|\.filter\(/);
    const ws = code('src/systems/water-spouts.ts');
    expect(ws.slice(ws.indexOf('  play('))).not.toMatch(/\bnew\s|scene\.add\.|addQuadLayer\(|\.map\(|\.filter\(/);
    expect(ws.split('new SeededRng(').length - 1).toBe(1);
    expect(new Set([ART_SEED_WATER, ART_SEED_SPARK, ART_SEED_SINK, ART_SEED_BATTERY, ART_SEED_FX]).size).toBe(5);
    for (const f of ['src/systems/torpedo-column-fx.ts', 'src/systems/water-spouts.ts', 'src/assets/water-column-shape.ts', 'src/config/water-art-config.ts', 'src/systems/explosion-fx.ts', 'src/systems/fire-kit.ts', 'src/scenes/mission-scene.ts']) {
      expect(read(f).split('\n').length - 1, f).toBeLessThanOrEqual(300);
    }
    expect(read('src/config/water-art-config.ts')).not.toMatch(/^import /m);
  });
});

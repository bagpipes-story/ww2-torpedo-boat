// v0.7.0 S3b（アートと音①：コードで描く絵。spec-v0700 §5.2・§5.3・§5.7・§7.7）: 演出の Phaser に依らない規則と、作法の pin。
// - 航跡と水柱の絵は tests/water-look、爆発・炎・煙・光の見た目と数は tests/fire-art（v0.13.16 から）。
// - 絵の置き方は同じ種なら同じ（描く順を固定）。
// - source の pin: Boot の 1 行・SplashPool と砲口炎 7 か所の鍵・mission-effects は登録の口だけ（new も tween も無い）・world-art が作って登録し破棄で外す・プールの使い回しが確保をしない・
//   私的な絵のプールは readonly で出す（行数は増やさない）・新しい鍵は D2 の 5 つ。描画の規則（update で確保しない・絵だけの乱数）は tests/art-rules が fx-art・wake-fx・explosion-fx に自動で効く。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EXPLOSION_RING_RADIUS_UNITS } from '../src/assets/art-dims';
import { easeOutCubic } from '../src/assets/fx-shape';
import { BLEND_ADD } from '../src/config/fx-art-config';
import { FX_DEPTH } from '../src/config/fx-depth-config';

const read = (f: string): string => readFileSync(f, 'utf8');

describe('絵の置き方', () => {
  it('曲線: Cubic.easeOut（0 → 1・単調・終わりで 1）', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeCloseTo(0.875);
    let prev = -1;
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const e = easeOutCubic(t);
      expect(e).toBeGreaterThanOrEqual(prev);
      prev = e;
    }
    expect(BLEND_ADD).toBe(1); // Phaser.BlendModes.ADD
    expect(EXPLOSION_RING_RADIUS_UNITS).toBe(40);
  });
});

describe('作法の pin（S3b）', () => {
  it('Boot は generateFxTextures を generateSeaTextures の直後に 1 回。fx-art は sea-art の paintCanvas（鍵が無い時だけ描く）で描く。使わなくなった絵（水柱・航跡・火球・炎）は作らない', () => {
    const boot = read('src/scenes/boot-scene.ts');
    expect(boot.split('generateFxTextures(this);').length - 1).toBe(1);
    expect(boot.indexOf('generateFxTextures(this);')).toBeGreaterThan(boot.indexOf('generateSeaTextures(this);'));
    const art = read('src/assets/fx-art.ts');
    expect(art).toContain("import { paintCanvas } from './sea-art';");
    expect(art).toContain('discTexSize(EXPLOSION_RING_RADIUS_UNITS, k, 8)');
    for (const k of ['TEXTURE_KEYS.muzzleFlash', 'TEXTURE_KEYS.oilSlick']) expect(art).toContain(k);
    expect(art).not.toMatch(/generateTexture|\.clear\(\)/);
    const keys = read('src/config/game-config.ts');
    expect(keys).toContain("muzzleFlash: 'tex-muzzle-flash'");
    expect(keys).not.toMatch(/tex-splash|tex-wake-(boat|ship|puff)|tex-fireball|tex-flame/);
  });
  it('SplashPool はこま送りの飛沫（systems/water-spouts）を借りる側の数と scale で出す。砲口炎 7 か所の閃光は tex-muzzle-flash、爆発の輪・目標の輪・爆弾は tex-explosion-ring のまま', () => {
    const sp = read('src/systems/splash-pool.ts');
    expect(sp).toContain("this.spouts.play('spout', x, y, this.scaleMiss * SPOUT_TALL_PER_SCALE);"); // 大きさは借りる側の scale のまま（絵は systems/water-spouts）
    expect(sp).not.toContain('TEXTURE_KEYS.explosionRing');
    for (const f of ['src/systems/enemy-fire.ts', 'src/systems/shore-battery.ts', 'src/systems/pt-gun.ts', 'src/systems/world-arms.ts', 'src/systems/barge-hunt.ts', 'src/systems/pt-squadron.ts', 'src/entities/ally-destroyer.ts']) {
      const s = read(f);
      expect(s.split('TEXTURE_KEYS.muzzleFlash').length - 1, f).toBe(1);
      expect(/this\.flash(Img)? = [\s\S]{0,40}TEXTURE_KEYS\.muzzleFlash/.test(s) || /flash\w* = this\.\w+ \|\| aa \? scene\.add\.image\(0, 0, TEXTURE_KEYS\.muzzleFlash/.test(s), f).toBe(true);
    }
    for (const f of ['src/systems/pt-gun.ts', 'src/systems/barge-hunt.ts']) expect(read(f), f).toMatch(/this\.ring = [^\n]*TEXTURE_KEYS\.explosionRing/);
    expect(read('src/systems/air-strike-flight.ts')).toContain('TEXTURE_KEYS.explosionRing');
    expect(read('src/systems/enemy-seaplane.ts')).toContain('TEXTURE_KEYS.explosionRing');
    expect(read('src/systems/mission-effects.ts')).not.toContain('TEXTURE_KEYS.explosionRing'); // 見越し点は v0.13.20 から照準の輪（systems/torpedo-marks。HUD の 1 枚の絵）
  });
  it('mission-effects の playExplosion は名前と引数のまま登録先へ渡すだけ（new も tween も無い）。world-art が作って登録し、破棄で外す（R12）。mission-scene は onTorpedoHit の 1 行に見た目の印だけ（IP2）', () => {
    const me = read('src/systems/mission-effects.ts');
    expect(me).toContain("export function playExplosion(scene: Phaser.Scene, x: number, y: number, dud: boolean, look: ExplosionLook = 'blast'): void {");
    expect(me).toContain("explosions?.play(x, y, dud, look === 'torpedo', look === 'blast' || look === 'craft' ? BOAT_BLAST_SIZE : 1);");
    expect(me).toContain('export function registerExplosionFx(fx: ExplosionFx | null): void {');
    expect(me).not.toMatch(/tweens\.add/);
    expect(me).not.toMatch(/forScene/);
    const wa = read('src/systems/world-art.ts');
    expect(wa).toContain('registerExplosionFx(this.explosions);');
    expect(wa).toContain('registerExplosionFx(null);');
    expect(wa.indexOf('registerExplosionFx(null);')).toBeLessThan(wa.indexOf('this.explosions.destroy();'));
    const ms = read('src/scenes/mission-scene.ts');
    expect(ms.split('playExplosion(this, ').length - 1).toBe(5);
    expect(ms.split("'torpedo')").length - 1).toBe(1); // IP2: 魚雷の命中だけ（論理と呼ぶ順は同じ）
    expect(ms).toContain("onTorpedoHit: (x, y, dud) => {\n      playExplosion(this, x, y, dud, 'torpedo');");
    expect(ms).toContain("import { DebugRanges, LeadMarker, playExplosion } from '../systems/mission-effects';");
  });
  it('explosion-fx（v0.13.16 から systems/fire-kit で組む）: 確保は constructor だけ（play・update に new・tween・add.image が無い）、足す光の重ね方（ADD）は使わない、砲弾の不発は火花と小さい煙だけ・魚雷の不発は細い水しぶきと火花と弱い光だけ（どちらも火の玉も命中の水柱も無し）', () => {
    const s = read('src/systems/explosion-fx.ts').replace(/\/\/[^\n]*/g, '');
    expect(s.slice(s.indexOf('  play('))).not.toMatch(/\bnew\s|tweens\.add|scene\.add\./);
    const small = s.slice(s.indexOf('private small('), s.indexOf('private dud('));
    expect(small).not.toMatch(/kit\.blast|column/);
    const dud = s.slice(s.indexOf('private dud('), s.indexOf('private big('));
    expect(dud).toContain('this.column.dud(x, y);');
    expect(dud).not.toMatch(/kit\.blast|column\.play|smoke/);
    for (const f of ['src/systems/fire-kit.ts', 'src/systems/light-fx.ts', 'src/systems/smoke-field.ts', 'src/systems/flipbook-pool.ts', 'src/systems/sink-fx.ts']) {
      const t = read(f).replace(/\/\/[^\n]*/g, '');
      const rest = t.slice(t.lastIndexOf('  constructor('));
      expect(rest.slice(rest.indexOf('\n  }\n')), f).not.toMatch(/\bnew\s|scene\.add\.|tweens|Math\.random/);
      expect(t, f).not.toContain('BLEND_ADD');
      expect(read(f).split('\n').length, f).toBeLessThanOrEqual(301);
    }
  });
  it('wake-fx: 確保は constructor だけ、深さ FX_DEPTH.wake の 1 層、濃さは状態の速さから、自艇は w.band、見えない船体の航跡は消す。私的な絵のプールは readonly で出した', () => {
    const s = read('src/systems/wake-fx.ts').replace(/\/\/[^\n]*/g, '');
    const upd = s.slice(s.indexOf('  update('), s.indexOf('  destroy('));
    expect(upd).not.toMatch(/\bnew\s|scene\.add\.|\.push\(/);
    expect(s.split('addQuadLayer(').length - 1).toBe(1); // 全部の船体の航跡を 1 枚の層に（泡の Image を作らない）
    expect(s).toContain('addQuadLayer(scene, FX_DEPTH.wake,');
    expect(FX_DEPTH.wake).toBeGreaterThan(3); // 暴風の帯の上・雷跡の下
    expect(FX_DEPTH.wake).toBeLessThan(FX_DEPTH.track);
    expect(read('src/systems/world-art.ts')).toContain('this.wake.update(realDt, w);');
    expect(upd).toContain('wakeStrength(i === 0 ? w.band : null,');
    expect(upd).toContain('st.speedMps');
    expect(s).not.toMatch(/Math\.(sqrt|hypot)/);
    for (const [f, line] of [
      ['src/systems/escort-boat.ts', '  readonly sprite: Phaser.GameObjects.Image;'],
      ['src/systems/gunboat.ts', '  readonly sprite: Phaser.GameObjects.Image;'],
      ['src/systems/barge-hunt.ts', '  readonly sprites: Phaser.GameObjects.Image[] = [];'],
      ['src/systems/convoy.ts', '  readonly sprites: Phaser.GameObjects.Image[] = [];'],
      ['src/systems/pt-squadron.ts', '  readonly sprites: Phaser.GameObjects.Image[] = [];'],
      ['src/systems/evac-boats-view.ts', '  readonly imgs: Phaser.GameObjects.Image[] = [];'],
    ] as const) expect(read(f), f).toContain(line);
    expect(read('src/systems/evac-flights.ts')).toContain('    boats, //');
    expect(read('src/systems/world-visuals.ts')).toContain('w.art.update(realDt, w);');
  });
  it('触った src の 300 行のファイル（pt-squadron・mission-scene）は 300 行のまま、新しいファイルは 300 行以下', () => {
    for (const f of ['src/systems/pt-squadron.ts', 'src/scenes/mission-scene.ts']) expect(read(f).split('\n').length - 1, f).toBeLessThanOrEqual(300);
    for (const f of ['src/assets/fx-art.ts', 'src/assets/fx-shape.ts', 'src/systems/wake-fx.ts', 'src/systems/explosion-fx.ts', 'src/systems/world-art.ts', 'src/config/fx-art-config.ts']) expect(read(f).split('\n').length - 1, f).toBeLessThanOrEqual(300);
  });
});

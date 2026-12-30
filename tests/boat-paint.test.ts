// 艇と大発の絵の決まり（v0.7.0 IP3 の U10「自機（魚雷艇）と大発も視覚的なクオリティを上げてください」から）: 細部の表は layout と揃う・大発の色と輪郭（焼いた画素。艇は tests/relief-colors）・
// 密度の通り道（鍵の絵の画素 = 論理の寸法 × 密度・表示は artImageScale）。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOAT_ART_LAYOUTS, type BoatArtKind } from '../src/config/boat-art-config';
import { BOAT_PAINT_DETAILS } from '../src/config/boat-paint-config';
import { gameData, getBargeParams, getPrototypeMission } from '../src/config/game-data';
import { ENEMY_BARGE_PALETTE, RELIEF_PALETTES, RIM_LOOKS } from '../src/config/relief-art-config';
import { fakeArtScene, hsvOf, isAllyLit, isEnemyHue, meanOf, shareOf, texPixels, srcModule, type MadeArt, type PaintFn } from './relief-kit';

const { paintBargeTexture } = await srcModule<{ paintBargeTexture: PaintFn }>('assets', 'barge-art');

describe('艇の細部の表（config/boat-paint-config）', () => {
  it('細部の表は layout と揃う: 銃座の描き方は guns と同じ数、米の艇は発射管・日本の艇は架台の魚雷、H-38 は魚雷なし', () => {
    for (const kind of Object.keys(BOAT_PAINT_DETAILS) as BoatArtKind[]) expect(BOAT_PAINT_DETAILS[kind].guns.length, kind).toBe(BOAT_ART_LAYOUTS[kind].guns.length);
    expect([BOAT_PAINT_DETAILS.elco80.torpedo, BOAT_PAINT_DETAILS.elco77.torpedo, BOAT_PAINT_DETAILS.t38.torpedo]).toEqual(['tube', 'tube', 'rack']);
    expect(BOAT_ART_LAYOUTS.h38.tubes).toHaveLength(0);
    expect(BOAT_PAINT_DETAILS.elco80.guns).toContain('bofors');
    expect(BOAT_PAINT_DETAILS.elco77.guns).not.toContain('bofors');
  });
});

describe('大発の描き方（assets/relief-barge）', () => {
  const barge = getBargeParams(gameData, getPrototypeMission(gameData, 'us_03'))!;
  const spec = { lengthUnits: barge.boundsMarginM * 2, beamUnits: 3.4 * (gameData.hitRateModel.world.sprite_scale as number) };
  it.each([['敵', false, isEnemyHue], ['味方', true, isAllyLit]] as const)('%s: 色は陣営の系統だけ・絵は船体の矩形いっぱい', (_n, friendly, hueOk) => {
    const made: MadeArt[] = [];
    paintBargeTexture(fakeArtScene(made) as never, spec, friendly);
    expect(shareOf(made[0]!.img!, hueOk)).toBeGreaterThan(0.99);
    const { w, h, img } = made[0]!;
    expect([w, h]).toEqual(texPixels(made[0]!.key, spec.lengthUnits, spec.beamUnits));
    let n = 0;
    for (let i = 3; i < img!.length; i += 4) if (img![i]! > 127) n++;
    expect(n / (w * h)).toBeGreaterThan(0.78); // 角ばった船形（艇首の道板は幅 0.76B）
  });
  it('敵の大発は艦の舷より明るく鮮やかな赤（平均で v 0.6 以上・彩度 0.6 以上）・縁は敵の機と同じくらい明るい（v0.13.17 IP1「浅瀬の上の大発が暗色系統で見づらい」）', () => {
    const made: MadeArt[] = [];
    paintBargeTexture(fakeArtScene(made) as never, spec, false);
    const c = hsvOf(...meanOf(made[0]!.img!));
    expect(c.v).toBeGreaterThan(0.6);
    expect(c.s).toBeGreaterThan(0.6);
    expect(ENEMY_BARGE_PALETTE.length).toBe(RELIEF_PALETTES.enemy.length);
    for (const m of ENEMY_BARGE_PALETTE) expect(isEnemyHue(hsvOf(m[0], m[1], m[2])), `${m}`).toBe(true);
    const lum = ([r, g, b]: readonly number[]): number => 0.3 * r! + 0.59 * g! + 0.11 * b!;
    expect(lum(RIM_LOOKS.enemyBarge.color)).toBeGreaterThan(lum(RIM_LOOKS.enemy.color) * 1.25);
  });
  it('作法: 描き方のファイルは phaser を import せず 300 行以下・絵の乱数は使わない', () => {
    for (const f of ['src/assets/relief-boat.ts', 'src/assets/relief-barge.ts', 'src/assets/relief-transport.ts', 'src/config/boat-paint-config.ts']) {
      const s = readFileSync(f, 'utf8');
      expect(s, f).not.toMatch(/from 'phaser'/);
      expect(s, f).not.toMatch(/Math\.random|rng/);
      expect(s.split('\n').length, f).toBeLessThanOrEqual(300);
    }
    expect(readFileSync('src/config/boat-paint-config.ts', 'utf8')).not.toMatch(/^import /m);
  });
});

describe('密度の通り道（v0.7.0 IP2b・IP3。tests/art-inventory から移した）', () => {
  it('IP2b・IP3 の密度の通り道: 描く所（relief-texture）が S 倍の画素、密度のある鍵の Image を作る所はみな game-config の artImageScale（1 / RENDER_SCALE / 密度）', () => {
    const tex = readFileSync('src/assets/relief-texture.ts', 'utf8');
    for (const line of ['const [w, h] = [size.w * S, size.h * S];', 'paintCanvas(scene, key, w, h, (c) => {']) expect(tex).toContain(line);
    expect(readFileSync('src/config/game-config.ts', 'utf8')).toContain('return 1 / RENDER_SCALE / artTexDensity(key);');
    const sites: Record<string, string> = {
      'entities/destroyer.ts': 'scene.add.image(start.x, start.y, textureKey).setScale(artImageScale(textureKey))',
      'entities/ally-destroyer.ts': 'TEXTURE_KEYS.destroyerFriendly).setScale(artImageScale(TEXTURE_KEYS.destroyerFriendly))',
      'entities/ally-ship.ts': 'TEXTURE_KEYS.transportFriendly).setScale(artImageScale(TEXTURE_KEYS.transportFriendly))',
      'entities/player-boat.ts': 'scene.add.image(start.x, start.y, textureKey).setScale(artImageScale(textureKey))',
      'systems/escort-boat.ts': 'scene.add.image(b.x, b.y, textureKey).setTint(ESCORT_TINT).setScale(artImageScale(textureKey))',
      'systems/gunboat.ts': 'scene.add.image(b.x, b.y, boatTextureKey(p.boatId)).setTint(ESCORT_TINT).setScale(artImageScale(boatTextureKey(p.boatId)))',
      'systems/evac-boats-view.ts': 'scene.add.image(0, 0, textureKey).setScale(this.scale)',
      'systems/barge-hunt.ts': 'scene.add.image(b.x, b.y, TEXTURE_KEYS.barge).setScale(artImageScale(TEXTURE_KEYS.barge))',
      'systems/pt-squadron.ts': 'scene.add.image(b.x, b.y, look.texKey).setScale(artImageScale(look.texKey))', // v0.8.5 S2: 鍵は記録から（米PT は tex-pt-boat・S ボートは tex-sboat。config/pt-look-data）
      'systems/convoy.ts': 'scene.add.image(b.x, b.y, TEXTURE_KEYS.bargeFriendly).setScale(artImageScale(TEXTURE_KEYS.bargeFriendly))',
    };
    for (const [f, line] of Object.entries(sites)) expect(readFileSync(join('src', f), 'utf8'), f).toContain(line);
    const evac = readFileSync('src/systems/evac-boats-view.ts', 'utf8');
    expect(evac).toContain('this.scale = artImageScale(textureKey);');
    expect(evac).toContain('img.setScale((1 - (1 - SINK_SCALE_TO) * k) / RENDER_SCALE / this.density)'); // 沈む途中も (x / k) / 密度
    expect(evac).not.toContain('setScale(1 / RENDER_SCALE)');
    const users: string[] = [];
    for (const dir of ['entities', 'systems', 'ui', 'scenes']) {
      for (const f of readdirSync(join('src', dir))) {
        const src = readFileSync(join('src', dir, f), 'utf8');
        if (/TEXTURE_KEYS\.(?:destroyer|destroyerUs|destroyerFriendly|transport|transportFriendly)\b(?!Pool)/.test(src) || /'tex-(?:destroyer|transport)/.test(src)) users.push(`${dir}/${f}`);
      }
    }
    expect(users.sort()).toEqual(['entities/ally-destroyer.ts', 'entities/ally-ship.ts', 'entities/destroyer.ts', 'systems/destroyer-group.ts', 'systems/view-marks.ts']); // destroyer-group は鍵を Destroyer へ渡すだけ・view-marks（v0.13.18）は絵の鍵を見て印の色を選ぶだけ
    // IP3: 艇・米PT・大発の鍵の Image を作る所は上の表だけ（textureKey を受け取る 3 つ＝自艇・僚艇・jp_03 の 18 隻と、鍵を直に書く 4 つ）
    const boatUsers: string[] = [];
    for (const dir of ['entities', 'systems', 'ui', 'scenes']) {
      for (const f of readdirSync(join('src', dir))) {
        const src = readFileSync(join('src', dir, f), 'utf8');
        if (/add\.(?:image|sprite)\([^;]*(?:TEXTURE_KEYS\.(?:barge|bargeFriendly|ptBoat)\b|boatTextureKey\(|look\.texKey)/.test(src)) boatUsers.push(`${dir}/${f}`); // v0.8.5 S2: PT の隊の鍵は記録から（look.texKey）
      }
    }
    expect(boatUsers.sort()).toEqual(['systems/barge-hunt.ts', 'systems/convoy.ts', 'systems/gunboat.ts', 'systems/pt-squadron.ts']);
  });
});

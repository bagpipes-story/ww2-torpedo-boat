// v0.13.16（戦闘の演出: 火と水を 1 つに）: 火の作り手（assets/fire-*）と水の作り手（assets/water-*）の境を source で守る。
// - 重ね順は config/fx-depth-config の表だけ・風は config/fire-art-config の 1 つだけ・火に照らされた海は systems/light-fx の枠 → systems/sea-light の 1 層だけ（同じ砲口が 2 回照らさない）。
// - 命中は火（柱なし）・外れは水（火なし）。煙幕と霧は火の煙のコマを借りる。絵を作る列は 1 本（1 コマの決まった ms・どの画面でも続く）。使わない重ね描き用の大きい絵（前後の FX）は切る。
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BACKDROP_ZONE_DEPTH } from '../src/config/backdrop-art-config';
import { FX_DEPTH } from '../src/config/fx-depth-config';
import { artBudgetMs } from '../src/config/fx-queue-config';

const read = (f: string): string => readFileSync(f, 'utf8');
const code = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const SRC = ['assets', 'config', 'systems', 'scenes', 'entities', 'ui'].flatMap((d) => readdirSync(`src/${d}`).filter((f) => f.endsWith('.ts')).map((f) => `src/${d}/${f}`));
const uses = (re: RegExp): string[] => SRC.filter((f) => re.test(code(f)));

describe('重ね順の表（config/fx-depth-config）', () => {
  it('下から 海の光（岸の陰の上・陸と帰投の輪の下）→ 陸の淡い光 → うねり → 航跡 → 雷跡 → 油 → 船体（9〜10）→ 船体の光 → 煙幕（11）→ 煙 → 炎 → 砲弾（12）→ 砲口 → 火の玉 → 水柱 → 破片 → 遊ぶ人の印 → 画面の上の縁の暗がり', () => {
    const d = FX_DEPTH;
    const order = [BACKDROP_ZONE_DEPTH, d.seaLight, d.landLight, 1, 2, 3, d.ripple, d.wake, d.track, d.oil, 8, 9, d.wreckBelow, d.wreck, d.wreckFoam, d.burn, 10, d.hullLight, 11, d.shipSmoke, d.fieldSmoke, d.boatSmoke, d.flame, d.lamp, 12, d.muzzle, d.flareBall, 14, d.blast, d.column, d.chunk, d.spark, d.mark, d.veil];
    for (let i = 1; i < order.length; i++) expect(order[i]!, `${i} 番`).toBeGreaterThan(order[i - 1]!);
  });
  it('前の深さの定数は残っていない（決める所は表の 1 つ）', () => {
    expect(uses(/\b(WAKE_DEPTH|FIRE_SMOKE_DEPTH|SINK_RING_DEPTH|COLUMN_RING_DEPTH|BLAST_SHOCK_DEPTH|SPARK_DEPTH)\b/)).toEqual([]);
  });
});

describe('光・風・列は 1 つずつ', () => {
  it('火に照らされた海の層を作るのは systems/light-fx だけ。水の側から海を光らせる口（emitSeaFlash）は無い', () => {
    expect(uses(/\baddSeaLights\(/).sort()).toEqual(['src/systems/light-fx.ts', 'src/systems/sea-light.ts']);
    expect(uses(/new LightFx\(/)).toEqual(['src/systems/fire-kit.ts']);
    expect(uses(/emitSeaFlash|SeaFlashes/)).toEqual([]);
  });
  it('船体の光も同じ枠と同じ灯りから 1 か所で（systems/hull-lights）: 艦の側・火の側から直に置く口は無い。世界の絵の持ち主が毎フレームの最後に 1 回', () => {
    expect(uses(/\bshipLightOffer\(/).sort()).toEqual(['src/systems/hull-lights.ts', 'src/systems/ship-lights.ts']);
    expect(uses(/\blightHulls\(/).sort()).toEqual(['src/systems/hull-lights.ts', 'src/systems/raid-art.ts', 'src/systems/world-art.ts']);
    for (const f of ['raid-art', 'world-art']) expect(code(`src/systems/${f}.ts`), f).toMatch(/lightHulls\(this\.scene, this\.sparks\.kit\.light, realDt\); \n {2}\}/);
  });
  it('灯りはまとめて描く（光の溜まりは何枚重なっても画面いっぱいの 1 回の塗り・探照灯の扇と火に光る波頭で 1 回・艦の上の灯と落下傘の玉で 1 回ずつ＝iPhone の塗りと描画の回数）', () => {
    const s = code('src/systems/sea-light.ts');
    const part = (from: string, to: string): string => s.slice(s.indexOf(from), s.indexOf(to));
    expect(part('private drawSea(', 'private drawLamps(')).not.toContain('pen.use(');
    expect(part('private drawLamps(', 'private drawFlares(').split('pen.use(').length - 1).toBe(1);
    expect(part('private drawFlares(', 'private drawBall(').split('pen.use(').length - 1).toBe(1);
    expect(code('src/systems/sea-light-draw.ts')).not.toContain('pen.use(');
    expect(s.split('addSeaLightLayer(').length - 1).toBe(3); // 光の溜まり・扇と火・陸の見える任務だけの陸の上
    expect(s.split('addQuadLayer(').length - 1).toBe(2); // 灯りごとに層を作らない
    expect(s).toContain('() => litLand.length > 0 && (this.poolsOn() || this.beamsOn() || this.firesOn())');
    expect(s).toContain('(pen) => this.gather(pen).draw(pen, false)'); // 溜まりごとに塗らない
    expect(s).toContain('() => seaPhase.land && this.sheetOn(scene.cameras.main.worldView)'); // 陸の無い海では、いつもの海の塗りと一緒に（systems/sea-surface）
    expect(s).toContain("scene.events.once('shutdown', () => stacks.delete(scene));"); // 次の出撃で消えた層を使わない
  });
  it('海の面・灯り・縁の暗がりの描画は Boot で 1 回だけ作り（systems/sea-pipeline）、画面の側は Phaser を実行時に読まないペン（systems/sea-pen）だけを使う', () => {
    expect(read('src/scenes/boot-scene.ts').split('installSeaSurface(this.game);').length - 1).toBe(1);
    expect(SRC.filter((f) => /from '\.\.?\/(systems\/)?sea-pipeline'/.test(read(f)))).toEqual(['src/scenes/boot-scene.ts']);
    for (const f of ['sea-pen', 'sea-shader', 'sea-surface', 'sea-grid', 'sea-pool-sheet', 'sea-light', 'sea-light-draw', 'sea-light-probe', 'sea-phase', 'hud-veil']) expect(read(`src/systems/${f}.ts`), f).not.toMatch(/^import (?!type).*from 'phaser'/m);
    const pen = code('src/systems/sea-pen.ts');
    expect(pen.slice(pen.indexOf('  begin('), pen.indexOf('const PEN'))).not.toMatch(/\bnew |\.map\(|\.filter\(|=> /); // 描く間に確保しない
  });
  it('風の向きと速さは config/fire-art-config の WIND_DEG・WIND_MPS だけ（煙・煙幕・霧・油が同じ方へ流れる）', () => {
    expect(uses(/export const \w*WIND_(DEG|MPS)\b/)).toEqual(['src/config/fire-art-config.ts']);
    expect(read('src/config/fx-art-config.ts') + read('src/config/ship-damage-art-config.ts') + read('src/config/blast-art-config.ts') + read('src/config/water-art-config.ts')).not.toMatch(/_DRIFT_(DEG|MPS)/);
  });
  it('絵を作る列は assets/fx-art-queue の 1 本: Boot が始め、ゲームの poststep で続く（Title・出撃準備・編成・ストアのどれでも）。画面は自分で進めない', () => {
    const q = code('src/assets/fx-art-queue.ts');
    expect(q).toContain("game.events.on('poststep', tick);");
    expect(q).toContain('while (performance.now() - t0 < budget);');
    expect([artBudgetMs(16.7), artBudgetMs(1000 / 30), artBudgetMs(200), artBudgetMs(NaN)]).toEqual([10, expect.closeTo(12.7, 1), 14, 10]); // 30 コマの端末でも作り終える秒が延びない・1 コマを塞がない
    expect(read('src/scenes/boot-scene.ts')).toContain('\n    startFxArt(this.game);');
    expect(uses(/\b(waterArtWork|fireArtWork)\b/).sort()).toEqual(['src/assets/fire-atlas.ts', 'src/assets/fx-art-queue.ts', 'src/assets/water-art.ts']);
    expect(uses(/\bstepFxArt\(/)).toEqual(['src/assets/fx-art-queue.ts']);
  });
  it('前後の FX の大きい絵（画面の 3 倍ほどの重ね描き用。どこも使わない）を作らせない', () => {
    const c = code('src/config/phaser-config.ts');
    expect(c).toContain('disablePreFX: true');
    expect(c).toContain('disablePostFX: true');
    expect(uses(/\.(preFX|postFX)\b|setPostPipeline/)).toEqual([]);
    expect(uses(/setPipeline\((?!SHIP_LIGHT\))/)).toEqual([]); // 物に付ける自前の描画は艦と艇の光（systems/ship-light-pipeline）だけ
  });
});

describe('命中は火・外れは水', () => {
  it('systems/splash-pool: 命中は emitHullHit だけ（柱を立てない）、外れは柱だけ（火を出さない）', () => {
    const s = code('src/systems/splash-pool.ts');
    expect(s.split('emitHullHit(').length - 1).toBe(1);
    expect(s).not.toMatch(/emitMuzzle\([^)]*\)[^}]*column/);
    expect(uses(/blast-fx/)).toEqual([]);
  });
  it('煙幕と水柱の霧は火の煙のコマ（systems/smoke-quads）を借りる＝煙の絵の束は 1 つ', () => {
    for (const f of ['smoke-screen', 'water-spouts']) expect(code(`src/systems/${f}.ts`)).toContain("from './smoke-quads'");
    expect(code('src/systems/smoke-quads.ts')).toContain('FIRE_TEX_B');
  });
});

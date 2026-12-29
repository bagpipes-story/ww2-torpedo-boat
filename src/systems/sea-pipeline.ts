// 海の面の描画（WebGL の自前の pipeline。GLSL は sea-shader）。Boot で 1 回だけ作り、四角を積むペン（sea-pen）へ渡す: いつもの海 1 枚と、海の上の灯り（SEA_PIPES）。どちらも起伏の絵（tex-sea-relief）を 1 回だけ読む＝塗りの回数が半分になる。
// 四角の角は「世界の点・灯りの中の場所・種類・色・足す光」だけ。灯りの形と明るさは画素ごとの式、模様の曲がりは頂点の式（CPU で計算しない）。
// 使えない時（Canvas・作れない GPU）は渡さない＝持ち主は元の絵（TileSprite・灯りの Image）のまま。§7: 描く間に確保しない。
import Phaser from 'phaser';
import { gfxLevel } from './gfx-level';
import { setSeaPipes } from './sea-pen';
import { SEA_PIPES, SEA_VS, type SeaLayer } from './sea-shader';
import { seaPhase } from './sea-phase';

type GlTexture = Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
/** 頂点 1 つの 4 バイトの数（世界の点・場所・種類・色 2 つ） */
const FLOATS = 10;

class SeaPipeline extends Phaser.Renderer.WebGL.WebGLPipeline {
  private readonly sent = new Float32Array(9).fill(NaN);
  private readonly want = new Float32Array(9);
  private tint = NaN;

  constructor(game: Phaser.Game, name: string, fragShader: string, vertShader = SEA_VS) {
    super({
      game, name, vertShader, fragShader, forceZero: true, batchSize: 512,
      attributes: [
        { name: 'inPosition', size: 2 }, { name: 'inWorld', size: 2 }, { name: 'inLocal', size: 2 }, { name: 'inKind', size: 2 },
        ...['inTint', 'inGlow'].map((n) => ({ name: n, size: 4, type: { enum: 0x1401, size: 1 }, normalized: true })),
      ],
    } as unknown as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig);
  }

  override onRebind(): void { // WebGL の文脈を失って戻った時は送り直す
    this.sent.fill(NaN);
    this.tint = NaN;
  }

  /** 層の描き始め: 絵と、このフレームの流れ・世界の広さ・空の光の照り返し・灯りの平らさ（変わった時だけ送る。その GLSL に無い名は Phaser が無視する） */
  open(src: unknown, tex: GlTexture): void {
    this.manager!.set(this, src as Phaser.GameObjects.GameObject);
    const w = this.want;
    const s = this.sent;
    const p = seaPhase;
    w[0] = p.x; w[1] = p.y; w[2] = p.halfW; w[3] = p.halfH;
    w[4] = p.moonA; w[5] = p.dayA; w[6] = p.moonRgb; w[7] = p.dayRgb;
    w[8] = gfxLevel.plain; // 絵の重さの段 2: 波の無い平らな光
    let same = true;
    for (let i = 0; i < 9; i++) if (w[i] !== s[i]) same = false;
    if (!same) {
      this.flush();
      s.set(w);
      this.set4f('uDrift', w[0]!, w[1]!, 0, 0);
      this.set4f('uWorld', w[2]!, w[3]!, 0, 0);
      this.set4f('uMoon', ((p.moonRgb >> 16) & 255) / 255, ((p.moonRgb >> 8) & 255) / 255, (p.moonRgb & 255) / 255, p.moonA);
      this.set4f('uDay', ((p.dayRgb >> 16) & 255) / 255, ((p.dayRgb >> 8) & 255) / 255, (p.dayRgb & 255) / 255, p.dayA);
      this.set1f('uPlain', w[8]!);
    }
    this.setTexture2D(tex);
  }

  /** いつもの海の色と濃さ（sea-shader の LIT_FS。変わった時だけ送る） */
  sea(rgb: number, a: number): void {
    const k = (rgb & 0xffffff) + a;
    if (k === this.tint) return;
    this.tint = k;
    this.flush();
    this.set4f('uSea', ((rgb >> 16) & 255) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255, a);
  }

  /** 見えない点を 1 回だけ描く: GPU の側の組み立てを起動の間に済ませる（最初の星弾が割れた瞬間に止まらない。ship-light-pipeline の warm と同じ） */
  warm(): void {
    this.open(null, this.renderer.whiteTexture as unknown as GlTexture);
    this.sea(0, 0);
    for (let v = 0; v < 3; v++) this.vert(v === 1 ? 2 : 0, v === 2 ? 2 : 0, 0, 0, 0, 0, 0, 0, 0, 0);
    this.flush();
    this.onRebind();
  }

  vert(x: number, y: number, wx: number, wy: number, u: number, v: number, kind: number, reach: number, tint: number, glow: number): void {
    const F = this.vertexViewF32;
    const U = this.vertexViewU32;
    let o = this.vertexCount * FLOATS;
    F[o++] = x; F[o++] = y; F[o++] = wx; F[o++] = wy; F[o++] = u; F[o++] = v; F[o++] = kind; F[o++] = reach;
    U[o++] = tint; U[o] = glow;
    this.vertexCount++;
    this.currentBatch!.count = this.vertexCount - this.currentBatch!.start;
  }
}

/** Boot で 1 回: WebGL なら層の種類の数だけ pipeline を足す。作れなければ元の絵のまま */
export function installSeaSurface(game: Phaser.Game): void {
  const r = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (r.type !== Phaser.WEBGL || !r.pipelines || r.pipelines.has(SEA_PIPES.sea[0])) return;
  try {
    const made = {} as Record<SeaLayer, SeaPipeline>;
    for (const k of Object.keys(SEA_PIPES) as SeaLayer[]) made[k] = new SeaPipeline(game, SEA_PIPES[k][0], SEA_PIPES[k][1], k === 'land' ? SEA_PIPES.land[2] : undefined);
    for (const k of Object.keys(SEA_PIPES) as SeaLayer[]) r.pipelines.add(SEA_PIPES[k][0], made[k]);
    for (const k of Object.keys(SEA_PIPES) as SeaLayer[]) made[k].warm();
    setSeaPipes(made);
  } catch (e) {
    console.warn('sea-surface: using the plain pictures', e);
  }
}

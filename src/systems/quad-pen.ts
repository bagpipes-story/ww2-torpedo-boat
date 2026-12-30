// 水と光と HUD の絵の描き手: 四角（帯・こま送り・灯りの格子・輪）を、Phaser のいつもの描き方の列へ直に積むペン。画面に出す層（Image）は systems/quad-layer。
// 帯や格子を物（GameObject）の数で作らずに済み、重ね方も切り替えない（足し算の光は「α を色より小さくした絵」で描く）＝層がいくつでも描画の回数がほとんど増えない。
// §7: 描く間に何も確保しない（頂点の列へ直に書く。Phaser の batchVert を通さない）。

/** Phaser の描き方の列（WebGLPipeline）から使う口だけ */
export interface Pipe {
  readonly manager: { set(p: Pipe, o: unknown): unknown };
  shouldFlush(n: number): boolean;
  flush(): void;
  setTexture2D(t: unknown): number;
  /** 頂点の列（batchVert が書く所そのもの。四角ごとに 6 回呼ぶと V8 が小数の箱を 30 個作るので、ここへ直に書く） */
  readonly vertexViewF32: Float32Array;
  readonly vertexViewU32: Uint32Array;
  readonly currentShader: { readonly vertexComponentCount: number };
  readonly currentBatch: { readonly start: number; count: number };
  vertexCount: number;
}
export interface Cam {
  readonly matrix: { readonly a: number; readonly b: number; readonly c: number; readonly d: number; readonly e: number; readonly f: number };
  readonly scrollX: number;
  readonly scrollY: number;
  readonly width: number;
  readonly height: number;
  readonly zoom: number;
  addToRenderList(o: unknown): void;
}

/** 色 0xrrggbb と濃さ 0〜1 を頂点の色に（Phaser の詰め方） */
export function packTint(rgb: number, a: number): number {
  const k = a <= 0 ? 0 : a >= 1 ? 255 : (a * 255) | 0;
  return ((k << 24) | rgb) >>> 0;
}

/** 足す光の色（濃さを掛け終えた 0xrrggbb） */
export function packGlow(rgb: number, a: number): number {
  const k = a <= 0 ? 0 : a >= 1 ? 1 : a;
  return (Math.round(((rgb >> 16) & 255) * k) << 16) | (Math.round(((rgb >> 8) & 255) * k) << 8) | Math.round((rgb & 255) * k);
}

export class QuadPen {
  private pipe: Pipe | null = null;
  private tex: unknown = null;
  private unit = 0;
  private a = 1;
  private b = 0;
  private c = 0;
  private d = 1;
  private e = 0;
  private f = 0;
  private sx = 0;
  private sy = 0;
  private w = 0;
  private h = 0;
  /** カメラの拡大（描く側が細部を省く目安。画面の px / 世界の m） */
  scale = 1;
  // 帯の前の行（l＝左・r＝右の点の画面の座標・絵の座標・色）と今の行（m＝左・n＝右）。四角を積む emit へは引数でなく欄で渡す（V8 の小数の箱を作らない）
  private has = false;
  private lx = 0;
  private ly = 0;
  private rx = 0;
  private ry = 0;
  private lu = 0;
  private lv = 0;
  private ru = 0;
  private rv = 0;
  private lt = 0;
  private rt = 0;
  private mx = 0;
  private my = 0;
  private nx = 0;
  private ny = 0;
  private mu = 0;
  private mv = 0;
  private nu = 0;
  private nv = 0;
  private mt = 0;
  private nt = 0;

  begin(pipe: Pipe, src: unknown, cam: Cam): void {
    pipe.manager.set(pipe, src);
    this.pipe = pipe;
    this.tex = null;
    const m = cam.matrix;
    this.a = m.a;
    this.b = m.b;
    this.c = m.c;
    this.d = m.d;
    this.e = m.e;
    this.f = m.f;
    this.sx = cam.scrollX;
    this.sy = cam.scrollY;
    this.w = cam.width;
    this.h = cam.height;
    this.scale = Math.hypot(m.a, m.b);
    this.has = false;
  }

  /** この後の四角が使う絵 */
  use(tex: unknown): void {
    this.tex = tex;
    this.unit = this.pipe!.setTexture2D(tex);
    this.has = false;
  }

  /** 世界の点が画面＋余白 m に入るか（遠い帯・灯りを丸ごと省く） */
  near(x: number, y: number, r: number): boolean {
    const X = this.a * (x - this.sx) + this.c * (y - this.sy) + this.e;
    const Y = this.b * (x - this.sx) + this.d * (y - this.sy) + this.f;
    const R = r * this.scale;
    return X > -R && X < this.w + R && Y > -R && Y < this.h + R;
  }

  /** 帯の始まり（前の行を忘れる） */
  cut(): void {
    this.has = false;
  }

  /** 帯の 1 行（左の点と右の点。世界の座標・絵の座標 0〜1・色）: 前の行との間に四角を積む */
  row(x0: number, y0: number, u0: number, v0: number, t0: number, x1: number, y1: number, u1: number, v1: number, t1: number): void {
    const px = x0 - this.sx;
    const py = y0 - this.sy;
    const qx = x1 - this.sx;
    const qy = y1 - this.sy;
    this.mx = this.a * px + this.c * py + this.e;
    this.my = this.b * px + this.d * py + this.f;
    this.nx = this.a * qx + this.c * qy + this.e;
    this.ny = this.b * qx + this.d * qy + this.f;
    this.mu = u0;
    this.mv = v0;
    this.nu = u1;
    this.nv = v1;
    this.mt = t0;
    this.nt = t1;
    if (this.has) this.emit();
    this.has = true;
    this.next();
  }

  /** 輪の帯（中心・内と外の半径・始まりと終わり ラジアン〔0＝上・時計回り〕・辺の数・絵の横 u と縦 v0→v1・色と両端の濃さ）: 1 本を 1 回の呼び出しで */
  arc(cx: number, cy: number, ri: number, ro: number, r0: number, r1: number, n: number, u: number, v0: number, v1: number, rgb: number, a0: number, a1: number): void {
    const x = cx - this.sx;
    const y = cy - this.sy;
    const { a, b, c, d } = this;
    const X = a * x + c * y + this.e;
    const Y = b * x + d * y + this.f;
    // 向き (sin, −cos) を 1 辺ずつ回す（三角関数は輪に 4 回だけ）
    const cs = Math.cos((r1 - r0) / n);
    const ss = Math.sin((r1 - r0) / n);
    let s = Math.sin(r0);
    let k = -Math.cos(r0);
    this.mu = this.nu = u;
    this.mv = v0;
    this.nv = v1;
    for (let i = 0; i <= n; i++) {
      const gx = a * s + c * k;
      const gy = b * s + d * k;
      this.mx = X + gx * ri;
      this.my = Y + gy * ri;
      this.nx = X + gx * ro;
      this.ny = Y + gy * ro;
      this.mt = this.nt = packTint(rgb, a0 + ((a1 - a0) * i) / n);
      if (i > 0) this.emit();
      this.next();
      const q = s * cs - k * ss;
      k = k * cs + s * ss;
      s = q;
    }
    this.has = false;
  }

  /** 今の行を前の行に */
  private next(): void {
    this.lx = this.mx;
    this.ly = this.my;
    this.rx = this.nx;
    this.ry = this.ny;
    this.lu = this.mu;
    this.lv = this.mv;
    this.ru = this.nu;
    this.rv = this.nv;
    this.lt = this.mt;
    this.rt = this.nt;
  }

  /** 前の行と今の行の間の四角（三角 2 つ＝前左・今左・今右 と 前左・今右・前右）。透き通っていれば・画面の外なら積まない */
  private emit(): void {
    if ((this.mt | this.nt | this.lt | this.rt) >>> 24 === 0 || !this.onScreen()) return;
    const p = this.pipe!;
    if (p.shouldFlush(6)) {
      p.flush();
      this.unit = p.setTexture2D(this.tex);
    }
    const f = p.vertexViewF32;
    const c = p.vertexViewU32;
    const n = p.currentShader.vertexComponentCount;
    const k = this.unit;
    const o = p.vertexCount * n;
    f[o] = this.lx;
    f[o + 1] = this.ly;
    f[o + 2] = this.lu;
    f[o + 3] = this.lv;
    c[o + 6] = this.lt;
    let q = o + n;
    f[q] = this.mx;
    f[q + 1] = this.my;
    f[q + 2] = this.mu;
    f[q + 3] = this.mv;
    c[q + 6] = this.mt;
    q += n;
    f[q] = this.nx;
    f[q + 1] = this.ny;
    f[q + 2] = this.nu;
    f[q + 3] = this.nv;
    c[q + 6] = this.nt;
    for (let i = 0; i < 7; i++) c[o + 3 * n + i] = c[o + i]!; // 4 つ目＝1 つ目・5 つ目＝3 つ目
    for (let i = 0; i < 7; i++) c[o + 4 * n + i] = c[q + i]!;
    q = o + 5 * n;
    f[q] = this.rx;
    f[q + 1] = this.ry;
    f[q + 2] = this.ru;
    f[q + 3] = this.rv;
    c[q + 6] = this.rt;
    for (let i = o + 4; i < q + 7; i += n) {
      f[i] = k;
      f[i + 1] = 0;
    }
    p.vertexCount += 6;
    p.currentBatch.count = p.vertexCount - p.currentBatch.start;
  }

  private onScreen(): boolean {
    const W = this.w;
    const H = this.h;
    if (this.mx < 0 && this.nx < 0 && this.lx < 0 && this.rx < 0) return false;
    if (this.my < 0 && this.ny < 0 && this.ly < 0 && this.ry < 0) return false;
    if (this.mx > W && this.nx > W && this.lx > W && this.rx > W) return false;
    return !(this.my > H && this.ny > H && this.ly > H && this.ry > H);
  }

  /** 絵 1 枚（世界の中心 x・y、幅 w・高さ h m、向きの cos・sin、絵の px の枠 → 0〜1 の座標、色） */
  sprite(x: number, y: number, w: number, h: number, cos: number, sin: number, u0: number, v0: number, u1: number, v1: number, tint: number): void {
    if (tint >>> 24 === 0) return;
    const { a, b, c, d } = this;
    const px = x - this.sx;
    const py = y - this.sy;
    const X = a * px + c * py + this.e;
    const Y = b * px + d * py + this.f;
    // 横の半分 (cos, sin)・縦の半分 (−sin, cos) を画面へ
    const wx = (a * cos + c * sin) * (w / 2);
    const wy = (b * cos + d * sin) * (w / 2);
    const hx = (c * cos - a * sin) * (h / 2);
    const hy = (d * cos - b * sin) * (h / 2);
    this.lx = X - wx - hx;
    this.ly = Y - wy - hy;
    this.rx = X + wx - hx;
    this.ry = Y + wy - hy;
    this.mx = X - wx + hx;
    this.my = Y - wy + hy;
    this.nx = X + wx + hx;
    this.ny = Y + wy + hy;
    this.lu = this.mu = u0;
    this.ru = this.nu = u1;
    this.lv = this.rv = v0;
    this.mv = this.nv = v1;
    this.lt = this.rt = this.mt = this.nt = tint;
    this.emit();
    this.has = false;
  }
}

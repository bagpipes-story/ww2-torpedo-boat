// ストアの絵（assets/store-*）を Phaser と Canvas なしで動かす小さな偽物（v0.13.7）: 呼ばれた事を書き留める Canvas 2D（数が全部ふつうの数かも見る）と、テクスチャの表・update を持つシーン。

/** 書き留める Canvas 2D。calls は「名 引数」の並び、bad は NaN や無限の引数 */
export interface LogCtx {
  readonly calls: string[];
  readonly bad: string[];
  readonly rects: (readonly [number, number, number, number, string])[];
}
export function logCtx(w = 2000, h = 1000): LogCtx {
  const calls: string[] = [];
  const bad: string[] = [];
  const rects: (readonly [number, number, number, number, string])[] = [];
  const props: Record<string, unknown> = { calls, bad, rects, canvas: { width: w, height: h }, fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, globalCompositeOperation: 'source-over' };
  const saved: Record<string, unknown>[] = [];
  const stop = { addColorStop: (t: number, c: string): void => { if (!(t >= 0 && t <= 1) || /NaN|undefined/.test(c)) bad.push(`addColorStop ${t} ${c}`); } };
  return new Proxy(props, {
    get(t, k) {
      if (typeof k !== 'string') return undefined;
      if (k === 'getTransform') return () => ({ a: 1, b: 0 });
      if (k === 'save') return () => void saved.push({ ...t });
      if (k === 'restore') return () => void Object.assign(t, saved.pop() ?? {});
      if (k in t) return t[k];
      return (...a: unknown[]): unknown => {
        for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) bad.push(`${k} ${a.join(',')}`);
        calls.push(`${k} ${a.map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : typeof v)).join(',')}`);
        if (k === 'fillRect') rects.push([a[0] as number, a[1] as number, a[2] as number, a[3] as number, String(t.fillStyle)]);
        if (k.startsWith('create')) return stop;
        return undefined;
      };
    },
    set(t, k, v) {
      if (typeof v === 'string' && /NaN|undefined/.test(v)) bad.push(`${String(k)} = ${v}`);
      t[k as string] = v;
      return true;
    },
  }) as unknown as LogCtx;
}

interface FakeTexture {
  key: string;
  readonly width: number;
  readonly height: number;
  readonly context: LogCtx;
  refreshed: number;
  refresh(): void;
}
/** テクスチャの表と update を持つシーン。frame() が 1 コマ、close() がシーンの終わり */
export class ArtScene {
  readonly map = new Map<string, FakeTexture>();
  made = 0;
  private readonly on = new Map<string, { fn: () => void; ctx: unknown; once: boolean }[]>();
  readonly children: { list: unknown[] } = { list: [] };
  readonly textures = {
    exists: (k: string): boolean => this.map.has(k),
    get: (k: string): FakeTexture => this.map.get(k)!,
    getTextureKeys: (): string[] => [...this.map.keys()],
    remove: (k: string): void => {
      if (!this.map.delete(k)) throw new Error(`無い鍵を消した: ${k}`);
    },
    renameTexture: (a: string, b: string): boolean => {
      const t = this.map.get(a)!;
      this.map.delete(a);
      t.key = b;
      this.map.set(b, t);
      return true;
    },
    createCanvas: (key: string, width: number, height: number): FakeTexture => {
      if (this.map.has(key)) throw new Error(`鍵の重なり: ${key}`);
      this.made++;
      const t: FakeTexture = { key, width, height, context: logCtx(width, height), refreshed: 0, refresh() { this.refreshed++; } };
      this.map.set(key, t);
      return t;
    },
  };
  readonly events = {
    on: (e: string, fn: () => void, ctx?: unknown): void => this.add(e, fn, ctx, false),
    once: (e: string, fn: () => void, ctx?: unknown): void => this.add(e, fn, ctx, true),
    off: (e: string, fn: () => void, ctx?: unknown): void => void this.on.set(e, (this.on.get(e) ?? []).filter((l) => l.fn !== fn || l.ctx !== ctx)),
  };
  private add(e: string, fn: () => void, ctx: unknown, once: boolean): void {
    this.on.set(e, [...(this.on.get(e) ?? []), { fn, ctx, once }]);
  }
  private emit(e: string): void {
    for (const l of [...(this.on.get(e) ?? [])]) {
      if (l.once) this.events.off(e, l.fn, l.ctx);
      l.fn.call(l.ctx);
    }
  }
  listeners(e = 'update'): number {
    return (this.on.get(e) ?? []).length;
  }
  frame(n = 1): void {
    for (let i = 0; i < n; i++) this.emit('update');
  }
  close(): void {
    this.children.list = [];
    this.emit('shutdown');
  }
  keys(part = 'tex-store-'): string[] {
    return [...this.map.keys()].filter((k) => k.startsWith(part));
  }
}

/** 絵 1 枚と、描き手の側の口（assets/store-* は DOM の型と game-config を読むので、型は写しで・中身は動かす時に読む＝node の型検査に入れない） */
export interface Piece {
  readonly key: string;
  readonly jobs: readonly (() => void)[];
}
interface Queue {
  readonly left: number;
  add(jobs: readonly (() => void)[], now?: boolean): void;
  want(p: Piece | readonly Piece[], show: (fresh: boolean) => void, now?: boolean): void;
}
const load = async (name: string): Promise<unknown> => import(/* @vite-ignore */ ['..', 'src', 'assets', name].join('/'));
export const ART = (await load('store-art-queue')) as {
  readonly StoreArtQueue: new (scene: ArtScene) => Queue;
  readonly STORE_BIG_W: number;
  storeKey(name: string): string;
  storePiece(scene: ArtScene, name: string, w: number, h: number, k: number, steps: (ctx: LogCtx) => readonly (() => void)[], count?: number): Piece;
  storeArtId(a: { art: string }, cat: string): string;
  ensureThumb(scene: ArtScene, id: string): Piece;
  ensureBig(scene: ArtScene, id: string): Piece;
  ensureBoat(scene: ArtScene, type: string): Piece[];
  dropStoreTextures(scene: ArtScene): void;
};
export const PIER = (await load('store-pier-paint')) as {
  readonly PIER_JOBS: number;
  readonly PIER_SMALL: Readonly<Record<string, { w: number; h: number }>>;
  pierSteps(ctx: LogCtx, W: number): readonly (() => void)[];
  pierPiece(scene: ArtScene, W: number): Piece;
  pierSmallPieces(scene: ArtScene): Piece[];
  scrimPiece(scene: ArtScene, name: 'gear' | 'raid', W: number, colW: number): Piece;
};
export const PORT = (await load('store-port-paint')) as {
  readonly PORT_JOBS: number;
  portSteps(ctx: LogCtx, W: number): readonly (() => void)[];
  portPiece(scene: ArtScene, W: number): Piece;
  wetPiece(scene: ArtScene, W: number, i: number): Piece;
  portWetRect(W: number, i: number): { x: number; y: number; w: number; h: number };
  paintWet(ctx: LogCtx, w: number, h: number, i: number): void;
};
export const UPGRADE = (await load('store-upgrade-paint')) as {
  readonly UPGRADE_ART_W: number;
  paintUpgrade(ctx: LogCtx, kind: string): void;
  ensureUpgrade(scene: ArtScene, kind: string): Piece;
};

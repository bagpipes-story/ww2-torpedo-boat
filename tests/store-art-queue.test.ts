// ストアの絵の列（v0.13.7。assets/store-art-queue）: 1 コマに 1 つ・仕事が無ければ update を聞かない・描き終わるまで鍵が無い・閉じれば残さない・大きい絵は今と前の 2 枚・交換 20 回で増えない・
// 出ている絵は消さない・ストアを出れば全部消す。品の表の art はどれも描け、無い品は種類の木箱。
import { beforeEach, describe, expect, it } from 'vitest';
import { STORE_BOAT_IDS, STORE_CATS, STORE_GEAR_ART, storeGearArt } from '../src/config/store-gear-config';
import { gameData } from '../src/config/game-data';
import { ART, ArtScene, type Piece } from './store-art-kit';

const { STORE_BIG_W, StoreArtQueue, dropStoreTextures, ensureBoat, ensureBig, ensureThumb, storeArtId, storeKey, storePiece } = ART;
const piece = (s: ArtScene, name: string, n: number, log: string[] = []): Piece => storePiece(s, name, 100, 50, 2, () => Array.from({ length: n }, (_, i) => () => void log.push(`${name}${i}`)), n);

describe('1 コマに 1 つの仕事', () => {
  it('仕事は 1 コマに 1 つ。残っている間だけ update を聞き、終われば外す', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    expect(s.listeners()).toBe(0);
    const log: string[] = [];
    q.add([1, 2, 3].map((i) => () => void log.push(String(i))));
    expect(log).toEqual([]);
    expect(s.listeners()).toBe(1);
    s.frame();
    expect(log).toEqual(['1']);
    s.frame(2);
    expect(log).toEqual(['1', '2', '3']);
    expect(s.listeners()).toBe(0);
    q.add([() => void log.push('4')]);
    q.add([() => void log.push('now')], true); // 押した品は前へ割り込む
    s.frame(2);
    expect(log.slice(3)).toEqual(['now', '4']);
    expect(s.listeners()).toBe(0);
  });

  it('描き終わるまで鍵が無い（途中の Canvas は別の鍵）。終わったら 1 回 GPU へ上げて知らせる', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    const log: string[] = [];
    const seen: string[] = [];
    q.want([piece(s, 'a', 3, log), piece(s, 'b', 1, log)], (fresh) => seen.push(`both ${fresh}`));
    s.frame(3);
    expect(log).toEqual(['a0', 'a1', 'a2']);
    expect(s.map.has(storeKey('a'))).toBe(false); // 大きい絵は、描き終わった次のコマで上げる（描くのと上げるのを同じコマでしない）
    s.frame();
    expect(s.map.get(storeKey('a'))).toMatchObject({ key: storeKey('a'), width: 200, height: 100, refreshed: 1 });
    expect(seen).toEqual([]);
    s.frame();
    expect(seen).toEqual(['both true']); // 仕事が 1 つの絵は描いたコマで上げる
    expect(s.keys()).toEqual([storeKey('a'), storeKey('b')]);
    q.want([piece(s, 'a', 3, log), piece(s, 'b', 1, log)], (fresh) => seen.push(`again ${fresh}`)); // もうあれば今すぐ・薄くから出さない
    expect(seen).toEqual(['both true', 'again false']);
    expect(s.listeners()).toBe(0);
  });

  it('同じ絵を 2 つが頼んでも 1 回だけ描き、両方へ知らせる', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    const log: string[] = [];
    let told = 0;
    q.want(piece(s, 'a', 2, log), () => told++);
    q.want(piece(s, 'a', 2, log), () => told++);
    expect(q.left).toBe(3); // 描く 2 つと上げる 1 つ
    s.frame(3);
    expect([log, told, s.made]).toEqual([['a0', 'a1'], 2, 1]);
  });

  it('同じ部品を別の鍵のまとまりがもう一度頼んでも、出ている絵を替えない（古い GPU の絵を残さない）', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    const log: string[] = [];
    // どちらも描いていない時に頼む＝2 つ目にも仕事がある
    q.add(piece(s, 'a', 1, log).jobs);
    q.add(piece(s, 'a', 1, log).jobs);
    s.frame();
    const live = s.map.get(storeKey('a'));
    s.frame();
    expect([s.map.get(storeKey('a')) === live, log, s.made, s.keys()]).toEqual([true, ['a0'], 1, [storeKey('a')]]);
  });

  it('描いている途中で閉じれば何も残って動かず、次に開いた画面が初めから描き直す', () => {
    const s = new ArtScene();
    const log: string[] = [];
    let told = 0;
    new StoreArtQueue(s).want(piece(s, 'a', 3, log), () => told++);
    s.frame(2);
    s.close();
    s.frame(5);
    expect([log.length, told, s.listeners(), s.listeners('shutdown')]).toEqual([2, 0, 0, 0]);
    new StoreArtQueue(s).want(piece(s, 'a', 3, log), () => told++);
    s.frame(4);
    expect([told, s.keys()]).toEqual([1, [storeKey('a')]]);
  });
});

describe('品の絵', () => {
  beforeEach(() => dropStoreTextures(new ArtScene()));

  it('品の表の art にはどれも描き手がある。無い品は種類の印の木箱', () => {
    for (const [id, a] of Object.entries(STORE_GEAR_ART)) expect(storeArtId(a, 'gun'), id).toBe(a.art);
    for (const item of gameData.store.items) expect(storeArtId(storeGearArt(item as never), 'gun'), item.id).toBe(STORE_GEAR_ART[item.id]?.art ? item.id : 'crate-gun');
    expect(storeArtId({ art: '' }, 'torp')).toBe('crate-torp');
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    const ids = [...Object.keys(STORE_GEAR_ART), ...STORE_CATS.map((c) => storeArtId({ art: '' }, c))];
    for (const id of ids) q.want([ensureThumb(s, id), ensureBig(s, id)], () => undefined);
    s.frame(2 * ids.length);
    for (const id of ids) {
      const t = s.map.get(storeKey(`thumb-${id}`))!;
      expect(t.context.calls.length, id).toBeGreaterThan(20);
      expect(t.context.bad, id).toEqual([]);
    }
  });

  it('図の艇は艇 1 枚と部品のまとめの 2 つの仕事。艇を替えても部品は描き直さない', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    let told = 0;
    for (const [n, type] of STORE_BOAT_IDS.entries()) {
      q.want(ensureBoat(s, type), () => told++);
      expect(q.left).toBe(2);
      s.frame(2);
      expect(told).toBe(n + 1);
      expect(s.keys().length).toBe(5 + 2 * (n + 1)); // 部品 5 枚と、艇ごとの艇と乗員
    }
    for (const t of s.map.values()) expect(t.context.bad, t.key).toEqual([]);
  });

  it('大きい絵は今の品と前の品だけ。画面に出ている絵は消さない', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    const pick = (id: string): void => q.want(ensureBig(s, id), () => undefined, true);
    for (const id of ['gun_37mm', 'gun_40mm', 'radar_so']) { pick(id); s.frame(); }
    expect(s.keys('tex-store-big-')).toEqual(['gun_40mm', 'radar_so'].map((id) => storeKey(`big-${id}`)));
    expect(s.map.get(storeKey('big-radar_so'))!.width).toBe(STORE_BIG_W);
    // 組の中で薄れている途中の絵
    s.children.list = [{ list: [{ texture: { key: storeKey('big-gun_40mm') } }] }];
    pick('fuel_tank');
    s.frame();
    pick('gun_37mm');
    s.frame();
    expect(s.keys('tex-store-big-').map((k) => k.slice(14)).sort()).toEqual(['fuel_tank', 'gun_37mm', 'gun_40mm']);
    s.children.list = [];
    pick('gun_40mm');
    expect(s.keys('tex-store-big-').map((k) => k.slice(14)).sort()).toEqual(['gun_37mm', 'gun_40mm']);
  });

  it('描く番の前に先の品へ移った大きい絵は描かない（消した絵が戻らない）', () => {
    const s = new ArtScene();
    const q = new StoreArtQueue(s);
    for (const id of ['gun_37mm', 'gun_40mm', 'radar_so', 'fuel_tank']) q.want(ensureBig(s, id), () => undefined, true);
    s.frame(8);
    expect(s.keys('tex-store-big-').map((k) => k.slice(14)).sort()).toEqual(['fuel_tank', 'radar_so']);
  });

  it('交換 20 回（選ぶ → 作り直し）でテクスチャが増えず、描き直さない。出る時に全部消す', () => {
    const s = new ArtScene();
    s.textures.createCanvas('tex-other', 1, 1);
    const ids = Object.keys(STORE_GEAR_ART);
    let count = 0;
    let made = 0;
    for (let n = 0; n < 20; n++) {
      const q = new StoreArtQueue(s);
      for (const id of ids) q.want(ensureThumb(s, id), () => undefined);
      q.want(ensureBig(s, ids[n % 2]!), () => undefined, true);
      s.frame(20);
      s.close();
      if (n === 1) { count = s.map.size; made = s.made; }
    }
    expect(count).toBe(1 + ids.length + 2);
    expect([s.map.size, s.made, s.listeners(), s.listeners('shutdown')]).toEqual([count, made, 0, 0]);
    dropStoreTextures(s);
    expect([...s.map.keys()]).toEqual(['tex-other']);
  });
});

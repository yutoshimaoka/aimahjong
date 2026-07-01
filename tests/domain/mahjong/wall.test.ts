import { describe, expect, it } from "vitest";
import {
  DEAD_WALL_SIZE,
  MAX_DORA_INDICATORS,
  RINSHAN_TILE_COUNT,
  SANMA_TILE_COUNT,
  createSanmaTileSet,
  createWall,
  getDoraIndicators,
  getRinshanTiles,
  getUraDoraIndicators,
  revealNextDoraIndicator,
  shuffleTiles,
  type Rng,
} from "../../../src/domain/mahjong/wall";
import { isNorthTile, tileKindKey, type Tile } from "../../../src/domain/mahjong/tile";

/** テスト用の決定的乱数 (mulberry32) */
function createSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function countByKind(tiles: readonly Tile[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const tile of tiles) {
    const key = tileKindKey(tile);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

describe("T004: 三麻の牌山生成", () => {
  it("牌数が三麻用に正しい(108牌)", () => {
    expect(createSanmaTileSet()).toHaveLength(SANMA_TILE_COUNT);
  });

  it("2〜8萬が含まれない", () => {
    const tiles = createSanmaTileSet();
    const invalidMan = tiles.filter(
      (tile) => tile.suit === "man" && tile.value !== 1 && tile.value !== 9,
    );
    expect(invalidMan).toHaveLength(0);
  });

  it("1萬・9萬が各4枚存在する", () => {
    const counts = countByKind(createSanmaTileSet());
    expect(counts.get("man-1")).toBe(4);
    expect(counts.get("man-9")).toBe(4);
  });

  it("筒子・索子1〜9と字牌7種が各4枚存在する", () => {
    const counts = countByKind(createSanmaTileSet());
    for (let value = 1; value <= 9; value++) {
      expect(counts.get(`pin-${value}`)).toBe(4);
      expect(counts.get(`sou-${value}`)).toBe(4);
    }
    for (let value = 1; value <= 7; value++) {
      expect(counts.get(`honor-${value}`)).toBe(4);
    }
  });

  it("北が4枚存在する", () => {
    const tiles = createSanmaTileSet();
    expect(tiles.filter(isNorthTile)).toHaveLength(4);
  });

  it("赤ドラがデフォルトで赤5筒×1・赤5索×1存在する", () => {
    const tiles = createSanmaTileSet();
    const reds = tiles.filter((tile) => tile.isRed === true);
    expect(reds).toHaveLength(2);
    expect(reds.filter((tile) => tile.suit === "pin" && tile.value === 5)).toHaveLength(1);
    expect(reds.filter((tile) => tile.suit === "sou" && tile.value === 5)).toHaveLength(1);
  });

  it("赤ドラ枚数を設定できる(合計枚数は変わらない)", () => {
    const tiles = createSanmaTileSet({ pin: 2, sou: 0 });
    const reds = tiles.filter((tile) => tile.isRed === true);
    expect(reds).toHaveLength(2);
    expect(reds.every((tile) => tile.suit === "pin")).toBe(true);
    expect(tiles).toHaveLength(SANMA_TILE_COUNT);
    expect(countByKind(tiles).get("pin-5")).toBe(4);
  });

  it("シャッフルで牌の構成を変えずに順序が変わる", () => {
    const tiles = createSanmaTileSet();
    const shuffled = shuffleTiles(tiles, createSeededRng(1));
    expect(shuffled).toHaveLength(tiles.length);
    expect(new Set(shuffled.map((tile) => tile.id))).toEqual(
      new Set(tiles.map((tile) => tile.id)),
    );
    expect(shuffled.map((tile) => tile.id)).not.toEqual(tiles.map((tile) => tile.id));
  });

  it("シャッフルは毎回(シードごとに)異なる結果になり、元配列を変更しない", () => {
    const tiles = createSanmaTileSet();
    const originalIds = tiles.map((tile) => tile.id);
    const first = shuffleTiles(tiles, createSeededRng(1));
    const second = shuffleTiles(tiles, createSeededRng(2));
    expect(first.map((tile) => tile.id)).not.toEqual(second.map((tile) => tile.id));
    expect(tiles.map((tile) => tile.id)).toEqual(originalIds);
  });

  it("山を構築すると通常山94枚と王牌14枚に分かれる", () => {
    const wall = createWall(shuffleTiles(createSanmaTileSet(), createSeededRng(3)));
    expect(wall.drawPile).toHaveLength(SANMA_TILE_COUNT - DEAD_WALL_SIZE);
    expect(wall.deadWall).toHaveLength(DEAD_WALL_SIZE);
  });

  it("ドラ表示牌を取得できる", () => {
    const wall = createWall(shuffleTiles(createSanmaTileSet(), createSeededRng(4)));
    const indicators = getDoraIndicators(wall);
    expect(indicators).toHaveLength(1);
    expect(wall.deadWall).toContainEqual(indicators[0]);
    expect(getUraDoraIndicators(wall)).toHaveLength(1);
  });

  it("カンドラ用に追加のドラ表示牌をめくれる(最大5枚)", () => {
    let wall = createWall(shuffleTiles(createSanmaTileSet(), createSeededRng(5)));
    for (let i = 2; i <= MAX_DORA_INDICATORS; i++) {
      wall = revealNextDoraIndicator(wall);
      expect(getDoraIndicators(wall)).toHaveLength(i);
      expect(getUraDoraIndicators(wall)).toHaveLength(i);
    }
    expect(() => revealNextDoraIndicator(wall)).toThrow();
  });

  it("嶺上牌を4枚取得できる", () => {
    const wall = createWall(shuffleTiles(createSanmaTileSet(), createSeededRng(6)));
    expect(getRinshanTiles(wall)).toHaveLength(RINSHAN_TILE_COUNT);
  });

  it("108枚以外から山を構築できない", () => {
    expect(() => createWall(createSanmaTileSet().slice(1))).toThrow();
  });
});

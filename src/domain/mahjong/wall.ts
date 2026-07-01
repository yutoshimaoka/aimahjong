/**
 * T004: 三麻の牌山生成
 * 萬子1・9のみ / 筒子1〜9 / 索子1〜9 / 字牌7種、各4枚で計108牌。
 * 赤ドラ・王牌(ドラ表示牌・嶺上牌)を含む。
 */

import { createTile, type Tile, type TileValue } from "./tile";

export const SANMA_TILE_COUNT = 108;
export const DEAD_WALL_SIZE = 14;
export const RINSHAN_TILE_COUNT = 4;
export const MAX_DORA_INDICATORS = 5;

export type RedFiveConfig = {
  /** 赤5筒の枚数 (0〜4) */
  readonly pin: number;
  /** 赤5索の枚数 (0〜4) */
  readonly sou: number;
};

/** 雀魂三麻ベースのデフォルト。仕様で枚数未定義のため変更可能にしている。 */
export const DEFAULT_RED_FIVES: RedFiveConfig = { pin: 1, sou: 1 };

const NUMBER_VALUES: readonly TileValue[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const MAN_VALUES: readonly TileValue[] = [1, 9];
const HONOR_VALUES: readonly TileValue[] = [1, 2, 3, 4, 5, 6, 7];
const COPIES_PER_TILE = 4;

function validateRedFiveCount(count: number, suit: "pin" | "sou"): void {
  if (!Number.isInteger(count) || count < 0 || count > COPIES_PER_TILE) {
    throw new Error(`red five count for ${suit} must be an integer in 0-4: ${count}`);
  }
}

/** 三麻用の牌セット(108牌)を生成する。順序は固定なので使用前にシャッフルすること。 */
export function createSanmaTileSet(redFives: RedFiveConfig = DEFAULT_RED_FIVES): Tile[] {
  validateRedFiveCount(redFives.pin, "pin");
  validateRedFiveCount(redFives.sou, "sou");

  const tiles: Tile[] = [];

  for (const value of MAN_VALUES) {
    for (let copyIndex = 0; copyIndex < COPIES_PER_TILE; copyIndex++) {
      tiles.push(createTile({ suit: "man", value, copyIndex }));
    }
  }

  for (const suit of ["pin", "sou"] as const) {
    const redCount = redFives[suit];
    for (const value of NUMBER_VALUES) {
      for (let copyIndex = 0; copyIndex < COPIES_PER_TILE; copyIndex++) {
        const isRed = value === 5 && copyIndex < redCount;
        tiles.push(createTile({ suit, value, copyIndex, isRed }));
      }
    }
  }

  for (const value of HONOR_VALUES) {
    for (let copyIndex = 0; copyIndex < COPIES_PER_TILE; copyIndex++) {
      tiles.push(createTile({ suit: "honor", value, copyIndex }));
    }
  }

  return tiles;
}

/** 0以上1未満の乱数を返す関数。テストでは決定的な実装を注入する。 */
export type Rng = () => number;

/** Fisher-Yatesシャッフル。元配列は変更しない。 */
export function shuffleTiles(tiles: readonly Tile[], rng: Rng = Math.random): Tile[] {
  const shuffled = [...tiles];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = shuffled[i];
    const b = shuffled[j];
    if (a === undefined || b === undefined) {
      throw new Error("shuffle index out of range");
    }
    shuffled[i] = b;
    shuffled[j] = a;
  }
  return shuffled;
}

export type Wall = {
  /** 通常ツモ用の山(先頭からツモる) */
  readonly drawPile: readonly Tile[];
  /** 王牌14枚。先頭4枚が嶺上牌、以降にドラ表示牌・裏ドラ表示牌が並ぶ。 */
  readonly deadWall: readonly Tile[];
  /** 公開済みドラ表示牌の枚数(初期1、カンで増える) */
  readonly revealedDoraCount: number;
};

// 王牌内のドラ表示牌・裏ドラ表示牌の位置(嶺上4枚の後ろに表裏交互)
const DORA_INDICATOR_POSITIONS = [4, 6, 8, 10, 12] as const;
const URA_DORA_INDICATOR_POSITIONS = [5, 7, 9, 11, 13] as const;

/** シャッフル済みの108牌から山を構築する。 */
export function createWall(shuffledTiles: readonly Tile[]): Wall {
  if (shuffledTiles.length !== SANMA_TILE_COUNT) {
    throw new Error(
      `sanma wall requires ${SANMA_TILE_COUNT} tiles: got ${shuffledTiles.length}`,
    );
  }
  return {
    drawPile: shuffledTiles.slice(0, SANMA_TILE_COUNT - DEAD_WALL_SIZE),
    deadWall: shuffledTiles.slice(SANMA_TILE_COUNT - DEAD_WALL_SIZE),
    revealedDoraCount: 1,
  };
}

function tileAt(wall: Wall, position: number): Tile {
  const tile = wall.deadWall[position];
  if (tile === undefined) {
    throw new Error(`invalid dead wall position: ${position}`);
  }
  return tile;
}

/** 公開済みのドラ表示牌を取得する。 */
export function getDoraIndicators(wall: Wall): Tile[] {
  return DORA_INDICATOR_POSITIONS.slice(0, wall.revealedDoraCount).map((position) =>
    tileAt(wall, position),
  );
}

/** 裏ドラ表示牌を取得する(公開済みドラ表示牌と同数)。 */
export function getUraDoraIndicators(wall: Wall): Tile[] {
  return URA_DORA_INDICATOR_POSITIONS.slice(0, wall.revealedDoraCount).map((position) =>
    tileAt(wall, position),
  );
}

/** 王牌に積まれた全ドラ表示牌(未公開のカンドラ分も含む最大5枚)を取得する。 */
export function getAllDoraIndicators(wall: Wall): Tile[] {
  return DORA_INDICATOR_POSITIONS.map((position) => tileAt(wall, position));
}

/** 王牌に積まれた全裏ドラ表示牌(未公開分も含む最大5枚)を取得する。 */
export function getAllUraDoraIndicators(wall: Wall): Tile[] {
  return URA_DORA_INDICATOR_POSITIONS.map((position) => tileAt(wall, position));
}

/** カン成立時などに新しいドラ表示牌をめくる。 */
export function revealNextDoraIndicator(wall: Wall): Wall {
  if (wall.revealedDoraCount >= MAX_DORA_INDICATORS) {
    throw new Error(`dora indicators are already fully revealed (${MAX_DORA_INDICATORS})`);
  }
  return { ...wall, revealedDoraCount: wall.revealedDoraCount + 1 };
}

/** 嶺上牌(カン・北抜き後の補充用)を取得する。 */
export function getRinshanTiles(wall: Wall): Tile[] {
  return wall.deadWall.slice(0, RINSHAN_TILE_COUNT);
}

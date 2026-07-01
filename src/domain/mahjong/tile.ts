/**
 * T003: 牌モデル
 * 三麻で使う牌を型として扱う。萬子は1萬・9萬のみ(2〜8萬は使用しない)。
 */

export type TileSuit = "man" | "pin" | "sou" | "honor";

export type ManTileValue = 1 | 9;
export type NumberTileValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
/** 字牌: 1=東 2=南 3=西 4=北 5=白 6=發 7=中 */
export type HonorTileValue = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type TileValue = NumberTileValue;

export type Tile = {
  readonly id: string;
  readonly suit: TileSuit;
  readonly value: TileValue;
  readonly isRed?: boolean;
};

export const NORTH_HONOR_VALUE = 4 satisfies HonorTileValue;

const HONOR_TILE_NAMES = ["東", "南", "西", "北", "白", "發", "中"] as const;

const SUIT_DISPLAY_SUFFIX = {
  man: "萬",
  pin: "筒",
  sou: "索",
} as const;

export type CreateTileParams = {
  readonly suit: TileSuit;
  readonly value: TileValue;
  /** 同種牌(最大4枚)を一意に識別するための連番 (0〜3) */
  readonly copyIndex: number;
  readonly isRed?: boolean;
};

export function createTile(params: CreateTileParams): Tile {
  const { suit, value, copyIndex, isRed = false } = params;

  if (!Number.isInteger(copyIndex) || copyIndex < 0 || copyIndex > 3) {
    throw new Error(`copyIndex must be an integer in 0-3: ${copyIndex}`);
  }
  if (suit === "man" && value !== 1 && value !== 9) {
    throw new Error(`sanma man tiles must be 1 or 9: ${value}`);
  }
  if (suit === "honor" && value > 7) {
    throw new Error(`honor tile value must be 1-7: ${value}`);
  }
  if (isRed && !((suit === "pin" || suit === "sou") && value === 5)) {
    throw new Error(`red dora must be a 5 of pin or sou: ${suit} ${value}`);
  }

  const id = `${suit}-${value}-${copyIndex}${isRed ? "-red" : ""}`;
  return isRed ? { id, suit, value, isRed: true } : { id, suit, value };
}

/** 表示名を返す。例: "1萬" "赤5筒" "北" */
export function getTileDisplayName(tile: Tile): string {
  if (tile.suit === "honor") {
    const name = HONOR_TILE_NAMES[tile.value - 1];
    if (name === undefined) {
      throw new Error(`invalid honor tile value: ${tile.value}`);
    }
    return name;
  }
  const prefix = tile.isRed === true ? "赤" : "";
  return `${prefix}${tile.value}${SUIT_DISPLAY_SUFFIX[tile.suit]}`;
}

/** 北抜き対象(北)かどうか */
export function isNorthTile(tile: Tile): boolean {
  return tile.suit === "honor" && tile.value === NORTH_HONOR_VALUE;
}

/** 赤ドラかどうか */
export function isRedDoraTile(tile: Tile): boolean {
  return tile.isRed === true;
}

export function isHonorTile(tile: Tile): boolean {
  return tile.suit === "honor";
}

/** 赤・個体IDを無視した牌種キー。同種牌の比較・枚数集計に使う。 */
export function tileKindKey(tile: Tile): string {
  return `${tile.suit}-${tile.value}`;
}

/** 同じ種類の牌か(赤ドラと通常牌は同種として扱う) */
export function isSameTileKind(a: Tile, b: Tile): boolean {
  return a.suit === b.suit && a.value === b.value;
}

/**
 * 么九牌(老頭牌+字牌)かどうか。
 * 三麻では 1萬/9萬/1筒/9筒/1索/9索 + 字牌7種(北含む)の合計13種。
 * 赤5筒・赤5索は数牌の5なので么九牌ではない。
 */
export function isTerminalOrHonorTile(tile: Tile): boolean {
  return tile.suit === "honor" || tile.value === 1 || tile.value === 9;
}

/** 手牌に含まれる么九牌の種類数を数える(同種の複数枚は1種類として数える) */
export function countTerminalHonorKinds(tiles: readonly Tile[]): number {
  return new Set(tiles.filter(isTerminalOrHonorTile).map(tileKindKey)).size;
}

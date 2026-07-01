/**
 * T007: 副露モデル
 * ポン・大明槓・暗槓・加槓・北抜きを管理する。
 * 三麻のためチーは存在しない(型レベルで表現不可能にしている)。
 */

import { isNorthTile, isSameTileKind, type Tile, type TileSuit, type TileValue } from "./tile";

export type MeldType = "pon" | "daiminkan" | "ankan" | "kakan" | "kita";

export type Meld = {
  readonly id: string;
  readonly type: MeldType;
  readonly tiles: readonly Tile[];
  /** 鳴いた相手のプレイヤーID(暗槓・北抜きには存在しない) */
  readonly fromPlayerId?: string;
  /** 他家から鳴いた牌(暗槓・北抜きには存在しない) */
  readonly calledTile?: Tile;
  /** 副露が成立した巡目 (1始まり) */
  readonly turn: number;
};

function buildMeldId(type: MeldType, turn: number, tiles: readonly Tile[]): string {
  return `${type}-t${turn}-${tiles.map((tile) => tile.id).join("+")}`;
}

function validateTurn(turn: number): void {
  if (!Number.isInteger(turn) || turn < 1) {
    throw new Error(`meld turn must be a positive integer: ${turn}`);
  }
}

function validateSameKindDistinctTiles(tiles: readonly Tile[], meldType: MeldType): void {
  const first = tiles[0];
  if (first === undefined) {
    throw new Error(`${meldType} requires at least one tile`);
  }
  if (!tiles.every((tile) => isSameTileKind(tile, first))) {
    throw new Error(`${meldType} tiles must all be the same kind`);
  }
  if (new Set(tiles.map((tile) => tile.id)).size !== tiles.length) {
    throw new Error(`${meldType} tiles must be distinct physical tiles`);
  }
}

export type CreatePonParams = {
  /** 手牌から出す2枚 */
  readonly handTiles: readonly [Tile, Tile];
  readonly calledTile: Tile;
  readonly fromPlayerId: string;
  readonly turn: number;
};

export function createPon(params: CreatePonParams): Meld {
  const { handTiles, calledTile, fromPlayerId, turn } = params;
  validateTurn(turn);
  const tiles = [...handTiles, calledTile];
  validateSameKindDistinctTiles(tiles, "pon");
  return {
    id: buildMeldId("pon", turn, tiles),
    type: "pon",
    tiles,
    fromPlayerId,
    calledTile,
    turn,
  };
}

export type CreateDaiminkanParams = {
  /** 手牌から出す3枚 */
  readonly handTiles: readonly [Tile, Tile, Tile];
  readonly calledTile: Tile;
  readonly fromPlayerId: string;
  readonly turn: number;
};

export function createDaiminkan(params: CreateDaiminkanParams): Meld {
  const { handTiles, calledTile, fromPlayerId, turn } = params;
  validateTurn(turn);
  const tiles = [...handTiles, calledTile];
  validateSameKindDistinctTiles(tiles, "daiminkan");
  return {
    id: buildMeldId("daiminkan", turn, tiles),
    type: "daiminkan",
    tiles,
    fromPlayerId,
    calledTile,
    turn,
  };
}

export type CreateAnkanParams = {
  /** 手牌から出す4枚 */
  readonly handTiles: readonly [Tile, Tile, Tile, Tile];
  readonly turn: number;
};

export function createAnkan(params: CreateAnkanParams): Meld {
  const { handTiles, turn } = params;
  validateTurn(turn);
  validateSameKindDistinctTiles(handTiles, "ankan");
  return {
    id: buildMeldId("ankan", turn, handTiles),
    type: "ankan",
    tiles: [...handTiles],
    turn,
  };
}

export type CreateKakanParams = {
  /** 加槓元のポン */
  readonly pon: Meld;
  /** 手牌から加える1枚 */
  readonly addedTile: Tile;
  readonly turn: number;
};

export function createKakan(params: CreateKakanParams): Meld {
  const { pon, addedTile, turn } = params;
  validateTurn(turn);
  if (pon.type !== "pon") {
    throw new Error(`kakan requires an existing pon: got ${pon.type}`);
  }
  const tiles = [...pon.tiles, addedTile];
  validateSameKindDistinctTiles(tiles, "kakan");
  return {
    id: buildMeldId("kakan", turn, tiles),
    type: "kakan",
    tiles,
    turn,
    ...(pon.fromPlayerId !== undefined ? { fromPlayerId: pon.fromPlayerId } : {}),
    ...(pon.calledTile !== undefined ? { calledTile: pon.calledTile } : {}),
  };
}

export type CreateKitaParams = {
  /** 抜く北1枚 */
  readonly tile: Tile;
  readonly turn: number;
};

export function createKita(params: CreateKitaParams): Meld {
  const { tile, turn } = params;
  validateTurn(turn);
  if (!isNorthTile(tile)) {
    throw new Error(`kita meld requires a north tile: ${tile.id}`);
  }
  return {
    id: buildMeldId("kita", turn, [tile]),
    type: "kita",
    tiles: [tile],
    turn,
  };
}

export function isKitaMeld(meld: Meld): boolean {
  return meld.type === "kita";
}

export function isKanMeld(meld: Meld): boolean {
  return meld.type === "daiminkan" || meld.type === "ankan" || meld.type === "kakan";
}

/** 公開副露(他家への情報になる鳴き)。暗槓・北抜きは含めない。 */
export function isOpenMeld(meld: Meld): boolean {
  return meld.type === "pon" || meld.type === "daiminkan" || meld.type === "kakan";
}

/** 副露回数(危険度判定の「3副露以上」などに使う) */
export function countOpenMelds(melds: readonly Meld[]): number {
  return melds.filter(isOpenMeld).length;
}

/** 北抜き枚数 */
export function countKita(melds: readonly Meld[]): number {
  return melds.filter(isKitaMeld).length;
}

export type TileKind = {
  readonly suit: TileSuit;
  readonly value: TileValue;
};

/** 指定牌種を含む副露か。ドラポン・ドラカン判定に使う(赤ドラは同種扱い)。 */
export function meldContainsTileKind(meld: Meld, kind: TileKind): boolean {
  return meld.tiles.some((tile) => tile.suit === kind.suit && tile.value === kind.value);
}

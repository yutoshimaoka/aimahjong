/**
 * T006: 捨て牌モデル
 * 河・手出し/ツモ切り・リーチ宣言牌を管理する。
 */

import type { Tile } from "./tile";

export type Discard = {
  readonly tile: Tile;
  /** true: 手出し / false: ツモ切り */
  readonly isTedashi: boolean;
  readonly isRiichiDeclarationTile?: boolean;
  /** 何巡目の打牌か (1始まり) */
  readonly turn: number;
  /**
   * ポン・大明槓で鳴かれた場合の鳴き主プレイヤーID。
   * 牌の実体は鳴き主の副露に移るが、捨て牌記録は河に残す
   * (現物判定・フリテン判定・河の表示に使うため)。
   */
  readonly claimedByPlayerId?: string;
};

export type CreateDiscardParams = {
  readonly tile: Tile;
  readonly isTedashi: boolean;
  readonly turn: number;
  readonly isRiichiDeclarationTile?: boolean;
};

export function createDiscard(params: CreateDiscardParams): Discard {
  const { tile, isTedashi, turn, isRiichiDeclarationTile = false } = params;
  if (!Number.isInteger(turn) || turn < 1) {
    throw new Error(`turn must be a positive integer: ${turn}`);
  }
  return isRiichiDeclarationTile
    ? { tile, isTedashi, turn, isRiichiDeclarationTile: true }
    : { tile, isTedashi, turn };
}

/**
 * 河に捨て牌を追加する。元配列は変更しない。
 * ターン順を保証するため、直前の捨て牌よりturnが小さい場合はエラー。
 */
export function addDiscard(discards: readonly Discard[], discard: Discard): Discard[] {
  const last = discards[discards.length - 1];
  if (last !== undefined && discard.turn < last.turn) {
    throw new Error(
      `discard turn must not decrease: last=${last.turn}, next=${discard.turn}`,
    );
  }
  return [...discards, discard];
}

/**
 * 河の捨て牌を「鳴かれた」状態にする。元配列は変更しない。
 * 対象が見つからない、またはすでに鳴かれている場合はエラー。
 */
export function claimDiscard(
  discards: readonly Discard[],
  tileId: string,
  claimedByPlayerId: string,
): Discard[] {
  const index = discards.findIndex((discard) => discard.tile.id === tileId);
  if (index === -1) {
    throw new Error(`discard not found: ${tileId}`);
  }
  const target = discards[index];
  if (target === undefined || target.claimedByPlayerId !== undefined) {
    throw new Error(`discard already claimed: ${tileId}`);
  }
  return discards.map((discard, i) =>
    i === index ? { ...discard, claimedByPlayerId } : discard,
  );
}

export function isClaimedDiscard(discard: Discard): boolean {
  return discard.claimedByPlayerId !== undefined;
}

export function isRiichiDeclarationDiscard(discard: Discard): boolean {
  return discard.isRiichiDeclarationTile === true;
}

/** 河からリーチ宣言牌を探す。リーチしていなければundefined。 */
export function findRiichiDeclarationDiscard(
  discards: readonly Discard[],
): Discard | undefined {
  return discards.find(isRiichiDeclarationDiscard);
}

/**
 * T005: プレイヤーモデル
 * 人間・CPUを同じ形式で扱う。
 */

import type { Tile } from "./tile";
import type { Discard } from "./discard";
import { countOpenMelds, type Meld } from "./meld";

export type PlayerType = "human" | "cpu";

export type Player = {
  readonly id: string;
  readonly name: string;
  readonly type: PlayerType;
  readonly characterId: string;
  readonly score: number;
  readonly hand: readonly Tile[];
  readonly discards: readonly Discard[];
  readonly melds: readonly Meld[];
  readonly isDealer: boolean;
  readonly isRiichi: boolean;
  /** リーチ宣言した巡目(未リーチならundefined) */
  readonly riichiTurn?: number;
  /**
   * 一発が有効か。リーチ宣言直後にtrueになり、
   * リーチ者自身の次の打牌、または鳴き(ポン・カン・北抜き)発生で消える。
   * 和了判定での使用はT020/T021で実装する。
   */
  readonly isIppatsuActive?: boolean;
  readonly kitaCount: number;
  /**
   * この局で山から通常ツモした回数(局開始時0)。
   * 嶺上ツモ(カン・北抜きの補充)はカウントしない。
   * 九種九牌(T018)は drawCount === 1 のときのみ宣言できる。
   */
  readonly drawCount: number;
};

/** 雀魂三麻ベースの初期点数 */
export const SANMA_INITIAL_SCORE = 35000;

export type CreatePlayerParams = {
  readonly id: string;
  readonly name: string;
  readonly type: PlayerType;
  readonly characterId: string;
  readonly isDealer?: boolean;
  readonly score?: number;
};

export function createPlayer(params: CreatePlayerParams): Player {
  const { id, name, type, characterId, isDealer = false, score = SANMA_INITIAL_SCORE } = params;
  if (id === "") {
    throw new Error("player id must not be empty");
  }
  if (!Number.isInteger(score)) {
    throw new Error(`score must be an integer: ${score}`);
  }
  return {
    id,
    name,
    type,
    characterId,
    score,
    hand: [],
    discards: [],
    melds: [],
    isDealer,
    isRiichi: false,
    kitaCount: 0,
    drawCount: 0,
  };
}

/**
 * 門前判定。ポン・大明槓・加槓があると門前が崩れる。
 * 暗槓・北抜きは門前を崩さない(リーチ可能性を残す)。
 */
export function isMenzen(player: Player): boolean {
  return countOpenMelds(player.melds) === 0;
}

export function isHumanPlayer(player: Player): boolean {
  return player.type === "human";
}

export function isCpuPlayer(player: Player): boolean {
  return player.type === "cpu";
}

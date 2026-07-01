/**
 * T008: 対局状態モデル
 * 1試合・1局の状態を1つのオブジェクトで管理する。
 * 全更新は不変(immutable)に行い、状態遷移を追跡可能にする。
 */

import type { Player } from "../mahjong/player";
import type { Tile } from "../mahjong/tile";

export type GamePhase =
  | "setup"
  | "dealing"
  | "draw"
  | "discard"
  | "call_selection"
  | "round_result"
  | "match_result";

export type RoundWind = "east" | "south" | "west" | "north";

/** 直前の打牌(ポン・カン・ロンの対象になる鳴き受付ウィンドウ)。次のツモで消える。 */
export type LastDiscard = {
  readonly playerId: string;
  readonly tile: Tile;
};

/** 局の終了種別。荒牌流局(T017)・途中流局(T018)・和了(T020) */
export type RoundResultType = "exhaustive_draw" | "abortive_draw" | "win";

/** 和了方法 */
export type WinMethod = "tsumo" | "ron";

/** 途中流局の理由。T018時点では九種九牌のみ */
export type AbortiveDrawReason = "kyuushu_kyuuhai";

/** 局結果による点数移動(罰符・和了点など)。deltaは符号付き整数 */
export type ScoreChange = {
  readonly playerId: string;
  readonly delta: number;
};

type RoundResultBase = {
  readonly roundWind: RoundWind;
  readonly roundNumber: number;
  /** この局が行われたときの本場(流局による+1前の値) */
  readonly honba: number;
  /** 点数移動。移動なしの場合は空配列 */
  readonly scoreChanges: readonly ScoreChange[];
  /** 親が連荘するか */
  readonly dealerContinues: boolean;
};

/** 荒牌流局(T017) */
export type ExhaustiveDrawResult = RoundResultBase & {
  readonly type: "exhaustive_draw";
  readonly tenpaiPlayerIds: readonly string[];
  readonly notenPlayerIds: readonly string[];
};

/** 途中流局(T018: 九種九牌)。点数移動なし・親継続(MVP) */
export type AbortiveDrawResult = RoundResultBase & {
  readonly type: "abortive_draw";
  readonly reason: AbortiveDrawReason;
  readonly declarerPlayerId: string;
};

/**
 * 和了(T020 Part 1では土台のみ)。
 * 役・翻数・符・点数移動はT021〜T023で追加する(現状scoreChangesは空配列)。
 * ダブロン時は winnerPlayerIds に複数入る。
 */
export type WinResult = RoundResultBase & {
  readonly type: "win";
  readonly method: WinMethod;
  readonly winnerPlayerIds: readonly string[];
  /** ロンの放銃者。ツモでは持たない */
  readonly loserPlayerId?: string;
  readonly winningTile: Tile;
};

/** 局の結果。phase "round_result" の間保持され、次局開始でクリアされる */
export type RoundResult = ExhaustiveDrawResult | AbortiveDrawResult | WinResult;

export type GameState = {
  readonly matchId: string;
  /** 座席順(手番順)に並んだ3人 */
  readonly players: readonly Player[];
  /** 通常ツモ用の山(先頭からツモる) */
  readonly wall: readonly Tile[];
  /**
   * 王牌の嶺上・補充牌プール(先頭が次の補充牌)。
   * 開始時は嶺上牌4枚。カン・北抜きで1枚消費するたびに山の末尾から1枚補充され、
   * ツモ可能な山がその分減る(海底がずれる)。
   * ドラ・裏ドラ表示牌は doraIndicators / hiddenDoraIndicators 系で別管理する。
   */
  readonly deadWall: readonly Tile[];
  /** 公開済みドラ表示牌 */
  readonly doraIndicators: readonly Tile[];
  /** 公開済みドラ表示牌に対応する裏ドラ表示牌(UIには公開しない) */
  readonly uraDoraIndicators: readonly Tile[];
  /** 未公開のカンドラ表示牌(先頭から順にめくる。王牌の位置規約はwall.tsに従う) */
  readonly hiddenDoraIndicators: readonly Tile[];
  /** 未公開の裏ドラ表示牌 */
  readonly hiddenUraDoraIndicators: readonly Tile[];
  readonly currentPlayerId: string;
  readonly dealerPlayerId: string;
  /** MVPは東風戦のため "east" のみ使用 */
  readonly roundWind: RoundWind;
  /** 東1局 = 1 */
  readonly roundNumber: number;
  readonly honba: number;
  /** 供託リーチ棒の本数 */
  readonly riichiSticks: number;
  /** 巡目 (1始まり。親に手番が一周して戻ったとき+1) */
  readonly turn: number;
  readonly phase: GamePhase;
  /** 直前にツモった牌(ツモ切り判定用)。打牌後にクリアされる。 */
  readonly lastDrawnTile?: Tile;
  /** 直前の打牌(鳴き受付ウィンドウ)。鳴かれるか、次のツモでクリアされる。 */
  readonly lastDiscard?: LastDiscard;
  /** 直近の局結果(phase "round_result" / "match_result" の間のみ保持) */
  readonly roundResult?: RoundResult;
};

export function getPlayerById(state: GameState, playerId: string): Player {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (player === undefined) {
    throw new Error(`player not found: ${playerId}`);
  }
  return player;
}

export function getCurrentPlayer(state: GameState): Player {
  return getPlayerById(state, state.currentPlayerId);
}

export function getDealer(state: GameState): Player {
  return getPlayerById(state, state.dealerPlayerId);
}

/** 座席順で次のプレイヤーIDを返す(末尾の次は先頭に戻る) */
export function getNextPlayerId(state: GameState, playerId: string): string {
  const index = state.players.findIndex((candidate) => candidate.id === playerId);
  if (index === -1) {
    throw new Error(`player not found: ${playerId}`);
  }
  const next = state.players[(index + 1) % state.players.length];
  if (next === undefined) {
    throw new Error("players must not be empty");
  }
  return next.id;
}

/** 指定プレイヤーだけを更新した新しい状態を返す */
export function updatePlayer(
  state: GameState,
  playerId: string,
  update: (player: Player) => Player,
): GameState {
  getPlayerById(state, playerId);
  return {
    ...state,
    players: state.players.map((player) => (player.id === playerId ? update(player) : player)),
  };
}

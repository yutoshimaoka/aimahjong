import { describe, expect, it } from "vitest";
import {
  INITIAL_HAND_SIZE,
  SANMA_PLAYER_COUNT,
  discardTile,
  drawTile,
  getCurrentPlayer,
  getPlayerById,
  startEastGame,
  type GameState,
} from "../../../src/domain/game";
import { SANMA_INITIAL_SCORE } from "../../../src/domain/mahjong/player";
import {
  DEAD_WALL_SIZE,
  RINSHAN_TILE_COUNT,
  SANMA_TILE_COUNT,
} from "../../../src/domain/mahjong/wall";
import { createSeededRng } from "../../helpers/seededRng";

const newGame = (seed = 1) => startEastGame({ matchId: "match-test", rng: createSeededRng(seed) });

describe("T009: 東風戦開始", () => {
  it("開始時に3人のプレイヤーが作成される", () => {
    expect(newGame().players).toHaveLength(SANMA_PLAYER_COUNT);
  });

  it("humanが1人、cpuが2人である", () => {
    const players = newGame().players;
    expect(players.filter((player) => player.type === "human")).toHaveLength(1);
    expect(players.filter((player) => player.type === "cpu")).toHaveLength(2);
  });

  it("全員に初期点数35,000点が設定される", () => {
    for (const player of newGame().players) {
      expect(player.score).toBe(SANMA_INITIAL_SCORE);
      expect(player.score).toBe(35000);
    }
  });

  it("配牌後、各プレイヤーが13枚の手牌を持つ", () => {
    for (const player of newGame().players) {
      expect(player.hand).toHaveLength(INITIAL_HAND_SIZE);
    }
  });

  it("配牌・山・王牌で牌が重複も欠落もしない", () => {
    const state = newGame();
    const allIds = [
      ...state.players.flatMap((player) => player.hand.map((tile) => tile.id)),
      ...state.wall.map((tile) => tile.id),
      ...state.deadWall.map((tile) => tile.id),
      ...state.doraIndicators.map((tile) => tile.id),
      ...state.uraDoraIndicators.map((tile) => tile.id),
      ...state.hiddenDoraIndicators.map((tile) => tile.id),
      ...state.hiddenUraDoraIndicators.map((tile) => tile.id),
    ];
    expect(allIds).toHaveLength(SANMA_TILE_COUNT);
    expect(new Set(allIds).size).toBe(SANMA_TILE_COUNT);
    expect(state.wall).toHaveLength(
      SANMA_TILE_COUNT - DEAD_WALL_SIZE - SANMA_PLAYER_COUNT * INITIAL_HAND_SIZE,
    );
    // 王牌14枚 = 嶺上プール4 + ドラ表示(公開1+未公開4) + 裏ドラ表示(公開1+未公開4)
    expect(state.deadWall).toHaveLength(RINSHAN_TILE_COUNT);
    expect(
      state.deadWall.length +
        state.doraIndicators.length +
        state.uraDoraIndicators.length +
        state.hiddenDoraIndicators.length +
        state.hiddenUraDoraIndicators.length,
    ).toBe(DEAD_WALL_SIZE);
  });

  it("ドラ表示牌が設定される", () => {
    const state = newGame();
    expect(state.doraIndicators).toHaveLength(1);
    expect(state.uraDoraIndicators).toHaveLength(1);
    expect(state.hiddenDoraIndicators).toHaveLength(4);
    expect(state.hiddenUraDoraIndicators).toHaveLength(4);
    // ドラ表示牌は山・手牌には存在しない
    const visibleIds = new Set([
      ...state.wall.map((tile) => tile.id),
      ...state.players.flatMap((player) => player.hand.map((tile) => tile.id)),
    ]);
    expect(visibleIds.has(state.doraIndicators[0]?.id ?? "")).toBe(false);
  });

  it("東1局として開始し、親が現在手番になる", () => {
    const state = newGame();
    expect(state.roundWind).toBe("east");
    expect(state.roundNumber).toBe(1);
    expect(state.honba).toBe(0);
    expect(state.riichiSticks).toBe(0);
    expect(state.turn).toBe(1);
    expect(state.phase).toBe("draw");
    expect(state.currentPlayerId).toBe(state.dealerPlayerId);
    expect(getPlayerById(state, state.dealerPlayerId).isDealer).toBe(true);
    expect(
      state.players.filter((player) => player.isDealer),
    ).toHaveLength(1);
  });

  it("親の座席を指定できる", () => {
    const state = startEastGame({ dealerIndex: 1, rng: createSeededRng(2) });
    expect(state.dealerPlayerId).toBe(state.players[1]?.id);
    expect(state.currentPlayerId).toBe(state.players[1]?.id);
  });
});

describe("T010: ツモ処理", () => {
  it("現在手番プレイヤーがツモできる", () => {
    const state = newGame();
    const expectedTile = state.wall[0];
    const after = drawTile(state);
    expect(after.lastDrawnTile?.id).toBe(expectedTile?.id);
    expect(after.phase).toBe("discard");
  });

  it("ツモ後に手牌枚数が1枚増え、山が1枚減る", () => {
    const state = newGame();
    const after = drawTile(state);
    expect(getCurrentPlayer(after).hand).toHaveLength(INITIAL_HAND_SIZE + 1);
    expect(after.wall).toHaveLength(state.wall.length - 1);
    // 他プレイヤーの手牌は変わらない
    for (const player of after.players) {
      if (player.id !== after.currentPlayerId) {
        expect(player.hand).toHaveLength(INITIAL_HAND_SIZE);
      }
    }
  });

  it("draw以外のphaseではツモできない", () => {
    const state = drawTile(newGame());
    expect(state.phase).toBe("discard");
    expect(() => drawTile(state)).toThrow();
  });
});

describe("T011: 打牌処理", () => {
  const drawnState = () => drawTile(newGame());

  it("打牌後に手牌から牌が消える", () => {
    const state = drawnState();
    const playerId = state.currentPlayerId;
    const tileId = getCurrentPlayer(state).hand[0]?.id;
    if (tileId === undefined) throw new Error("hand is empty");
    const after = discardTile(state, tileId);
    const player = getPlayerById(after, playerId);
    expect(player.hand).toHaveLength(INITIAL_HAND_SIZE);
    expect(player.hand.map((tile) => tile.id)).not.toContain(tileId);
  });

  it("打牌後に河へ牌が追加される", () => {
    const state = drawnState();
    const playerId = state.currentPlayerId;
    const tileId = getCurrentPlayer(state).hand[0]?.id;
    if (tileId === undefined) throw new Error("hand is empty");
    const after = discardTile(state, tileId);
    const discards = getPlayerById(after, playerId).discards;
    expect(discards).toHaveLength(1);
    expect(discards[0]?.tile.id).toBe(tileId);
    expect(discards[0]?.turn).toBe(1);
  });

  it("ツモ切りと手出しを区別できる", () => {
    // ツモ切り: 直前ツモ牌をそのまま切る
    const state1 = drawnState();
    const drawnTileId = state1.lastDrawnTile?.id;
    if (drawnTileId === undefined) throw new Error("no drawn tile");
    const afterTsumogiri = discardTile(state1, drawnTileId);
    const tsumogiri = getPlayerById(afterTsumogiri, state1.currentPlayerId).discards[0];
    expect(tsumogiri?.isTedashi).toBe(false);

    // 手出し: ツモ牌以外を切る
    const state2 = drawnState();
    const handTileId = getCurrentPlayer(state2).hand.find(
      (tile) => tile.id !== state2.lastDrawnTile?.id,
    )?.id;
    if (handTileId === undefined) throw new Error("no hand tile");
    const afterTedashi = discardTile(state2, handTileId);
    const tedashi = getPlayerById(afterTedashi, state2.currentPlayerId).discards[0];
    expect(tedashi?.isTedashi).toBe(true);
  });

  it("打牌後に次プレイヤーへ手番が移り、phaseがdrawに戻る", () => {
    const state = drawnState();
    const tileId = getCurrentPlayer(state).hand[0]?.id;
    if (tileId === undefined) throw new Error("hand is empty");
    const after = discardTile(state, tileId);
    expect(after.currentPlayerId).toBe(state.players[1]?.id);
    expect(after.phase).toBe("draw");
    expect(after.lastDrawnTile).toBeUndefined();
  });

  it("3人が打牌して親に手番が戻ると巡目が進む", () => {
    let state: GameState = newGame();
    expect(state.turn).toBe(1);
    for (let i = 0; i < SANMA_PLAYER_COUNT; i++) {
      state = drawTile(state);
      const tileId = getCurrentPlayer(state).hand[0]?.id;
      if (tileId === undefined) throw new Error("hand is empty");
      state = discardTile(state, tileId);
    }
    expect(state.currentPlayerId).toBe(state.dealerPlayerId);
    expect(state.turn).toBe(2);
  });

  it("手牌にない牌や不正なphaseでは打牌できない", () => {
    const state = drawnState();
    expect(() => discardTile(state, "no-such-tile")).toThrow();
    const afterDiscard = discardTile(
      state,
      getCurrentPlayer(state).hand[0]!.id,
    );
    expect(() => discardTile(afterDiscard, "any")).toThrow();
  });
});

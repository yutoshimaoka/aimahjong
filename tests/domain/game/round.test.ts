import { describe, expect, it } from "vitest";
import {
  EAST_GAME_FINAL_ROUND,
  NOTEN_PENALTY_TOTAL,
  calculateNotenPenalty,
  canAnkan,
  canDeclareKita,
  canDeclareRiichi,
  declareKita,
  endRoundByExhaustiveDraw,
  getPlayerById,
  isEastGameComplete,
  isExhaustiveDraw,
  isPlayerTenpaiAtDraw,
  startNextRound,
  type GameState,
} from "../../../src/domain/game";
import { createDiscard } from "../../../src/domain/mahjong/discard";
import { createAnkan, createKita, createPon } from "../../../src/domain/mahjong/meld";
import { createTile } from "../../../src/domain/mahjong/tile";
import { buildGameState } from "../../helpers/buildGameState";
import { hand } from "../../helpers/handNotation";
import { createSeededRng } from "../../helpers/seededRng";

// 13枚テンパイ手(各シナリオで牌種が重複しないよう設計)
const T13 = "p7 p8 p9 s3 s4 s5 s9 s9 s9 m1 m1 z1 z1"; // 3面子+シャンポン
const T13B = "p1 p1 p1 s6 s7 s8 z2 z2 z2 z3 z3 m9 m9";
const T13C = "p5 p5 p5 z4 z4 z4 z5 z5 z5 z6 z6 z7 z7";
// 13枚ノーテン手
const N13A = "m9 m9 p1 p1 z2 z2 z3 z3 s1 s2 s6 s7 z4";
const N13B = "p5 p5 p5 z5 z5 z6 z6 z7 z7 s8 s8 s8 s8";
const N13C = "p5 p5 p5 z4 z4 z5 z5 z6 z6 z7 z7 s1 s2";
const N13D = "p7 p7 p8 p8 s3 s3 s9 s9 z1 z1 m1 s4 s5";

/** 山が空・phase "draw" の流局直前状態を作る */
const drawState = (
  h0: string,
  h1: string,
  h2: string,
  overrides: Partial<GameState> = {},
): GameState =>
  buildGameState({
    hands: [hand(h0), hand(h1), hand(h2)],
    wall: [],
    phase: "draw",
    ...overrides,
  });

const patchPlayer = (
  state: GameState,
  playerId: string,
  patch: Partial<GameState["players"][number]>,
): GameState => ({
  ...state,
  players: state.players.map((player) =>
    player.id === playerId ? { ...player, ...patch } : player,
  ),
});

const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });

describe("T017: 流局判定", () => {
  it("wall が空で phase が draw なら流局", () => {
    expect(isExhaustiveDraw(drawState(T13, N13A, N13B))).toBe(true);
  });

  it("wall が残っている、または phase が draw でなければ流局不可", () => {
    const withWall = buildGameState({ hands: [hand(T13), [], []], phase: "draw" });
    expect(isExhaustiveDraw(withWall)).toBe(false);
    const discardPhase = buildGameState({ hands: [hand(T13), [], []], wall: [] });
    expect(isExhaustiveDraw(discardPhase)).toBe(false);
    expect(() => endRoundByExhaustiveDraw(withWall)).toThrow();
  });

  it("endRoundByExhaustiveDraw で phase が round_result になり roundResult が保持される", () => {
    const ended = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B));
    expect(ended.phase).toBe("round_result");
    expect(ended.roundResult?.type).toBe("exhaustive_draw");
    expect(ended.roundResult?.roundNumber).toBe(1);
  });
});

describe("T017: テンパイ/ノーテン判定", () => {
  it("流局時にテンパイ者とノーテン者を判定できる", () => {
    const ended = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B));
    if (ended.roundResult?.type !== "exhaustive_draw") throw new Error("unexpected result type");
    expect(ended.roundResult.tenpaiPlayerIds).toEqual(["p0"]);
    expect(ended.roundResult.notenPlayerIds).toEqual(["p1", "p2"]);
  });

  it("ポン・暗槓ありのテンパイを判定できる", () => {
    const handTenpai10 = hand("p7 p8 p9 s3 s4 s5 m1 m1 s9 s9");
    const pon = createPon({
      handTiles: [haku(0), haku(1)],
      calledTile: haku(2),
      fromPlayerId: "p1",
      turn: 1,
    });
    const withPon = patchPlayer(
      buildGameState({ hands: [handTenpai10, [], []] }),
      "p0",
      { melds: [pon] },
    );
    expect(isPlayerTenpaiAtDraw(getPlayerById(withPon, "p0"))).toBe(true);

    const ankan = createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 1 });
    const withAnkan = patchPlayer(
      buildGameState({ hands: [handTenpai10, [], []] }),
      "p0",
      { melds: [ankan] },
    );
    expect(isPlayerTenpaiAtDraw(getPlayerById(withAnkan, "p0"))).toBe(true);
  });

  it("北抜きのみの七対子/国士無双テンパイを判定できる", () => {
    const kita = createKita({
      tile: createTile({ suit: "honor", value: 4, copyIndex: 3 }),
      turn: 1,
    });
    const chiitoi = patchPlayer(
      buildGameState({ hands: [hand("m1 m1 m9 m9 p5 p5 p7 p7 s3 s3 s8 s8 z1"), [], []] }),
      "p0",
      { melds: [kita], kitaCount: 1 },
    );
    expect(isPlayerTenpaiAtDraw(getPlayerById(chiitoi, "p0"))).toBe(true);

    const kokushi = patchPlayer(
      buildGameState({ hands: [hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"), [], []] }),
      "p0",
      { melds: [kita], kitaCount: 1 },
    );
    expect(isPlayerTenpaiAtDraw(getPlayerById(kokushi, "p0"))).toBe(true);
  });

  it("14枚相当の手牌は不正状態としてエラーにする(安全側の方針)", () => {
    const state = buildGameState({ hands: [hand(`${T13} z7`), [], []] });
    expect(() => isPlayerTenpaiAtDraw(getPlayerById(state, "p0"))).toThrow();
  });
});

describe("T017: ノーテン罰符", () => {
  it("0人テンパイなら点数移動なし", () => {
    expect(calculateNotenPenalty([], ["p0", "p1", "p2"])).toEqual([]);
    const ended = endRoundByExhaustiveDraw(drawState(N13A, N13D, N13B));
    expect(ended.roundResult?.scoreChanges).toEqual([]);
    expect(ended.players.map((player) => player.score)).toEqual([35000, 35000, 35000]);
  });

  it("1人テンパイならテンパイ者+3000、ノーテン2人が各-1500", () => {
    expect(calculateNotenPenalty(["p0"], ["p1", "p2"])).toEqual([
      { playerId: "p0", delta: NOTEN_PENALTY_TOTAL },
      { playerId: "p1", delta: -1500 },
      { playerId: "p2", delta: -1500 },
    ]);
    const ended = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B));
    expect(getPlayerById(ended, "p0").score).toBe(38000);
    expect(getPlayerById(ended, "p1").score).toBe(33500);
    expect(getPlayerById(ended, "p2").score).toBe(33500);
  });

  it("2人テンパイならテンパイ2人が各+1500、ノーテン1人が-3000", () => {
    expect(calculateNotenPenalty(["p0", "p1"], ["p2"])).toEqual([
      { playerId: "p0", delta: 1500 },
      { playerId: "p1", delta: 1500 },
      { playerId: "p2", delta: -NOTEN_PENALTY_TOTAL },
    ]);
    const ended = endRoundByExhaustiveDraw(drawState(T13, T13B, N13C));
    expect(getPlayerById(ended, "p0").score).toBe(36500);
    expect(getPlayerById(ended, "p1").score).toBe(36500);
    expect(getPlayerById(ended, "p2").score).toBe(32000);
  });

  it("3人テンパイなら点数移動なし", () => {
    expect(calculateNotenPenalty(["p0", "p1", "p2"], [])).toEqual([]);
    const ended = endRoundByExhaustiveDraw(drawState(T13, T13B, T13C));
    expect(ended.roundResult?.scoreChanges).toEqual([]);
    expect(ended.players.map((player) => player.score)).toEqual([35000, 35000, 35000]);
  });
});

describe("T017: 親流れ・連荘・本場・供託", () => {
  it("親テンパイなら連荘(dealerContinues = true)", () => {
    const ended = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B));
    expect(ended.roundResult?.dealerContinues).toBe(true);
  });

  it("親ノーテンなら親流れ(dealerContinues = false)", () => {
    const ended = endRoundByExhaustiveDraw(drawState(N13A, T13, N13B));
    expect(ended.roundResult?.dealerContinues).toBe(false);
  });

  it("流局時に本場が1増える(連荘・親流れどちらでも)", () => {
    const renchan = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B, { honba: 2 }));
    expect(renchan.honba).toBe(3);
    const oyaNagare = endRoundByExhaustiveDraw(drawState(N13A, T13, N13B, { honba: 2 }));
    expect(oyaNagare.honba).toBe(3);
  });

  it("流局時に供託リーチ棒は持ち越される", () => {
    const ended = endRoundByExhaustiveDraw(drawState(T13, N13A, N13B, { riichiSticks: 2 }));
    expect(ended.riichiSticks).toBe(2);
    const next = startNextRound(ended, { rng: createSeededRng(7) });
    expect(next.riichiSticks).toBe(2);
  });
});

describe("T017: 次局遷移(startNextRound)", () => {
  /** リーチ済み・北抜き・河ありの状態で流局させた round_result 状態 */
  const endedWithHistory = (): GameState => {
    let state = drawState(T13, N13A, N13B, { riichiSticks: 1, honba: 0 });
    state = patchPlayer(state, "p0", {
      isRiichi: true,
      riichiTurn: 5,
      isIppatsuActive: true,
      discards: [
        createDiscard({
          tile: createTile({ suit: "honor", value: 6, copyIndex: 3 }),
          isTedashi: true,
          turn: 1,
        }),
      ],
    });
    state = patchPlayer(state, "p1", {
      melds: [createKita({ tile: createTile({ suit: "honor", value: 4, copyIndex: 3 }), turn: 2 })],
      kitaCount: 1,
    });
    return endRoundByExhaustiveDraw(state);
  };

  it("新しい山・配牌・ドラが作られる", () => {
    const next = startNextRound(endedWithHistory(), { rng: createSeededRng(7) });
    expect(next.wall).toHaveLength(108 - 13 * 3 - 14);
    expect(next.deadWall).toHaveLength(4);
    expect(next.doraIndicators).toHaveLength(1);
    expect(next.hiddenDoraIndicators).toHaveLength(4);
    for (const player of next.players) {
      expect(player.hand).toHaveLength(13);
    }
    expect(next.phase).toBe("draw");
    expect(next.turn).toBe(1);
    expect(next.roundResult).toBeUndefined();
  });

  it("手牌・河・副露・北抜き数がリセットされる", () => {
    const next = startNextRound(endedWithHistory(), { rng: createSeededRng(7) });
    for (const player of next.players) {
      expect(player.discards).toEqual([]);
      expect(player.melds).toEqual([]);
      expect(player.kitaCount).toBe(0);
    }
  });

  it("リーチ状態・一発状態がリセットされる", () => {
    const next = startNextRound(endedWithHistory(), { rng: createSeededRng(7) });
    const p0 = getPlayerById(next, "p0");
    expect(p0.isRiichi).toBe(false);
    expect(p0.riichiTurn).toBeUndefined();
    expect(p0.isIppatsuActive).toBeUndefined();
  });

  it("点数・riichiSticks・honba は維持される", () => {
    const next = startNextRound(endedWithHistory(), { rng: createSeededRng(7) });
    // 流局時の罰符(p0テンパイ +3000)を反映した点数を持ち越す
    expect(getPlayerById(next, "p0").score).toBe(38000);
    expect(getPlayerById(next, "p1").score).toBe(33500);
    expect(getPlayerById(next, "p2").score).toBe(33500);
    expect(next.riichiSticks).toBe(1);
    expect(next.honba).toBe(1);
  });

  it("連荘なら親そのまま、親流れなら次プレイヤーが親になり currentPlayer も親になる", () => {
    const renchan = startNextRound(
      endRoundByExhaustiveDraw(drawState(T13, N13A, N13B)),
      { rng: createSeededRng(7) },
    );
    expect(renchan.dealerPlayerId).toBe("p0");
    expect(renchan.currentPlayerId).toBe("p0");
    expect(renchan.roundNumber).toBe(1);

    const oyaNagare = startNextRound(
      endRoundByExhaustiveDraw(drawState(N13A, T13, N13B)),
      { rng: createSeededRng(7) },
    );
    expect(oyaNagare.dealerPlayerId).toBe("p1");
    expect(oyaNagare.currentPlayerId).toBe("p1");
    expect(oyaNagare.roundNumber).toBe(2);
    expect(getPlayerById(oyaNagare, "p0").isDealer).toBe(false);
    expect(getPlayerById(oyaNagare, "p1").isDealer).toBe(true);
  });
});

describe("T017: 東風戦終了判定", () => {
  it("東1局・東2局の流局後は試合終了しない", () => {
    const east1 = endRoundByExhaustiveDraw(drawState(N13A, T13, N13B, { roundNumber: 1 }));
    expect(isEastGameComplete(east1)).toBe(false);
    expect(startNextRound(east1, { rng: createSeededRng(7) }).roundNumber).toBe(2);

    const east2 = endRoundByExhaustiveDraw(drawState(N13A, T13, N13B, { roundNumber: 2 }));
    expect(isEastGameComplete(east2)).toBe(false);
    expect(startNextRound(east2, { rng: createSeededRng(7) }).roundNumber).toBe(3);
  });

  it("東3局で親ノーテン流局なら試合終了", () => {
    const east3 = endRoundByExhaustiveDraw(
      drawState(N13A, T13, N13B, { roundNumber: EAST_GAME_FINAL_ROUND }),
    );
    expect(isEastGameComplete(east3)).toBe(true);
  });

  it("東3局で親テンパイ流局なら連荘して試合終了しない", () => {
    const east3Renchan = endRoundByExhaustiveDraw(
      drawState(T13, N13A, N13B, { roundNumber: EAST_GAME_FINAL_ROUND }),
    );
    expect(isEastGameComplete(east3Renchan)).toBe(false);
    const next = startNextRound(east3Renchan, { rng: createSeededRng(7) });
    expect(next.phase).toBe("draw");
    expect(next.roundNumber).toBe(EAST_GAME_FINAL_ROUND);
    expect(next.dealerPlayerId).toBe("p0");
  });

  it("親流れで東4局相当へ進む場合は match_result になる", () => {
    const east3 = endRoundByExhaustiveDraw(
      drawState(N13A, T13, N13B, { roundNumber: EAST_GAME_FINAL_ROUND }),
    );
    const finished = startNextRound(east3, { rng: createSeededRng(7) });
    expect(finished.phase).toBe("match_result");
    expect(isEastGameComplete(finished)).toBe(true);
  });
});

describe("T017: 山0枚時の追加制限", () => {
  it("wall.length === 0 のとき canDeclareRiichi は false", () => {
    const riichiHand = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1 z2";
    const withWall = buildGameState({ hands: [hand(riichiHand), [], []] });
    expect(canDeclareRiichi(withWall, "p0")).toBe(true);
    const emptyWall = buildGameState({ hands: [hand(riichiHand), [], []], wall: [] });
    expect(canDeclareRiichi(emptyWall, "p0")).toBe(false);
  });

  it("wall.length === 0 のとき北抜きできない", () => {
    const kitaHand = "z4 p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1";
    const state = buildGameState({ hands: [hand(kitaHand), [], []], wall: [] });
    const player = getPlayerById(state, "p0");
    // 手牌レベルでは北があるが、嶺上補充できないため宣言は拒否される
    expect(canDeclareKita(player)).toBe(true);
    const kitaTile = player.hand.find((tile) => tile.suit === "honor" && tile.value === 4);
    if (kitaTile === undefined) throw new Error("north tile not found");
    expect(() => declareKita(state, "p0", kitaTile.id)).toThrow();
  });

  it("wall.length === 0 のときカンできない", () => {
    const ankanHand = "z5 z5 z5 z5 p7 p8 p9 s3 s4 s5 m1 m1 z1 z1";
    const withWall = buildGameState({ hands: [hand(ankanHand), [], []] });
    expect(canAnkan(withWall, "p0")).toBe(true);
    const emptyWall = buildGameState({ hands: [hand(ankanHand), [], []], wall: [] });
    expect(canAnkan(emptyWall, "p0")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import {
  canRon,
  canTsumo,
  createWinResult,
  getPlayerById,
  getRonCandidates,
  isFuriten,
  type GameState,
} from "../../../src/domain/game";
import { claimDiscard, createDiscard } from "../../../src/domain/mahjong/discard";
import { createKita, createPon } from "../../../src/domain/mahjong/meld";
import { isKokushiWinningHand, isWinningHand } from "../../../src/domain/mahjong/shanten";
import { createTile, type Tile } from "../../../src/domain/mahjong/tile";
import { buildGameState } from "../../helpers/buildGameState";
import { hand } from "../../helpers/handNotation";

// 14枚和了形(通常手): p789 + s345 + s789 + 1萬刻子 + 東対子
const WIN_14 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 m1 z1 z1";
// 14枚テンパイ(和了形ではない)
const TENPAI_14 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1 z2";
// 13枚・東/1萬シャンポン待ち
const RON_13 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1";
// 13枚・北/1萬シャンポン待ち(通常手)
const NORTH_WAIT_13 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 z4 z4 m1 m1";
// 13枚・国士無双13面待ち
const KOKUSHI_13 = "m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7";

const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });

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

/** p0がwinTileを打牌し、p1(13枚)がロン判定を受ける状態を作る */
const ronState = (p1Hand: readonly Tile[], winTile: Tile): GameState => {
  let state = buildGameState({
    hands: [[], [...p1Hand], []],
    phase: "draw",
    currentPlayerId: "p1",
  });
  state = patchPlayer(state, "p0", {
    discards: [createDiscard({ tile: winTile, isTedashi: true, turn: 3 })],
  });
  return { ...state, lastDiscard: { playerId: "p0", tile: winTile } };
};

describe("T020: 和了形判定", () => {
  it("通常手・七対子・国士無双の和了形を true にできる", () => {
    expect(isWinningHand(hand(WIN_14))).toBe(true);
    expect(isWinningHand(hand("m1 m1 m9 m9 p5 p5 p7 p7 s3 s3 s8 s8 z1 z1"))).toBe(true);
    expect(isWinningHand(hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"))).toBe(true);
  });

  it("和了形でない手牌は false", () => {
    expect(isWinningHand(hand(TENPAI_14))).toBe(false);
  });

  it("副露あり通常手の和了形を true にできる", () => {
    const pon = createPon({
      handTiles: [haku(0), haku(1)],
      calledTile: haku(2),
      fromPlayerId: "p1",
      turn: 1,
    });
    expect(isWinningHand(hand("p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1"), [pon])).toBe(true);
  });

  it("北抜きのみなら七対子・国士の和了形を許可する", () => {
    const kita = createKita({
      tile: createTile({ suit: "honor", value: 4, copyIndex: 3 }),
      turn: 1,
    });
    expect(isWinningHand(hand("m1 m1 m9 m9 p5 p5 p7 p7 s3 s3 s8 s8 z1 z1"), [kita])).toBe(true);
    expect(isKokushiWinningHand(hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"), [kita])).toBe(
      true,
    );
  });

  it("萬子2〜8が含まれる場合はエラー", () => {
    // createTileは萬子2〜8を弾くため、型を偽装した不正牌で検証する
    const invalidMan = { id: "man-5-x", suit: "man", value: 5 } as Tile;
    expect(() => isWinningHand([...hand(RON_13), invalidMan])).toThrow();
  });
});

describe("T020: ツモ和了判定", () => {
  it("currentPlayer が14枚和了形なら canTsumo true", () => {
    const state = buildGameState({ hands: [hand(WIN_14), [], []] });
    expect(canTsumo(state, "p0")).toBe(true);
  });

  it("phase が discard でなければ false", () => {
    const state = buildGameState({ hands: [hand(WIN_14), [], []], phase: "draw" });
    expect(canTsumo(state, "p0")).toBe(false);
  });

  it("currentPlayer でなければ false", () => {
    const state = buildGameState({ hands: [[], hand(WIN_14), []] });
    expect(canTsumo(state, "p1")).toBe(false);
  });

  it("lastDrawnTile がなければ false", () => {
    const { lastDrawnTile, ...rest } = buildGameState({ hands: [hand(WIN_14), [], []] });
    expect(canTsumo(rest, "p0")).toBe(false);
  });

  it("和了形でなければ false", () => {
    const state = buildGameState({ hands: [hand(TENPAI_14), [], []] });
    expect(canTsumo(state, "p0")).toBe(false);
  });
});

describe("T020: ロン和了判定", () => {
  const winTileZ1 = () => createTile({ suit: "honor", value: 1, copyIndex: 2 });

  it("lastDiscard を加えて和了形なら canRon true", () => {
    expect(canRon(ronState(hand(RON_13), winTileZ1()), "p1")).toBe(true);
  });

  it("打牌者本人は canRon false", () => {
    expect(canRon(ronState(hand(RON_13), winTileZ1()), "p0")).toBe(false);
  });

  it("lastDiscard がなければ false", () => {
    const { lastDiscard, ...rest } = ronState(hand(RON_13), winTileZ1());
    expect(canRon(rest, "p1")).toBe(false);
  });

  it("lastDiscard が鳴かれた(claimed)後なら false", () => {
    const state = ronState(hand(RON_13), winTileZ1());
    const claimed = patchPlayer(state, "p0", {
      discards: claimDiscard(getPlayerById(state, "p0").discards, winTileZ1().id, "p2"),
    });
    expect(canRon(claimed, "p1")).toBe(false);
  });

  it("和了形でなければ false", () => {
    const notWinning = createTile({ suit: "honor", value: 6, copyIndex: 0 });
    expect(canRon(ronState(hand(RON_13), notWinning), "p1")).toBe(false);
  });
});

describe("T020: 北ロン制限", () => {
  const northTile = () => createTile({ suit: "honor", value: 4, copyIndex: 2 });

  it("北ロンは国士無双なら true", () => {
    // 国士手の索1がデフォルト山と重複しないよう山を筒8に差し替える
    const state = {
      ...ronState(hand(KOKUSHI_13), northTile()),
      wall: [0, 1, 2, 3].map((copyIndex) => createTile({ suit: "pin", value: 8, copyIndex })),
    };
    expect(canRon(state, "p1")).toBe(true);
  });

  it("北ロンは通常手なら false(和了形でも不可)", () => {
    const state = ronState(hand(NORTH_WAIT_13), northTile());
    expect(isWinningHand([...hand(NORTH_WAIT_13), northTile()])).toBe(true);
    expect(canRon(state, "p1")).toBe(false);
  });

  it("北以外なら通常手でロン可能", () => {
    const manTile = createTile({ suit: "man", value: 1, copyIndex: 2 });
    expect(canRon(ronState(hand(NORTH_WAIT_13), manTile), "p1")).toBe(true);
  });
});

describe("T020: フリテン", () => {
  const winTileZ1 = () => createTile({ suit: "honor", value: 1, copyIndex: 2 });

  it("自分の河に同じ牌があると canRon false", () => {
    const state = patchPlayer(ronState(hand(RON_13), winTileZ1()), "p1", {
      discards: [
        createDiscard({
          tile: createTile({ suit: "honor", value: 1, copyIndex: 3 }),
          isTedashi: true,
          turn: 2,
        }),
      ],
    });
    expect(isFuriten(state, "p1", winTileZ1())).toBe(true);
    expect(canRon(state, "p1")).toBe(false);
  });

  it("claimedByPlayerId 付きの自分の捨て牌もフリテン対象になる", () => {
    const ownDiscard = createDiscard({
      tile: createTile({ suit: "honor", value: 1, copyIndex: 3 }),
      isTedashi: true,
      turn: 2,
    });
    const state = patchPlayer(ronState(hand(RON_13), winTileZ1()), "p1", {
      discards: claimDiscard([ownDiscard], ownDiscard.tile.id, "p2"),
    });
    expect(canRon(state, "p1")).toBe(false);
  });

  it("自分の河に同じ牌がなければフリテンではない", () => {
    const state = patchPlayer(ronState(hand(RON_13), winTileZ1()), "p1", {
      discards: [
        createDiscard({
          tile: createTile({ suit: "honor", value: 2, copyIndex: 0 }),
          isTedashi: true,
          turn: 2,
        }),
      ],
    });
    expect(isFuriten(state, "p1", winTileZ1())).toBe(false);
    expect(canRon(state, "p1")).toBe(true);
  });
});

describe("T020: ダブロン候補", () => {
  // p1: 東/1萬シャンポン、p2: 東単騎(どちらも東でロン可能)
  const doubleRonState = (): GameState => {
    const winTile = createTile({ suit: "honor", value: 1, copyIndex: 3 });
    const p2Hand = [
      ...hand("p1 p1 p1 s6 s6 s6 z2 z2 z2 z3 z3 z3"),
      createTile({ suit: "honor", value: 1, copyIndex: 2 }),
    ];
    let state = buildGameState({
      hands: [[], hand(RON_13), p2Hand],
      phase: "draw",
      currentPlayerId: "p1",
    });
    state = patchPlayer(state, "p0", {
      discards: [createDiscard({ tile: winTile, isTedashi: true, turn: 3 })],
    });
    return { ...state, lastDiscard: { playerId: "p0", tile: winTile } };
  };

  it("2人がロン可能なら getRonCandidates が2人返す", () => {
    expect(getRonCandidates(doubleRonState())).toEqual(["p1", "p2"]);
  });

  it("1人だけロン可能なら1人返す", () => {
    const winTile = createTile({ suit: "honor", value: 1, copyIndex: 2 });
    expect(getRonCandidates(ronState(hand(RON_13), winTile))).toEqual(["p1"]);
  });

  it("誰もロンできなければ空配列", () => {
    const notWinning = createTile({ suit: "honor", value: 6, copyIndex: 0 });
    expect(getRonCandidates(ronState(hand(RON_13), notWinning))).toEqual([]);
  });
});

describe("T020: WinResult 土台", () => {
  const winTile = () => createTile({ suit: "honor", value: 1, copyIndex: 2 });

  it("ロンの WinResult を作れる(loserPlayerId を保持)", () => {
    const state = ronState(hand(RON_13), winTile());
    const result = createWinResult(state, {
      method: "ron",
      winnerPlayerIds: ["p1"],
      loserPlayerId: "p0",
      winningTile: winTile(),
    });
    expect(result.type).toBe("win");
    expect(result.method).toBe("ron");
    expect(result.winnerPlayerIds).toEqual(["p1"]);
    expect(result.loserPlayerId).toBe("p0");
    expect(result.winningTile.id).toBe(winTile().id);
    expect(result.roundNumber).toBe(1);
    expect(result.honba).toBe(0);
    // 親(p0)が放銃側なので連荘しない
    expect(result.dealerContinues).toBe(false);
  });

  it("ツモの場合 loserPlayerId が undefined になり、親和了なら連荘", () => {
    const state = buildGameState({ hands: [hand(WIN_14), [], []] });
    const drawn = state.lastDrawnTile;
    if (drawn === undefined) throw new Error("no drawn tile");
    const result = createWinResult(state, {
      method: "tsumo",
      winnerPlayerIds: ["p0"],
      winningTile: drawn,
    });
    expect(result.method).toBe("tsumo");
    expect(result.loserPlayerId).toBeUndefined();
    expect(result.dealerContinues).toBe(true);
  });

  it("scoreChanges は点数計算実装(T023)まで空配列", () => {
    const state = ronState(hand(RON_13), winTile());
    const result = createWinResult(state, {
      method: "ron",
      winnerPlayerIds: ["p1", "p2"],
      loserPlayerId: "p0",
      winningTile: winTile(),
    });
    expect(result.scoreChanges).toEqual([]);
    expect(result.winnerPlayerIds).toEqual(["p1", "p2"]);
  });

  it("不正な組み合わせは例外(ツモ+放銃者 / ロンで放銃者なし / 放銃者が和了者)", () => {
    const state = ronState(hand(RON_13), winTile());
    expect(() =>
      createWinResult(state, {
        method: "tsumo",
        winnerPlayerIds: ["p1"],
        loserPlayerId: "p0",
        winningTile: winTile(),
      }),
    ).toThrow();
    expect(() =>
      createWinResult(state, {
        method: "ron",
        winnerPlayerIds: ["p1"],
        winningTile: winTile(),
      }),
    ).toThrow();
    expect(() =>
      createWinResult(state, {
        method: "ron",
        winnerPlayerIds: ["p1"],
        loserPlayerId: "p1",
        winningTile: winTile(),
      }),
    ).toThrow();
  });
});

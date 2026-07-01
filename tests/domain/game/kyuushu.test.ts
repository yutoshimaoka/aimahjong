import { describe, expect, it } from "vitest";
import {
  canDeclareKyuushuKyuuhai,
  declareKyuushuKyuuhai,
  drawTile,
  getPlayerById,
  isEastGameComplete,
  startNextRound,
  type GameState,
} from "../../../src/domain/game";
import { createKita, createPon } from "../../../src/domain/mahjong/meld";
import { countTerminalHonorKinds, createTile } from "../../../src/domain/mahjong/tile";
import { buildGameState } from "../../helpers/buildGameState";
import { hand } from "../../helpers/handNotation";
import { createSeededRng } from "../../helpers/seededRng";

// 14枚・么九牌10種(m1 m9 p1 p9 s9 z1 z2 z3 z4 z5)
const K9_14 = "m1 m9 p1 p9 s9 z1 z2 z3 z4 z5 p5 s5 s6 s7";
// 14枚・么九牌8種(9種に届かない)
const K8_14 = "m1 m9 p1 p9 s9 z1 z2 z3 p5 p5 s5 s6 s7 s8";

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

/** 第1ツモ直後(drawCount=1, phase discard)の状態を作る */
const firstDrawState = (notation: string, overrides: Partial<GameState> = {}): GameState =>
  patchPlayer(
    buildGameState({ hands: [hand(notation), [], []], ...overrides }),
    "p0",
    { drawCount: 1 },
  );

describe("T018: 么九牌カウント", () => {
  it("么九牌13種類を正しく数えられる", () => {
    const all13 = hand("m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7");
    expect(countTerminalHonorKinds(all13)).toBe(13);
  });

  it("同じ么九牌が複数あっても1種類として数える", () => {
    expect(countTerminalHonorKinds(hand("m1 m1 m1 z1 z1"))).toBe(2);
  });

  it("赤5筒・赤5索は么九牌に数えない", () => {
    expect(countTerminalHonorKinds(hand("p5r s5r m1"))).toBe(1);
  });

  it("北は么九牌に数える", () => {
    expect(countTerminalHonorKinds(hand("z4 z4 s5"))).toBe(1);
  });
});

describe("T018: 宣言可能条件", () => {
  it("第1ツモ後、么九牌9種類以上なら canDeclareKyuushuKyuuhai が true", () => {
    expect(canDeclareKyuushuKyuuhai(firstDrawState(K9_14), "p0")).toBe(true);
  });

  it("通常のツモ処理を経由しても宣言できる(drawCountが増える)", () => {
    // 13枚 + phase draw から drawTile で第1ツモ(山先頭の索1)を引く
    const before = buildGameState({
      hands: [hand("m1 m9 p1 p9 s9 z1 z2 z3 z4 z5 p5 s5 s6"), [], []],
      phase: "draw",
    });
    expect(getPlayerById(before, "p0").drawCount).toBe(0);
    const after = drawTile(before);
    expect(getPlayerById(after, "p0").drawCount).toBe(1);
    expect(canDeclareKyuushuKyuuhai(after, "p0")).toBe(true);
  });

  it("么九牌8種類以下なら false", () => {
    expect(canDeclareKyuushuKyuuhai(firstDrawState(K8_14), "p0")).toBe(false);
  });

  it("phase が discard でなければ false", () => {
    const state = firstDrawState(K9_14, { phase: "draw" });
    expect(canDeclareKyuushuKyuuhai(state, "p0")).toBe(false);
  });

  it("現在手番でなければ false", () => {
    const state = patchPlayer(
      buildGameState({ hands: [[], hand(K9_14), []] }),
      "p1",
      { drawCount: 1 },
    );
    expect(canDeclareKyuushuKyuuhai(state, "p1")).toBe(false);
  });

  it("第1ツモ後でなければ false(drawCount 0 / 2)", () => {
    const notDrawn = buildGameState({ hands: [hand(K9_14), [], []] });
    expect(canDeclareKyuushuKyuuhai(notDrawn, "p0")).toBe(false);
    const secondDraw = patchPlayer(notDrawn, "p0", { drawCount: 2 });
    expect(canDeclareKyuushuKyuuhai(secondDraw, "p0")).toBe(false);
  });

  it("誰かが副露していたら false", () => {
    const pon = createPon({
      handTiles: [
        createTile({ suit: "honor", value: 6, copyIndex: 0 }),
        createTile({ suit: "honor", value: 6, copyIndex: 1 }),
      ],
      calledTile: createTile({ suit: "honor", value: 6, copyIndex: 2 }),
      fromPlayerId: "p2",
      turn: 1,
    });
    const state = patchPlayer(firstDrawState(K9_14), "p1", { melds: [pon] });
    expect(canDeclareKyuushuKyuuhai(state, "p0")).toBe(false);
  });

  it("自分が北抜きしていたら false", () => {
    const kita = createKita({
      tile: createTile({ suit: "honor", value: 4, copyIndex: 3 }),
      turn: 1,
    });
    const state = patchPlayer(firstDrawState(K9_14), "p0", { melds: [kita], kitaCount: 1 });
    expect(canDeclareKyuushuKyuuhai(state, "p0")).toBe(false);
  });

  it("手牌が14枚相当でなければ false", () => {
    // 13枚(打牌後相当)では宣言できない
    const state = firstDrawState("m1 m9 p1 p9 s9 z1 z2 z3 z4 z5 p5 s5 s6");
    expect(canDeclareKyuushuKyuuhai(state, "p0")).toBe(false);
  });
});

describe("T018: 宣言処理", () => {
  const declared = (overrides: Partial<GameState> = {}) =>
    declareKyuushuKyuuhai(firstDrawState(K9_14, overrides), "p0");

  it("phase が round_result になり、abortive_draw / kyuushu_kyuuhai / 宣言者が記録される", () => {
    const ended = declared();
    expect(ended.phase).toBe("round_result");
    expect(ended.roundResult?.type).toBe("abortive_draw");
    if (ended.roundResult?.type !== "abortive_draw") throw new Error("unexpected result type");
    expect(ended.roundResult.reason).toBe("kyuushu_kyuuhai");
    expect(ended.roundResult.declarerPlayerId).toBe("p0");
  });

  it("点数移動がない", () => {
    const ended = declared();
    expect(ended.roundResult?.scoreChanges).toEqual([]);
    expect(ended.players.map((player) => player.score)).toEqual([35000, 35000, 35000]);
  });

  it("本場が1増える(roundResult には増加前の本場を保持)", () => {
    const ended = declared({ honba: 2 });
    expect(ended.honba).toBe(3);
    expect(ended.roundResult?.honba).toBe(2);
  });

  it("供託リーチ棒は持ち越す", () => {
    const ended = declared({ riichiSticks: 2 });
    expect(ended.riichiSticks).toBe(2);
    expect(startNextRound(ended, { rng: createSeededRng(7) }).riichiSticks).toBe(2);
  });

  it("親は継続し、startNextRound 後も親のまま局番号は変わらない", () => {
    const ended = declared();
    expect(ended.roundResult?.dealerContinues).toBe(true);
    expect(ended.dealerPlayerId).toBe("p0");
    const next = startNextRound(ended, { rng: createSeededRng(7) });
    expect(next.dealerPlayerId).toBe("p0");
    expect(next.currentPlayerId).toBe("p0");
    expect(next.roundNumber).toBe(1);
    expect(next.honba).toBe(1);
    expect(next.phase).toBe("draw");
    // 次局では手牌・drawCount がリセットされる
    for (const player of next.players) {
      expect(player.hand).toHaveLength(13);
      expect(player.drawCount).toBe(0);
    }
  });

  it("東3局の九種九牌では試合終了せず親継続する", () => {
    const ended = declared({ roundNumber: 3 });
    expect(isEastGameComplete(ended)).toBe(false);
    const next = startNextRound(ended, { rng: createSeededRng(7) });
    expect(next.phase).toBe("draw");
    expect(next.roundNumber).toBe(3);
    expect(next.dealerPlayerId).toBe("p0");
  });
});

describe("T018: エラー系", () => {
  it("条件を満たさない状態で declareKyuushuKyuuhai すると例外", () => {
    expect(() => declareKyuushuKyuuhai(firstDrawState(K8_14), "p0")).toThrow();
    const notFirstDraw = buildGameState({ hands: [hand(K9_14), [], []] });
    expect(() => declareKyuushuKyuuhai(notFirstDraw, "p0")).toThrow();
  });

  it("萬子2〜8は牌の生成時点でエラーになる(既存のtile validation方針)", () => {
    // 不正牌は createTile で弾かれるため手牌に存在し得ない
    expect(() => createTile({ suit: "man", value: 5, copyIndex: 0 })).toThrow();
    expect(() => hand("m5")).toThrow();
  });
});

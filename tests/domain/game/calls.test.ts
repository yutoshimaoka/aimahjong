/**
 * T012〜T015: 北抜き・ポン・カン・チー不可のテスト。
 *
 * 北ロンについてのテスト方針(T020で実装予定):
 * - 通常手では北(他家の打牌)でロンできないこと
 * - 国士無双テンパイ時のみ北ロンできること
 * を和了判定(T020)実装時に tests/domain/game/win.test.ts として追加する。
 */

import { describe, expect, it } from "vitest";
import {
  canAnkan,
  canChi,
  canDaiminkan,
  canDeclareKita,
  canKakan,
  canPon,
  declareAnkan,
  declareDaiminkan,
  declareKakan,
  declareKita,
  declarePon,
  discardTile,
  drawRinshanTile,
  getPlayerById,
  revealKanDoraIndicator,
} from "../../../src/domain/game";
import * as callsModule from "../../../src/domain/game/calls";
import { countKita, countOpenMelds, createPon, type MeldType } from "../../../src/domain/mahjong/meld";
import { createTile } from "../../../src/domain/mahjong/tile";
import { buildGameState } from "../../helpers/buildGameState";

const north = (copyIndex: number) => createTile({ suit: "honor", value: 4, copyIndex });
const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });
const sou7 = (copyIndex: number) => createTile({ suit: "sou", value: 7, copyIndex });
const sou8 = (copyIndex: number) => createTile({ suit: "sou", value: 8, copyIndex });
const sou9 = (copyIndex: number) => createTile({ suit: "sou", value: 9, copyIndex });
const man1 = (copyIndex: number) => createTile({ suit: "man", value: 1, copyIndex });
const man9 = (copyIndex: number) => createTile({ suit: "man", value: 9, copyIndex });

describe("共通基盤: 嶺上補充・カンドラ", () => {
  it("嶺上牌を引くと王牌プールが山の末尾から補充され、山が1枚減る", () => {
    const state = buildGameState({ hands: [[man1(0)], [], []] });
    const expectedRinshan = state.deadWall[0];
    const expectedReplenish = state.wall[state.wall.length - 1];
    const { state: after, tile } = drawRinshanTile(state);
    expect(tile.id).toBe(expectedRinshan?.id);
    expect(after.wall).toHaveLength(state.wall.length - 1);
    expect(after.deadWall).toHaveLength(state.deadWall.length);
    expect(after.deadWall[after.deadWall.length - 1]?.id).toBe(expectedReplenish?.id);
  });

  it("王牌プールが空なら嶺上牌を引けない", () => {
    const state = buildGameState({ deadWall: [] });
    expect(() => drawRinshanTile(state)).toThrow();
  });

  it("カンドラ表示牌をめくると裏ドラ表示牌も同数になる", () => {
    const state = buildGameState({});
    const after = revealKanDoraIndicator(state);
    expect(after.doraIndicators).toHaveLength(2);
    expect(after.uraDoraIndicators).toHaveLength(2);
    expect(after.hiddenDoraIndicators).toHaveLength(3);
    expect(after.hiddenUraDoraIndicators).toHaveLength(3);
    expect(after.doraIndicators[1]?.id).toBe(state.hiddenDoraIndicators[0]?.id);
  });
});

describe("T012: 北抜き", () => {
  const kitaState = () =>
    buildGameState({ hands: [[north(0), man1(0), man9(0)], [man1(1)], []] });

  it("手牌に北があると canDeclareKita が true、なければ false", () => {
    const state = kitaState();
    expect(canDeclareKita(getPlayerById(state, "p0"))).toBe(true);
    expect(canDeclareKita(getPlayerById(state, "p1"))).toBe(false);
  });

  it("北抜き後、手牌から北が1枚減る", () => {
    const after = declareKita(kitaState(), "p0", north(0).id);
    const hand = getPlayerById(after, "p0").hand;
    expect(hand.map((tile) => tile.id)).not.toContain(north(0).id);
  });

  it("北抜き後、kita meld が追加される", () => {
    const after = declareKita(kitaState(), "p0", north(0).id);
    const melds = getPlayerById(after, "p0").melds;
    expect(melds).toHaveLength(1);
    expect(melds[0]?.type).toBe("kita");
    expect(countKita(melds)).toBe(1);
  });

  it("kitaCount が1増える", () => {
    const after = declareKita(kitaState(), "p0", north(0).id);
    expect(getPlayerById(after, "p0").kitaCount).toBe(1);
  });

  it("北抜き後、嶺上牌が補充される", () => {
    const state = kitaState();
    const expectedRinshan = state.deadWall[0];
    const after = declareKita(state, "p0", north(0).id);
    const hand = getPlayerById(after, "p0").hand;
    // 3枚 - 北1枚 + 嶺上1枚 = 3枚
    expect(hand).toHaveLength(3);
    expect(hand.map((tile) => tile.id)).toContain(expectedRinshan?.id);
    expect(after.lastDrawnTile?.id).toBe(expectedRinshan?.id);
    expect(after.phase).toBe("discard");
    expect(after.wall).toHaveLength(state.wall.length - 1);
  });

  it("北抜きは countOpenMelds に含まれない", () => {
    const after = declareKita(kitaState(), "p0", north(0).id);
    expect(countOpenMelds(getPlayerById(after, "p0").melds)).toBe(0);
  });

  it("北以外の牌や他家の手番では北抜きできない", () => {
    const state = kitaState();
    expect(() => declareKita(state, "p0", man1(0).id)).toThrow();
    expect(() => declareKita(state, "p1", north(0).id)).toThrow();
    const drawPhase = buildGameState({
      hands: [[north(0)], [], []],
      phase: "draw",
    });
    expect(() => declareKita(drawPhase, "p0", north(0).id)).toThrow();
  });
});

describe("T013: ポン", () => {
  // p0が7索を打牌 → p1が7索2枚でポンできる状況
  const ponWindow = () => {
    const base = buildGameState({
      hands: [[sou7(3), man1(0)], [sou7(0), sou7(1), man9(0)], [haku(0)]],
    });
    return discardTile(base, sou7(3).id);
  };

  it("直前打牌と同じ牌を2枚持っていると canPon が true", () => {
    const state = ponWindow();
    expect(state.lastDiscard?.tile.id).toBe(sou7(3).id);
    expect(canPon(state, "p1")).toBe(true);
    expect(canPon(state, "p2")).toBe(false); // 2枚持っていない
    expect(canPon(state, "p0")).toBe(false); // 自分の打牌はポンできない
  });

  it("ポン後、手牌から2枚減る", () => {
    const after = declarePon(ponWindow(), "p1");
    const hand = getPlayerById(after, "p1").hand;
    expect(hand).toHaveLength(1);
    expect(hand[0]?.id).toBe(man9(0).id);
  });

  it("pon meld が追加される", () => {
    const after = declarePon(ponWindow(), "p1");
    const melds = getPlayerById(after, "p1").melds;
    expect(melds).toHaveLength(1);
    expect(melds[0]?.type).toBe("pon");
    expect(melds[0]?.tiles).toHaveLength(3);
  });

  it("fromPlayerId と calledTile が記録され、河の鳴かれ牌を識別できる", () => {
    const after = declarePon(ponWindow(), "p1");
    const meld = getPlayerById(after, "p1").melds[0];
    expect(meld?.fromPlayerId).toBe("p0");
    expect(meld?.calledTile?.id).toBe(sou7(3).id);
    // 打牌者の河には記録が残り、鳴き主が記録される
    const discarderRiver = getPlayerById(after, "p0").discards;
    expect(discarderRiver).toHaveLength(1);
    expect(discarderRiver[0]?.tile.id).toBe(sou7(3).id);
    expect(discarderRiver[0]?.claimedByPlayerId).toBe("p1");
  });

  it("ポンしたプレイヤーが currentPlayer になり、phase が discard になる", () => {
    const after = declarePon(ponWindow(), "p1");
    expect(after.currentPlayerId).toBe("p1");
    expect(after.phase).toBe("discard");
    expect(after.lastDiscard).toBeUndefined();
    expect(after.lastDrawnTile).toBeUndefined(); // ポン後の打牌はすべて手出しになる
  });

  it("ポンは countOpenMelds に含まれる", () => {
    const after = declarePon(ponWindow(), "p1");
    expect(countOpenMelds(getPlayerById(after, "p1").melds)).toBe(1);
  });

  it("鳴き受付ウィンドウ外ではポンできない", () => {
    const noWindow = buildGameState({
      hands: [[], [sou7(0), sou7(1)], []],
      phase: "draw",
    });
    expect(canPon(noWindow, "p1")).toBe(false);
    expect(() => declarePon(noWindow, "p1")).toThrow();
  });
});

describe("T014: カン", () => {
  describe("暗槓", () => {
    const ankanState = () =>
      buildGameState({ hands: [[haku(0), haku(1), haku(2), haku(3), man1(0)], [], []] });

    it("同一牌4枚で暗槓できる", () => {
      const state = ankanState();
      expect(canAnkan(state, "p0")).toBe(true);
      expect(canAnkan(state, "p1")).toBe(false);
    });

    it("暗槓後、手牌から4枚減り嶺上牌が補充される", () => {
      const state = ankanState();
      const expectedRinshan = state.deadWall[0];
      const after = declareAnkan(state, "p0", haku(0).id);
      const hand = getPlayerById(after, "p0").hand;
      // 5枚 - 4枚 + 嶺上1枚 = 2枚
      expect(hand).toHaveLength(2);
      expect(hand.map((tile) => tile.id)).toContain(expectedRinshan?.id);
      expect(after.lastDrawnTile?.id).toBe(expectedRinshan?.id);
    });

    it("暗槓後、ankan meld が追加される", () => {
      const after = declareAnkan(ankanState(), "p0", haku(0).id);
      const melds = getPlayerById(after, "p0").melds;
      expect(melds).toHaveLength(1);
      expect(melds[0]?.type).toBe("ankan");
      expect(melds[0]?.tiles).toHaveLength(4);
    });

    it("暗槓は countOpenMelds に含まれない", () => {
      const after = declareAnkan(ankanState(), "p0", haku(0).id);
      expect(countOpenMelds(getPlayerById(after, "p0").melds)).toBe(0);
    });

    it("暗槓後にカンドラ表示牌が増える", () => {
      const after = declareAnkan(ankanState(), "p0", haku(0).id);
      expect(after.doraIndicators).toHaveLength(2);
      expect(after.uraDoraIndicators).toHaveLength(2);
      expect(after.hiddenDoraIndicators).toHaveLength(3);
    });
  });

  describe("大明槓", () => {
    // p0が7索を打牌 → p1が7索3枚で大明槓できる状況
    const daiminkanWindow = () => {
      const base = buildGameState({
        hands: [[sou7(3), man1(0)], [sou7(0), sou7(1), sou7(2), man9(0)], []],
      });
      return discardTile(base, sou7(3).id);
    };

    it("同一牌3枚 + 直前打牌で大明槓できる", () => {
      const state = daiminkanWindow();
      expect(canDaiminkan(state, "p1")).toBe(true);
      expect(canPon(state, "p1")).toBe(true); // ポンも選択肢として可能
      expect(canDaiminkan(state, "p2")).toBe(false);
      expect(canDaiminkan(state, "p0")).toBe(false);
    });

    it("大明槓後、daiminkan meld が追加され手番がカンしたプレイヤーに移る", () => {
      const state = daiminkanWindow();
      const expectedRinshan = state.deadWall[0];
      const after = declareDaiminkan(state, "p1");
      const player = getPlayerById(after, "p1");
      expect(player.melds[0]?.type).toBe("daiminkan");
      expect(player.melds[0]?.tiles).toHaveLength(4);
      expect(player.melds[0]?.fromPlayerId).toBe("p0");
      // 4枚 - 3枚 + 嶺上1枚 = 2枚
      expect(player.hand).toHaveLength(2);
      expect(after.lastDrawnTile?.id).toBe(expectedRinshan?.id);
      expect(after.currentPlayerId).toBe("p1");
      expect(after.phase).toBe("discard");
      // 河の鳴かれ牌も記録される
      expect(getPlayerById(after, "p0").discards[0]?.claimedByPlayerId).toBe("p1");
    });

    it("大明槓は countOpenMelds に含まれ、カンドラが増える", () => {
      const after = declareDaiminkan(daiminkanWindow(), "p1");
      expect(countOpenMelds(getPlayerById(after, "p1").melds)).toBe(1);
      expect(after.doraIndicators).toHaveLength(2);
    });
  });

  describe("加槓", () => {
    // p0がポン済みの7索を1枚ツモってきた状況
    const kakanState = () => {
      const pon = createPon({
        handTiles: [sou7(0), sou7(1)],
        calledTile: sou7(2),
        fromPlayerId: "p2",
        turn: 1,
      });
      const base = buildGameState({ hands: [[man1(0), sou7(3)], [], []] });
      return {
        ...base,
        players: base.players.map((player) =>
          player.id === "p0" ? { ...player, melds: [pon] } : player,
        ),
      };
    };

    it("ポン済み + 同一牌1枚で加槓できる", () => {
      const state = kakanState();
      expect(canKakan(state, "p0")).toBe(true);
      expect(canKakan(state, "p1")).toBe(false);
    });

    it("加槓後、kakan として扱われる", () => {
      const after = declareKakan(kakanState(), "p0", sou7(3).id);
      const player = getPlayerById(after, "p0");
      expect(player.melds).toHaveLength(1);
      expect(player.melds[0]?.type).toBe("kakan");
      expect(player.melds[0]?.tiles).toHaveLength(4);
      expect(player.melds[0]?.fromPlayerId).toBe("p2"); // ポンの鳴き元を引き継ぐ
      // 2枚 - 1枚 + 嶺上1枚 = 2枚
      expect(player.hand).toHaveLength(2);
    });

    it("加槓は countOpenMelds に含まれ、嶺上補充・カンドラ追加が行われる", () => {
      const state = kakanState();
      const expectedRinshan = state.deadWall[0];
      const after = declareKakan(state, "p0", sou7(3).id);
      expect(countOpenMelds(getPlayerById(after, "p0").melds)).toBe(1);
      expect(after.lastDrawnTile?.id).toBe(expectedRinshan?.id);
      expect(after.doraIndicators).toHaveLength(2);
    });

    it("対応するポンがなければ加槓できない", () => {
      const state = buildGameState({ hands: [[sou7(3), man1(0)], [], []] });
      expect(canKakan(state, "p0")).toBe(false);
      expect(() => declareKakan(state, "p0", sou7(3).id)).toThrow();
    });
  });
});

describe("T015: チー不可", () => {
  it("canChi は常に false", () => {
    expect(canChi()).toBe(false);
  });

  it("チー用 meld type は存在しない(型レベルで保証)", () => {
    // MeldTypeに"chi"が追加されるとここが型エラーになる
    type AssertNoChi = "chi" extends MeldType ? never : true;
    const noChi: AssertNoChi = true;
    expect(noChi).toBe(true);
  });

  it("順子(チー)の副露は作成できない", () => {
    // 副露ファクトリは同種牌のみ受け付けるため、7-8-9索のような順子は作れない
    expect(() =>
      createPon({
        handTiles: [sou7(0), sou8(0)],
        calledTile: sou9(0),
        fromPlayerId: "p0",
        turn: 1,
      }),
    ).toThrow();
  });

  it("三麻ではチーが発生しない(チー実行関数が存在しない)", () => {
    // チー関連のAPIは canChi(常にfalse)のみで、declareChi等の実行関数は存在しない。
    // CPU AI(T025〜)も calls.ts 経由でしか鳴けないため、CPUもチーできない。
    const chiRelatedExports = Object.keys(callsModule).filter((name) =>
      name.toLowerCase().includes("chi"),
    );
    expect(chiRelatedExports).toEqual(["canChi"]);
  });
});

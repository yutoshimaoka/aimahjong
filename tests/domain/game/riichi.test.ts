import { describe, expect, it } from "vitest";
import {
  RIICHI_STICK_COST,
  canDeclareRiichi,
  declarePon,
  declareRiichi,
  discardTile,
  findRiichiDiscardCandidates,
  getPlayerById,
  type GameState,
} from "../../../src/domain/game";
import { findRiichiDeclarationDiscard } from "../../../src/domain/mahjong/discard";
import {
  createAnkan,
  createDaiminkan,
  createKakan,
  createKita,
  createPon,
  type Meld,
} from "../../../src/domain/mahjong/meld";
import { createTile, type Tile } from "../../../src/domain/mahjong/tile";
import { buildGameState } from "../../helpers/buildGameState";
import { hand } from "../../helpers/handNotation";

// 14枚: p789 + s345 + s789 + 1萬対子 + 東対子 + 南(不要牌) → 南切りでシャンポンテンパイ
const NORMAL_14 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1 z2";
// 門前判定用の11枚(副露メンツ1つ想定): 任意の1枚切りでテンパイ
const MENZEN_11 = "p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1";

const haku = (copyIndex: number) => createTile({ suit: "honor", value: 5, copyIndex });

const byKind = (tiles: readonly Tile[], suit: Tile["suit"], value: number): Tile => {
  const found = tiles.find((tile) => tile.suit === suit && tile.value === value);
  if (found === undefined) throw new Error(`tile not found: ${suit} ${value}`);
  return found;
};

const normalState = () => buildGameState({ hands: [hand(NORMAL_14), [], []] });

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

const ponHaku = (): Meld =>
  createPon({ handTiles: [haku(0), haku(1)], calledTile: haku(2), fromPlayerId: "p1", turn: 1 });

describe("T016: リーチ可能判定", () => {
  it("14枚手牌で、打牌後に13枚テンパイなら canDeclareRiichi が true", () => {
    expect(canDeclareRiichi(normalState(), "p0")).toBe(true);
  });

  it("リーチ宣言牌候補を列挙できる", () => {
    const state = normalState();
    const candidates = findRiichiDiscardCandidates(getPlayerById(state, "p0"));
    // 南(z2)切りのみテンパイ維持
    expect(candidates.map((tile) => tile.id)).toEqual([
      byKind(getPlayerById(state, "p0").hand, "honor", 2).id,
    ]);
  });

  it("候補外の牌はリーチ宣言牌にできない", () => {
    const state = normalState();
    const notCandidate = byKind(getPlayerById(state, "p0").hand, "sou", 3);
    expect(() => declareRiichi(state, "p0", notCandidate.id)).toThrow();
  });

  it("通常手テンパイでリーチ可能", () => {
    expect(canDeclareRiichi(normalState(), "p0")).toBe(true);
  });

  it("七対子テンパイでリーチ可能(候補は複数あり得る)", () => {
    const state = buildGameState({
      hands: [hand("m1 m1 m9 m9 p5 p5 p7 p7 s3 s3 s8 s8 z1 z2"), [], []],
    });
    expect(canDeclareRiichi(state, "p0")).toBe(true);
    const candidates = findRiichiDiscardCandidates(getPlayerById(state, "p0"));
    // 東(z1)切り・南(z2)切りのどちらでも七対子テンパイ
    expect(candidates.map((tile) => `${tile.suit}-${tile.value}`).sort()).toEqual([
      "honor-1",
      "honor-2",
    ]);
  });

  it("国士無双テンパイでリーチ可能", () => {
    // 手牌の索1がデフォルト山と重複しないよう、山を筒8に差し替える
    const state = buildGameState({
      hands: [hand("m1 m1 m9 p1 p9 s1 s9 z1 z2 z3 z4 z5 z6 z7"), [], []],
      wall: [0, 1, 2, 3].map((copyIndex) => createTile({ suit: "pin", value: 8, copyIndex })),
    });
    expect(canDeclareRiichi(state, "p0")).toBe(true);
    // どの牌を切っても国士テンパイが維持されるため、14枚すべてが候補
    expect(findRiichiDiscardCandidates(getPlayerById(state, "p0"))).toHaveLength(14);
  });
});

describe("T016: 門前判定", () => {
  const withMelds = (melds: Meld[]): GameState => {
    const base = buildGameState({ hands: [hand(MENZEN_11), [], []] });
    return patchPlayer(base, "p0", { melds });
  };

  it("ポンがあるとリーチ不可", () => {
    expect(canDeclareRiichi(withMelds([ponHaku()]), "p0")).toBe(false);
  });

  it("大明槓があるとリーチ不可", () => {
    const daiminkan = createDaiminkan({
      handTiles: [haku(0), haku(1), haku(2)],
      calledTile: haku(3),
      fromPlayerId: "p1",
      turn: 1,
    });
    expect(canDeclareRiichi(withMelds([daiminkan]), "p0")).toBe(false);
  });

  it("加槓があるとリーチ不可", () => {
    const kakan = createKakan({ pon: ponHaku(), addedTile: haku(3), turn: 2 });
    expect(canDeclareRiichi(withMelds([kakan]), "p0")).toBe(false);
  });

  it("暗槓があってもリーチ可能", () => {
    const ankan = createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 1 });
    expect(canDeclareRiichi(withMelds([ankan]), "p0")).toBe(true);
  });

  it("北抜きがあってもリーチ可能(手牌は14枚のまま)", () => {
    const kita = createKita({
      tile: createTile({ suit: "honor", value: 4, copyIndex: 0 }),
      turn: 1,
    });
    const base = normalState();
    const state = patchPlayer(base, "p0", { melds: [kita], kitaCount: 1 });
    expect(canDeclareRiichi(state, "p0")).toBe(true);
  });

  it("暗槓+北抜きでもリーチ可能", () => {
    const ankan = createAnkan({ handTiles: [haku(0), haku(1), haku(2), haku(3)], turn: 1 });
    const kita = createKita({
      tile: createTile({ suit: "honor", value: 4, copyIndex: 0 }),
      turn: 1,
    });
    expect(canDeclareRiichi(withMelds([ankan, kita]), "p0")).toBe(true);
  });
});

describe("T016: 状態条件", () => {
  it("点数1000点以上ならリーチ可能、1000点未満なら不可", () => {
    expect(canDeclareRiichi(patchPlayer(normalState(), "p0", { score: 1000 }), "p0")).toBe(true);
    expect(canDeclareRiichi(patchPlayer(normalState(), "p0", { score: 999 }), "p0")).toBe(false);
  });

  it("すでにリーチ済みならリーチ不可", () => {
    expect(canDeclareRiichi(patchPlayer(normalState(), "p0", { isRiichi: true }), "p0")).toBe(
      false,
    );
  });

  it("現在手番でなければリーチ不可", () => {
    const state = buildGameState({ hands: [[], hand(NORMAL_14), []] });
    expect(canDeclareRiichi(state, "p1")).toBe(false);
  });

  it("phase が discard でなければリーチ不可", () => {
    const state = buildGameState({ hands: [hand(NORMAL_14), [], []], phase: "draw" });
    expect(canDeclareRiichi(state, "p0")).toBe(false);
  });

  it("14枚相当でなければリーチ不可", () => {
    // 13枚(ツモ前相当)ではリーチできない
    const state = buildGameState({
      hands: [hand("p7 p8 p9 s3 s4 s5 s7 s8 s9 m1 m1 z1 z1"), [], []],
    });
    expect(canDeclareRiichi(state, "p0")).toBe(false);
  });
});

describe("T016: declareRiichi", () => {
  const declared = () => {
    const state = normalState();
    const declarationTile = byKind(getPlayerById(state, "p0").hand, "honor", 2);
    return { before: state, after: declareRiichi(state, "p0", declarationTile.id), declarationTile };
  };

  it("リーチ宣言で点数が1000点減り、riichiSticks が1増える", () => {
    const { before, after } = declared();
    expect(getPlayerById(after, "p0").score).toBe(
      getPlayerById(before, "p0").score - RIICHI_STICK_COST,
    );
    expect(after.riichiSticks).toBe(before.riichiSticks + 1);
  });

  it("isRiichi / isIppatsuActive / riichiTurn が設定される", () => {
    const { before, after } = declared();
    const player = getPlayerById(after, "p0");
    expect(player.isRiichi).toBe(true);
    expect(player.isIppatsuActive).toBe(true);
    expect(player.riichiTurn).toBe(before.turn);
  });

  it("河の捨て牌に isRiichiDeclarationTile が付く", () => {
    const { after, declarationTile } = declared();
    const discards = getPlayerById(after, "p0").discards;
    expect(discards).toHaveLength(1);
    expect(discards[0]?.isRiichiDeclarationTile).toBe(true);
    expect(findRiichiDeclarationDiscard(discards)?.tile.id).toBe(declarationTile.id);
  });

  it("リーチ宣言牌が手牌から消える", () => {
    const { after, declarationTile } = declared();
    const hand13 = getPlayerById(after, "p0").hand;
    expect(hand13).toHaveLength(13);
    expect(hand13.map((tile) => tile.id)).not.toContain(declarationTile.id);
  });

  it("リーチ宣言後に次プレイヤーへ手番が移る", () => {
    const { after } = declared();
    expect(after.currentPlayerId).toBe("p1");
    expect(after.phase).toBe("draw");
    // 宣言牌は鳴き・ロンの対象として lastDiscard に残る
    expect(after.lastDiscard?.playerId).toBe("p0");
  });

  it("鳴き(ポン)が入ると全員の一発が消える", () => {
    const state = normalState();
    const declarationTile = byKind(getPlayerById(state, "p0").hand, "honor", 2);
    const afterRiichi = declareRiichi(state, "p0", declarationTile.id);
    expect(getPlayerById(afterRiichi, "p0").isIppatsuActive).toBe(true);

    // p1が宣言牌(南)をポンする
    const z2a = createTile({ suit: "honor", value: 2, copyIndex: 1 });
    const z2b = createTile({ suit: "honor", value: 2, copyIndex: 2 });
    const ponReady = patchPlayer(afterRiichi, "p1", { hand: [z2a, z2b] });
    const afterPon = declarePon(ponReady, "p1");
    expect(getPlayerById(afterPon, "p0").isIppatsuActive).toBe(false);
  });
});

describe("T016: リーチ後の打牌制約", () => {
  it("リーチ後は lastDrawnTile 以外を切れない", () => {
    // リーチ済みプレイヤーがツモ直後の状態を再現(builderはlastDrawnTile=手牌末尾を設定)
    const base = buildGameState({ hands: [hand(NORMAL_14), [], []] });
    const state = patchPlayer(base, "p0", { isRiichi: true, isIppatsuActive: true });
    const drawnTileId = state.lastDrawnTile?.id;
    if (drawnTileId === undefined) throw new Error("no drawn tile");
    const otherTile = getPlayerById(state, "p0").hand.find((tile) => tile.id !== drawnTileId);
    if (otherTile === undefined) throw new Error("no other tile");

    // 手出しは拒否される
    expect(() => discardTile(state, otherTile.id)).toThrow();

    // ツモ切りは可能で、ツモ切りとして記録され、一発が消える
    const after = discardTile(state, drawnTileId);
    const player = getPlayerById(after, "p0");
    expect(player.discards[0]?.isTedashi).toBe(false);
    expect(player.isIppatsuActive).toBe(false);
  });
});

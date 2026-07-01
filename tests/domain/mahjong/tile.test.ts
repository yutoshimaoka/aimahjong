import { describe, expect, it } from "vitest";
import {
  createTile,
  getTileDisplayName,
  isHonorTile,
  isNorthTile,
  isRedDoraTile,
  isSameTileKind,
} from "../../../src/domain/mahjong/tile";

describe("T003: 牌モデル", () => {
  it("牌を一意に識別できる", () => {
    const a = createTile({ suit: "pin", value: 5, copyIndex: 0 });
    const b = createTile({ suit: "pin", value: 5, copyIndex: 1 });
    const red = createTile({ suit: "pin", value: 5, copyIndex: 0, isRed: true });
    expect(a.id).not.toBe(b.id);
    expect(a.id).not.toBe(red.id);
    expect(new Set([a.id, b.id, red.id]).size).toBe(3);
  });

  it("表示名を取得できる", () => {
    expect(getTileDisplayName(createTile({ suit: "man", value: 1, copyIndex: 0 }))).toBe("1萬");
    expect(getTileDisplayName(createTile({ suit: "pin", value: 5, copyIndex: 0 }))).toBe("5筒");
    expect(getTileDisplayName(createTile({ suit: "sou", value: 9, copyIndex: 3 }))).toBe("9索");
    expect(
      getTileDisplayName(createTile({ suit: "sou", value: 5, copyIndex: 0, isRed: true })),
    ).toBe("赤5索");
    expect(getTileDisplayName(createTile({ suit: "honor", value: 1, copyIndex: 0 }))).toBe("東");
    expect(getTileDisplayName(createTile({ suit: "honor", value: 4, copyIndex: 0 }))).toBe("北");
    expect(getTileDisplayName(createTile({ suit: "honor", value: 7, copyIndex: 0 }))).toBe("中");
  });

  it("赤ドラを識別できる", () => {
    const red = createTile({ suit: "pin", value: 5, copyIndex: 0, isRed: true });
    const normal = createTile({ suit: "pin", value: 5, copyIndex: 1 });
    expect(isRedDoraTile(red)).toBe(true);
    expect(isRedDoraTile(normal)).toBe(false);
  });

  it("北を識別できる", () => {
    expect(isNorthTile(createTile({ suit: "honor", value: 4, copyIndex: 0 }))).toBe(true);
    expect(isNorthTile(createTile({ suit: "honor", value: 1, copyIndex: 0 }))).toBe(false);
    expect(isNorthTile(createTile({ suit: "sou", value: 4, copyIndex: 0 }))).toBe(false);
  });

  it("字牌を識別できる", () => {
    expect(isHonorTile(createTile({ suit: "honor", value: 5, copyIndex: 0 }))).toBe(true);
    expect(isHonorTile(createTile({ suit: "man", value: 9, copyIndex: 0 }))).toBe(false);
  });

  it("赤ドラと通常牌を同種として比較できる", () => {
    const red = createTile({ suit: "sou", value: 5, copyIndex: 0, isRed: true });
    const normal = createTile({ suit: "sou", value: 5, copyIndex: 1 });
    const other = createTile({ suit: "pin", value: 5, copyIndex: 0 });
    expect(isSameTileKind(red, normal)).toBe(true);
    expect(isSameTileKind(red, other)).toBe(false);
  });

  it("三麻で不正な牌は生成できない", () => {
    expect(() => createTile({ suit: "man", value: 5, copyIndex: 0 })).toThrow();
    expect(() => createTile({ suit: "honor", value: 8, copyIndex: 0 })).toThrow();
    expect(() => createTile({ suit: "pin", value: 6, copyIndex: 0, isRed: true })).toThrow();
    expect(() => createTile({ suit: "man", value: 1, copyIndex: 4 })).toThrow();
  });
});

# Mahjong Reading Trainer

三人麻雀をベースにした麻雀WEBゲーム。危険牌検知を差別化機能とする(詳細はCLAUDE.md / DESIGN.md / tasks.md 参照)。

現在は麻雀ドメインモデル・対局進行・鳴き処理・シャンテン判定・リーチ・流局・九種九牌・和了判定Part1(T003〜T020)まで実装済み。役・点数計算とUIは未実装。

## 構成

```
src/
  domain/
    mahjong/
      tile.ts      # T003: 牌モデル
      wall.ts      # T004: 三麻牌山生成・シャッフル・ドラ表示牌
      player.ts    # T005: プレイヤーモデル
      discard.ts   # T006: 捨て牌モデル
      meld.ts      # T007: 副露モデル(ポン・大明槓・暗槓・加槓・北抜き)
      shanten.ts   # T019: シャンテン数判定(通常手・七対子・国士無双、三麻対応)
    game/
      state.ts     # T008: 対局状態モデル(GameState / GamePhase)
      setup.ts     # T009: 東風戦開始(プレイヤー生成・配牌・ドラ設定)
      turn.ts      # T010/T011: ツモ処理・打牌処理
      calls.ts     # T012〜T015: 北抜き・ポン・カン・チー不可(嶺上補充・カンドラ含む)
      riichi.ts    # T016: リーチ(宣言牌候補・宣言処理・一発状態)
      round.ts     # T017/T018: 流局・九種九牌(テンパイ判定・罰符・次局遷移・東風戦終了)
      win.ts       # T020: 和了判定(ツモ/ロン可否・フリテン・北ロン制限・ダブロン候補)
tests/
  domain/          # 各モジュールのユニットテスト(src構成をミラー)
  helpers/         # テスト用ユーティリティ(決定的乱数など)
```

## コマンド

```bash
npm install        # 依存インストール
npm test           # テスト実行 (Vitest)
npm run typecheck  # 型チェック (tsc --noEmit)
```

## 採用ルール(三麻)

- 萬子は1萬・9萬のみ(2〜8萬除外)、計108牌
- 赤ドラはデフォルトで赤5筒×1・赤5索×1(`createSanmaTileSet`の引数で変更可)
- 初期点数はデフォルト35,000点(雀魂三麻ベース)
- 北は抜きドラ(判定関数 `isNorthTile` あり)

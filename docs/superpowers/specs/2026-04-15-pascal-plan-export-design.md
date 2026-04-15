# Pascal Editor Plan Export — 設計書

- 作成日: 2026-04-15
- ステータス: ドラフト(ユーザーレビュー待ち)
- ベース: [pascalorg/editor](https://github.com/pascalorg/editor) (MIT)

## 1. 目的とスコープ

### やること (MVP)
pascalorg/editor を fork し、配置済みオブジェクトを**真上からの平面図**として SVG 画面表示および A3 PDF 出力する機能を追加する。

### やらないこと (MVP 対象外)
- 独自の家具カタログ追加(pascalorg 既存のオブジェクトのみ使用)
- AI による自動配置ロジック
- 複数階一括出力、凡例自動生成、通路幅バリデーション、家具カタログ番号、レイヤ表示切替、内部寸法線
- WebGL フォールバック(pascalorg 本体の方針に準ずる)

### 成功基準
1. pascalorg/editor で配置したフロアを、1クリックで真上視点の SVG として画面表示できる
2. 同じ描画を A3 横サイズの PDF として書き出し、印刷品質(ベクタ、日本語ラベル正常表示)を満たす
3. 壁・ドア・窓・家具・外周寸法・方位記号・タイトルブロックが含まれる
4. `projection.ts` のユニットテストがパスする

## 2. アーキテクチャ

既存コードには最小限の介入(ヘッダーボタン1つ追加)のみ行い、新機能は独立ディレクトリにまとめる。

```
apps/web/
├── (既存 pascalorg コード)
└── features/plan-export/         ← 新規追加
    ├── PlanViewToggle.tsx        UI: エディタヘッダーに「平面図」ボタン
    ├── PlanViewCanvas.tsx        画面表示用 SVG コンポーネント
    ├── projection.ts             3D 配置 → 2D プリミティブへの投影ロジック(純関数)
    ├── svg-builder.ts            SVG 要素生成(純関数)
    ├── pdf-exporter.ts           SVG → PDF 変換
    └── __tests__/
        ├── projection.test.ts
        └── svg-builder.test.ts
```

### 設計原則
- Zustand store は**読み取り専用**で参照し、既存エディタの挙動に一切影響しない
- 画面表示と PDF 出力は**同一の SVG 生成コードを共有**(二重実装を避ける)
- `projection` と `svg-builder` は純関数として実装し、ユニットテストで保護

## 3. コンポーネント詳細

### 3.1 PlanViewToggle.tsx
エディタのヘッダーに「平面図」ボタンを追加。クリックで全画面モーダルを開き、PlanViewCanvas を表示。モーダルには以下のアクションを配置:
- PDF エクスポート
- SVG ダウンロード
- 閉じる

### 3.2 projection.ts (純関数・最重要)
```ts
type PlanPrimitive =
  | { type: 'wall';    x1: number; y1: number; x2: number; y2: number; thickness: number }
  | { type: 'door';    x: number; y: number; width: number; rotation: number; swing: 'left' | 'right' }
  | { type: 'window';  x: number; y: number; width: number; rotation: number }
  | { type: 'item';    x: number; y: number; w: number; d: number; rotation: number;
                       label: string; category: string };

function projectLevelToPlan(level: Level): PlanPrimitive[];
```

- Three.js の Y 軸(高さ)を捨て、XZ 平面に投影
- 家具は Three.js の `Box3.setFromObject` 相当で AABB を求め、回転を保持した矩形に変換
- 座標単位はミリメートル(SVG の viewBox と一致させる)

### 3.3 svg-builder.ts (純関数)
```ts
type SvgOptions = {
  paperSize: 'A3';           // MVP は A3 固定
  orientation: 'landscape';  // MVP は横固定
  showDimensions: boolean;
  title: string;
  levelName: string;
  date: string;              // ISO 8601
};

function buildPlanSvg(primitives: PlanPrimitive[], options: SvgOptions): string;
```

- `viewBox` はミリメートル単位で設計
- 縮尺は階のバウンディングボックスから自動決定 → `1:50 / 1:100 / 1:200` のキリのいい値に丸める
- レイヤ構造: `<g id="walls">`, `<g id="openings">`, `<g id="items">`, `<g id="dimensions">`, `<g id="labels">`, `<g id="title-block">`

### 3.4 pdf-exporter.ts
```ts
async function exportPlanPdf(svgString: string, filename: string): Promise<void>;
```
- `svg2pdf.js` + `jsPDF` を使用
- A3 横(420×297mm)固定
- 日本語表示のため Noto Sans JP を base64 埋め込み
- 出力ファイル名: `plan_{levelName}_{yyyyMMdd}.pdf`

### 3.5 PlanViewCanvas.tsx
- `buildPlanSvg` の出力を `dangerouslySetInnerHTML` で埋め込み表示
- `svg-pan-zoom` ライブラリでパン/ズーム

## 4. データフロー

```
Zustand store (既存)
    ↓ selector で現在の level を取得
projectLevelToPlan(level)  ← 純関数
    ↓ PlanPrimitive[]
buildPlanSvg(primitives, options)  ← 純関数
    ↓ SVG string
┌────────────────┬─────────────────┐
PlanViewCanvas       exportPlanPdf
(画面表示)           (PDF 生成・DL)
```

## 5. 描画仕様

### 5.1 縮尺とビューポート
- SVG `viewBox` はミリメートル単位
- 縮尺自動決定: 階の AABB を A3(420×297mm、余白20mm)に収まる最大値から `1:50 / 1:100 / 1:200` に丸める
- 画面表示時は `svg-pan-zoom` で自由拡縮(縮尺値はタイトルブロックには丸め後の値を表示)

### 5.2 要素ごとの表現

| 要素 | 表現 |
|---|---|
| 壁 | 太線(2mm相当)、黒、ドア/窓の開口はパス切り抜き |
| ドア | 開き軌跡の円弧を細線で描画 |
| 窓 | 二重線 |
| 家具(item) | 外形矩形(細線)+ カテゴリ別の薄い塗り |
| 家具ラベル | 矩形中央に家具名 (`item.name`) |
| 寸法線 | 部屋の外周のみ自動付与(内部寸法は v2) |
| 方位記号 | 左上固定、北マーク |
| タイトルブロック | 右下: プロジェクト名・階名・日付・縮尺表記(例: `S=1:100`) |

### 5.3 カテゴリ別の塗り色(案)
- デスク: ベージュ `#F5E6C8`
- 椅子: グレー `#D9D9D9`
- 収納: ライトブラウン `#D9C4A3`
- その他: 白

※ pascalorg/editor の実際のカテゴリ分類は Day 1 で確認し、必要なら調整。

## 6. エラーハンドリング

| 状況 | 挙動 |
|---|---|
| 選択中の階に配置オブジェクトが 0 | 「このフロアに配置オブジェクトがありません」モーダル表示、出力はブロック |
| 階の AABB が A3 に収まらない | 警告モーダル表示、ユーザー同意で 1:200 強制出力 |
| PDF 生成失敗 | エラー詳細をトースト、SVG ダウンロードはフォールバックとして提供 |

## 7. テスト方針

| 対象 | 手法 |
|---|---|
| `projection.ts` | Vitest によるユニットテスト必須。回転・座標変換の精度を既知入力で検証 |
| `svg-builder.ts` | スナップショットテスト(固定入力 → SVG 出力の回帰検知) |
| `pdf-exporter.ts` | 手動目視確認のみ |
| E2E | Playwright で「平面図モーダル展開 → PDF ダウンロード発火」の 1 シナリオ |

## 8. 実装順序(目安)

| Day | 内容 |
|---|---|
| 1 | fork & ローカル起動、pascalorg の Zustand スキーマ実コード確認、`projection.ts` 型仮決め |
| 2-3 | `projection.ts` 実装 + ユニットテスト |
| 4 | `svg-builder.ts`(壁・家具のみ)、画面表示で確認 |
| 5 | 寸法線・方位・タイトルブロック追加 |
| 6 | `PlanViewToggle` + `PlanViewCanvas` UI 統合、pan/zoom |
| 7 | `pdf-exporter.ts`、A3 出力確認、Noto Sans JP 埋め込み |
| 8 | E2E、バグ潰し、README 更新 |

## 9. 想定リスク

| リスク | 対策 |
|---|---|
| pascalorg 内部データ構造が想定と異なる | Day 1 で早期発見、projection 仕様を現実に合わせて調整 |
| glTF 家具の AABB 取得タイミング | `Box3.setFromObject` をモデル非同期ロード完了後に実行 |
| PDF 日本語フォント | Noto Sans JP の base64 埋め込みで対応 |
| WebGPU 非対応ブラウザ | pascalorg 本体の方針に従う(MVP では未対応のまま) |
| 依存ライブラリ(`svg2pdf.js`, `svg-pan-zoom`)の安定性 | Day 7 で差し替え余地を残す |

## 10. 依存追加予定

- `svg2pdf.js` — SVG → PDF 変換
- `jspdf` — PDF 基盤
- `svg-pan-zoom` — 画面表示のパン/ズーム
- (既存の Vitest / Playwright を利用)

## 11. 参考

- [pascalorg/editor](https://github.com/pascalorg/editor) — ベースプロジェクト (MIT)
- [svg2pdf.js](https://github.com/yWorks/svg2pdf.js)
- [jsPDF](https://github.com/parallax/jsPDF)

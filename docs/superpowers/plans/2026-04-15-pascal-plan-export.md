# Pascal Editor Plan Export Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** pascalorg/editor を fork し、配置オブジェクトを真上からの平面図として SVG 表示および A3 PDF 出力する機能を追加する。

**Architecture:** 既存コードに触らず `apps/web/features/plan-export/` 配下にモジュールを追加。Zustand store を読み取り専用で参照し、純関数 `projection` → 純関数 `svg-builder` でデータ変換。画面表示(SVG直埋め込み)と PDF 出力(`svg2pdf.js` + `jsPDF`)は同じ SVG を共有する。

**Tech Stack:** TypeScript, React 19, Next.js 16, Three.js, Zustand, Vitest, Playwright, svg2pdf.js, jsPDF, svg-pan-zoom, Noto Sans JP (フォント埋め込み)

**Spec:** `docs/superpowers/specs/2026-04-15-pascal-plan-export-design.md`

---

## File Structure

新規作成:
- `apps/web/features/plan-export/types.ts` — `PlanPrimitive`, `SvgOptions`, `Level` 参照型
- `apps/web/features/plan-export/projection.ts` — Level → PlanPrimitive[] (純関数)
- `apps/web/features/plan-export/svg-builder.ts` — PlanPrimitive[] → SVG string (純関数)
- `apps/web/features/plan-export/pdf-exporter.ts` — SVG → PDF ダウンロード
- `apps/web/features/plan-export/PlanViewCanvas.tsx` — SVG 画面表示 + pan/zoom
- `apps/web/features/plan-export/PlanViewModal.tsx` — 全画面モーダル(トグル・出力ボタンを束ねる)
- `apps/web/features/plan-export/PlanViewToggle.tsx` — ヘッダー挿入用ボタン
- `apps/web/features/plan-export/fonts/NotoSansJP.ts` — base64 埋め込みフォントローダ
- `apps/web/features/plan-export/__tests__/projection.test.ts`
- `apps/web/features/plan-export/__tests__/svg-builder.test.ts`
- `apps/web/tests/e2e/plan-export.spec.ts` — Playwright E2E

修正:
- `apps/web/app/(editor)/...` の既存ヘッダー or ツールバーコンポーネント1箇所 — `PlanViewToggle` を差し込む
- `apps/web/package.json` — 依存追加

---

## Task 0: リポジトリ準備

**Files:**
- Create: `README-fork.md`

- [ ] **Step 1: pascalorg/editor を fork**

GitHub 上で `pascalorg/editor` を自分の org/アカウントに fork。

- [ ] **Step 2: ローカルクローンとブランチ作成**

```bash
cd /Users/oritatomoyuki/dev
git clone <fork-url> editor
cd editor
git checkout -b feat/plan-export
```

- [ ] **Step 3: 開発環境起動確認**

```bash
bun install
bun dev
```

期待: `http://localhost:3000` でエディタが開き、壁と家具を配置できる。

- [ ] **Step 4: 前節のspec/planをこのリポジトリにコピー**

```bash
mkdir -p docs/superpowers/specs docs/superpowers/plans
cp /Users/oritatomoyuki/dev/office-layout/docs/superpowers/specs/2026-04-15-pascal-plan-export-design.md docs/superpowers/specs/
cp /Users/oritatomoyuki/dev/office-layout/docs/superpowers/plans/2026-04-15-pascal-plan-export.md docs/superpowers/plans/
```

- [ ] **Step 5: commit**

```bash
git add docs
git commit -m "docs: add plan export spec and implementation plan"
```

---

## Task 1: Zustand store スキーマ調査 (最重要)

既存コードの `Level`, `Wall`, `Item` の型定義を実コードで確認し、本プラン以降のコード例で使う型を決定する。

**Files:**
- Read-only: `apps/web/` 配下の Zustand store 定義(`*/store.ts` や `*/state/*.ts` の類)
- Create: `apps/web/features/plan-export/types.ts`

- [ ] **Step 1: store 定義ファイルを特定**

```bash
rg -l "create\\b.*zustand|zustand/vanilla" apps/web
rg -l "z\\.object|Level|slab|roof" apps/web --type ts | head -30
```

Zod スキーマが定義されているファイルを特定する。

- [ ] **Step 2: 型定義を読み、以下を表にまとめる**

確認項目:
| 項目 | 確認する型/プロパティ |
|---|---|
| Level | 階を表す型の名前、含むフィールド |
| Wall | 始点・終点座標の表現(Vector3? [x,y,z]? 単位は?) |
| Door/Window | 壁への取り付け方法、幅、開き方向 |
| Item (家具) | position, rotation, category, name, glTF URL, bounding size 取得方法 |
| 座標系 | Three.js 標準どおり Y-up か、単位はメートルか mm か |
| selector | 現在選択中 level の取得方法 |

- [ ] **Step 3: 調査結果に基づき types.ts を作成**

以下は**仮の型**。Step 2 の実調査結果に合わせて**必ず調整する**こと。

```ts
// apps/web/features/plan-export/types.ts

// NOTE: 以下の Level/Wall/Item 型は pascalorg 側の型を re-export または型エイリアスで参照する。
// 実ファイル位置は Task 1 Step 1 で特定したものに合わせる。
export type { Level, Wall, Item, Door, Window } from '@/state/schema'; // ← 実パスに置換

export type PlanPrimitive =
  | { type: 'wall'; x1: number; y1: number; x2: number; y2: number; thickness: number }
  | { type: 'door'; x: number; y: number; width: number; rotation: number; swing: 'left' | 'right' }
  | { type: 'window'; x: number; y: number; width: number; rotation: number }
  | {
      type: 'item';
      x: number;
      y: number;
      w: number;
      d: number;
      rotation: number;
      label: string;
      category: string;
    };

export type SvgOptions = {
  paperSize: 'A3';
  orientation: 'landscape';
  showDimensions: boolean;
  title: string;
  levelName: string;
  date: string; // ISO 8601 (YYYY-MM-DD)
};

export type PaperBounds = {
  widthMm: number;
  heightMm: number;
  marginMm: number;
};

export const A3_LANDSCAPE: PaperBounds = { widthMm: 420, heightMm: 297, marginMm: 20 };
```

- [ ] **Step 4: 型ビルド確認**

```bash
bun run typecheck
# もしくは
bunx tsc --noEmit
```

期待: `types.ts` に関するエラーがない。

- [ ] **Step 5: commit**

```bash
git add apps/web/features/plan-export/types.ts
git commit -m "feat(plan-export): add core type definitions"
```

---

## Task 2: projection.ts — 壁の投影(TDD)

**Files:**
- Create: `apps/web/features/plan-export/projection.ts`
- Test: `apps/web/features/plan-export/__tests__/projection.test.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
// apps/web/features/plan-export/__tests__/projection.test.ts
import { describe, it, expect } from 'vitest';
import { projectLevelToPlan } from '../projection';
import type { Level } from '../types';

describe('projectLevelToPlan - walls', () => {
  it('projects a single straight wall to mm coordinates (XZ plane)', () => {
    const level = {
      walls: [
        {
          start: { x: 0, y: 0, z: 0 },
          end: { x: 5, y: 0, z: 0 },
          thickness: 0.15, // m
        },
      ],
      items: [],
      doors: [],
      windows: [],
      name: 'L1',
    } as unknown as Level;

    const result = projectLevelToPlan(level);

    expect(result).toEqual([
      { type: 'wall', x1: 0, y1: 0, x2: 5000, y2: 0, thickness: 150 },
    ]);
  });

  it('preserves both endpoints and converts meters to millimeters', () => {
    const level = {
      walls: [
        { start: { x: 1, y: 0, z: 2 }, end: { x: 3, y: 0, z: 4 }, thickness: 0.1 },
      ],
      items: [],
      doors: [],
      windows: [],
      name: 'L1',
    } as unknown as Level;

    expect(projectLevelToPlan(level)).toEqual([
      { type: 'wall', x1: 1000, y1: 2000, x2: 3000, y2: 4000, thickness: 100 },
    ]);
  });
});
```

- [ ] **Step 2: テスト実行 → 失敗確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: `Cannot find module '../projection'` で失敗。

- [ ] **Step 3: 最小実装**

```ts
// apps/web/features/plan-export/projection.ts
import type { Level, PlanPrimitive } from './types';

const M_TO_MM = 1000;

export function projectLevelToPlan(level: Level): PlanPrimitive[] {
  const out: PlanPrimitive[] = [];

  for (const w of level.walls ?? []) {
    out.push({
      type: 'wall',
      x1: w.start.x * M_TO_MM,
      y1: w.start.z * M_TO_MM,
      x2: w.end.x * M_TO_MM,
      y2: w.end.z * M_TO_MM,
      thickness: w.thickness * M_TO_MM,
    });
  }

  return out;
}
```

※ Task 1 で確認した実際の型名/単位に合わせて調整すること(単位が既に mm ならスケーリング不要)。

- [ ] **Step 4: テスト合格確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: 2 件の `walls` テストがパス。

- [ ] **Step 5: commit**

```bash
git add apps/web/features/plan-export
git commit -m "feat(plan-export): project walls to XZ plane in mm"
```

---

## Task 3: projection.ts — 家具(item)の投影(TDD)

**Files:**
- Modify: `apps/web/features/plan-export/projection.ts`
- Modify: `apps/web/features/plan-export/__tests__/projection.test.ts`

- [ ] **Step 1: 失敗するテストを追加**

```ts
// __tests__/projection.test.ts に追加
describe('projectLevelToPlan - items', () => {
  it('projects a desk with position and rotation, dimensions in mm', () => {
    const level = {
      walls: [],
      doors: [],
      windows: [],
      items: [
        {
          position: { x: 2, y: 0, z: 3 },
          rotation: Math.PI / 2, // Y-axis rotation in radians
          size: { x: 1.4, y: 0.72, z: 0.7 }, // W x H x D in meters
          name: 'Desk-L',
          category: 'desk',
        },
      ],
      name: 'L1',
    } as unknown as Level;

    expect(projectLevelToPlan(level)).toEqual([
      {
        type: 'item',
        x: 2000,
        y: 3000,
        w: 1400,
        d: 700,
        rotation: Math.PI / 2,
        label: 'Desk-L',
        category: 'desk',
      },
    ]);
  });

  it('handles items without explicit rotation (defaults to 0)', () => {
    const level = {
      walls: [],
      doors: [],
      windows: [],
      items: [
        {
          position: { x: 0, y: 0, z: 0 },
          size: { x: 0.5, y: 0.45, z: 0.5 },
          name: 'Chair',
          category: 'chair',
        },
      ],
      name: 'L1',
    } as unknown as Level;

    const [item] = projectLevelToPlan(level);
    expect(item).toMatchObject({ type: 'item', rotation: 0, w: 500, d: 500 });
  });
});
```

- [ ] **Step 2: テスト実行 → 失敗確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: 新しい 2 件が失敗、既存 wall テストはパス。

- [ ] **Step 3: 実装を追加**

```ts
// projection.ts に追加(ループ後、return 前)
for (const it of level.items ?? []) {
  out.push({
    type: 'item',
    x: it.position.x * M_TO_MM,
    y: it.position.z * M_TO_MM,
    w: it.size.x * M_TO_MM,
    d: it.size.z * M_TO_MM,
    rotation: it.rotation ?? 0,
    label: it.name,
    category: it.category,
  });
}
```

※ pascalorg 実装でサイズが `Box3` 由来なら `box.getSize()` を用いて `{x,y,z}` に正規化するヘルパーを `projection.ts` 内に追加する。

- [ ] **Step 4: テスト合格確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: 全 4 件パス。

- [ ] **Step 5: commit**

```bash
git add apps/web/features/plan-export
git commit -m "feat(plan-export): project items with rotation and bounds"
```

---

## Task 4: projection.ts — ドア/窓の投影(TDD)

**Files:**
- Modify: `apps/web/features/plan-export/projection.ts`
- Modify: `apps/web/features/plan-export/__tests__/projection.test.ts`

- [ ] **Step 1: 失敗するテストを追加**

```ts
describe('projectLevelToPlan - doors and windows', () => {
  it('projects a door with swing direction', () => {
    const level = {
      walls: [],
      items: [],
      windows: [],
      doors: [
        {
          position: { x: 1, y: 0, z: 2 },
          rotation: 0,
          width: 0.9,
          swing: 'left',
        },
      ],
      name: 'L1',
    } as unknown as Level;

    expect(projectLevelToPlan(level)).toEqual([
      { type: 'door', x: 1000, y: 2000, width: 900, rotation: 0, swing: 'left' },
    ]);
  });

  it('projects a window as 2D primitive', () => {
    const level = {
      walls: [],
      items: [],
      doors: [],
      windows: [
        { position: { x: 3, y: 0, z: 4 }, rotation: Math.PI, width: 1.2 },
      ],
      name: 'L1',
    } as unknown as Level;

    expect(projectLevelToPlan(level)).toEqual([
      { type: 'window', x: 3000, y: 4000, width: 1200, rotation: Math.PI },
    ]);
  });
});
```

- [ ] **Step 2: テスト実行 → 失敗確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: 新規 2 件が失敗。

- [ ] **Step 3: 実装を追加**

```ts
// projection.ts に追加
for (const d of level.doors ?? []) {
  out.push({
    type: 'door',
    x: d.position.x * M_TO_MM,
    y: d.position.z * M_TO_MM,
    width: d.width * M_TO_MM,
    rotation: d.rotation ?? 0,
    swing: d.swing ?? 'left',
  });
}
for (const w of level.windows ?? []) {
  out.push({
    type: 'window',
    x: w.position.x * M_TO_MM,
    y: w.position.z * M_TO_MM,
    width: w.width * M_TO_MM,
    rotation: w.rotation ?? 0,
  });
}
```

- [ ] **Step 4: テスト合格確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/projection.test.ts
```

期待: 全 6 件パス。

- [ ] **Step 5: commit**

```bash
git add apps/web/features/plan-export
git commit -m "feat(plan-export): project doors and windows"
```

---

## Task 5: svg-builder.ts — 基本骨格とビューポート計算(TDD)

**Files:**
- Create: `apps/web/features/plan-export/svg-builder.ts`
- Create: `apps/web/features/plan-export/__tests__/svg-builder.test.ts`

- [ ] **Step 1: 失敗するテストを書く**

```ts
// apps/web/features/plan-export/__tests__/svg-builder.test.ts
import { describe, it, expect } from 'vitest';
import { buildPlanSvg, computeScale } from '../svg-builder';
import type { PlanPrimitive, SvgOptions } from '../types';

const DEFAULT_OPTS: SvgOptions = {
  paperSize: 'A3',
  orientation: 'landscape',
  showDimensions: true,
  title: 'Demo',
  levelName: 'L1',
  date: '2026-04-15',
};

describe('computeScale', () => {
  it('rounds to 1:100 when 8m x 5m fits on A3 landscape with 20mm margin', () => {
    // A3 landscape usable area: (420-40) x (297-40) = 380 x 257 mm
    // 8000mm / 380mm ≈ 21.05, 5000mm / 257mm ≈ 19.45 → scale ≥ 22 → round to 1:50? No, 8000/50=160 fits.
    // 1:50 => 160x100 mm. Fits. So smallest standard scale that fits = 1:50
    const bbox = { minX: 0, minY: 0, maxX: 8000, maxY: 5000 };
    expect(computeScale(bbox)).toBe(50);
  });

  it('returns 1:100 when drawing is larger', () => {
    const bbox = { minX: 0, minY: 0, maxX: 30000, maxY: 20000 };
    // 30000/380=78.9, 20000/257=77.8 → need ≥79 → round up to 100
    expect(computeScale(bbox)).toBe(100);
  });

  it('returns 1:200 when drawing is huge', () => {
    const bbox = { minX: 0, minY: 0, maxX: 60000, maxY: 40000 };
    expect(computeScale(bbox)).toBe(200);
  });
});

describe('buildPlanSvg', () => {
  it('returns an SVG root with correct viewBox in mm', () => {
    const primitives: PlanPrimitive[] = [
      { type: 'wall', x1: 0, y1: 0, x2: 5000, y2: 0, thickness: 150 },
    ];
    const svg = buildPlanSvg(primitives, DEFAULT_OPTS);
    expect(svg).toMatch(/<svg[^>]*viewBox="[-\d.\s]+"/);
    expect(svg).toMatch(/<g id="walls"/);
    expect(svg).toMatch(/<g id="title-block"/);
  });

  it('embeds title, level, date, and scale in title block', () => {
    const svg = buildPlanSvg(
      [{ type: 'wall', x1: 0, y1: 0, x2: 1000, y2: 0, thickness: 100 }],
      DEFAULT_OPTS,
    );
    expect(svg).toContain('Demo');
    expect(svg).toContain('L1');
    expect(svg).toContain('2026-04-15');
    expect(svg).toMatch(/S=1:\d+/);
  });
});
```

- [ ] **Step 2: テスト実行 → 失敗確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/svg-builder.test.ts
```

期待: モジュール未発見で失敗。

- [ ] **Step 3: svg-builder.ts 実装**

```ts
// apps/web/features/plan-export/svg-builder.ts
import type { PlanPrimitive, SvgOptions, PaperBounds } from './types';
import { A3_LANDSCAPE } from './types';

export type BBox = { minX: number; minY: number; maxX: number; maxY: number };

const STANDARD_SCALES = [50, 100, 200] as const;

export function computeBBox(primitives: PlanPrimitive[]): BBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const extend = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const p of primitives) {
    switch (p.type) {
      case 'wall':
        extend(p.x1, p.y1);
        extend(p.x2, p.y2);
        break;
      case 'item':
        extend(p.x - p.w / 2, p.y - p.d / 2);
        extend(p.x + p.w / 2, p.y + p.d / 2);
        break;
      case 'door':
      case 'window':
        extend(p.x - p.width / 2, p.y - p.width / 2);
        extend(p.x + p.width / 2, p.y + p.width / 2);
        break;
    }
  }
  if (!isFinite(minX)) return { minX: 0, minY: 0, maxX: 1, maxY: 1 };
  return { minX, minY, maxX, maxY };
}

export function computeScale(bbox: BBox, paper: PaperBounds = A3_LANDSCAPE): number {
  const usableW = paper.widthMm - paper.marginMm * 2;
  const usableH = paper.heightMm - paper.marginMm * 2;
  const drawW = bbox.maxX - bbox.minX;
  const drawH = bbox.maxY - bbox.minY;
  const needed = Math.max(drawW / usableW, drawH / usableH);
  for (const s of STANDARD_SCALES) {
    if (s >= needed) return s;
  }
  return STANDARD_SCALES[STANDARD_SCALES.length - 1];
}

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function renderWalls(primitives: PlanPrimitive[]): string {
  const lines = primitives
    .filter((p): p is Extract<PlanPrimitive, { type: 'wall' }> => p.type === 'wall')
    .map(
      (w) =>
        `<line x1="${w.x1}" y1="${w.y1}" x2="${w.x2}" y2="${w.y2}" stroke="black" stroke-width="${w.thickness}" stroke-linecap="butt" />`,
    )
    .join('\n');
  return `<g id="walls">${lines}</g>`;
}

function renderItems(primitives: PlanPrimitive[]): string {
  const items = primitives.filter(
    (p): p is Extract<PlanPrimitive, { type: 'item' }> => p.type === 'item',
  );
  const fill = (cat: string) =>
    ({ desk: '#F5E6C8', chair: '#D9D9D9', storage: '#D9C4A3' }[cat] ?? '#FFFFFF');
  return `<g id="items">${items
    .map((i) => {
      const x = i.x - i.w / 2;
      const y = i.y - i.d / 2;
      const deg = (i.rotation * 180) / Math.PI;
      return `<g transform="rotate(${deg} ${i.x} ${i.y})">
  <rect x="${x}" y="${y}" width="${i.w}" height="${i.d}" fill="${fill(i.category)}" stroke="black" stroke-width="15" />
  <text x="${i.x}" y="${i.y}" font-size="120" text-anchor="middle" dominant-baseline="middle" font-family="Noto Sans JP, sans-serif">${esc(i.label)}</text>
</g>`;
    })
    .join('\n')}</g>`;
}

function renderOpenings(primitives: PlanPrimitive[]): string {
  const parts: string[] = [];
  for (const p of primitives) {
    if (p.type === 'door') {
      const deg = (p.rotation * 180) / Math.PI;
      const arcDir = p.swing === 'left' ? 1 : -1;
      parts.push(
        `<g transform="rotate(${deg} ${p.x} ${p.y})">
  <line x1="${p.x - p.width / 2}" y1="${p.y}" x2="${p.x + p.width / 2}" y2="${p.y}" stroke="black" stroke-width="20" />
  <path d="M ${p.x - p.width / 2} ${p.y} A ${p.width} ${p.width} 0 0 ${arcDir} ${p.x - p.width / 2 + p.width} ${p.y - p.width * arcDir}" fill="none" stroke="gray" stroke-width="10" />
</g>`,
      );
    } else if (p.type === 'window') {
      const deg = (p.rotation * 180) / Math.PI;
      parts.push(
        `<g transform="rotate(${deg} ${p.x} ${p.y})">
  <line x1="${p.x - p.width / 2}" y1="${p.y - 20}" x2="${p.x + p.width / 2}" y2="${p.y - 20}" stroke="black" stroke-width="10" />
  <line x1="${p.x - p.width / 2}" y1="${p.y + 20}" x2="${p.x + p.width / 2}" y2="${p.y + 20}" stroke="black" stroke-width="10" />
</g>`,
      );
    }
  }
  return `<g id="openings">${parts.join('\n')}</g>`;
}

function renderNorthMark(bbox: BBox): string {
  const size = 600;
  const cx = bbox.minX + size;
  const cy = bbox.minY + size;
  return `<g id="north-mark">
  <circle cx="${cx}" cy="${cy}" r="${size / 2}" fill="white" stroke="black" stroke-width="15" />
  <path d="M ${cx} ${cy - size / 2 + 40} L ${cx - 80} ${cy + size / 2 - 40} L ${cx + 80} ${cy + size / 2 - 40} Z" fill="black" />
  <text x="${cx}" y="${cy - size / 2 - 60}" font-size="180" text-anchor="middle">N</text>
</g>`;
}

function renderTitleBlock(bbox: BBox, opts: SvgOptions, scale: number): string {
  const w = 4000;
  const h = 1200;
  const x = bbox.maxX - w;
  const y = bbox.maxY + 200;
  return `<g id="title-block">
  <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="white" stroke="black" stroke-width="20" />
  <text x="${x + 100}" y="${y + 300}" font-size="200" font-family="Noto Sans JP, sans-serif">${esc(opts.title)}</text>
  <text x="${x + 100}" y="${y + 600}" font-size="160" font-family="Noto Sans JP, sans-serif">${esc(opts.levelName)}</text>
  <text x="${x + 100}" y="${y + 900}" font-size="140" font-family="Noto Sans JP, sans-serif">${opts.date}</text>
  <text x="${x + w - 100}" y="${y + 900}" font-size="140" text-anchor="end" font-family="Noto Sans JP, sans-serif">S=1:${scale}</text>
</g>`;
}

function renderDimensions(bbox: BBox): string {
  const offset = 400;
  const w = bbox.maxX - bbox.minX;
  const h = bbox.maxY - bbox.minY;
  return `<g id="dimensions">
  <line x1="${bbox.minX}" y1="${bbox.minY - offset}" x2="${bbox.maxX}" y2="${bbox.minY - offset}" stroke="black" stroke-width="10" />
  <text x="${(bbox.minX + bbox.maxX) / 2}" y="${bbox.minY - offset - 80}" font-size="150" text-anchor="middle">${Math.round(w)}</text>
  <line x1="${bbox.minX - offset}" y1="${bbox.minY}" x2="${bbox.minX - offset}" y2="${bbox.maxY}" stroke="black" stroke-width="10" />
  <text x="${bbox.minX - offset - 80}" y="${(bbox.minY + bbox.maxY) / 2}" font-size="150" text-anchor="end">${Math.round(h)}</text>
</g>`;
}

export function buildPlanSvg(primitives: PlanPrimitive[], opts: SvgOptions): string {
  const bbox = computeBBox(primitives);
  const scale = computeScale(bbox);
  const pad = 2000;
  const vb = `${bbox.minX - pad} ${bbox.minY - pad} ${bbox.maxX - bbox.minX + pad * 2} ${bbox.maxY - bbox.minY + pad * 2 + 1500}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">
${renderWalls(primitives)}
${renderOpenings(primitives)}
${renderItems(primitives)}
${opts.showDimensions ? renderDimensions(bbox) : ''}
${renderNorthMark(bbox)}
${renderTitleBlock(bbox, opts, scale)}
</svg>`;
}
```

- [ ] **Step 4: テスト合格確認**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/svg-builder.test.ts
```

期待: 全テストパス。

- [ ] **Step 5: commit**

```bash
git add apps/web/features/plan-export
git commit -m "feat(plan-export): render SVG plan with walls, items, openings, dimensions, north, title block"
```

---

## Task 6: SVG スナップショットテスト

**Files:**
- Modify: `apps/web/features/plan-export/__tests__/svg-builder.test.ts`

- [ ] **Step 1: スナップショットテスト追加**

```ts
describe('buildPlanSvg - snapshot', () => {
  it('matches snapshot for a small office layout', () => {
    const primitives: PlanPrimitive[] = [
      { type: 'wall', x1: 0, y1: 0, x2: 8000, y2: 0, thickness: 150 },
      { type: 'wall', x1: 8000, y1: 0, x2: 8000, y2: 5000, thickness: 150 },
      { type: 'wall', x1: 8000, y1: 5000, x2: 0, y2: 5000, thickness: 150 },
      { type: 'wall', x1: 0, y1: 5000, x2: 0, y2: 0, thickness: 150 },
      { type: 'door', x: 4000, y: 0, width: 900, rotation: 0, swing: 'left' },
      { type: 'window', x: 8000, y: 2500, width: 1200, rotation: Math.PI / 2 },
      { type: 'item', x: 2000, y: 2000, w: 1400, d: 700, rotation: 0, label: 'Desk-1', category: 'desk' },
      { type: 'item', x: 2000, y: 3000, w: 500, d: 500, rotation: 0, label: 'Chair', category: 'chair' },
    ];
    expect(
      buildPlanSvg(primitives, {
        paperSize: 'A3',
        orientation: 'landscape',
        showDimensions: true,
        title: 'サンプルオフィス',
        levelName: '1F',
        date: '2026-04-15',
      }),
    ).toMatchSnapshot();
  });
});
```

- [ ] **Step 2: スナップショット初回生成**

```bash
bunx vitest run apps/web/features/plan-export/__tests__/svg-builder.test.ts
```

期待: パス、`__snapshots__/svg-builder.test.ts.snap` が生成される。

- [ ] **Step 3: スナップショットを目視確認**

`__snapshots__/svg-builder.test.ts.snap` を開き、SVG を適当なビューア(ブラウザ直接、VS Code のSVG プレビュー)で描画して CAD 風に見えるか確認。問題あれば svg-builder を調整して `bunx vitest -u` で更新。

- [ ] **Step 4: commit**

```bash
git add apps/web/features/plan-export/__tests__
git commit -m "test(plan-export): add SVG snapshot for reference layout"
```

---

## Task 7: Noto Sans JP フォントローダ

**Files:**
- Create: `apps/web/features/plan-export/fonts/NotoSansJP.ts`
- Create: `apps/web/features/plan-export/fonts/README.md`

- [ ] **Step 1: フォントファイル取得**

```bash
mkdir -p apps/web/features/plan-export/fonts
curl -L -o apps/web/features/plan-export/fonts/NotoSansJP-Regular.ttf \
  https://github.com/googlefonts/noto-cjk/raw/main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf
```

`.gitattributes` で `*.ttf binary` とし、`.gitignore` には含めない(コミットする)。

- [ ] **Step 2: base64 埋め込みローダ作成**

```ts
// apps/web/features/plan-export/fonts/NotoSansJP.ts

/**
 * jsPDF 用に Noto Sans JP を読み込んで登録する。
 * 初回呼び出し時のみ fetch & base64 化し、以降はキャッシュ。
 */
let cached: string | null = null;

async function loadFontBase64(): Promise<string> {
  if (cached) return cached;
  const res = await fetch('/fonts/NotoSansJP-Regular.ttf');
  if (!res.ok) throw new Error(`Failed to load font: ${res.status}`);
  const buf = await res.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  cached = btoa(binary);
  return cached;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function registerNotoSansJP(doc: any): Promise<void> {
  const b64 = await loadFontBase64();
  doc.addFileToVFS('NotoSansJP-Regular.ttf', b64);
  doc.addFont('NotoSansJP-Regular.ttf', 'NotoSansJP', 'normal');
  doc.setFont('NotoSansJP');
}
```

- [ ] **Step 3: public 配下にフォントコピー**

```bash
mkdir -p apps/web/public/fonts
cp apps/web/features/plan-export/fonts/NotoSansJP-Regular.ttf apps/web/public/fonts/
```

- [ ] **Step 4: commit**

```bash
git add apps/web/features/plan-export/fonts apps/web/public/fonts
git commit -m "feat(plan-export): bundle Noto Sans JP for PDF output"
```

---

## Task 8: pdf-exporter.ts

**Files:**
- Modify: `apps/web/package.json` (依存追加)
- Create: `apps/web/features/plan-export/pdf-exporter.ts`

- [ ] **Step 1: 依存追加**

```bash
cd apps/web
bun add jspdf svg2pdf.js
```

- [ ] **Step 2: pdf-exporter.ts 実装**

```ts
// apps/web/features/plan-export/pdf-exporter.ts
import { jsPDF } from 'jspdf';
import { svg2pdf } from 'svg2pdf.js';
import { registerNotoSansJP } from './fonts/NotoSansJP';

export type PdfExportInput = {
  svgString: string;
  filename: string;
};

export async function exportPlanPdf({ svgString, filename }: PdfExportInput): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });
  await registerNotoSansJP(doc);

  const parser = new DOMParser();
  const svgEl = parser.parseFromString(svgString, 'image/svg+xml').documentElement as unknown as SVGSVGElement;

  const container = document.createElement('div');
  container.style.position = 'absolute';
  container.style.left = '-99999px';
  container.appendChild(svgEl);
  document.body.appendChild(container);

  try {
    await svg2pdf(svgEl, doc, { x: 20, y: 20, width: 380, height: 257 });
    doc.save(filename);
  } finally {
    document.body.removeChild(container);
  }
}
```

- [ ] **Step 3: 手動動作確認用のテストコンポーネント起動**

一時的に任意のページ(例: `/plan-export-dev`)を作り、固定データで `exportPlanPdf` を呼ぶボタンを置いて、A3 PDF が DL され日本語が化けないことを確認。

- [ ] **Step 4: commit**

```bash
git add apps/web/package.json apps/web/features/plan-export/pdf-exporter.ts
git commit -m "feat(plan-export): export SVG plan to A3 PDF with Japanese font"
```

---

## Task 9: PlanViewCanvas.tsx — 画面表示コンポーネント

**Files:**
- Modify: `apps/web/package.json`
- Create: `apps/web/features/plan-export/PlanViewCanvas.tsx`

- [ ] **Step 1: pan/zoom 依存追加**

```bash
cd apps/web
bun add svg-pan-zoom
bun add -d @types/svg-pan-zoom
```

- [ ] **Step 2: コンポーネント作成**

```tsx
// apps/web/features/plan-export/PlanViewCanvas.tsx
'use client';
import { useEffect, useRef } from 'react';
import svgPanZoom from 'svg-pan-zoom';

type Props = { svgString: string };

export function PlanViewCanvas({ svgString }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    el.innerHTML = svgString;
    const svg = el.querySelector('svg');
    if (!svg) return;
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    const pz = svgPanZoom(svg as unknown as SVGElement, {
      zoomEnabled: true,
      controlIconsEnabled: true,
      fit: true,
      center: true,
      minZoom: 0.1,
      maxZoom: 20,
    });
    return () => {
      pz.destroy();
    };
  }, [svgString]);

  return <div ref={containerRef} style={{ width: '100%', height: '100%' }} />;
}
```

- [ ] **Step 3: typecheck**

```bash
bunx tsc --noEmit
```

- [ ] **Step 4: commit**

```bash
git add apps/web/package.json apps/web/features/plan-export/PlanViewCanvas.tsx
git commit -m "feat(plan-export): add PlanViewCanvas with pan/zoom"
```

---

## Task 10: PlanViewModal.tsx — モーダル統合

**Files:**
- Create: `apps/web/features/plan-export/PlanViewModal.tsx`

- [ ] **Step 1: モーダル実装**

```tsx
// apps/web/features/plan-export/PlanViewModal.tsx
'use client';
import { useMemo } from 'react';
import { useEditorStore } from '@/state/store'; // ← 実パスは Task 1 で確認したもの
import { projectLevelToPlan } from './projection';
import { buildPlanSvg } from './svg-builder';
import { exportPlanPdf } from './pdf-exporter';
import { PlanViewCanvas } from './PlanViewCanvas';
import type { SvgOptions } from './types';

type Props = {
  open: boolean;
  onClose: () => void;
};

export function PlanViewModal({ open, onClose }: Props) {
  const level = useEditorStore((s) => s.currentLevel); // ← 実セレクタに合わせる
  const projectName = useEditorStore((s) => s.projectName ?? 'Untitled');

  const { svgString, hasContent, filename, options } = useMemo(() => {
    if (!level) return { svgString: '', hasContent: false, filename: '', options: null as SvgOptions | null };
    const primitives = projectLevelToPlan(level);
    const opts: SvgOptions = {
      paperSize: 'A3',
      orientation: 'landscape',
      showDimensions: true,
      title: projectName,
      levelName: level.name,
      date: new Date().toISOString().slice(0, 10),
    };
    const svg = buildPlanSvg(primitives, opts);
    const date = opts.date.replace(/-/g, '');
    return {
      svgString: svg,
      hasContent: primitives.length > 0,
      filename: `plan_${level.name}_${date}.pdf`,
      options: opts,
    };
  }, [level, projectName]);

  if (!open) return null;

  const handleExportPdf = async () => {
    if (!hasContent) return;
    await exportPlanPdf({ svgString, filename });
  };

  const handleExportSvg = () => {
    if (!hasContent) return;
    const blob = new Blob([svgString], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename.replace(/\.pdf$/, '.svg');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <div style={{ padding: 12, background: '#fff', display: 'flex', gap: 8, alignItems: 'center' }}>
        <strong>平面図</strong>
        <button onClick={handleExportPdf} disabled={!hasContent} data-testid="plan-export-pdf">
          PDF をエクスポート
        </button>
        <button onClick={handleExportSvg} disabled={!hasContent} data-testid="plan-export-svg">
          SVG をダウンロード
        </button>
        <div style={{ marginLeft: 'auto' }}>
          <button onClick={onClose} data-testid="plan-close">閉じる</button>
        </div>
      </div>
      <div style={{ flex: 1, background: '#fafafa' }}>
        {hasContent ? (
          <PlanViewCanvas svgString={svgString} />
        ) : (
          <div style={{ padding: 32, textAlign: 'center' }}>このフロアに配置オブジェクトがありません</div>
        )}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: typecheck**

```bash
bunx tsc --noEmit
```

期待: 実 selector 名に合わせて調整後、エラーなし。

- [ ] **Step 3: commit**

```bash
git add apps/web/features/plan-export/PlanViewModal.tsx
git commit -m "feat(plan-export): modal that wires projection, svg, pdf export"
```

---

## Task 11: PlanViewToggle.tsx + エディタヘッダー統合

**Files:**
- Create: `apps/web/features/plan-export/PlanViewToggle.tsx`
- Modify: エディタヘッダーコンポーネント(Task 1 で特定した実ファイル)

- [ ] **Step 1: トグル実装**

```tsx
// apps/web/features/plan-export/PlanViewToggle.tsx
'use client';
import { useState } from 'react';
import { PlanViewModal } from './PlanViewModal';

export function PlanViewToggle() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} data-testid="plan-open">
        平面図
      </button>
      <PlanViewModal open={open} onClose={() => setOpen(false)} />
    </>
  );
}
```

- [ ] **Step 2: ヘッダーへ挿入**

pascalorg のエディタヘッダー/ツールバーに相当するコンポーネント(例: `apps/web/components/editor-header.tsx`)を開き、既存ボタン群の末尾に以下を追加:

```tsx
import { PlanViewToggle } from '@/features/plan-export/PlanViewToggle';
// ...
<PlanViewToggle />
```

- [ ] **Step 3: ブラウザで手動確認**

```bash
bun dev
```

確認項目:
- ヘッダーに「平面図」ボタンが表示される
- 配置なし状態でクリック → 「このフロアに配置オブジェクトがありません」表示
- 壁と家具を配置してクリック → 平面図が表示、pan/zoom 動作
- PDF エクスポートボタンで A3 PDF が DL される、日本語が化けない
- SVG ダウンロードボタンで SVG が DL される

- [ ] **Step 4: commit**

```bash
git add apps/web
git commit -m "feat(plan-export): wire plan view toggle into editor header"
```

---

## Task 12: エラーハンドリング — 用紙に収まらない警告

**Files:**
- Modify: `apps/web/features/plan-export/PlanViewModal.tsx`

- [ ] **Step 1: 実装追加**

`PlanViewModal` の `useMemo` 内で、必要スケールと強制スケールを比較して警告状態を返す。

```tsx
import { computeBBox, computeScale } from './svg-builder';
// ...
const { svgString, hasContent, filename, oversized } = useMemo(() => {
  if (!level) return { svgString: '', hasContent: false, filename: '', oversized: false };
  const primitives = projectLevelToPlan(level);
  const bbox = computeBBox(primitives);
  const scale = computeScale(bbox);
  const oversized = scale >= 200 && (bbox.maxX - bbox.minX > 380 * 200 || bbox.maxY - bbox.minY > 257 * 200);
  const opts: SvgOptions = { /* 同上 */ };
  const svg = buildPlanSvg(primitives, opts);
  // ...
  return { svgString, hasContent: primitives.length > 0, filename, oversized };
}, [level, projectName]);
```

モーダル内に `oversized` なら警告バナーを表示。

```tsx
{oversized && (
  <div style={{ padding: 8, background: '#fff3cd' }}>
    警告: 用紙サイズ(A3)に収まらない可能性があります。1:200 で強制出力します。
  </div>
)}
```

- [ ] **Step 2: 手動確認**

巨大な階を用意し、バナーが出ることと PDF が出力できることを確認。

- [ ] **Step 3: commit**

```bash
git add apps/web/features/plan-export/PlanViewModal.tsx
git commit -m "feat(plan-export): warn when drawing exceeds A3 at 1:200"
```

---

## Task 13: E2E テスト(Playwright)

**Files:**
- Create: `apps/web/tests/e2e/plan-export.spec.ts`

- [ ] **Step 1: テスト追加**

```ts
// apps/web/tests/e2e/plan-export.spec.ts
import { test, expect } from '@playwright/test';

test('open plan view and export PDF', async ({ page }) => {
  await page.goto('/');

  // 既存エディタで壁と家具を 1 つ配置する手順をここに記述
  // pascalorg のサンプルシーンロード機能があればそれを使うのが最短
  await page.getByTestId('load-sample-scene').click().catch(() => {});

  await page.getByTestId('plan-open').click();
  await expect(page.getByTestId('plan-export-pdf')).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('plan-export-pdf').click(),
  ]);

  expect(download.suggestedFilename()).toMatch(/^plan_.+_\d{8}\.pdf$/);
});
```

- [ ] **Step 2: テスト実行**

```bash
bun playwright test tests/e2e/plan-export.spec.ts
```

期待: パス。サンプルシーンのロード機構が無い場合、手動配置相当の store 操作をテスト内で行うよう調整。

- [ ] **Step 3: commit**

```bash
git add apps/web/tests/e2e/plan-export.spec.ts
git commit -m "test(plan-export): e2e for open-to-pdf-export flow"
```

---

## Task 14: README 更新

**Files:**
- Modify: ルート `README.md`

- [ ] **Step 1: セクション追加**

既存 README の末尾に追加:

```markdown
## Plan Export

配置した壁・家具を真上からの平面図として SVG/PDF 出力できる。

1. エディタヘッダーの「平面図」ボタンをクリック
2. モーダル内で `PDF をエクスポート` を押すと A3 横サイズで DL

詳細設計: `docs/superpowers/specs/2026-04-15-pascal-plan-export-design.md`
実装計画: `docs/superpowers/plans/2026-04-15-pascal-plan-export.md`
```

- [ ] **Step 2: commit**

```bash
git add README.md
git commit -m "docs: document plan export feature"
```

---

## Task 15: 最終確認

- [ ] **Step 1: 全テスト実行**

```bash
bunx vitest run
bun playwright test
bunx tsc --noEmit
```

期待: 全パス。

- [ ] **Step 2: ローカル動作確認(チェックリスト)**

- [ ] 配置ゼロ → 「オブジェクトがありません」表示
- [ ] 小さな階 → 1:50 で表示、PDF DL 成功、日本語ラベル表示
- [ ] 中規模の階 → 1:100 で表示
- [ ] 巨大な階 → 警告表示、1:200 で PDF DL 成功
- [ ] pan/zoom が動く
- [ ] SVG DL で得たファイルがブラウザで開ける
- [ ] 方位記号・タイトルブロック・外周寸法が出ている

- [ ] **Step 3: PR 作成**

```bash
git push -u origin feat/plan-export
gh pr create --title "feat: plan export (SVG + A3 PDF)" --body "$(cat <<'EOF'
## Summary
- 配置オブジェクトの平面図を SVG/PDF でエクスポートする機能を追加
- 既存コードへの介入は最小(エディタヘッダーに「平面図」ボタンを1箇所追加のみ)

## Test plan
- [x] projection のユニットテスト
- [x] svg-builder のスナップショットテスト
- [x] Playwright E2E(モーダル展開→PDF DL)
- [x] 手動: 日本語フォント、pan/zoom、用紙オーバー警告

設計書: docs/superpowers/specs/2026-04-15-pascal-plan-export-design.md
EOF
)"
```

---

## 依存ライブラリ追加まとめ

本プランで追加する npm 依存:

| パッケージ | 用途 |
|---|---|
| `jspdf` | PDF 基盤 |
| `svg2pdf.js` | SVG → PDF 変換 |
| `svg-pan-zoom` | SVG 画面表示のパン/ズーム |
| `@types/svg-pan-zoom` (dev) | 型定義 |

全て MIT / Apache-2.0 互換。

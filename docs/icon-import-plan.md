# 图标导入 / 自定义图标库 —— 规划

> 状态：**P1–P2 已实现**（解析管线 / 审阅页 / 自定义分类 / 持久化 / 全局拖拽粘贴）；批量导入与再编辑仍在规划。目标是把原来预览面板里那个"读进来就塞进 All 列表"的玩具级上传，升级成一条完整链路：**导入（文件 / Figma 粘贴）→ 归一化 → 预览审阅 → 命名 + 归类 → 保存 → 可再次编辑与导出**。

---

## 1. 目标与范围

### 要做

1. **两种入口**：选择本地 `.svg` 文件；或从 Figma「Copy as SVG」后直接 `Ctrl/Cmd+V` 粘贴。
2. **归一化**：把任意来源的 SVG（Figma 常见的 `g` 嵌套、`transform`、`fill` 描边混用、非 24 画布）整理成项目内部统一的 `IconNode`（24 网格、绝对坐标 `M/L/C/Z`）。
3. **预览审阅页**：导入后进入一个独立页面，能在大图、真实卡片（56px）、24/32/48 三档下看效果，并实时跟随左侧的 Color / Stroke width / Size。
4. **保存**：重命名 + 归入自定义分类；保存后出现在图标库（All、对应分类、搜索结果）并持久化。
5. **SVG 代码**：审阅页里直接看到归一化后的成品代码（与复制/下载按钮输出的完全一致）。
6. **二次管理**：重命名、换分类、删除、重新复制代码。

### 不做（这一期）

- 多图标批量导入（先留数据结构，不做 UI）。
- 在线编辑路径（那是 `/guide` 编辑器的事，可以把"在编辑器打开"作为后续入口）。
- 云端同步 / 账号体系。自定义图标只存在本机浏览器。

---

## 2. 用户流程

```
                ┌── 点预览面板 Upload ──→ 选文件 ─┐
入口 ───────────┼── 把 .svg 拖进窗口 ─────────────┼──→ 解析 & 归一化
                └── Ctrl/Cmd+V（Figma 复制的 SVG）─┘
                                                        │
                                              失败 → 停留在原页面，浮层报错（附原因）
                                                        │
                                                        ▼
                                              /import 审阅页
                                    ┌───────────────────────────────┐
                                    │ 左：大图 / 56px 卡片 / 24·32·48 │
                                    │ 右：名称、分类、警告、SVG 代码   │
                                    │      [取消]        [保存]      │
                                    └───────────────────────────────┘
                                                        │
                                              保存 → 回到图标库，新图标已选中
```

关键约束：

- **粘贴不能抢输入框**：焦点在 `input` / `textarea` / contenteditable 时，只有剪贴板里确实含 `<svg` 才接管，否则放行给输入框。
- **解析失败不破坏现场**：当前选中图标保持不变，只弹一条错误提示（含 `parsererror` 摘要）。
- **审阅页可刷新**：草稿放在 pinia store 里；直接访问 `/import` 且没有草稿时，显示空状态（拖拽区 + 粘贴提示），不会白屏。

---

## 3. 数据模型

### 3.1 扩展 `LibraryIcon`（`src/types/icon.ts`）

```ts
export type IconPaint = 'stroke' | 'fill'

export type CustomIconMeta = {
  id: string                    // 稳定 id：slug + 短随机后缀
  paint: IconPaint              // 线框 or 填充（决定 Color / Stroke 是否生效）
  categoryId: CustomCategoryId | null
  createdAt: number
  source: {
    fileName?: string
    viewBox: string             // 原始 viewBox，便于排查
    elements: number            // 归一化后的图元数
    strokeWidth?: number        // 源文件描边宽度
    bytes: number
  }
}

export type LibraryIcon = {
  name: string                  // 显示名 & 唯一键（现有逻辑全靠它做 key）
  nodes: IconNode
  aliases: string[]
  searchText: string
  custom?: CustomIconMeta
}
```

> 为什么不改 `name` 为主键：`selectedName`、`v-for :key`、`makeSvg`、下载文件名全用它，换主键是一次全仓重构，收益不成正比。自定义图标用"显示名唯一 + `custom.id` 兜底"即可。

### 3.2 自定义分类（`src/types/icon.ts` + `src/data/icon-categories.ts`）

```ts
export type CustomCategoryId = `custom:${string}`

export type CustomCategory = {
  id: CustomCategoryId
  label: string
  createdAt: number
}
```

`CategoryId` 由封闭 union 扩展为：

```ts
export type CategoryId = 'all' | BuiltinCategoryId | CustomCategoryId
```

（`BuiltinCategoryId` = 现在那 45 个字符串字面量，保持原样，避免大改。）

侧栏 `anchorItems` 生成规则改为：`All` → 现有内置分类 → 分隔 → 自定义分类（无则整组隐藏）→ `+ 新建分类`。

### 3.3 持久化（`localStorage`，版本化）

```ts
// key: forma.customIcons.v1
type StoredCustomLibrary = {
  version: 1
  categories: CustomCategory[]
  icons: Array<{
    id: string
    name: string
    nodes: IconNode
    aliases: string[]
    paint: IconPaint
    categoryId: CustomCategoryId | null
    createdAt: number
    source: CustomIconMeta['source']
  }>
}
```

- 体积估算：单图标归一化后约 0.3–2 KB，200 个图标 ≈ 200 KB，`localStorage`（5 MB/域）足够；写入前用 `JSON.stringify().length` 检查，超过 4 MB 就提示"本地空间不足，请先删除部分图标"。
- 写策略：`watch(deep)` + 300ms 防抖，`try/catch` 包住；隐私模式下不可用时降级为纯内存并给出一次性提示。
- 读取时逐条校验（`version`、`name` 唯一性、`nodes` 形状），坏数据单条丢弃而不是整库清空。
- 迁移：未来加字段时 `version` 自增，`migrateV1→V2` 纯函数放在 `src/utils/custom-library-storage.ts`。

---

## 4. 解析与归一化管线（核心）

新文件：`src/utils/svg-import.ts`（纯函数，便于用真实 Figma 导出样本回归）。

```
text
 └─ 1. 解码 + DOMParser('image/svg+xml')
     └─ 2. 定位 <svg> 根；读 viewBox / width / height；无 viewBox 时用 width/height 补
         └─ 3. 清洗：删 <script> <style> <foreignObject> <image> <text> <mask> <filter>，
         │        删 on* 事件、javascript: href、<use>（或内联其引用）
         └─ 4. 遍历（递归）：累积 transform matrix；收集 path/circle/rect/line/ellipse/polyline/polygon
         │        ├─ path: parsePath() → 绝对 M/L/C/A/Z → A 转 C → 乘矩阵
         │        ├─ ellipse → 4 段三次贝塞尔（κ=0.5523）→ 乘矩阵
         │        └─ circle/rect/line：matrix 是单位阵时保留原元素，否则转 path
         └─ 5. 度量 + 归一化：隐藏 <svg> 里 getBBox() 求紧包围盒
         │        scale = (24 - 2 * inset) / max(w, h)，居中平移到 (12,12)
         │        坐标保留 2 位小数；inset 默认 1.5（保证最大 3px 描边不出画布）
         └─ 6. 判定 paint：
         │        全部无可见 fill（fill="none" 或缺失）+ 有 stroke → 'stroke'
         │        存在可见 fill 且无 stroke → 'fill'（给出提醒：填充图标不吃 Stroke width）
         └─ 7. 产出 IconNode[] + warnings + 原始元信息
```

### 4.1 必须处理的 Figma 特殊情况

| 情况 | 处理 |
|---|---|
| `<g transform="translate(…)">` / `matrix(…)` / `rotate(…)` / `scale(…)` | 自写解析器（`translate` 支持空格/逗号分隔），`DOMMatrix` 累乘；弧先转三次贝塞尔再变换（仿射变换下贝塞尔是精确的，弧不是） |
| `clip-path="url(#clip0)"` + `<clipPath>` | 丢弃剪裁并给警告（真需要剪裁的图标极少；误留会让图标"缺一块"更糟） |
| 子元素各自带 `fill="#1B1A16"` 或 `stroke="#000"` | 归一化时**剥掉颜色与描边宽度**，统一由 `<svg>` 根 + 设置驱动，否则 Color 控件失效 |
| 渐变 / `<defs><linearGradient>` | 不支持，丢弃填充给警告（图标库是单色体系） |
| `fill-rule="evenodd"` | 保留（镂空图标需要） |
| `vector-effect="non-scaling-stroke"` | 剥掉 |
| 画在 24 里但实际 20×20（Figma frame 留白） | `getBBox` 自动居中放大到 21 见方，视觉大小统一 |
| 一个 frame 里多个不相干图元（多图标） | 一期按"一个 SVG = 一个图标"处理；元素数 > 60 时警告"可能包含多个图标" |

### 4.2 输出约定

- 只输出 `path / circle / rect / line`，属性白名单：`d`、`cx/cy/r`、`x/y/width/height/rx`、`x1/y1/x2/y2`、`fill-rule`。其余全部丢弃（体积 & 安全）。
- 路径统一 `M/L/C/Z` 绝对坐标，数字按 `formatNumber` 的规则（3 位小数、无尾零）。
- 生成成品代码直接复用 `makeSvg(nodes, { color, size, strokeWidth })`，因此审阅页里看到的代码 == 复制出来的代码 == 下载的文件内容。

### 4.3 校验与限额

- 文件 ≤ 256 KB；图元 ≤ 200 个；路径点数 ≤ 4000。
- 归一化后若包围盒退化（`w` 或 `h` 为 0）→ 判为"空图标"，拒绝保存。
- 识别并拒绝：纯位图 `<image>`、只有文字、只有 `<defs>`。

---

## 5. 审阅页 `/import`

### 5.1 布局

沿用现有三栏壳（`AppHeader` + 左侧设置栏 + 中/右内容），中间换成审阅区、右侧换成表单，做到"和图标库是同一个产品"：

```
┌ topbar ────────────────────────────────────────────────┐
│ ┌──────────────┐  ┌─────────────────────────────────┐  │
│ │ 预览舞台      │  │ 名称  [house-2          ]        │  │
│ │ · 240px 大图  │  │ 分类  [自定义 ▾][+ 新建]         │  │
│ │ · 56px 卡片   │  │ 描边  ● line / ○ fill           │  │
│ │ · 24/32/48   │  │ 警告  ⚠ 已忽略 2 个 <clipPath>   │  │
│ │              │  │ ───────────────────────────────  │  │
│ │              │  │ SVG 代码（等宽 11px，可滚动）     │  │
│ └──────────────┘  └─────────────────────────────────┘  │
│                     [取消]                  [保存图标]  │
└────────────────────────────────────────────────────────┘
```

- 预览必须先在**真实卡片**（`.tile` 56px、12px 圆角）里看一遍：导入图标最常见的翻车是"单看很大、进卡片就糊/出界"。
- 大图使用棋盘格背景（复用预览面板的 `background-image` 网格），方便看描边细节。
- 三档尺寸用同一份节点渲染，只改 `--icon-size`，不重新解析。
- 名称输入框实时做唯一性校验，重复时提示并给出建议名（`house-2`）。
- 保存按钮在"名称为空 / 名称冲突 / 无图元"时禁用。

### 5.2 组件拆分

```
src/views/ImportView.vue                 // 页面骨架 + 保存/取消
src/components/import/ImportStage.vue    // 大图 + 卡片 + 三档尺寸
src/components/import/ImportForm.vue     // 名称/分类/描边/警告
src/components/import/ImportDropzone.vue // 空状态 + 拖拽区
src/components/SvgCodeBlock.vue          // 抽出：预览面板与审阅页共用代码块
```

`IconPreviewPanel.vue` 里现有的代码块样式（`.code-panel` / `.code-scroll`）直接抽成 `SvgCodeBlock`，两边引用，避免第二套代码样式。

### 5.3 入口改造

- `IconPreviewPanel.vue` 的 Upload 动作：不再当场 `addCustomIcon`，改为 `importStore.startFromFile()` → `router.push('/import')`。
- `App.vue` 挂两个全局监听（在 `onMounted` / `onBeforeUnmount`）：
  - `useSvgPaste()`：`document.addEventListener('paste')`。
  - 拖拽：`dragover` 时全屏虚线遮罩，`drop` 后取第一个 `.svg` 文件。
- Figma 粘贴取值顺序：`clipboardData.getData('text/plain')` → 若不含 `<svg`，再从 `text/html` 里正则取第一个 `<svg…</svg>`。

---

## 6. 自定义分类与图标管理

### 6.1 侧栏

- `anchorItems` = `All` + 内置分类 + 分隔线 + 自定义分类 + `+ New category`。
- 自定义分类行支持：双击重命名、右键（或 hover 出现的 `…`）删除（删除时图标移入"未分类"而不是一起删）。
- 计数：`All` 计数 = `ICON_LIBRARY.length + customIcons.length`；自定义分类按归属计数。

### 6.2 图标管理

自定义图标卡片在 `IconTile` 上加 `is-custom` 标记，hover 时右上角出现一个小 `…`，菜单：

- Rename / Move to… / Delete / Copy SVG

删除要二次确认；批量选择这期不做。

### 6.3 搜索

`allIcons` 已经是 `[...customIcons, ...ICON_LIBRARY]`，`searchIcons()` 自动覆盖；只需把 `searchText` 补上分类名与别名（`name + ' ' + categoryLabel + ' ' + aliases`）。

---

## 7. 渲染适配（fill 模式）

现有卡片是"全站统一描边"：

```css
.tile :deep(svg) {
  stroke: var(--icon-color, currentColor);
  stroke-width: var(--icon-stroke, 2);
}
```

填充型图标需要：

```css
.tile.is-fill :deep(svg) {
  fill: var(--icon-color, currentColor);
  stroke: none;
}
```

- 网格 `gridStyle` 增加 `--icon-fill` 不必要——用 `.tile.is-fill` 就够了。
- `makeSvg` 增加 `paint` 参数：`fill` 图标输出 `fill="{color}" stroke="none"`，代码框与下载保持一致。
- Stroke width 滑块对 `fill` 图标无效：审阅页里给出说明，图标库侧不额外提示（避免噪音）。

---

## 8. 安全

- `DOMParser` 不执行脚本，但仍要**剥掉** `<script>`、`<foreignObject>`、`on*` 事件、`href="javascript:"`——这些节点会被序列化进成品代码、也可能被粘贴的 HTML 带进来。
- 禁止 `v-html`：预览一律走 `IconGlyph`（只渲染解析后的节点数组）。
- 只保留属性白名单（见 4.2），其余一律丢弃。

---

## 9. 文件改动清单

| 文件 | 动作 |
|---|---|
| `src/types/icon.ts` | 扩展 `LibraryIcon.custom`，新增 `IconPaint` / `CustomCategoryId` / `CustomCategory` |
| `src/data/icon-categories.ts` | `CategoryId` 放宽为内置 + `custom:` 前缀 |
| `src/utils/svg-import.ts` | **新增**：解析 + 清洗 + 变换 + 归一化 |
| `src/utils/svg-matrix.ts` | **新增**：transform 解析、矩阵乘法、弧→三次贝塞尔、椭圆→贝塞尔 |
| `src/utils/custom-library-storage.ts` | **新增**：版本化读写 + 迁移 + 配额保护 |
| `src/stores/import.ts` | **新增**：草稿（nodes / warnings / name / paint / source） |
| `src/stores/library.ts` | 自定义分类 CRUD、`customIcons` 持久化、`sections`/`categories` 合并、`renameCustomIcon` / `deleteCustomIcon` / `moveCustomIcon` |
| `src/views/ImportView.vue` | **新增**：审阅页 |
| `src/components/import/*.vue` | **新增**：舞台 / 表单 / 空状态 |
| `src/components/SvgCodeBlock.vue` | **新增**：从预览面板抽出的代码块 |
| `src/components/IconPreviewPanel.vue` | Upload 改为进入审阅页；代码块换用 `SvgCodeBlock` |
| `src/components/IconTile.vue` | `is-fill` / `is-custom` 样式 + 自定义图标菜单 |
| `src/views/LibraryView.vue` | `gridStyle` 增加 paint 相关变量（若采用 CSS 方案） |
| `src/composables/useSvgPaste.ts` | **新增**：全局粘贴 |
| `src/App.vue` | 挂粘贴 / 拖拽监听 + 全屏拖拽遮罩 |
| `src/router/index.ts` | 新增 `/import` |
| `src/styles/main.css` | 拖拽遮罩 / 空状态等通用样式 |
| `scripts/fixtures/*.svg` | **新增**：Figma 导出样本（描边型、填充型、带 g/transform、带 clipPath、多图标） |

---

## 10. 分阶段

| 阶段 | 内容 | 产出 |
|---|---|---|
| **P1 管线** | `svg-import.ts` + `svg-matrix.ts` + fixtures 回归 | 能把 Figma 导出的 SVG 稳定转成 24 网格 `IconNode`，并给出 warnings |
| **P2 审阅页** | `/import` + 预览 / 命名 / 代码 / 保存（先入内存） | 完整走通"导入 → 看 → 存"，替换现在的玩具上传 |
| **P3 持久化 + 分类** | `custom-library-storage` + 自定义分类 CRUD + 侧栏分组 | 刷新不丢、可归类、计数正确 |
| **P4 管理** | 重命名 / 换分类 / 删除 / 菜单 / 搜索补全 | 自定义图标与内置图标同等可用 |
| **P5 打磨** | 拖拽遮罩、批量导入、导出/导入备份 JSON、`fill` 模式细节 | 完整闭环 |

验收口径（每阶段都跑）：`vue-tsc --noEmit`、`vite build`，以及 CDP 实测——用 fixtures 里 5 个代表性 SVG 各走一遍 UI，检查卡片内视觉尺寸、代码输出、刷新后仍在、`All` 计数正确。

---

## 11. 风险与对策

| 风险 | 对策 |
|---|---|
| Figma 导出的坐标精度/变换太刁钻，归一化后走形 | 先跑 fixtures 回归；几何变换一律在 `parsePath` 的绝对命令上做，弧提前转贝塞尔；对每个样本做 24/56px 双档目检 |
| 用户期望"粘贴就能用"，但拿到的其实是填充型图标，Color 改了没反应 | 审阅页显式标注 `line / fill`，并说明 fill 图标不受 Stroke width 影响；给"转为线框"留 TODO |
| `localStorage` 被清理 / 隐私模式 | 读出失败降级为空库 + 内存模式；提供"导出备份 JSON"作为兜底（P5） |
| 自定义图标混进 `All` 打乱视觉节奏 | 默认置顶并允许排序（P5），至少用 `is-custom` 标记区分 |
| 名称冲突导致选中错乱 | 保存前强校验唯一性；读取时若发现重名，自动追加后缀并记录 |

---

## 12. 待确认（实施前需要拍板）

1. **分类模型**：自定义图标是"只能进自建分类"，还是也能挂到内置分类（比如把自绘图标丢进 `Buildings`）？我倾向后者（`categoryId` 允许内置 id），但侧栏要能同时显示"内置分类里的自定义图标"。
2. **存储位置**：纯浏览器本地（localStorage/IndexedDB）够用，还是要"写进仓库/可导出 JSON 分享"？如果要跨机器同步，必须走导出文件。
3. **填充型图标**：允许保存并按 fill 渲染（Color 有效、Stroke 无效），还是强制"只收线框图标"（填充型直接拒绝 + 提示改用描边导出）？
4. **审阅页形态**：独立路由 `/import`（我推荐，可刷新、可深链），还是右侧面板内联弹层？
5. **批量**：是否需要一次粘贴/拖入多个 SVG（Figma 多选导出）？P5 再做还是第一期就要？
6. **入口**：除了预览面板的 Upload，是否要"窗口任意处粘贴 / 拖拽"和侧栏分类区一个 `+`？我建议两者都留，但可以后置。

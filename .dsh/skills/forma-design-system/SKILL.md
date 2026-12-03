---
name: forma-design-system
description: Use when building, reviewing, or extending the UI of the Forma icon-library app in this repository. Holds the settled design tokens (paper palette, accent, type scale, 4px spacing), the fixed layout and scroll model, and the component rules for the header, left sidebar (color / stroke / size / category anchors / preview panel) and the icon library grid, plus the interaction and code-map conventions this project follows.
---

# Forma 设计规范

Forma 是一个「安静、纸感、线条图标」的图标库。基调是米白纸面 + 墨色线条，只有一个暖橙色作为强调色；留白克制、对齐严格，所有间距与字号都落在统一刻度上。

本文件是**唯一的设计事实来源**。改 UI 前先读它；改完如果规范变了，回来更新它，而不是让代码与文档分叉。

## 1. 颜色

定义在 `src/styles/main.css` 的 `:root`，组件里只用变量，不写死色值。

| Token | 值 | 用途 |
|---|---|---|
| `--paper` | `#f7f5ef` | 页面底色 |
| `--paper-card` | `#fcfbf7` | 卡片、输入框、按钮底 |
| `--paper-raised` | `#fffefa` | 浮起层（选色弹层、聚焦输入） |
| `--ink` | `#1b1a16` | 主文字、选中态深色、黑色按钮 |
| `--muted` | `#807c71` | 次级文字：属性值、数量、tag、未选中锚点 |
| `--line` | `#e3ddd1` | 常规描边、预览网格线、分隔 |
| `--line-strong` | `#cbc5b8` | 强描边、选中色环、hover 环 |
| `--accent` | `#ff5a36` | 唯一强调色：选中锚点文字、字标圆点、聚焦环 |
| `--cream` | `#f8f5ed` | 深色底上的文字 |
| `--hover-fill` | `rgba(27, 26, 22, 0.045)` | 悬浮底色、预览底 |

规则：

- 次级信息一律用 `--muted` **纯色**，不要用 `opacity` 压淡文字。
- 深色填充只用 `--ink`；强调只用 `--accent`，且不用于大面积背景。
- 悬浮底色统一是 `--hover-fill`，不另造灰色。

## 2. 字体

```css
--font-ui: "Inter Variable", "Inter", -apple-system, BlinkMacSystemFont, sans-serif,
  "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
--font-serif: "Instrument Serif", Georgia, serif;   /* 仅字标 Forma. */
--font-mono: "SFMono-Regular", ui-monospace, "Cascadia Mono", Menlo, monospace;
```

字号阶梯（只允许偶数，10px 为下限，全部走 token）：

| Token | 值 | 用途 |
|---|---|---|
| `--text-caption` | 10px | 极弱信息（tooltip、快捷键角标） |
| `--text-small` | 12px | 标签、属性值、数量、tag、按钮小字、代码 |
| `--text-body` | 14px | 正文、导航标签、搜索框、区块标题 |
| `--text-title` | 16px | 图标库分区标题 |
| `--text-heading` | 20px | 预览里的图标大名称 |

- 标题类文字用 `font-weight: 600`（区块小标题）或 `500`（分区大标题、名称），正文 400，锚点 450。
- 字标 `Forma.` 固定 `--font-serif` 斜体 30px，圆点用 `--accent`，不受阶梯约束。
- 不要出现 9 / 9.5 / 11 / 12.5 / 13 这类字号。

## 3. 间距

**4px 栅格**：默认至少是 4 的倍数；只有极小的缝隙允许 2px（如锚点行间隔、名称与 tag 之间）。**不允许奇数，也不允许 10。**

常用值：`2 / 4 / 8 / 12 / 16 / 20 / 24 / 32 / 56`。

- 组件内部小间隔 8，块与块之间 24，页面级留白 56（底部）。
- 需要「占位高度」时用固定高度的包裹层（如 20px 的标题行、24px 的名称行），不要靠 `line-height` 撑。

**尺寸一律含边框（border-box）**：口头说的任何尺寸——卡片、色块、按钮、预览框、输入框——都包含 border。1px 边框占掉尺寸里的 1px，所以「24 图标 + 16 内边距 ×2 = 56px 卡片」对应 `padding: 15px`（1px 边框 + 15px padding = 外沿到内容 16px），**不要写 `padding: 16px` 把卡片撑成 58px**。4px 栅格约束的是「外沿到内容的视觉距离」，不是 CSS padding 的数值本身。

## 4. 布局与滚动模型

```
topbar (sticky, 64px)
workspace (grid: var(--sidebar-width) | minmax(0,1fr), max-width 1680, padding 0 24, gap 32)
  left-sidebar (sticky, top 64, height 100vh-64, 内部 flex 不整栏滚动)
  library-main (页面滚动本身)
```

```css
--sidebar-width: 256px;   /* 6 × 36px 色块 + 5 × 8px 间隙算出来的 */
--workspace-gap: 32px;
--workspace-padding: 24px;
--workspace-min: 1024px;
--workspace-max: 1680px;
```

滚动规则：

- **页面只滚图标库**，滚动条在浏览器最右侧，且是自绘 overlay（`useOverlayScrollbar`）：无轨道、无箭头、**不占布局宽度**（`html { scrollbar-width: none }`）。
- 左栏里只有分类列表是弹性区（`flex: 1 1 auto`），**不显示任何滚动条**；它有一个下限：`min-height: calc(6 * 32px + 5 * 2px)`（6 行分类 + 行间 2px 缝隙），任何窗口高度下都至少完整露出 6 个分类。
- 预览区**永不缩小**（固定满宽正方形）；当视口矮到「预览 + 6 行分类」放不下时，左栏整列改为滚动（同样隐藏滚动条），而不是压缩预览。高屏（约 ≥1080px 高）下左栏无需滚动。
- 右栏已取消，预览/复制/下载都在左栏底部固定。

## 5. 组件规范

### 顶部栏

- 高度 64，`position: sticky; top: 0`，底色 `rgba(252,251,247,0.94)` + `backdrop-filter: blur(14px)` + 1px 极淡下边线（`box-shadow: 0 1px 0 rgba(27,26,22,.05)`）。
- 三栏网格 `1fr auto 1fr`：品牌靠左（与版心左缘对齐）、导航标签整体居中、搜索靠右。
- 导航标签：`Icons / Guide / Resource / MCP / Fonts`，14px / 500，`height: 100%` 撑满，左右 `padding: 0 12px`；当前项 `--ink`，其余 `--muted`。
- 搜索：胶囊，宽 260、高 36，右侧与内容区右边缘对齐；`/` 聚焦，`Esc` 清空。

### 左栏四段

顺序固定：**Color / Stroke width / Size / Categories**，段间距 24。

- 段标题 `.control-head`：高 **20px**，flex 居中；文字 14px / 600 / `--ink`；右侧属性值 12px `--muted`。
- Color：6 列 × 36px 色圈，内部 24px 色块居中，间距 8；自定义色块打开自绘选色弹层（色相条 + 明度面板 + 吸管），选中环 `--line-strong`、hover 环 `--line`。
- Stroke width：0.5–3px、步进 0.25；Size：16–72px、步进 4。
- 滑块：容器高 **20px**；可视轨道 2px、左右各内缩 8px（= 滑块半径，两端正好落到圆心）；滑块圆点 **16px**、1.5px `--ink` 描边；hover 用内阴影环而不是缩放（缩放会溢出并触发滚动条）。
- Categories：标题行只有 `Categories` 文字，**不带总数**；列表第一行是 `All`（全库总数），其后是各分类。

### 锚点

- 行高固定 **32px**，文字与数字垂直居中；默认无背景、名称贴左边界、数字贴右边界，颜色都是 `--muted`。
- hover：整行满宽背景 `--hover-fill`，**内容**内缩 8px，文字转 `--ink`。
- 选中：文字与数字转 `--accent`，**不加背景、不加竖线**。
- 交互：点击立刻定位（无平滑滚动），分区顶部落到导航栏下边缘（`scroll-margin-top: 64px`）；手动滚动图标库时锚点自动跟随，选中项在列表内自动滚入可视区。

### 预览区（左栏底部）

- 网格：满宽正方形（`width: 100%`，**任何窗口高度都不缩小**，没有短屏降级尺寸），`border: 1px solid var(--line)`，圆角 8，**透明底**；内部 24×24 参考线由 SVG 画，只画 1…23 这些内部线，四条边只有 border，**线与边框不能重叠成双线**；线色 `rgba(27,26,22,.08)`、`vector-effect: non-scaling-stroke` 保证恒 1px。
- 名称区 `.preview-meta`：`padding: 16px 0 20px`，两行间隔 2px。
  - 名称：20px / 500 / `--ink`，放在 24px 高的包裹层里，超长省略；后面跟一个 **24×24** 的复制按钮（图标 14px），**hover 名称行才出现**，点击只复制图标名，成功后变对勾 1.4s。
  - tag：12px `--muted`，当前由图标所属分类名占位。
- 按钮：Copy / Download 两颗胶囊，高 36、`border-radius: 999px`、14px / 500，各带 14px 图标（复制 / 下载）。**不再有 toast**。

### 图标库

- **All 模式**：整库一张连续网格，无任何分区标题；容器顶部留 24px。
- **分类模式**：所有分区都渲染，并显示分区标题；顶部**不再额外加 24px**，这段留白由标题自身的 `padding-top` 承担。
  - 分区标题：16px / 500 / `--ink`，外包 20px 高容器，`padding: 24px 0 16px 8px`（左内缩 8），**右侧不显示数量**；分区之间不额外加 `margin`。
- 网格：`repeat(auto-fill, minmax(calc(var(--icon-size) + 32px), 1fr))`，gap 12。最小轨道 = 图标 + 外沿 16×2（含边框）；卡片 `padding: 15px` + 1px 边框，即图标到卡片外沿正好 16，24 图标时最小卡片 56。
- 卡片会随 `1fr` 拉伸铺满行（同一行右侧不留空档），但**里面的 svg 尺寸固定为 `var(--icon-size)`，不随卡片拉伸、不缩放**；卡片是正方形（`aspect-ratio: 1`），图标居中。
- 搜索：命中时切成扁平网格，锚点失效；有搜索词时点锚点会先清空搜索再定位。

## 6. 交互与状态

- 悬浮：浅灰底 `--hover-fill` + 文字转 `--ink`；按下/选中用 `--ink` 或 `--accent`，不要发明第三种高亮。
- 聚焦：统一 `outline: 2px solid var(--accent)`，`outline-offset` 2–3px。
- 反馈：复制/下载**只用按钮自身状态**（图标对勾 + 文案变化），不弹 toast。
- 过渡：颜色/背景 140–160ms ease，位移类 180–220ms `cubic-bezier(0.2, 0.8, 0.2, 1)`；`prefers-reduced-motion` 下全部关闭。

## 7. 代码地图

| 位置 | 职责 |
|---|---|
| `src/styles/main.css` | tokens（颜色/字体/字号/布局变量）、全局重置、字体栈 |
| `src/App.vue` | 外壳：顶栏 + 两栏 workspace + 页面 overlay 滚动条 |
| `src/components/AppHeader.vue` | 字标、导航标签、搜索、快捷键 |
| `src/components/LeftSidebar.vue` | 四段控件、色板、滑块、锚点、预览/复制/下载 |
| `src/components/ColorPicker.vue` | 自绘选色弹层（SVG 色相、吸管） |
| `src/components/IconTile.vue` / `IconGlyph.vue` / `UiIcon.vue` | 图标卡片与图标渲染 |
| `src/views/LibraryView.vue` | All 模式 / 分类模式 / 搜索结果三套渲染 + 滚动跟随 |
| `src/stores/library.ts` | `sections`、`allIcons`、`searchResults`、`activeAnchor`、`jumpAt` |
| `src/stores/settings.ts` + `src/constants/settings.ts` | 颜色、描边、尺寸与其进度、梯度常量 |
| `src/composables/useOverlayScrollbar.ts` | 极简 overlay 滚动条（页面用） |
| `src/utils/color.ts` | `hexToHsv` / `hsvToHex` / `contrastOn` |

## 8. 不变量（Do / Don't）

- **Do** 只用 token；新增颜色/字号先加 token 再用。
- **Do** 改间距前先算 4 的倍数，2px 只用于行间微缝。
- **Do** 需要固定高度的地方用包裹层，不靠行高。
- **Don't** 用 `opacity` 表达次级文字；用 `--muted`。
- **Don't** 给分类列表加滚动条；不要让它影响侧栏宽度。
- **Don't** 为了适配矮屏而缩小图标预览网格；缩的应该是分类列表（到 6 行为止，再往下让整列滚动）。
- **Don't** 在分类模式再加一层顶部 24px；也不要给区块加 `margin-top`。
- **Don't** 在预览网格上叠加会与边框重合的外圈线。
- **Don't** 用 `transform: scale` 做滑块 hover（会溢出）。

## 9. 验证

改完 UI 至少跑：`pnpm exec vue-tsc --noEmit`（或 `./node_modules/.bin/vue-tsc.cmd --noEmit`）与 `pnpm build`。视觉核对建议在 1440×900 与 1024 宽各看一次，并确认页面 `documentElement.clientWidth === innerWidth`（滚动条不占宽）。

## 10. 待丰富

- 图标 tag 体系（当前用分类名占位，需真实 tag 数据）。
- 导航标签 `Icons / Guide / Resource / MCP / Fonts` 的页面与路由。
- 空状态、加载态、错误态的视觉规范。
- 响应式（目前最小宽度 1024，尚未定义更窄的降级）。

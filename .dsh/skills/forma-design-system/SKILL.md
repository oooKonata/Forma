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
| `--tooltip-bg` | `#0a0a0a` | 图标悬浮标签底色（对齐 Lucide 的中性黑） |
| `--tooltip-ink` | `#ffffff` | 图标悬浮标签文字 |

规则：

- 次级信息一律用 `--muted` **纯色**，不要用 `opacity` 压淡文字。
- 深色填充只用 `--ink`；强调只用 `--accent`，且不用于大面积背景。
- 悬浮底色统一是 `--hover-fill`，不另造灰色。

## 2. 字体

```css
--font-ui: "Inter Variable", "Inter var experimental", "Inter var", Inter,
  -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Oxygen, Ubuntu,
  Cantarell, "Fira Sans", "Droid Sans", "Helvetica Neue", sans-serif;
--font-serif: "Instrument Serif", Georgia, serif;   /* 仅字标 Forma. */
--font-mono: ui-monospace, "SF Mono", "SFMono-Regular", Menlo, Monaco,
  "Cascadia Mono", Consolas, "Liberation Mono", "Noto Sans Mono",
  "DejaVu Sans Mono", "Roboto Mono", "Courier New", monospace;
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
app-shell (flex column, height 100vh, overflow hidden)
  app-scroll (overflow-x: auto / overflow-y: hidden ← 固定版心唯一的横向出口)
    app-canvas (width: 1416 固定, height 100%, margin 0 auto)
      topbar (sticky, 64px)
      workspace-frame (flex 1)
        workspace (grid: 280 | 808 | 280, padding 0 24)
          left-sidebar   ← 内容 256，右侧 24px gutter 收进自己的滚动区，滑块距线 4px
          library-main   ← 自绘滑块（中栏唯一滚动源）；左右各一条 1px 竖线
          right-sidebar  ← 内容 256，左侧 24px gutter 收进滚动区
```

```css
--sidebar-width: 256px;   /* 6 × 36px 色块 + 5 × 8px 间隙算出来的 */
--workspace-gutter: 24px; /* 每列自己拥有这半边 24px，滑块才能距分隔线 4px */
--workspace-padding: 24px;
--workspace-min: 1024px;
--workspace-max: 1416px;  /* 版心固定宽度：窄于此值横向滚动，三栏不再压缩 */
--library-width: 760px;   /* 1440 视口下中栏实测宽 */
```

滚动规则：

- **页面本身永不滚动**（`.app-shell` 固定 100vh + `overflow: hidden`）。三列各自独立滚动，各自在右缘画一根自绘 overlay 滑块（`OverlayScrollbar.vue`：6px 宽、`right: 2px`、`rgba(27,26,22,.18)`，hover 变 0.3，只在该容器滚动或悬停时淡入，900ms 后淡出）。
- 滑块距分隔线恒为 2px：左栏 thumb 落 308–314（线 316），中栏 1116–1122（线 1124）。做法是列轨道 = `256 + 24`，把 24px gutter 作为滚动容器自己的 padding-right/left，而不是画在外层轨道里。
- 分隔线现在画在中栏的两个边缘（`.library-main::before/::after`，1px `rgba(27,26,22,.05)`），不再用独立 `.workspace-rule` 列。
- 原生滚动条全局隐藏：`.scroll-viewport { scrollbar-width: none }` + `::-webkit-scrollbar { display: none }`。
- 中栏 `.library-viewport` 是锚点定位与自动跟随的唯一滚动源；它经 `provide(libraryScrollKey, () => libraryViewport)` 注入给左侧锚点。
- 右栏整体固定，只有 SVG 代码框内容超出时内部滚动（最小高 256px）。
- `/guide` 页在 `.workspace.is-full` 自己的滚动框里滚，不参与三栏。
- **版心固定 1416px，不再自适应收缩**：窗口 ≥1416 时居中（如 1920 下左右各 252），窄于 1416 时由 .app-scroll 横向滚动（头部与三栏同处一块画布，一起移动，logo 与左栏左缘始终对齐）。中栏恒为 808，图标列数不随窗口变化。窗口宽度断点已全部移除（GuideView.vue 原来的 1180/900 规则也已删掉），窄窗口一律靠横向滚动，内部三栏的纵向滚动不受影响。

## 5. 组件规范

### 顶部栏

- 高度 64，`position: sticky; top: 0`，底色 `rgba(252,251,247,0.94)` + `backdrop-filter: blur(14px)` + 1px 极淡下边线（`box-shadow: 0 1px 0 rgba(27,26,22,.05)`）。
- 三栏网格 `1fr auto 1fr`：品牌靠左（与版心左缘对齐）、导航标签整体居中、搜索靠右。
- 导航标签：`Icons / Guide / Resource / MCP / Fonts`，14px / 500，`height: 100%` 撑满，左右 `padding: 0 12px`；当前项 `--ink`，其余 `--muted`。
- 搜索：胶囊，宽 260、高 36，右侧与内容区右边缘对齐；`/` 聚焦，`Esc` 清空。

### 左栏四段

顺序固定：**Color / Stroke width / Size / Categories**，段间距 24。整列是 `.left-sidebar__scroll` 一个滚动框（`padding: 24px 0 0`），右缘带自绘滑块；`Categories` 标题右侧有一个来源菜单（`Lucide` / `Custom`，目前只切文案，尚未接过滤）。

- 段标题 `.control-head`：高 **20px**，flex 居中；文字 14px / 600 / `--ink`；右侧属性值 12px `--muted`。
- Color：6 列 × 36px 色圈，内部 24px 色块居中，间距 8；自定义色块打开自绘选色弹层（色相条 + 明度面板 + 吸管），选中环 `--line-strong`、hover 环 `--line`。
- Stroke width：0.5–3px、步进 0.25；Size：16–72px、步进 4。
- 滑块：容器高 **20px**；可视轨道 2px、左右各内缩 8px（= 滑块半径，两端正好落到圆心）；滑块圆点 **16px**、1.5px `--ink` 描边；hover 用内阴影环而不是缩放（缩放会溢出并触发滚动条）。
- Categories：标题行只有 `Categories` 文字，**不带总数**；列表第一行是 `All`（全库总数），其后是各分类。

### 锚点

- 行高固定 **32px**，文字与数字垂直居中；默认无背景、名称贴左边界、数字贴右边界，颜色都是 `--muted`。
- hover：整行满宽背景 `--hover-fill`，**内容**内缩 8px，文字转 `--ink`。
- 选中：文字与数字转 `--accent`，**不加背景、不加竖线**。
- 交互：点击立刻定位（无平滑滚动），把分区顶部对到中栏滚动框的顶边（偏移经 `viewport.getBoundingClientRect().top` 现算，不再用 `scroll-margin-top`）；手动滚动图标库时锚点自动跟随，选中项在左侧滚动框内自动滚入可视区。

### 预览区（右栏）

- 右栏 `IconPreviewPanel` 自上而下：预览网格 → 名称/tag → 动作行（Copy / Beautify / Download / Upload）→ SVG 代码框（撑到列底，距页面底 24px）。
- 网格：满宽正方形（1440 视口下 256×256），**高度固定不随窗口压缩**（`flex: 0 0 auto` + `aspect-ratio: 1`）；窗口变矮时只有代码框吸收空间，代码框到 256 下限后整列改为滚动，预览框永不缩水。`border: 1px solid var(--line)`，圆角 12，透明底；24×24 参考线只画 1…23 内部线，线色 `rgba(27,26,22,.08)`、`vector-effect: non-scaling-stroke` 保证恒 1px。
- 名称区 `.preview-meta`：`padding: 16px 0`，两行间隔 4px。
  - 名称：20px / 500 / `--ink`，放在 24px 高的包裹层里，超长省略；后面跟一个 **24×24** 的复制按钮（图标 16px），**hover 名称行才出现**，点击只复制图标名，成功后变对勾 1.4s。
  - tag：12px `--muted`，当前由图标所属分类名占位。
- 动作行 `.preview-actions`：**Copy / Beautify / Download / Upload 四个按钮同一行**，**永远只有一个长胶囊**（`calc(100% - 132px)` = 256 − 3×36 圆形 − 3×8 gap = 124），其余三个是 36px 圆形只有图标；默认第一个（Copy）是长胶囊，鼠标悬浮/键盘聚焦谁谁展开、上一个收回圆形，指针离开整行回到 Copy（`expandedAction` + `pointerenter`/`focus`/`pointerleave`）。**宽度不做动画**（用户明确要求：动画在快速扫过时会抖动，所以 `width`/`padding` 不加 transition，只有颜色类保留 120ms；label 用 `display` 切换）。**点击 Upload 打开选择框时立刻收回圆形，并用 `uploadPickerOpen` 抑制悬浮展开，直到指针真正离开行再恢复**。圆形不响应悬浮描边，展开成胶囊本身就是反馈。高 36、`border-radius: 999px`、14px / 500，图标与文字间距 4px；**强调色跟着长胶囊走**。没有 toast。
- 动作行按钮图标统一 **16px**（`UiIcon :size="16"`），文案全部英文：Copy（复制后 "Copied"）/ Beautify / Download / Upload。预览区标题旁的复制小按钮（24×24）也是 16px，点击后同样换成打勾。
- SVG 代码框 `.code-panel`：与网格同一套描边（1px `--line`、圆角 12）、`margin-top: 24px`、`padding: 12px 10px`、`min-height: 256px`、`flex: 1 1 auto` 吃掉剩余高度；`<pre>` 用 11px `--font-mono` / `--muted` / 行高 1.65，`white-space: pre-wrap` + `overflow-wrap: anywhere`（长 path 必须换行，否则只能横向滚）；内部可滚，带同款自绘滑块。
  - 预览与复制/下载输出同一份格式化文本（`svg` 一行、属性各 2 空格缩进、子元素缩进 2、`>` 独占一行）。代码区用**等宽**字体、11px，不跟随界面的 Inter：字号 11px 时带缩进的 `xmlns` 行 219px，代码框左右 `padding` 取 10px（其余处 12px）后内容宽 234px，放得下、不会在行首空格后断出空行；只有超长的 `path d` 值会自然换行。`--font-mono` 栈首位是 `ui-monospace`（系统等宽），Windows 上落到 **Consolas**，与 VSCode 默认一致。
- Upload 是动作行第四颗；选 `.svg` 后解析出 `[tag, attrs]`（去掉 width/height），作为自定义图标插到列表最前并选中。
- 美化是第二颗（lucide `Sparkles`，文案英文 `Beautify`，`title="Beautify with AI"`）：**AI 美化还没接**，`beautifyIcon()` 目前只做空守卫（选中图标才可点），后续把图标送去重描后替换的是这个入口。

### 悬浮标签（tooltip）

- 参照 Lucide：`--tooltip-bg` 黑底、`--tooltip-ink` 白字；高 **24px**、左右 `padding: 0 8px`、圆角 **6px**、字号 12px / 字重 500、**行高 24px 让文字在 24px 块里垂直居中**（不靠 flex 微调）。
- 字体走 `--font-ui`；出现在目标下方 8px，水平居中并夹取 8px 视口边距；**下方放不下时翻到上方**（`showIconTooltip` 里的 `roomBelow` 判断）。
- 出现即淡入 + 从 96% 放大到 100%（`translate(-50%, 2px) scale(0.96)` → `translate(-50%, 0) scale(1)`，160ms `cubic-bezier(0.2,0.8,0.2,1)`），不做上下位移的大动画。
- **全站只有这一块黑板**：图标卡片走 `iconTooltip.ts` + `IconTooltip.vue`；所有带原生 `title` 的可交互控件（动作行四颗按钮、标题旁复制、来源菜单、色块、导航标签、清空搜索、取色器…）由 `src/composables/hoverTip.ts` 在 `pointerover` 时接管——把 `title` 暂存到 `dataset.hoverTip` 并移除（避免浏览器自带气泡），复用同一个 `showIconTooltip`；离开/点击/滚动时还原 `title`。图标卡片（`.tile`）有自己的 tooltip，`hoverTip` 跳过它们。

### 图标库

- **All 模式**：整库一张连续网格，无任何分区标题；容器顶部留 24px。
- **分类模式**：所有分区都渲染，并显示分区标题；顶部**不再额外加 24px**，这段留白由标题自身的 `padding-top` 承担。
  - 分区标题：16px / 500 / `--ink`，外包 20px 高容器，`padding: 24px 0 16px 8px`（左内缩 8），**右侧不显示数量**；分区之间不额外加 `margin`。
- 网格：`repeat(auto-fill, minmax(calc(var(--icon-size) + 32px), 1fr))`，gap 12。最小轨道 = 图标 + 外沿 16×2（含边框）；卡片 `padding: 15px` + 1px 边框，即图标到卡片外沿正好 16，24 图标时最小卡片 56。
- 卡片会随 `1fr` 拉伸铺满行（同一行右侧不留空档），但**里面的 svg 尺寸固定为 `var(--icon-size)`，不随卡片拉伸、不缩放**；卡片是正方形（`aspect-ratio: 1`），圆角 12，图标居中。
- 搜索：命中时切成扁平网格，锚点失效；有搜索词时点锚点会先清空搜索再定位。

## 6. 交互与状态

- 悬浮：浅灰底 `--hover-fill` + 文字转 `--ink`；按下/选中用 `--ink` 或 `--accent`，不要发明第三种高亮。
- 聚焦：统一 `outline: 2px solid var(--accent)`，`outline-offset` 2–3px。
- 反馈：复制/下载**只用按钮自身状态**（图标对勾 + 文案变化），不弹 toast。
- 过渡：颜色/背景 140–160ms ease，位移类 180–220ms `cubic-bezier(0.2, 0.8, 0.2, 1)`；`prefers-reduced-motion` 下全部关闭。

## 7. 代码地图

| 位置 | 职责 |
|---|---|
| `src/styles/main.css` | tokens（颜色/字体/字号/布局变量）、全局重置、字体栈、`.scroll-viewport` 隐藏原生滚动条 |
| `src/App.vue` | 外壳：顶栏 + 三栏 workspace（左 / 中滚动框 / 右）+ 中栏边缘竖线 + guide 框 |
| `src/components/OverlayScrollbar.vue` | 每列一体的 overlay 滑块（`target` 传入滚动容器） |
| `src/composables/scrollTarget.ts` | `libraryScrollKey` 注入键 + `useLibraryScroll()`，让左栏锚点找到中栏滚动源 |
| `src/components/AppHeader.vue` | 字标、导航标签、搜索、快捷键 |
| `src/components/LeftSidebar.vue` | 四段控件、色板、滑块、来源菜单、锚点 |
| `src/components/RightSidebar.vue` | 右栏外壳（固定高度 + 自绘滑块） |
| `src/components/IconPreviewPanel.vue` | 预览网格、名称/tag、Copy/Download、SVG 代码框、Upload |
| `src/components/ColorPicker.vue` | 自绘选色弹层（SVG 色相、吸管） |
| `src/components/IconTile.vue` / `IconGlyph.vue` / `UiIcon.vue` | 图标卡片、图标渲染、悬浮标签 |
| `src/composables/iconTooltip.ts` + `IconTooltip.vue` | 图标悬浮标签的位置与样式 |
| `src/views/LibraryView.vue` | All / 分类 / 搜索三套渲染 + 中栏滚动跟随 |
| `src/stores/library.ts` | `sections`、`customIcons`、`allIcons`、`searchResults`、`activeAnchor`、`addCustomIcon` |
| `src/stores/settings.ts` + `src/constants/settings.ts` | 颜色、描边、尺寸与其进度、梯度常量 |
| `src/utils/color.ts` / `src/utils/svg.ts` | `hexToHsv`/`hsvToHex`/`contrastOn`；`makeSvg` 序列化 |

## 8. 不变量（Do / Don't）

- **Do** 只用 token；新增颜色/字号先加 token 再用。
- **Do** 改间距前先算 4 的倍数，2px 只用于行间微缝。
- **Do** 需要固定高度的地方用包裹层，不靠行高。
- **Don't** 用 `opacity` 表达次级文字；用 `--muted`。
- **Don't** 让整页滚动：三个滚动区各自只允许一个滚动源，滑块必须画在它自己的容器里。
- **Don't** 给分类列表加滚动条；它跟着整列的自绘滑块走，不要影响侧栏宽度。
- **Don't** 为了适配矮屏缩小预览网格；缩的应该是代码框（到 256px 为止）。
- **Don't** 在分类模式再加一层顶部 24px；也不要给区块加 `margin-top`。
- **Don't** 在预览网格上叠加会与边框重合的外圈线。
- **Don't** 用 `transform: scale` 做滑块 hover（会溢出）。

## 9. 验证

改完 UI 至少跑：`pnpm exec vue-tsc --noEmit`（或 `./node_modules/.bin/vue-tsc.cmd --noEmit`）与 `pnpm build`。视觉核对建议在 1440×1000、1024×900 与 1440×760 各看一次，确认 `documentElement.clientWidth === innerWidth` 且 `documentElement.scrollHeight === innerHeight`（页面不滚、三列各自滚）。

## 10. 待丰富

- 图标 tag 体系（当前用分类名占位，需真实 tag 数据）。
- 导航标签 `Icons / Guide / Resource / MCP / Fonts` 的页面与路由。
- 空状态、加载态、错误态的视觉规范。
- 响应式（目前最小宽度 1024，尚未定义更窄的降级）。

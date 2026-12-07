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
  topbar (height 65 = 64 内容 + 1 边线；整条通栏上色，内容按版心宽度居中)
  app-scroll (flex 1, overflow-x: auto / overflow-y: hidden ← 固定版心唯一的横向出口)
    app-canvas (width: 1416 固定, height 100%, margin 0 auto)
      workspace-frame (flex 1)
        workspace (grid: 280 | 808 | 280, padding 0 24)
          left-sidebar   ← 内容 256，右侧 24px gutter 收进自己的滚动区，滑块距线 4px
          library-main   ← 自绘滑块（中栏唯一滚动源）；左右各一条 1px 竖线
          right-sidebar  ← 内容 256，左侧 24px gutter 收进滚动区
```

顶栏是**独立的一行**，在 `.app-scroll` 之外，所以内容永远不会滚到它下面——也就不需要 backdrop-filter 或 z-index 遮挡。顶栏底边线直接是 `border-bottom`，永不被卡片盖住。

```css
--sidebar-width: 256px;   /* 6 × 36px 色块 + 5 × 8px 间隙算出来的 */
--workspace-gutter: 24px; /* 每列自己拥有这半边 24px，滑块才能距分隔线 4px */
--workspace-padding: 24px;
--workspace-min: 1024px;
--workspace-max: 1416px;  /* 版心固定宽度：窄于此值横向滚动，三栏不再压缩 */
--library-width: 808px;   /* 固定版心下的中栏宽度 */
```

滚动规则：

- **页面本身永不滚动**（`.app-shell` 固定 100vh + `overflow: hidden`）。三列各自独立滚动，各自在右缘画一根自绘 overlay 滑块（`OverlayScrollbar.vue`：6px 宽、`right: 2px`、`rgba(27,26,22,.18)`，hover 变 0.3，只在该容器滚动或悬停时淡入，900ms 后淡出）。
- 滑块距分隔线恒为 2px：左栏 thumb 落 308–314（线 316），中栏 1116–1122（线 1124）。做法是列轨道 = `256 + 24`，把 24px gutter 作为滚动容器自己的 padding-right/left，而不是画在外层轨道里。
- 分隔线现在画在中栏的两个边缘（`.library-main::before/::after`，1px `rgba(27,26,22,.05)`），不再用独立 `.workspace-rule` 列。
- 原生滚动条全局隐藏：`.scroll-viewport { scrollbar-width: none }` + `::-webkit-scrollbar { display: none }`。
- 中栏 `.library-viewport` 是锚点定位与自动跟随的唯一滚动源；它经 `provide(libraryScrollKey, () => libraryViewport)` 注入给左侧锚点。
- 右栏整体固定，**不再显示 SVG 代码框**（用户要求首页去掉代码预览）；内容只有预览网格 / 名称 / tag / 动作行。
- `/guide` 页在 `.workspace.is-full` 自己的滚动框里滚，不参与三栏。
- **整页视图（`/guide`、`/import`、`/design`、`/skill`）的滑块贴在窗口右缘**：`OverlayScrollbar` 传 `fixed`（`position: fixed; top: 65px; right: 0; bottom: 0`），仍是 6px 宽、距边 2px 的同一根 thumb；因为整页横跨版心，滑块属于窗口而不是某一列。三栏视图不传 `fixed`，滑块留在各自列右缘。
- **整页底部必须留 24px**：`.workspace.is-full` 用 `align-items: start` + 子页 `min-height: 100%`，让页面按内容长高；页面自己写 `padding-bottom: 24px`。若让 grid 把页面拉到滚动口高度（`align-items: stretch`），这 24px 会落在盒子内部，内容看起来贴底。
- **版心固定 1416px，不再自适应收缩**：窗口 ≥1416 时居中（如 1920 下左右各 252），窄于 1416 时由 .app-scroll 横向滚动。中栏恒为 808，图标列数不随窗口变化。窗口宽度断点已全部移除（GuideView.vue 原来的 1180/900 规则也已删掉），窄窗口一律靠横向滚动，内部三栏的纵向滚动不受影响。
- 横向滚动时顶栏内容用 `--canvas-shift`（= `-scroller.scrollLeft`）跟随画布，保证搜索框与右栏永远对齐；顶栏背景与边线本身通栏不动。

## 5. 组件规范

### 控件尺寸（36 / 14 / 16）

所有「可点可输入」的控件共用一个尺寸，不允许各页各写一套：

- 搜索胶囊固定 **256px 宽**、右缘贴版心右边缘（`justify-self: end`）。
- **高度 36px**（含 1px 边框）：按钮、输入框、下拉、分段控件外框、搜索胶囊。分段控件的内段落 = 36 − 2×3(padding) − 2×1(border) = **28px**。
- **文字 14px**：按钮、输入框、下拉、分段控件内部文字统一 `var(--text-body)`，不再出现 13px。
- **图标 16px**：控件内图标一律 16（含搜索框放大镜、按钮图标、`+` 号）；唯一例外是输入框内的清除 `×`（14px）。
- 圆角：**嵌套递减**——外层卡片 / 面板 12，其内部的框（预览框、代码框、提示条）8，最内层的小件（菜单行、色块、标签）6；胶囊按钮 / 搜索 999。设计规范页与审视页都按这个层级走，不要再出现 10 / 16 这类中间值。
- 下拉交互：菜单收起后**触发按钮必须回到常规态**——点选、点外部都调 `close(false)`（`blur()`，不留焦点环、描边回到 `--line`），只有 `Esc` 关闭才 `close(true)` 回焦给键盘用户。
- 内边距：胶囊按钮 `0 15px`（**含 1px 边框后视觉 16px**），输入框 / 下拉 `0 7px 0 11px`（**含 1px 边框后左侧 12、右侧 8**；下拉右侧留 32 给箭头），搜索 `0 7px 0 11px`。
- 状态：**焦点环只画在按钮与滑块上**（`button:focus-visible`、`input[type='range']:focus-visible` → 2px `--accent`、`outline-offset: 3px`）；文字控件不画外框（`label:focus-within` 曾让整块字段变红框）。输入框底色一律 `--paper-card`（`--paper` 的灰底等于「禁用」语义，不要用）；空值只用 placeholder 提示，不标红；只有**重名**才 `.is-invalid`（`--accent` 边框 + 12px 提示），空名时保存按钮禁用即可。
- **悬浮态 = 聚焦态**：搜索框、输入框、下拉在 `:hover` 时直接套用聚焦样式（`border-color: --line-strong`、`background: --paper-raised`、`box-shadow: 0 0 0 3px rgba(27,26,22,.04)`），**不再单独做 hover 边框**；光标按组件给（文本输入 `text`，下拉 / 按钮 `pointer`）。

### 顶部栏

- 独立一行：`.topbar` 高 **65px**（64 内容 + 1 边线），`flex: 0 0 auto`、`overflow: hidden`、通栏底色 `rgba(252,251,247,.94)`、`border-bottom: 1px solid rgba(27,26,22,.05)`；**没有** sticky / backdrop-filter / box-shadow。
- 内容宽度引用版心：`.topbar-inner` `width: var(--workspace-max)`、`margin: 0 auto`、`padding: 0 var(--workspace-padding)`、`height: 64px`；窄窗口横向滚动时用 `transform: translateX(var(--canvas-shift))` 跟着画布一起位移（`App.vue` 的 `@scroll` 同步）。
- 三栏网格 `1fr minmax(280px,380px) 1fr`：品牌靠左（与版心左缘对齐）、搜索居中、导航标签在右侧。
- 导航标签：`Icons / Guide / Design / Skill / Resource / MCP / Fonts`，14px / 500，`height: 100%` 撑满，左右 `padding: 0 12px`；当前项 `--ink`，其余 `--muted`。
- 搜索：胶囊，宽 260、高 36，右侧与内容区右边缘对齐；`/` 聚焦，`Esc` 清空。

### 左栏四段

顺序固定：**Color / Stroke width / Size / Categories**，段间距 24。整列是 `.left-sidebar__scroll` 一个滚动框（`padding: 24px 0 0`），右缘带自绘滑块；`Categories` 标题右侧是**库切换器**（`.source-menu`，`padding: 4px` / 圆角 8 / 内行圆角 6）：列出内置库 `Lucide` / `Custom` 与所有自建库，选中即切库（切库时锚点回 `All`、搜索清空、自动选首个图标）；菜单内**不再提供「New library」**（新建库只在审视页 `/import` 的 Library 字段里做），自建库行 hover 时右侧出现铅笔（`.source-rename`）进入行内改名。**库就是"大分类"**：分类与图标都归属某个库。**只有 `Lucide` 是内置库**（45 个 shipped 分类、不可改名/删除，但可以往里导入自定义图标）；**没有 `Custom` 默认库**——用户库 id 形如 `lib:brand`，在审视页 Library 的 `+` 里按需创建。**空库不允许存在**：库只有在持有图标时才会保留（`pruneEmptyLibraries()` 在图标变化、以及进入库页时执行），新建后没用上的库会自动消失；删掉最后一个图标时库连同分类一起删除，活动库回落到 `Lucide`。

- 段标题 `.control-head`：高 **20px**，flex 居中；文字 14px / 600 / `--ink`；右侧属性值 12px `--muted`。
- Color：6 列 × 36px 色圈，内部 24px 色块居中，间距 8；自定义色块打开自绘选色弹层（色相条 + 明度面板 + 吸管），选中环 `--line-strong`、hover 环 `--line`。
- Stroke width：0.5–3px、步进 0.25；Size：16–72px、步进 4。
- 滑块：容器高 **20px**；可视轨道 2px、左右各内缩 8px（= 滑块半径，两端正好落到圆心）；滑块圆点 **16px**、1.5px `--ink` 描边；hover 用内阴影环而不是缩放（缩放会溢出并触发滚动条）。
- Categories：标题行只有 `Categories` 文字，**不带总数**；列表第一行是 `All`（全库总数），其后是各分类，自定义分类排在 Lucide 分类之后。
  - **分类只做展示**：首页侧栏没有「新建分类」入口（用户要求），新建分类只在审视页的 Category 字段 `+` 里做。
- **空分类不存在**：分类只在其持有图标时存在。`pruneEmptyCategories()` 在 store 初始化（`watch(customIcons, …, { immediate: true })`）与 `setActiveLibrary` 时运行，按 `customIcons` 的 `categoryId` 集合过滤 `customCategories`；侧栏 `categories` 再按 `count > 0` 过滤一层。初始化末尾会 `pruneEmptyCategories()` + `writeStore()` 把清理结果写回 localStorage（否则内存干净、存储里仍留着旧分类）。
  - 自定义分类行 hover 时右侧的计数淡出、原位换成 `×` 删除按钮（22×22、圆角 6）；**只剩最后一个分类时删除无效**，图标会在删除时迁移到剩下的第一个分类。删除只作用于当前库。

### 锚点

- 行高固定 **32px**，文字与数字垂直居中；默认无背景、名称贴左边界、数字贴右边界，颜色都是 `--muted`。
- hover：整行满宽背景 `--hover-fill`，**内容**内缩 8px，文字转 `--ink`。
- 选中：文字与数字转 `--accent`，**不加背景、不加竖线**。
- 交互：点击立刻定位（无平滑滚动），把分区顶部对到中栏滚动框的顶边（偏移经 `viewport.getBoundingClientRect().top` 现算，不再用 `scroll-margin-top`）；手动滚动图标库时锚点自动跟随，选中项在左侧滚动框内自动滚入可视区。

### 预览区（右栏）

- 右栏 `IconPreviewPanel` 自上而下：预览网格 → 名称/tag（自定义图标**双击名称可改名**，Enter 提交、Esc 取消）→ 动作行（Copy / Download / Beautify / Delete）→ 固定底部 Upload。**没有代码框，也没有检查器 / 尺寸梯**（曾做过 Details + Sizes，用户要求去掉）。
- **选中项跟随库**：初始加载与 `setActiveLibrary` 都把 `selectedName` 设成该库的第一个图标（`firstIconName(id)`，自定义图标排在库列表最前），所以切库后右栏预览不会空着。
- 网格：满宽正方形（1440 视口下 256×256），**高度固定不随窗口压缩**（`flex: 0 0 auto` + `aspect-ratio: 1`）；窗口变矮时只有代码框吸收空间，代码框到 256 下限后整列改为滚动，预览框永不缩水。`border: 1px solid var(--line)`，圆角 12，透明底；24×24 参考线只画 1…23 内部线，线色 `rgba(27,26,22,.08)`、`vector-effect: non-scaling-stroke` 保证恒 1px。参考网格已抽成共享组件 **`IconLattice.vue`**（右栏预览与导入页复用，`cells` 可调）。
- 名称区 `.preview-meta`：`padding: 16px 0`，两行间隔 4px。
  - 名称：20px / 500 / `--ink`，放在 24px 高的包裹层里，超长省略；后面跟一个 **24×24** 的复制按钮（图标 16px），**hover 名称行才出现**，点击只复制图标名，成功后变对勾 1.4s。
  - tag：12px `--muted`，显示图标所属分类名（自建库图标显示库内分类名）。
- 动作行 `.preview-actions`：**四颗一行** —— Copy / Download / Beautify / Delete，**永远只有一个长胶囊**（`width: calc(100% - 132px)` = 256 − 3×36 圆 − 3×8 gap = 124），其余三颗是 36px 圆形只有图标。默认 Copy 展开；鼠标悬浮/键盘聚焦谁谁展开、指针离开整行回到 Copy（`expandedAction` + `pointerenter`/`focus`/`pointerleave`/`focusout`）。展开时宽度 `170ms cubic-bezier(0.2, 0.8, 0.2, 1)`、label 用 `max-width`/`margin-left`/`opacity` 同步过渡、容器 `overflow: hidden`；**两个方向都做 170ms 过渡，内容始终整体居中**（`justify-content: center`、无 padding）。让「居中 + 不回弹」同时成立的关键是**把 label 的展开宽度量出来**：`expandAction(action, event)` 先用 `Range.getBoundingClientRect()` 量出文字宽度写到按钮的 `--label-max`，`.is-expanded .action-label { max-width: var(--label-max, 140px) }`；胶囊宽度、label 的 `max-width`、4px 的 `margin-left` 用同一条 170ms 贝塞尔曲线，三者等比收缩 → 图标只在 34 → 10 之间单调内收，既不会溢出被推到最左，也不会被重新居中而回弹。：胶囊直接落成圆、图标一步到位，不再有 label 挤压造成的回弹。颜色 120ms。**Copy 恒为 accent 胶囊**（不随展开项变色）。高 36、`border-radius: 999px`、14 / 500、图标 16；**收起时 `gap: 0`**，**展开时才加 `gap: 4px`**；`.action-label` 带 `flex: 0 1 auto; min-width: 0` 只收缩、不溢出；没有 toast。
- 动作行图标统一 **16px**（`UiIcon :size="16"`），文案全英文：Copy（复制后 "Copied"）/ Download；Beautify 是圆形，只有图标没有文案。预览区标题旁的复制小按钮（24×24）也是 16px，点击后同样换成打勾。
- SVG 代码框 `.code-panel`：抽成了独立组件 `SvgCodeBlock`（**只有审视页在用**，`--code-min-height: 320px`；首页右栏已不显示代码）。与网格同一套描边（1px `--line`、圆角 12）、`margin-top: 24px`、`padding: 12px`、`flex: 1 1 auto` 吃掉剩余高度；`<pre>` 用 `var(--code-font-size, 11px)` 的 `--font-mono` / `--muted` / 行高 1.65（审视页 `--code-font-size: 14px`），`white-space: pre-wrap` + `overflow-wrap: anywhere`（长 path 必须换行，否则只能横向滚）；内部可滚，带同款自绘滑块。
  - 预览与复制/下载输出同一份格式化文本（`svg` 一行、属性各 2 空格缩进、子元素缩进 2、`>` 独占一行）。代码区用**等宽**字体、不跟随界面的 Inter：审视页 14px（列宽 958，随便放）；只有超长的 `path d` 值会自然换行。`tab-size: 2`，生成器只输出 2 空格缩进。`--font-mono` 栈首位是 `ui-monospace`（系统等宽），Windows 上落到 **Consolas**，与 VSCode 默认一致。
- **上传入口独立**：右栏底部固定页脚 `.right-sidebar__footer`（`flex: 0 0 auto; margin-left: var(--workspace-gutter); padding: 24px 0`，左右 0 → 按钮与预览框同宽 256），按钮 `.upload-button`（100% 宽、36 高、ghost 胶囊、16px `Upload` 图标 + `Upload icon`）`input.click()` 拉起文件框 → `importSvg` 预解析 → 写入 import store → **跳 `/import` 审阅页**（解析失败就在按钮下方 `.upload-error` 提示，不跳转）。**没有拖拽/粘贴落地页**：`/import` 只渲染审阅态，直接访问而没有草稿时 `router.replace` 回图标库。
- 美化是第三颗（圆形，lucide `Sparkles`，`title="Beautify with AI"`）：**AI 美化还没接**，`beautifyIcon()` 目前只做空守卫（选中图标才可点）。
- 删除是第四颗（`Trash2`，圆形）：**只有导入的图标可删**（`selectedIcon.custom` 存在才可点，内置图标 `disabled` + `title="Only imported icons can be deleted"`），点击 `library.deleteCustomIcon(name)` 后自动选中下一个图标。
### 悬浮标签（tooltip）

- 参照 Lucide：`--tooltip-bg` 黑底、`--tooltip-ink` 白字；高 **24px**、左右 `padding: 0 8px`、圆角 **6px**、字号 12px / 字重 500、**行高 24px 让文字在 24px 块里垂直居中**（不靠 flex 微调）。
- 字体走 `--font-ui`；出现在目标下方 8px，水平居中并夹取 8px 视口边距；**下方放不下时翻到上方**（`showIconTooltip` 里的 `roomBelow` 判断）。
- 出现即淡入 + 从 96% 放大到 100%（`translate(-50%, 2px) scale(0.96)` → `translate(-50%, 0) scale(1)`，160ms `cubic-bezier(0.2,0.8,0.2,1)`），不做上下位移的大动画。
- **全站只有这一块黑板**：图标卡片走 `iconTooltip.ts` + `IconTooltip.vue`；所有带原生 `title` 的可交互控件（动作行四颗按钮、标题旁复制、来源菜单、色块、导航标签、清空搜索、取色器…）由 `src/composables/hoverTip.ts` 在 `pointerover` 时接管——把 `title` 暂存到 `dataset.hoverTip` 并移除（避免浏览器自带气泡），复用同一个 `showIconTooltip`；离开/点击/滚动时还原 `title`。图标卡片（`.tile`）有自己的 tooltip，`hoverTip` 跳过它们。

### 导入图标（`/import`）

- 入口三处：预览区 Upload 胶囊、全局拖拽 `.svg` 文件、全局粘贴 SVG 文本（`installSvgCapture`，跳过输入框/contenteditable）；三条路径都进 `/import` 审阅页。
- 布局：**占满版心**（`.import-page` 左右 `padding: 0`，内容直接对齐 `.workspace` 的内边缘 = 首页左右栏的轨道 36 / 1404；上下 `24px`）；顶部只有标题（无返回按钮，Esc 仍可取消）；**没有空态拖拽区**（用户要求去掉），页面只在有草稿时渲染。有草稿后是**左窄右宽**两栏 `386px minmax(0, 1fr)`、gap 24：左卡 `.panel-form` 自上而下是 **336 预览框**（= 24 × 14，`width: 100%`、`padding: 8px`、内含 `IconLattice` 的 24 网格、glyph 铺满与 viewBox 1:1）、warnings，然后是 **Name / Library / Category** 三个字段（**字段宽 = 预览框宽 = 336**，`+` 新建按钮移到字段标题行右侧的 `.field-add`），底部 **Cancel / Save 两等分**占满一行（`.form-actions` grid `1fr 1fr`、gap 8，**都不带图标**）；右列直接就是代码框本身（`SvgCodeBlock` 的 `.code-panel`，不再套一层 `.panel`），与左卡等高、圆角 12。1440×1000 下整页 1000 高、无需滚动。**没有 Paint 分段**（颜色模式沿用解析结果 `paint = draft.paint`），也**没有 meta 信息块**。
- 解析：只保留 `path / circle / ellipse / rect / line / polyline / polygon`，其余（text、渐变、clipPath、mask、image…）丢弃并汇总 warning；`transform` 逐层累积、弧线转三次贝塞尔、整体包围盒缩放到 21 见方并居中到 (12,12)；轴对齐时保留基元，否则一律转 path。填充图形自动判定为 Fill 且不再画描边。归一化目标框是 **20 单位**（24 − 2×2），叠加共享的 2 描边后外缘落在 22，与 Lucide 的视觉体量一致。
- 名称校验：保存前按**所属库**查重（slug 规范化后比较），重名时输入框报 `“x” already exists in <库名>.` 并禁用保存；`addCustomIcon` 也返回 `{ ok: false, reason: "duplicate" }` 兜底（**不再自动加 `-2` 后缀**）。
- 保存：写进所选库的分类（该库无分类时自动建 `My icons`），持久化到 `localStorage["forma.customLibrary.v2"]`（250ms 防抖、4MB 上限；v1 数据自动迁移到 `custom` 库）。
- Library 下拉**包含 Lucide**：内置集也可以写入自定义图标（`iconsOf("lucide")` 返回内置 + 自定义），默认目标是当前库。
- Category 的**第一项固定是 All**（`value: ""`）：选中 All 时 `categoryId` 记为 `null`，图标只出现在该库的 All 里，不会为了一个图标新建分类。
- 快捷键：`Esc` 取消、`⌘/Ctrl + Enter` 保存。

### 图标库

- **All 模式**：整库一张连续网格，无任何分区标题；容器顶部留 24px。
- **分类模式**：所有分区都渲染，并显示分区标题；顶部**不再额外加 24px**，这段留白由标题自身的 `padding-top` 承担。
  - 分区标题：16px / 500 / `--ink`，外包 20px 高容器，`padding: 24px 0 16px 8px`（左内缩 8），**右侧不显示数量**；分区之间不额外加 `margin`。
- 网格：`repeat(auto-fill, minmax(calc(var(--icon-size) + 32px), 1fr))`，gap 12。最小轨道 = 图标 + 外沿 16×2（含边框）；卡片 `padding: 15px` + 1px 边框，即图标到卡片外沿正好 16，24 图标时最小卡片 56。
- **搜索无结果页**（`src/components/EmptySearch.vue`，复刻 lucide.dev 的 `NoResults.vue`）：居中一列 —— **一只**动物图标 96px、`stroke-width: 1`、`--ink`，鼠标在图标**左半边**时 `rotateY(180deg)` 掉头朝左、右半边朝右（window 上监听 `mousemove`，`clientX < rect.left + rect.width/2`，**没有过渡动画**，瞬切）。下面只有三样：标题 `No results for “query”`（24px / 500 / 1.35 / margin-top 24）、动物专属谐音文案（14px `--muted` / margin-top 8）、`Clear search & try again`（accent 胶囊 36 高、`0 16px`、hover `--accent-press`，margin-top 24）。**没有分隔线、没有 fine print、没有第二个按钮**（用户明确删掉）。动物池只有 lucide 那 6 只（bird / squirrel / rabbit / fish / turtle / rat），每次挂载随机一只，`sessionStorage['forma.emptyCritter']` 排除上一次。- **新图标提示点**：导入的图标在库列表里**排在内置图标之前**（`iconsOf('lucide')` = 自定义 + `ICON_LIBRARY`，分组视图同理），卡片右上角 4px `--accent` 圆点（opacity .55、距边 7px）只亮**一次**——`custom.isNew` 由 `addCustomIcon` 置 true 并持久化，`LibraryView` 挂载/切库时把带 `isNew` 的图标名收集进 `newNames` 立刻调 `markIconsSeen()` 清标记，所以再进库（含刷新）就不再有圆点。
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
| `src/components/OverlayScrollbar.vue` | overlay 滑块（`target` 传入滚动容器；`fixed` 时贴窗口右缘，供整页视图用） |
| `src/composables/scrollTarget.ts` | `libraryScrollKey` 注入键 + `useLibraryScroll()`，让左栏锚点找到中栏滚动源 |
| `src/components/AppHeader.vue` | 字标、导航标签、搜索、快捷键 |
| `src/components/LeftSidebar.vue` | 四段控件、色板、滑块、库切换器（切库/改名）、锚点、自定义分类删除 |
| `src/components/RightSidebar.vue` | 右栏外壳（固定高度 + 自绘滑块） |
| `src/components/IconPreviewPanel.vue` | 预览网格、名称/tag、Copy/Download 长胶囊 + Beautify 圆形（无代码框、无上传） |
| `src/components/ColorPicker.vue` | 自绘选色弹层（SVG 色相、吸管） |
| `src/components/IconTile.vue` / `IconGlyph.vue` / `UiIcon.vue` | 图标卡片、图标渲染、悬浮标签 |
| `src/composables/iconTooltip.ts` + `IconTooltip.vue` | 图标悬浮标签的位置与样式 |
| `src/views/LibraryView.vue` | All / 分类 / 搜索三套渲染 + 中栏滚动跟随 |
| `src/stores/library.ts` | 库（`libraries` / `activeLibraryId` / `createLibrary` / `renameLibrary`）、按库过滤的 `sections`、分类增删改、`isNameTaken`、`addCustomIcon`（返回结果对象） |
| `src/stores/import.ts` | 导入草稿（`loadFromText` / `clear`）与解析错误 |
| `src/utils/svg-import.ts` + `svg-matrix.ts` | SVG → 24 网格节点的解析管线（变换累积、弧转贝塞尔、包围盒归一化、paint 判定） |
| `src/utils/custom-library-storage.ts` | 自定义库 v2 的 localStorage 读写、v1 迁移与校验 |
| `src/composables/svgCapture.ts` | 全局拖拽/粘贴 SVG 的捕获与释放 |
| `src/components/SvgCodeBlock.vue` | 代码框（描边/圆角/最小高/等宽 11px/自绘滑块） |
| `src/views/DesignView.vue` | `/design` 规范页：色板、字阶、间距、圆角、控件、图标、组件、布局，全部用活 token 渲染 |
| src/views/ImportView.vue | `/import` 审阅页（占满版心的 stage + 表单 + 拖拽/粘贴） |
| `src/views/SkillView.vue` + `src/utils/markdown.ts` | `/skill` 设计规范阅读页：`?raw` 读入 SKILL.md，极简 markdown 渲染 + 侧边目录 |
| `src/stores/settings.ts` + `src/constants/settings.ts` | 颜色、描边、尺寸与其进度、梯度常量 |
| `src/utils/color.ts` / `src/utils/svg.ts` | `hexToHsv`/`hsvToHex`/`contrastOn`；`makeSvg` 序列化 |

## 8. 不变量（Do / Don't）

- **Do** 只用 token；新增颜色/字号先加 token 再用。
- **Do** 改间距前先算 4 的倍数，2px 只用于行间微缝。
- **Do** 需要固定高度的地方用包裹层，不靠行高。
- **Don't** 用 `opacity` 表达次级文字；用 `--muted`。
- **Don't** 让整页滚动：三个滚动区各自只允许一个滚动源，滑块必须画在它自己的容器里；整页视图的滑块一律 `fixed` 到窗口右缘。
- **Do** 整页视图底部留 24px，并让页面按内容长高（`align-items: start`），别让 grid 把它拉到滚动口高度。
- **Don't** 给分类列表加滚动条；它跟着整列的自绘滑块走，不要影响侧栏宽度。
- **Don't** 为了适配矮屏缩小预览网格；缩的应该是代码框（到 256px 为止）。
- **Don't** 在分类模式再加一层顶部 24px；也不要给区块加 `margin-top`。
- **Don't** 在预览网格上叠加会与边框重合的外圈线。
- **Don't** 用 `transform: scale` 做滑块 hover（会溢出）。
- **Don't** 让自定义分类被删到一个不剩：`deleteCategory` 在只剩一个时返回 `false`，删除前先把图标迁到剩余分类。
- **Don't** 给填充型（`paint === 'fill'`）图标再叠描边：渲染时 `stroke: none`，导出时根节点只写 `fill`。
- **Don't** 让同一库内出现重名图标：名称唯一性按库判定（`isNameTaken`），导入页先校验再保存，store 兜底拒绝。
- **Don't** 把导入页做窄：它是全宽审阅页，左右留白只跟随 `--workspace-gutter`。

## 9. 验证

改完 UI 至少跑：`pnpm exec vue-tsc --noEmit`（或 `./node_modules/.bin/vue-tsc.cmd --noEmit`）与 `pnpm build`。视觉核对建议在 1440×1000、1024×900 与 1440×760 各看一次，确认 `documentElement.clientWidth === innerWidth` 且 `documentElement.scrollHeight === innerHeight`（页面不滚、三列各自滚）。

## 10. 待丰富

- 图标 tag 体系（当前用分类名占位，需真实 tag 数据）。
- 导航标签里 `Skill` 已有 `/skill`（读 SKILL.md 渲染）；`Resource / MCP / Fonts` 仍是占位。
- 空状态、加载态、错误态的视觉规范。
- 响应式（目前最小宽度 1024，尚未定义更窄的降级）。
- 自定义图标与分类的批量管理（重命名/移动/批删 UI，目前只有分类级增删）。
- 图标 tag 体系与 AI 美化入口（`Beautify` 仍是空守卫）。




## 11. 控件与间距速查（2026-12 定稿）

| 元素 | 高度 | 内边距 | 圆角 | 文字 |
| --- | --- | --- | --- | --- |
| 输入 / 下拉 | 36 | `0 7px 0 11px`（含边框左 12 / 右 8，下拉右侧留 32 给箭头） | 8 | 14 / 450 |
| 下拉菜单 | —（宽 = 字段宽） | 4，距字段底 4px | 8（内行 6） | 14 / 450 |
| 按钮（主 / 次 / 幽灵 / 图标） | 36 | `0 15px`（+1px 边框 = 视觉 16；图标按钮 0，固定 36 方） | 999 | 14 / 500 |
| 分段控件 | 36 外框 / 28 内段 | 3 外 4 内 | 999 / 999 | 14 / 500 |
| 菜单行 | 32 | `0 8px` | 8 | 14 / 450 |
| 分类行 / 锚点行 | 32 | `0 9px` | 8 | 14 / 450（计数 10px tabular） |
| 图标卡片 | 56 | — | 12 | 图标 24 |
| 面板 / 面板内框 | 最小 256 | 12 | 12（内层 8） | — |

- 图标尺寸四档：16（按钮、搜索）/ 20（分类行）/ 24（卡片、预览默认）/ 32（大预览）。
- 间距只用 2 的倍数：2 / 4 / 8 / 12 / 16 / 24 / 32 / 56。
- 每张卡片内边距 14；卡片到卡片 12；区块之间 32；分栏间距 56（280 | 808 | 280）。
- 可交互的文字位置一律 14/450 起，标题 16/500，说明 12。
- 详版可视化：`/design`（Design 标签页），所有样板直接读 `var(--token)`，改 token 即改规范。























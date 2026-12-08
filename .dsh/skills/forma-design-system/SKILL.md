---
name: forma-design-system
description: Use when building, reviewing, or extending the UI of the Forma icon-library app in this repository. Holds the settled design tokens (paper palette, accent, type scale, 4px spacing), the fixed layout and scroll model, and the component rules for the header, left sidebar (color / stroke / size / category anchors / preview panel), the icon library grid and the /import review page, plus the interaction and code-map conventions this project follows.
---

# Forma 设计规范

Forma 是一个「安静、纸感、线条图标」的图标库。基调是米白纸面 + 墨色线条，只有一个暖橙色作为强调色；留白克制、对齐严格，所有间距与字号都落在统一刻度上。

本文件是**唯一的设计事实来源**。改 UI 前先读它；改完如果规范变了，回来更新它，而不是让代码与文档分叉。

当前页面清单：

| 路由 | 页面 | 形态 |
|---|---|---|
| `/` | 图标库首页 | 三栏（左控件 / 中图标网格 / 右预览），三列各自滚动 |
| `/import` | 审视图标 | 整页两栏（左表单 / 右代码），有草稿才渲染 |
| `/design` | 设计规范 | 整页单栏，图文活样板（本文件的视觉版） |
| `/skill` | 设计规范阅读 | 整页单栏，读本文件 + 侧目录 |
| `/games` | 小游戏 | 整页单栏，独立于图标库 |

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
| `--accent` | `#ff5a36` | 唯一强调色：选中锚点文字、字标圆点、主按钮、聚焦环 |
| `--accent-press` | `#ef4a25` | 主按钮 hover / 按下 |
| `--cream` | `#f8f5ed` | 强调色上的文字 |
| `--hover-fill` | `rgba(27, 26, 22, 0.045)` | 悬浮底色、锚点 hover |
| `--tooltip-bg` | `#0a0a0a` | 图标悬浮标签底色（对齐 Lucide 的中性黑） |
| `--tooltip-ink` | `#ffffff` | 图标悬浮标签文字 |

规则：

- 次级信息一律用 `--muted` **纯色**，不要用 `opacity` 压淡文字。
- 深色填充只用 `--ink`；强调只用 `--accent`，且不用于大面积背景。
- 悬浮底色统一是 `--hover-fill`，不另造灰色。
- 滚动滑块不是 token：`rgba(27,26,22,.18)`，hover 提到 `.3`。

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
| `--text-caption` | 10px | 极弱信息（tooltip、快捷键角标、分类计数） |
| `--text-small` | 12px | 字段标签、属性值、tag、锚点名、按钮小字 |
| `--text-body` | 14px | 正文、导航标签、搜索框、控件、区块标题 |
| `--text-title` | 16px | 图标库分区标题 |
| `--text-heading` | 20px | 预览里的图标大名称 |

- 阶梯之外只有两种：整页标题 **24px / 550**（审视图标、空状态标题），规范页大标题 **44px**（Instrument Serif）。
- 标题类文字用 `font-weight: 600`（区块小标题）或 `500`（分区大标题、名称），正文 400，锚点 450。
- 字标 `Forma.` 固定 `--font-serif` 斜体 30px，圆点用 `--accent`，不受阶梯约束。
- 不要出现 9 / 9.5 / 11 / 12.5 / 13 这类字号。

## 3. 间距

**4px 栅格**：默认至少是 4 的倍数；只有极小的缝隙允许 2px（如锚点行间隔、名称与 tag 之间）。**不允许奇数，也不允许 10。**

常用值：`2 / 4 / 8 / 12 / 16 / 20 / 24 / 32 / 56`。

- 组件内部小间隔 8，块与块之间 24，页面级留白 56（底部）。
- 需要「占位高度」时用固定高度的包裹层（如 20px 的标题行、24px 的名称行），不要靠 `line-height` 撑。
- 面板内边距 **24**（`.panel`）；面板内的小框（预览框、代码框）**8**；字段与字段之间 **16**。

**尺寸一律含边框（border-box）**：口头说的任何尺寸——卡片、色块、按钮、预览框、输入框——都包含 border。1px 边框占掉尺寸里的 1px，所以「24 图标 + 16 内边距 ×2 = 56px 卡片」对应 `padding: 15px`（1px 边框 + 15px padding = 外沿到内容 16px），**不要写 `padding: 16px` 把卡片撑成 58px**。4px 栅格约束的是「外沿到内容的视觉距离」，不是 CSS padding 的数值本身。
- 例外：图标库卡片现在是 **56 × 56 固定盒 + 24px 字形居中**，不再走「图标 + padding」公式，见 §5 图标库。

## 4. 布局与滚动模型

```
app-shell (flex column, height 100vh, overflow hidden)
  topbar (height 65 = 64 内容 + 1 边线；整条通栏上色，内容按版心宽度居中)
  app-scroll (flex 1, overflow-x: auto / overflow-y: hidden ← 固定版心唯一的横向出口)
    app-canvas (width: 1416 固定, height: 100%, margin 0 auto)
      workspace-frame (flex 1)
        workspace (grid: 280 | 808 | 280, padding 0 24)
          left-sidebar   ← 内容 256，右侧 24px gutter 收进自己的滚动区，滑块距线 4px
          library-main   ← 自绘滑块（中栏唯一滚动源）；左右各一条 1px 竖线
          right-sidebar  ← 内容 256，左侧 24px gutter 收进滚动区
      或 page-frame（整页视图：/import、/design、/skill、/games）
```

顶栏是**独立的一行**，在 `.app-scroll` 之外，所以内容永远不会滚到它下面——也就不需要 backdrop-filter 或 z-index 遮挡。顶栏底边线直接是 `border-bottom`，永不被卡片盖住。

```css
--sidebar-width: 256px;   /* 6 × 36px 色块 + 5 × 8px 间隙算出来的 */
--workspace-gutter: 24px; /* 每列自己拥有这半边 24px，滑块才能距分隔线 4px */
--workspace-padding: 24px;
--workspace-min: 1024px;
--workspace-max: 1416px;  /* 版心固定宽度：窄于此值横向滚动，三栏不再压缩 */
--library-width: 808px;   /* 固定版心下的中栏宽度 = 12 × 56 + 11 × 8 + 24 × 2 */
```

滚动规则：

- **页面本身永不滚动**（`.app-shell` 固定 100vh + `overflow: hidden`）。三列各自独立滚动，各自在右缘画一根自绘 overlay 滑块（`OverlayScrollbar.vue`：6px 宽、`right: 2px`、`rgba(27,26,22,.18)`，hover 变 0.3，只在该容器滚动或悬停时淡入，900ms 后淡出）。
- 滑块距分隔线恒为 2px：左栏 thumb 落 308–314（线 316），中栏 1116–1122（线 1124）。做法是列轨道 = `256 + 24`，把 24px gutter 作为滚动容器自己的 padding-right/left，而不是画在外层轨道里。
- 分隔线现在画在中栏的两个边缘（`.library-main::before/::after`，1px `rgba(27,26,22,.05)`），不再用独立 `.workspace-rule` 列。
- 原生滚动条全局隐藏：`.scroll-viewport { scrollbar-width: none }` + `::-webkit-scrollbar { display: none }`。
- 中栏 `.library-viewport` 是锚点定位与自动跟随的唯一滚动源；它经 `provide(libraryScrollKey, () => libraryViewport)` 注入给左侧锚点。
- 右栏整体固定，**不显示 SVG 代码框**；内容只有预览网格 / 名称 / tag / 动作行 / 固定底部 Upload。
- **整页视图（`/import`、`/design`、`/skill`、`/games`）的滑块贴在窗口右缘**：`OverlayScrollbar` 传 `fixed`（`position: fixed; top: 65px; right: 0; bottom: 0`），仍是 6px 宽、距边 2px 的同一根 thumb；因为整页横跨版心，滑块属于窗口而不是某一列。三栏视图不传 `fixed`，滑块留在各自列右缘。
- **整页底部必须留 24px**：`.workspace.is-full` 用 `align-items: start` + 子页 `min-height: 100%`，让页面按内容长高；页面自己写 `padding-bottom: 24px`。若让 grid 把页面拉到滚动口高度（`align-items: stretch`），这 24px 会落在盒子内部，内容看起来贴底。
- **版心固定 1416px，不再自适应收缩**：窗口 ≥1416 时居中（如 1920 下左右各 252），窄于 1416 时由 .app-scroll 横向滚动。中栏恒为 808（12 列），列数不随窗口变化。窗口宽度断点已全部移除，窄窗口一律靠横向滚动，内部三栏的纵向滚动不受影响。
- 横向滚动时顶栏内容用 `--canvas-shift`（= `-scroller.scrollLeft`）跟随画布，保证搜索框与右栏永远对齐；顶栏背景与边线本身通栏不动。
- 整页视图的 `.page-frame` 内容宽度仍是版心 1416；审视图标页左右不留额外 padding，直接对齐三栏轨道的内边缘。

## 5. 页面与组件

### 顶部栏

- 独立一行：`.topbar` 高 **65px**（64 内容 + 1 边线），`flex: 0 0 auto`、`overflow: hidden`、通栏底色 `rgba(252,251,247,.94)`、`border-bottom: 1px solid rgba(27,26,22,.05)`；**没有** sticky / backdrop-filter / box-shadow。
- 内容宽度引用版心：`.topbar-inner` `width: var(--workspace-max)`、`margin: 0 auto`、`padding: 0 var(--workspace-padding)`、`height: 64px`；窄窗口横向滚动时用 `transform: translateX(var(--canvas-shift))` 跟着画布一起位移（`App.vue` 的 `@scroll` 同步）。
- 三栏网格 `minmax(0,1fr) auto minmax(0,1fr)`：**品牌贴左**（与版心左缘对齐）、**导航居中**（`justify-self: center`，`align-self: stretch` 撑满 64 高）、**搜索贴右**（`justify-self: end`，与内容区右边缘对齐）。
- 导航标签：`Icons / Design / Skill / Games / Resource / MCP / Fonts`，14px / 500，`height: 100%`，左右 `padding: 0 12px`；当前项 `--ink`，其余 `--muted`；`Resource / MCP / Fonts` 是 disabled 的占位（`.is-planned`，`title="… — coming soon"`）。
- 搜索胶囊只出现在首页（`onLibrary`）：宽 **256**、高 36、圆角 999，`padding: 0 7px 0 11px`，左 `Search` 16、右 `/` 角标（18×18）或无关键字时的清除 `X` 14；`/` 聚焦并全选，`Esc` 清空并失焦；hover 与 `focus-within` 同一套（`--line-strong` 边框、`--paper-raised` 底、`0 0 0 3px rgba(27,26,22,.04)` 环）。
- 品牌按钮点击 = 回首页 + 清空筛选 + 滚回顶部（`resetView`）。

### 首页左栏（280 轨道 / 256 内容）

顺序固定：**Color / Stroke width / Size / Categories**，段间距 24。整列是 `.left-sidebar__scroll` 一个滚动框（`padding: 24px 0 0`），右缘带自绘滑块（`padding-right: 24px`）。

- 段标题 `.control-head`：高 **20px**，flex 居中；文字 14px / 600 / `--ink`；右侧属性值 12px `--muted` / tabular。
- Color：6 列 × 36px 色圈，内部 24px 色块居中，间距 8；预设 9 色（墨、暖灰、蓝、紫、橙、土黄、绿、青、洋红）；自定义色块打开自绘选色弹层（色相条 + 明度面板 + 吸管），选中环 `--line-strong`、hover 环 `--line`。
- Stroke width：0.5–3px、步进 0.25；Size：**16–48px**、步进 4（滑块两端落在整档：stroke 最小值 0.5 也会被吸附）。
- 滑块：容器高 **20px**；可视轨道 2px、左右各内缩 8px（= 滑块半径，两端正好落到圆心）；进度条 `--ink` → `--line` 渐变；滑块圆点 **16px**、1.5px `--ink` 描边、底 `--paper-card`；hover 用内阴影环而不是缩放（缩放会溢出并触发滚动条）。
- Categories 标题行右侧是**库切换器**（`.source-trigger` 12px `--muted`、高 20、`ChevronDown` 16；点开 `.source-menu` `padding: 4px`、圆角 8、内行 32 / 圆角 6、`min-width: 148`）。菜单列出内置库 `Lucide` 与所有自建库，选中即切库（锚点回 `All`、搜索清空、自动选首个图标）；菜单内**没有「New library」**（新建库只在 `/import` 的 Library 字段 `+` 里做）；自建库行 hover 时右侧出现铅笔（`.source-rename` 22×22）进入行内改名。
- **库就是"大分类"**：分类与图标都归属某个库。**只有 `Lucide` 是内置库**（45 个 shipped 分类、不可改名/删除，但可以往里导入自定义图标）；**没有 `Custom` 默认库**——用户库 id 形如 `lib:brand`，在 `/import` Library 的 `+` 里按需创建。**空库不允许存在**：库只有在持有图标时才会保留（`pruneEmptyLibraries()` 在图标变化与进入库页时执行），新建后没用上的库会自动消失；删掉最后一个图标时库连同分类一起删除，活动库回落到 `Lucide`。
- Categories：标题行只有 `Categories` 文字，**不带总数**；列表第一行是 `All`（全库总数），其后是各分类，自定义分类排在 Lucide 分类之后。**分类只做展示**：侧栏没有「新建分类」入口，新建分类只在 `/import` 的 Category 字段 `+` 里做。
- **空分类不存在**：分类只在其持有图标时存在。`pruneEmptyCategories()` 在 store 初始化（`watch(customIcons, …, { immediate: true })`）与 `setActiveLibrary` 时运行；侧栏 `categories` 再按 `count > 0` 过滤一层。初始化末尾会 `pruneEmptyCategories()` + `writeStore()` 把清理结果写回 localStorage。
- 自定义分类行 hover 时右侧计数淡出、原位换成 `×` 删除按钮（22×22、圆角 6）；**只剩最后一个分类时删除无效**，图标会在删除时迁移到剩下的第一个分类。删除只作用于当前库。

### 锚点

- 行高固定 **32px**，文字与数字垂直居中；默认无背景、名称贴左边界、数字贴右边界，颜色都是 `--muted`。
- 文字：名称 **12px / 450**（不是 14），计数 **10px / 450**、tabular、`--muted`；hover 时都转 `--ink`/`--accent`。
- hover：整行满宽背景 `--hover-fill`，**内容**内缩 8px（`padding: 0 8px`），圆角 8。
- 选中：文字与数字转 `--accent`，**不加背景、不加竖线**。
- 交互：点击立刻定位（无平滑滚动），把分区顶部对到中栏滚动框的顶边（偏移经 `viewport.getBoundingClientRect().top` 现算，不再用 `scroll-margin-top`）；手动滚动图标库时锚点自动跟随，选中项在左侧滚动框内自动滚入可视区。

### 首页右栏 · 预览面板

- 右栏 `IconPreviewPanel` 自上而下：预览网格 → 名称/tag（自定义图标**双击名称可改名**，Enter 提交、Esc 取消）→ 动作行（Copy / Download / Delete）→ 固定底部 Upload。**没有代码框，也没有检查器 / 尺寸梯**（曾做过 Details + Sizes，用户要求去掉）。
- **选中项跟随库**：初始加载与 `setActiveLibrary` 都把 `selectedName` 设成该库的第一个图标（`firstIconName(id)`，自定义图标排在库列表最前），所以切库后右栏预览不会空着。
- 预览网格：满宽正方形（1440 视口下 256×256），**高度固定不随窗口压缩**（`flex: 0 0 auto` + `aspect-ratio: 1`）；窗口变矮时整列改为滚动，预览框永不缩水。`border: 1px solid var(--line)`，圆角 12，透明底；24×24 参考线只画 1…23 内部线，线色 `rgba(27,26,22,.08)`、`vector-effect: non-scaling-stroke` 保证恒 1px。参考网格抽成共享组件 **`IconLattice.vue`**（右栏预览与导入页复用，`cells` 可调）。
- 预览字形**铺满网格内框**（`IconGlyph` 传 `PREVIEW_SIZE = 96`，但 `.preview-grid > svg { width/height: 100% }` 把它拉到约 254px 见方），填色图标 `is-fill` 时不描边。
- 名称区 `.preview-meta`：`padding: 16px 0`，两行间隔 4px。
  - 名称：**20px / 500 / `--ink`**，放在 24px 高的包裹层里，超长省略；后面跟一个 **24×24** 的复制按钮（图标 16px），**hover 名称行才出现**，点击只复制图标名，成功后变对勾 1.4s。
  - tag：12px `--muted`，显示图标所属分类名（自建库图标显示库内分类名）。
- 动作行 `.preview-actions`：**三颗一行** —— Copy / Download / Delete，**永远只有一个长胶囊**（`width: calc(100% - 88px)` = 256 − 2×36 圆 − 2×8 gap = 168），其余两颗是 36px 圆形。默认 Copy 展开；鼠标悬浮/键盘聚焦谁谁展开、指针离开整行回到 Copy（`expandedAction` + `pointerenter`/`focus`/`pointerleave`/`focusout`）。展开时宽度 `170ms cubic-bezier(0.2, 0.8, 0.2, 1)`、label 用 `max-width`/`margin-left`/`opacity` 同步过渡、容器 `overflow: hidden`；**两个方向都做 170ms 过渡，内容始终整体居中**（`justify-content: center`、无 padding）。让「居中 + 不回弹」同时成立的关键是**把 label 的展开宽度量出来**：`measureLabel(action, beforeExpand)` 先用 `Range.getBoundingClientRect()` 量出文字宽度写到按钮的 `--label-max`，`.is-expanded .action-label { max-width: var(--label-max, 140px) }`；胶囊宽度、label 的 `max-width`、4px 的 `margin-left` 用同一条 170ms 贝塞尔曲线，三者等比收缩 → 图标只在 34 → 10 之间单调内收。颜色 120ms。**Copy 恒为 accent 胶囊**（不随展开项变色）。高 36、`border-radius: 999px`、14 / 500、图标 16；**收起时 `gap: 0`**，**展开时才加 `gap: 4px`**；`.action-label` 带 `flex: 0 1 auto; min-width: 0` 只收缩、不溢出；没有 toast。
- 三颗的语义与图标：Copy（`Copy`，复制后文案 "Copied" + `Check`）、Download（`Download`）、Delete（`Trash2`，**只有导入的图标可删**，内置图标 `disabled` + `title="Only imported icons can be deleted"`）。
- 删除某个自建库的**最后一个图标**时先弹 `ConfirmDialog`（删库会连同分类消失），确认后 `library.deleteCustomIcon(name)` 并自动选中下一个图标；内置库不弹。
- 动作行图标统一 **16px**（`UiIcon :size="16"`），文案全英文；预览区标题旁的复制小按钮（24×24）也是 16px，点击后同样换成打勾。

### 上传入口

- 固定在右栏页脚：`.right-sidebar__footer`（`flex: 0 0 auto; margin-left: var(--workspace-gutter); padding: 24px 0`，左右 0 → 按钮与预览框同宽 256）。
- 按钮 `.upload-button`：100% 宽、36 高、ghost 胶囊（`--paper-card` 底、`--line` 边、999 圆角、`0 15px`），左侧 16px `Upload` 图标 + `Upload icon`。
- 点击 `input.click()` 拉起文件框 → `importSvg` 预解析 → 写入 import store → **跳 `/import` 审阅页**；解析失败就在按钮下方 `.upload-error`（12px `--accent`）提示，不跳转。
- 另有全局拖拽 `.svg` 文件与全局粘贴 SVG 文本（`installSvgCapture`，跳过输入框/contenteditable）两条入口，都进 `/import`。**没有拖拽/粘贴落地页**：`/import` 只渲染审阅态，直接访问而没有草稿时 `router.replace` 回图标库。

### 图标库网格（中栏 808）

- **All 模式**：整库一张连续网格，无任何分区标题；容器顶部留 24px。
- **分类模式**：所有分区都渲染，并显示分区标题；顶部**不再额外加 24px**，这段留白由标题自身的 `padding-top` 承担。
  - 分区标题：**16px / 500 / `--ink`**，外包 20px 高容器，`padding: 24px 0 16px 8px`（左内缩 8），**右侧不显示数量**；分区之间不额外加 `margin`。
- 网格：**固定 12 列**，每列 56px、gap 8（`.icon-grid { grid-template-columns: repeat(12, var(--card-size, 56px)); gap: 8px }`）；808 = 12 × 56 + 11 × 8 + 2 × 24，窗口变宽也不会多出一列。
- 卡片 `.tile`：**56 × 56 固定方盒**（`aspect-ratio: 1`、`overflow: hidden`），圆角 12，底色 `--paper-card`，**常态边框是 1px `--paper-card`**（与底色同色 = 无框），hover 时边框转 `--line-strong`、底色转 `--paper-raised`；选中 `.is-selected` 边框 1px `--accent`。字形居中、尺寸取 `var(--icon-size, 24px)`，**不随卡片缩放**；填充型图标 `is-fill` 时只填不描。
- **新图标提示点**：导入的图标在库列表里**排在内置图标之前**，卡片右上角 4px `--accent` 圆点（opacity .55、距边 7px）只亮**一次**——`custom.isNew` 由 `addCustomIcon` 置 true 并持久化，`LibraryView` 挂载/切库时收集带 `isNew` 的图标名进 `newNames` 并立刻 `markIconsSeen()`，所以再进库（含刷新）就不再有圆点。
- **入场动画**：卡片第一次出现时 `tile-in` 420ms `cubic-bezier(.2,.75,.25,1)`（opacity 0→1、`translateY(4px)`→0、轻微 scale），按 `min(index, 24) × 8ms` 错开；`prefers-reduced-motion` 下关闭。不要给卡片加 hover 缩放。
- 搜索：命中时切成扁平网格（仍是 12 列），锚点失效；有搜索词时点锚点会先清空搜索再定位。
- **空库状态**（自建库还没图标时）：一张虚线大框（1px dashed `--line-strong`、圆角 8、`min-height: 430`），内容居中一列 —— `Upload` 图标 32 / 描边 1.35 / `opacity .55`、"This library is empty"（12px mono、`--muted`）、按钮 `Upload icon`（高 34、`0 14px`、999、`--paper-card` 底、hover 边框 `--ink`）。不是图标卡片，不要混进网格。

### 搜索无结果页

- `src/components/EmptySearch.vue`，复刻 lucide.dev 的 `NoResults.vue`：居中一列 —— **一只**动物图标 96px、`stroke-width: 1`、`--ink`，鼠标在图标**左半边**时 `rotateY(180deg)` 掉头朝左、右半边朝右（window 上监听 `mousemove`，`clientX < rect.left + rect.width/2`，**没有过渡动画**，瞬切）。
- 下面只有三样：标题 `No results for “query”`（24px / 500 / 1.35 / margin-top 24）、动物专属谐音文案（14px `--muted` / margin-top 8）、`Clear search & try again`（accent 胶囊 36 高、`0 16px`、hover `--accent-press`，margin-top 24）。**没有分隔线、没有 fine print、没有第二个按钮**。
- 动物池只有 lucide 那 6 只（bird / squirrel / rabbit / fish / turtle / rat），每次挂载随机一只，`sessionStorage['forma.emptyCritter']` 排除上一次。

### 审视图标页（`/import`）

- 入口三处：预览区 Upload 胶囊、全局拖拽 `.svg` 文件、全局粘贴 SVG 文本；三条路径都进本页。
- 布局：**占满版心**（`.import-page` 左右 `padding: 0`，上下 `24px`，内容直接对齐 `.workspace` 的内边缘 = 首页左右栏的轨道 36 / 1404；gap 24）；顶部只有标题 —— `Review icon`（24px / 550）＋ 一行说明（14px `--muted`、max-width 620）；**无返回按钮**（Esc 仍可取消）；**没有空态拖拽区**，页面只在有草稿时渲染。
- 有草稿后是**左窄右宽**两栏 `386px minmax(0, 1fr)`、gap 24：
  - 左卡 `.panel`：`padding: 24px`、gap 16、1px `--line`、圆角 12、`--paper-card` 底；内容宽 **336**。
  - 自上而下：**336 预览框**（`width: 100%`、`padding: 8px`、`aspect-ratio: 1`、圆角 8、1px `--line`、`--paper-card`，内含 `IconLattice` 的 24 网格，glyph 铺满与 viewBox 1:1）、warnings（12px、`--muted`、浅底提示条）、**Name / Library / Category** 三个字段（**字段宽 = 预览框宽 = 336**；标签 12px `--muted` + 8px 间距；`+` 新建按钮在字段标题行右侧 `.field-add` 20×20，hover `--hover-fill`）。
  - 底部 **Cancel / Save 两等分**占满一行（`.form-actions` grid `1fr 1fr`、gap 8、`margin-top: auto`，都不带图标；短屏 `margin-top: 4px`）。
  - 右列直接就是代码框本身（`SvgCodeBlock` 的 `.code-panel`，不再套一层 `.panel`，描边/底全透明，`--code-font-size: 14px`），与左卡等高、圆角 12。1440×1000 下整页 1000 高、无需滚动。
- 字段：输入框高 36、`padding: 0 7px 0 11px`、圆角 8、`--paper-card` 底、hover/focus 同套（`--line-strong` + `--paper-raised` + 3px 环）；只有重名 `.is-invalid` 才转 `--accent` 边框并给 12px 提示。
- **没有 Paint 分段**（颜色模式沿用解析结果 `paint = draft.paint`），也**没有 meta 信息块**。
- 解析：只保留 `path / circle / ellipse / rect / line / polyline / polygon`，其余（text、渐变、clipPath、mask、image…）丢弃并汇总 warning；`transform` 逐层累积、弧线转三次贝塞尔、整体包围盒缩放到 21 见方并居中到 (12,12)；轴对齐时保留基元，否则一律转 path。填充图形自动判定为 Fill 且不再画描边。归一化目标框是 **20 单位**（24 − 2×2），叠加共享的 2 描边后外缘落在 22，与 Lucide 的视觉体量一致。
- 名称校验：保存前按**所属库**查重（slug 规范化后比较），重名时输入框报 `“x” already exists in <库名>.` 并禁用保存；`addCustomIcon` 也返回 `{ ok: false, reason: "duplicate" }` 兜底（**不自动加 `-2` 后缀**）。
- 保存：写进所选库的分类（该库无分类时自动建 `My icons`），持久化到 `localStorage["forma.customLibrary.v2"]`（250ms 防抖、4MB 上限；v1 数据自动迁移到 `custom` 库）。
- Library 下拉**包含 Lucide**：内置集也可以写入自定义图标（`iconsOf("lucide")` 返回内置 + 自定义），默认目标是当前库。Category 的**第一项固定是 All**（`value: ""`）：选中 All 时 `categoryId` 记为 `null`，图标只出现在该库的 All 里，不会为了一个图标新建分类。
- 快捷键：`Esc` 取消、`⌘/Ctrl + Enter` 保存；右列代码框用 `--font-mono`、14px、行高 1.65、`white-space: pre-wrap` + `overflow-wrap: anywhere`（长 path 必须换行）。

### 设计规范页（`/design`）

- 整页单栏，`.design-page` `padding: 32px 0 24px`、section 间距 64；每节 `.spec-section` = 左侧 200px 固定 rail（编号 01…09、标题、一句说明、`position: sticky; top: 24px`）+ 右侧 1fr 活样板；区块之间一条 1px `--line` 顶线。
- 章节：01 Colour / 02 Type / 03 Spacing / 04 Radius / 05 Controls / 06 Icons / 07 Components / 08 Layout / 09 Review icon。全部样板读 `var(--token)`，改 token 即改规范。
- 本页与 SKILL.md 必须同步：改组件规范时两处一起改，不要只改代码。

## 6. 交互与状态

| 状态 | 样子 |
|---|---|
| 默认 | 卡片/按钮底 `--paper-card`，边 1px `--line`（卡片常态边与底同色 = 无框） |
| hover | 底 `--paper-raised`、边 `--line-strong`；行/锚点用 `--hover-fill` 底 + 文字转 `--ink` |
| focus-visible | 2px `--accent` outline、`outline-offset` 3px；文字控件不画外框，改 `focus-within` 边框 + 3px 环 |
| 选中 | 卡片边 `--accent`；锚点/数值文字 `--accent`，不加背景 |
| 禁用 | `--muted` 文字、无 hover 变化；占位导航带 `title="… — coming soon"` |
| 悬停提示 | 全站一套黑板 tooltip（黑底白字、24 高、圆角 6、12/500） |

- 悬浮：浅灰底 `--hover-fill` + 文字转 `--ink`；按下/选中用 `--ink` 或 `--accent`，不要发明第三种高亮。
- 聚焦：统一 `outline: 2px solid var(--accent)`，`outline-offset` 2–3px。
- 反馈：复制/下载**只用按钮自身状态**（图标对勾 + 文案变化），不弹 toast；删除库/最后一个图标才用 `ConfirmDialog`（`role="dialog"`、遮罩 `rgba(27,26,22,.32)`、12 圆角、Cancel/Delete 两枚 36 高胶囊）。
- 过渡：颜色/背景 140–160ms ease，位移类 180–220ms `cubic-bezier(0.2, 0.8, 0.2, 1)`；卡片入场 420ms 且错峰 8ms；`prefers-reduced-motion` 下全部关闭。
- 快捷键：`/` 聚焦搜索（输入框内不触发）、`Esc` 清空搜索 / 取消导入，`⌘/Ctrl + Enter` 保存导入。

## 7. 代码地图

| 位置 | 职责 |
|---|---|
| `src/styles/main.css` | tokens（颜色/字体/字号/布局变量）、全局重置、字体栈、`.scroll-viewport` 隐藏原生滚动条 |
| `src/App.vue` | 外壳：顶栏 + 三栏 workspace（左 / 中滚动框 / 右）+ 中栏边缘竖线 + 整页 `page-frame` |
| `src/router/index.ts` | `/`、`/import`、`/design`、`/skill`、`/games`；未匹配重定向回首页 |
| `src/components/OverlayScrollbar.vue` | overlay 滑块（`target` 传入滚动容器；`fixed` 时贴窗口右缘，供整页视图用） |
| `src/composables/scrollTarget.ts` | `libraryScrollKey` 注入键 + `useLibraryScroll()`，让左栏锚点找到中栏滚动源 |
| `src/components/AppHeader.vue` | 字标、导航标签（Icons/Design/Skill/Games + 3 个占位）、搜索、快捷键 |
| `src/components/LeftSidebar.vue` | 四段控件、色板、滑块、库切换器（切库/改名）、锚点、自定义分类删除 |
| `src/components/RightSidebar.vue` | 右栏外壳（固定高度 + 自绘滑块）+ 底部 Upload |
| `src/components/IconPreviewPanel.vue` | 预览网格（字形铺满内框）、名称/tag、Copy/Download/Delete 动作行、删除确认 |
| `src/components/ConfirmDialog.vue` | 删除类操作的确认弹层（最后一张卡片/最后一个库） |
| `src/composables/useIconActions.ts` | 复制 SVG/PNG、下载、复制名称、删除图标与选中的下一项 |
| `src/components/ColorPicker.vue` | 自绘选色弹层（SVG 色相、吸管） |
| `src/components/IconTile.vue` / `IconGlyph.vue` / `UiIcon.vue` | 图标卡片（56 盒、入场动画、新点）、字形渲染、界面图标 |
| `src/composables/iconTooltip.ts` + `IconTooltip.vue` | 图标悬浮标签的位置与样式（含 `hoverTip` 接管原生 title） |
| `src/views/LibraryView.vue` | All / 分类 / 搜索 / 空库四种渲染 + 中栏滚动跟随 |
| `src/stores/library.ts` | 库（`libraries` / `activeLibraryId` / `createLibrary` / `renameLibrary`）、按库过滤的 `sections`、分类增删改、`isNameTaken`、`addCustomIcon`（返回结果对象） |
| `src/stores/import.ts` | 导入草稿（`loadFromText` / `clear`）与解析错误 |
| `src/utils/svg-import.ts` + `svg-matrix.ts` | SVG → 24 网格节点的解析管线（变换累积、弧转贝塞尔、包围盒归一化、paint 判定） |
| `src/utils/svg-path.ts` | 路径解析/序列化（`parsePath` / `commandsToD`），导入管线依赖 |
| `src/utils/custom-library-storage.ts` | 自定义库 v2 的 localStorage 读写、v1 迁移与校验 |
| `src/composables/svgCapture.ts` | 全局拖拽/粘贴 SVG 的捕获与释放 |
| `src/components/SvgCodeBlock.vue` | 代码框（描边/圆角/最小高/等宽/自绘滑块），只在 `/import` 用 |
| `src/views/DesignView.vue` | `/design` 活规范页（Colour → Review icon 九节），全部用活 token 渲染 |
| `src/views/ImportView.vue` | `/import` 审阅页（左表单 + 右代码，336 预览框） |
| `src/views/SkillView.vue` + `src/utils/markdown.ts` | `/skill` 设计规范阅读页：`?raw` 读入 SKILL.md，极简 markdown 渲染 + 侧边目录 |
| `src/views/GamesView.vue` | `/games` 小游戏页（整页，独立） |
| `src/constants/settings.ts` + `src/stores/settings.ts` | 颜色、描边（0.5–3 / .25）、尺寸（16–48 / 4）与默认值 |
| `src/utils/color.ts` / `src/utils/svg.ts` | `hexToHsv`/`hsvToHex`/`contrastOn`；`makeSvg` 序列化 |

## 8. 不变量（Do / Don't）

- **Do** 只用 token；新增颜色/字号先加 token 再用。
- **Do** 改间距前先算 4 的倍数，2px 只用于行间微缝。
- **Do** 需要固定高度的地方用包裹层，不靠行高。
- **Don't** 用 `opacity` 表达次级文字；用 `--muted`。
- **Don't** 让整页滚动：三个滚动区各自只允许一个滚动源，滑块必须画在它自己的容器里；整页视图的滑块一律 `fixed` 到窗口右缘。
- **Do** 整页视图底部留 24px，并让页面按内容长高（`align-items: start`），别让 grid 把它拉到滚动口高度。
- **Don't** 给分类列表加滚动条；它跟着整列的自绘滑块走，不要影响侧栏宽度。
- **Don't** 为了适配矮屏缩小预览网格；窗口变矮时让整列滚动。
- **Don't** 在分类模式再加一层顶部 24px；也不要给区块加 `margin-top`。
- **Don't** 在预览网格上叠加会与边框重合的外圈线。
- **Don't** 用 `transform: scale` 做滑块 hover（会溢出）。
- **Don't** 让图标库变成 `auto-fill` 自适应列数：中栏 808 恒为 12 × 56 + gap 8，窗口变窄走横向滚动。
- **Don't** 让卡片被网格拉伸：卡片是固定 56 方盒，字形由 `--icon-size` 决定，不随卡片缩放。
- **Don't** 让自定义分类被删到一个不剩：`deleteCategory` 在只剩一个时返回 `false`，删除前先把图标迁到剩余分类。
- **Don't** 给填充型（`paint === 'fill'`）图标再叠描边：渲染时 `stroke: none`，导出时根节点只写 `fill`。
- **Don't** 让同一库内出现重名图标：名称唯一性按库判定（`isNameTaken`），导入页先校验再保存，store 兜底拒绝。
- **Don't** 把导入页做窄：它是全宽审阅页，左右不留额外 padding，只跟随 `--workspace-gutter` 的版心边缘。
- **Don't** 直接在 `/design` 里写死颜色或尺寸；样板必须读 token/规范里的同一份数值。

## 9. 验证

- 类型与构建：`pnpm` 在当前沙箱不可用（`ERR_PNPM_PRIVATE_INSTALL_CREATE`），直接用 `./node_modules/.bin/vue-tsc --noEmit` 与 `./node_modules/.bin/vite build`。
- 视觉核对：1440×1000、1024×900、1440×760 各看一次，确认 `documentElement.clientWidth === innerWidth`、`documentElement.scrollHeight === innerHeight`（页面不滚、三列各自滚）；1440×1000 下首页与 `/import` 都不需要整页滚动。
- 新改动后回来检查 `/design` 与本文件的数值有没有分叉。

## 10. 待丰富

- 图标 tag 体系（当前用分类名占位，需真实 tag 数据）。
- 导航标签里 `Skill`、`Games` 已有页面；`Resource / MCP / Fonts` 仍是占位。
- 加载态、错误态的视觉规范（空库与搜索空结果已有）。
- 响应式（目前最小宽度 1024，更窄的窗口只横向滚动，没有降级布局）。
- 自定义图标与分类的批量管理（重命名/移动/批删 UI，目前只有分类级增删）。

## 11. 控件与间距速查（2026-12 定稿）

| 元素 | 高度 | 内边距 | 圆角 | 文字 |
| --- | --- | --- | --- | --- |
| 输入 / 下拉 | 36 | `0 7px 0 11px`（含边框左 12 / 右 8，下拉右侧留 32 给箭头） | 8 | 14 / 450 |
| 下拉菜单 | —（宽 = 字段宽） | 4，距字段底 4px | 8（内行 6） | 14 / 450 |
| 按钮（主 / 次 / 幽灵 / 图标） | 36 | `0 15px`（+1px 边框 = 视觉 16；图标按钮 0，固定 36 方） | 999 | 14 / 500 |
| 分段控件（Games 等） | 36 外框 / 28 内段 | 3 外 4 内 | 999 / 999 | 14 / 500 |
| 菜单行 | 32 | `0 8px` | 8 | 14 / 450 |
| 分类行 / 锚点行 | 32 | `0 8px`（hover 才显底） | 8 | 名称 12 / 450，计数 10 / 450 tabular |
| 图标卡片 | 56 | —（字形 24 居中） | 12 | 图标 24 |
| 面板 / 面板内框 | 最小 256 | 24（内框 8） | 12（内层 8） | — |
| 审视图标左栏 | — | 386 列，`padding: 24`，内容 336 | 12 | 标题 24 / 550 |

- 图标尺寸：12（色块对勾）/ 14（搜索清除）/ 16（按钮、控件内）/ 20（`IconGlyph` 默认、字段 `+`）/ 24（卡片默认）/ 32（空库图形）/ 96（搜索空状态、审阅页示意图）。
- 间距只用 2 的倍数：2 / 4 / 8 / 12 / 16 / 24 / 32 / 56。
- 卡片 56、卡片到卡片 8；区块之间 32；分栏间距 56（280 | 808 | 280，每列自带 24 gutter）。
- 可交互的文字位置一律 14/450 起，标题 16/500，说明 12。
- 详版可视化：`/design`（Design 标签页），所有样板直接读 `var(--token)`，改 token 即改规范。

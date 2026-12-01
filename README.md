# Forma

一个本地运行的极简线性图标库。预览、统一调整、复制和下载，全部在一页内完成。

![Forma preview](docs/preview.png)

## 技术栈

- Vue 3（Composition API，`<script setup>`）
- Vite + TypeScript
- Pinia
- Vue Router
- pnpm
- Lucide 图标数据

## 运行

```bash
pnpm install
pnpm dev
```

打开终端里显示的本地地址即可。生产构建与预览：

```bash
pnpm build
pnpm preview
```

类型检查：

```bash
pnpm type-check
```

项目不包含测试模块。

## 功能

- 2,168 枚线性图标，默认以 24px 展示，按常用图标优先排序，滚动自动加载
- 桌面端左中右三栏布局：左侧外观控制与分类，中间图标库，右侧常驻 24 × 24 网格预览
- 64px 导航栏，36px 搜索栏；按名称和别名实时搜索，支持 `/` 聚焦搜索、`Esc` 清空
- 点击图标选中整张卡片并以 1px 边框高亮；悬停时在卡片下方显示名称气泡
- 卡片内部 15px 内边距、12px 间距，未选中时边框与卡面同色
- 左侧侧栏统一调整颜色、描边粗细和尺寸，附带 9 个预设色与自定义取色
- 右侧网格下方提供复制、下载按钮，再往下显示当前图标名称与格式化 SVG 代码
- 分类目录可按 Interface、Arrows、Communication 等分类筛选
- 颜色、粗细、尺寸自动保存到 `localStorage`
- 所有控件以视觉得到的方式呈现，卡片本身不承载名称与操作按钮

## 目录结构

```text
src/
├── components/     # 页面组件与图标渲染组件
├── composables/    # 复制/下载、点击外部、无限滚动等组合式逻辑
├── constants/      # 设置默认值与可选范围
├── data/           # Lucide 索引与图标库构建
├── router/         # 路由
├── stores/         # Pinia：设置、图标库、界面、提示
├── styles/         # 全局变量、基础样式与弹层样式
├── types/          # 共享类型
├── utils/          # SVG、剪贴板、颜色和搜索工具
└── views/          # 页面视图
```

## 图标规范

图标使用 Lucide 1.85.0 的线性图标数据，遵循 Lucide 的 24 × 24 画布、2 单位默认描边、圆角线帽和圆角连接规范。界面默认按 24px 展示，右侧常驻的 24 × 24 网格用于查看选中图标；颜色、描边和尺寸会同时应用到卡片、预览和导出的 SVG。导出的 SVG 包含当前颜色、描边宽度和尺寸。

`src/data/icon-index.ts` 由脚本生成，升级 Lucide 后重新生成：

```bash
node scripts/generate-icon-index.mjs
```

## 许可

图标来自 [Lucide](https://lucide.dev)，ISC License（部分图标来自 Feather，MIT）。字体为 Instrument Sans / Instrument Serif，SIL Open Font License 1.1。完整许可见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) 与 `licenses/`。

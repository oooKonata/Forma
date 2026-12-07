import {
  applySequence,
  createSolvedCube,
  highlightedKeys,
  invertSequence,
} from './cube'
import type { CubeState, Cubie } from './cube'

export interface TutorialStep {
  readonly id: number
  readonly title: string
  readonly summary: string
  readonly algorithm: readonly string[]
  readonly algorithmHint?: string
  readonly tips: readonly string[]
  readonly state: CubeState
  readonly highlight: readonly string[]
}

const STEP_8 = "R U' R U R U R U' R' U' R2"
const STEP_7 = "R' F R' B2 R F' R' B2 R2"
const STEP_6 = "R U R' U R U2 R'"
const STEP_5 = "F R U R' U' F'"
const STEP_4 = "U R U' R' U' F' U F"

/*
 * Demo states are built backwards from the solved cube, one algorithm at a
 * time. Every state is therefore legal and every state after step 3 is the
 * exact result of the previous step's algorithm.
 */
const solved = createSolvedCube()
const state7 = applySequence(solved, invertSequence(STEP_8))
const state6 = applySequence(state7, invertSequence(STEP_7))
const state5 = applySequence(state6, invertSequence(STEP_6))
const state4 = applySequence(state5, invertSequence(STEP_5))
const state3 = applySequence(state4, invertSequence(STEP_4))
const state2 = applySequence(createSolvedCube(), "R U R' U'")
const state1 = solved

const isBottomEdge = (cubie: Cubie): boolean =>
  cubie.pos.y === -1 && Math.abs(cubie.pos.x) + Math.abs(cubie.pos.z) === 1

const isBottomCorner = (cubie: Cubie): boolean =>
  cubie.pos.y === -1 && Math.abs(cubie.pos.x) === 1 && Math.abs(cubie.pos.z) === 1

const isMiddleEdge = (cubie: Cubie): boolean =>
  cubie.pos.y === 0 && Math.abs(cubie.pos.x) + Math.abs(cubie.pos.z) === 1

const isTopEdge = (cubie: Cubie): boolean =>
  cubie.pos.y === 1 && Math.abs(cubie.pos.x) + Math.abs(cubie.pos.z) === 1

const isTopCorner = (cubie: Cubie): boolean =>
  cubie.pos.y === 1 && Math.abs(cubie.pos.x) === 1 && Math.abs(cubie.pos.z) === 1

const at = (x: number, y: number, z: number) => (cubie: Cubie): boolean =>
  cubie.pos.x === x && cubie.pos.y === y && cubie.pos.z === z

export const steps: readonly TutorialStep[] = [
  {
    id: 1,
    title: '认识魔方',
    summary:
      '三阶魔方有 6 个中心块、12 个棱块和 8 个角块。中心块颜色固定，决定这一面的最终颜色；棱块有两个颜色，角块有三个。本教程按层还原，不需要背很多公式。',
    algorithm: [],
    algorithmHint: "R 右面顺时针 · R' 逆时针 · R2 转 180°",
    tips: [
      '先认颜色：上黄、下白、前绿、后蓝、右红、左橙。',
      '中心块永远不动，用它判断每一面该是什么颜色。',
      '拧的时候整层一起转，不要只转一个块。',
    ],
    state: state1,
    highlight: [
      ...highlightedKeys(state1, at(0, 1, 0)),
      ...highlightedKeys(state1, at(0, 1, 1)),
      ...highlightedKeys(state1, at(1, 1, 1)),
    ],
  },
  {
    id: 2,
    title: '白色十字',
    summary:
      '目标是在白色中心周围摆出十字，并让四个侧面颜色对齐。先把白色棱块放到黄色中心旁边做成小花，再逐个转到白色面。',
    algorithm: [],
    algorithmHint: '先做小花，再对齐侧面转下去',
    tips: [
      '找白色棱块：只有两个颜色的块。',
      '小花阶段不用管侧面颜色，转下去之前要对齐。',
    ],
    state: state2,
    highlight: highlightedKeys(state2, isBottomEdge),
  },
  {
    id: 3,
    title: '第一层角块',
    summary:
      '白色十字朝下，把四个白色角块放回第一层。把目标角块转到右上角，重复公式直到它落进右下角。',
    algorithm: ["R' D' R D"],
    algorithmHint: '重复 2–6 次，直到角块落位',
    tips: [
      '角块有三个颜色，先找带白色的。',
      '公式可能要做 2 到 6 次，别急着换块。',
    ],
    state: state3,
    highlight: highlightedKeys(state3, isBottomCorner),
  },
  {
    id: 4,
    title: '第二层棱块',
    summary:
      '第一层完成后，把四个中层棱块送进第二层。在顶层找到不含黄色的棱块，让它侧面对齐同色中心。',
    algorithm: ["U R U' R' U' F' U F"],
    algorithmHint: '朝右用右手，朝左用左手（镜像）',
    tips: [
      '不含黄色的棱块才属于中层。',
      "朝右用上面的公式，朝左用 U' L' U L U F U' F'。",
    ],
    state: state4,
    highlight: highlightedKeys(state4, isMiddleEdge),
  },
  {
    id: 5,
    title: '黄色十字',
    summary:
      '顶面只有中心是黄色时，用公式把棱块翻上来。点、一字、直角三种情况都反复做到黄色十字。',
    algorithm: ["F R U R' U' F'"],
    algorithmHint: '点 → 一字 → 十字，反复执行',
    tips: ['只看黄色棱块，不看角块。', '出现一字时横着放，再执行公式。'],
    state: state5,
    highlight: highlightedKeys(state5, isTopEdge),
  },
  {
    id: 6,
    title: '顶面全黄',
    summary:
      '黄色十字完成后，把四个黄色角块翻到顶面。找到小鱼形状，把鱼头放到左上角，重复公式。',
    algorithm: ["R U R' U R U2 R'"],
    algorithmHint: '鱼头放左上，重复到顶面全黄',
    tips: [
      '小鱼公式会改变角块朝向，不影响已还原的两层。',
      '不是小鱼时，先做一次公式把它变成小鱼。',
    ],
    state: state6,
    highlight: highlightedKeys(state6, isTopCorner),
  },
  {
    id: 7,
    title: '顶层角块归位',
    summary:
      '顶面全黄后，只调整顶层角块的位置。找到一个位置正确的角块放在右前，执行一次或两次三循环。',
    algorithm: ["R' F R' B2 R F' R' B2 R2"],
    algorithmHint: '三循环：一次或两次',
    tips: [
      '位置对，指三个颜色都和相邻中心一致。',
      '没有正确角块时，先随便做一次。',
    ],
    state: state7,
    highlight: highlightedKeys(state7, isTopCorner),
  },
  {
    id: 8,
    title: '顶层棱块归位',
    summary:
      '最后调整顶层四个棱块。先找到一个侧面已经对齐的棱块，把它放在后面，再执行公式。',
    algorithm: ["R U' R U R U R U' R' U' R2"],
    algorithmHint: '对齐的棱块放后面',
    tips: [
      '如果四个棱块都不对，先做一次公式再观察。',
      '只剩两个棱块互换时，重复公式即可。',
    ],
    state: solved,
    highlight: highlightedKeys(solved, isTopEdge),
  },
]

export const TOTAL_STEPS = steps.length

/**
 * Pure 3×3 cube model. A cubie keeps its own six sticker colours, so a turn is
 * just a coordinate rotation: position and sticker normals rotate together.
 * No DOM, no rendering, no randomness — every state is derived from moves.
 */

export type Face = 'U' | 'D' | 'L' | 'R' | 'F' | 'B'
export type Axis = 'x' | 'y' | 'z'
export type FaceDir = 'px' | 'nx' | 'py' | 'ny' | 'pz' | 'nz'
export type Color = 'white' | 'yellow' | 'red' | 'orange' | 'blue' | 'green'
export type Coord = -1 | 0 | 1
export type MoveFace = 'U' | 'D' | 'L' | 'R' | 'F' | 'B'
export type TurnCount = 1 | 2 | 3

export interface Vec3 {
  readonly x: Coord
  readonly y: Coord
  readonly z: Coord
}

export interface Cubie {
  readonly id: number
  readonly pos: Vec3
  readonly colors: Readonly<Record<FaceDir, Color | null>>
}

export type CubeState = readonly Cubie[]

export interface Move {
  readonly face: MoveFace
  /** Quarter turns clockwise as seen from outside the face. */
  readonly turns: TurnCount
}

export const FACE_DIRS: readonly FaceDir[] = [
  'px',
  'nx',
  'py',
  'ny',
  'pz',
  'nz',
]

const DIR_VECTORS: Record<FaceDir, Vec3> = {
  px: { x: 1, y: 0, z: 0 },
  nx: { x: -1, y: 0, z: 0 },
  py: { x: 0, y: 1, z: 0 },
  ny: { x: 0, y: -1, z: 0 },
  pz: { x: 0, y: 0, z: 1 },
  nz: { x: 0, y: 0, z: -1 },
}

interface FaceTurn {
  readonly axis: Axis
  readonly layer: Coord
  /** +1 turns +90° about the positive axis, -1 turns -90°. */
  readonly sign: 1 | -1
}

const FACE_TURNS: Record<MoveFace, FaceTurn> = {
  U: { axis: 'y', layer: 1, sign: -1 },
  D: { axis: 'y', layer: -1, sign: 1 },
  R: { axis: 'x', layer: 1, sign: -1 },
  L: { axis: 'x', layer: -1, sign: 1 },
  F: { axis: 'z', layer: 1, sign: -1 },
  B: { axis: 'z', layer: -1, sign: 1 },
}

/** Standard colour scheme: yellow up, white down, green front, blue back. */
const FACE_COLOURS: Record<FaceDir, Color | null> = {
  px: 'red',
  nx: 'orange',
  py: 'yellow',
  ny: 'white',
  pz: 'green',
  nz: 'blue',
}

const coord = (value: number): Coord => value as Coord

/** Rotate a cube-lattice vector by ±90° around one axis. */
const rotateVec = (v: Vec3, axis: Axis, sign: 1 | -1): Vec3 => {
  if (axis === 'x') {
    return sign === 1
      ? { x: v.x, y: coord(-v.z), z: v.y }
      : { x: v.x, y: v.z, z: coord(-v.y) }
  }
  if (axis === 'y') {
    return sign === 1
      ? { x: v.z, y: v.y, z: coord(-v.x) }
      : { x: coord(-v.z), y: v.y, z: v.x }
  }
  return sign === 1
    ? { x: coord(-v.y), y: v.x, z: v.z }
    : { x: v.y, y: coord(-v.x), z: v.z }
}

const dirFromVec = (v: Vec3): FaceDir => {
  if (v.x === 1) return 'px'
  if (v.x === -1) return 'nx'
  if (v.y === 1) return 'py'
  if (v.y === -1) return 'ny'
  if (v.z === 1) return 'pz'
  return 'nz'
}

const emptyColours = (): Record<FaceDir, Color | null> => ({
  px: null,
  nx: null,
  py: null,
  ny: null,
  pz: null,
  nz: null,
})

/** 27 cubies, including the hidden core, in the standard colour scheme. */
export const createSolvedCube = (): CubeState => {
  const cubies: Cubie[] = []
  let id = 0
  for (let y = 1; y >= -1; y -= 1) {
    for (let z = 1; z >= -1; z -= 1) {
      for (let x = -1; x <= 1; x += 1) {
        const colours = emptyColours()
        const px = x as Coord
        const py = y as Coord
        const pz = z as Coord
        if (px === 1) colours.px = FACE_COLOURS.px
        if (px === -1) colours.nx = FACE_COLOURS.nx
        if (py === 1) colours.py = FACE_COLOURS.py
        if (py === -1) colours.ny = FACE_COLOURS.ny
        if (pz === 1) colours.pz = FACE_COLOURS.pz
        if (pz === -1) colours.nz = FACE_COLOURS.nz
        cubies.push({ id, pos: { x: px, y: py, z: pz }, colors: colours })
        id += 1
      }
    }
  }
  return cubies
}

const TURN_TOKEN = /^([UDLRFB])(['2])?$/

const toMove = (token: string): Move => {
  const match = TURN_TOKEN.exec(token.trim().toUpperCase())
  if (!match) throw new Error(`Unknown cube move: ${token}`)
  const suffix = match[2]
  const turns: TurnCount = suffix === "'" ? 3 : suffix === '2' ? 2 : 1
  return { face: match[1] as MoveFace, turns }
}

/** "R U R' U2" → moves. Throws on anything that is not a face turn. */
export const parseMoves = (notation: string): Move[] =>
  notation
    .replace(/[()]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(toMove)

const applyQuarterTurn = (state: CubeState, move: Move): CubeState => {
  const turn = FACE_TURNS[move.face]
  return state.map((cubie) => {
    if (cubie.pos[turn.axis] !== turn.layer) return cubie
    const pos = rotateVec(cubie.pos, turn.axis, turn.sign)
    const colors = emptyColours()
    for (const dir of FACE_DIRS) {
      const color = cubie.colors[dir]
      if (color) colors[dirFromVec(rotateVec(DIR_VECTORS[dir], turn.axis, turn.sign))] = color
    }
    return { id: cubie.id, pos, colors }
  })
}

/** Apply one face turn. Accepts a Move or a single token such as "R'". */
export const applyMove = (state: CubeState, move: Move | string): CubeState => {
  const parsed = typeof move === 'string' ? toMove(move) : move
  let next = state
  for (let i = 0; i < parsed.turns; i += 1) {
    next = applyQuarterTurn(next, parsed)
  }
  return next
}

/** Apply several moves, either parsed from notation or already tokenised. */
export const applySequence = (
  state: CubeState,
  moves: readonly Move[] | string,
): CubeState => {
  const parsed = typeof moves === 'string' ? parseMoves(moves) : moves
  return parsed.reduce((current, move) => applyMove(current, move), state)
}

/** The sequence that undoes `moves` (used for demo cases built backwards). */
export const invertMoves = (moves: readonly Move[]): Move[] =>
  moves
    .slice()
    .reverse()
    .map((move) => ({
      face: move.face,
      turns: (move.turns === 1 ? 3 : move.turns === 3 ? 1 : 2) as TurnCount,
    }))

export const invertSequence = (notation: string): string => {
  const tokens = notation
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const move = toMove(token)
      const suffix = move.turns === 1 ? "'" : move.turns === 3 ? '' : '2'
      return `${move.face}${suffix}`
    })
  return tokens.reverse().join(' ')
}

/** Sticker key used by the renderer: one cubie + one outward face. */
export const stickerKey = (cubie: Cubie, dir: FaceDir): string => `${cubie.id}:${dir}`

export const piecesAt = (state: CubeState, pos: Vec3): Cubie | undefined =>
  state.find(
    (cubie) =>
      cubie.pos.x === pos.x && cubie.pos.y === pos.y && cubie.pos.z === pos.z,
  )

export const highlightedKeys = (
  state: CubeState,
  predicate: (cubie: Cubie) => boolean,
): string[] =>
  state
    .filter(predicate)
    .flatMap((cubie) =>
      FACE_DIRS.filter((dir) => cubie.colors[dir]).map((dir) =>
        stickerKey(cubie, dir),
      ),
    )

import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Component, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { CUT_SECONDS, cutRects, cutTimeline, stageLayout, tracePath, UM_PER_UNIT, type Rect, type StageLayout, type StagePiece } from '../domain/stage'
import type { Match, PartRequest, Stock } from '../domain/types'
import { canvasTexture, materialTexture, onPictures, pictureVersion } from './textures'

export interface Stage3DProps {
  stock: Stock[]
  /** The answer to show being cut. Without it the rack just stands there. */
  match?: Match
  request?: PartRequest
  /** Other pieces that also fit. */
  fitIds?: string[]
  /** A piece being checked right now: it steps forward and is outlined. */
  scanId?: string
  /** Change this number to play the cut again. */
  playKey: number
  /** Show the finished picture without moving. */
  still: boolean
  onPick?: (id: string) => void
}

const SHOP = '#14212b'
const SPARK = '#ff6a2b'
const DEPTH = 0.09

export default function Stage3D(props: Stage3DProps) {
  return (
    <Broken>
      <Canvas
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ fov: 32, position: [0, 0, 12] }}
        aria-hidden="true"
        gl={{ antialias: true, powerPreference: 'low-power' }}
      >
        <color attach="background" args={[SHOP]} />
        <ambientLight intensity={1.5} />
        <directionalLight position={[3, 5, 8]} intensity={1.7} />
        <directionalLight position={[-6, 1, 3]} intensity={0.5} color="#ffe6d2" />
        <Scene {...props} />
      </Canvas>
    </Broken>
  )
}

/** A graphics failure must never take the page with it: the flat drawing is still there. */
class Broken extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function Scene({ stock, match, request, fitIds, scanId, playKey, still, onPick }: Stage3DProps) {
  const layout = useMemo(() => stageLayout(stock, { keep: match ? [match.stock.id] : [] }), [stock, match])
  // Seconds into the cut. A new run (another piece, or Replay) starts it over.
  const run = `${playKey}:${still}:${match?.stock.id}:${match?.orientation}`
  const [clock, setClock] = useState(() => ({ run, seconds: still ? CUT_SECONDS : 0 }))
  if (clock.run !== run) setClock({ run, seconds: still ? CUT_SECONDS : 0 })
  const invalidate = useThree((s) => s.invalidate)
  const yaw = useRef<Group>(null)

  useLayoutEffect(() => invalidate(), [run, invalidate])

  useFrame((state, delta) => {
    let moving = false
    if (match && clock.seconds < CUT_SECONDS) {
      setClock((old) => ({ ...old, seconds: Math.min(CUT_SECONDS, old.seconds + Math.min(delta, 0.05)) }))
      moving = true
    }
    // The rack turns a little toward the pointer, so it reads as a real object.
    const group = yaw.current
    if (group && !still) {
      const wantY = state.pointer.x * 0.16
      const wantX = -state.pointer.y * 0.07
      group.rotation.y += (wantY - group.rotation.y) * 0.12
      group.rotation.x += (wantX - group.rotation.x) * 0.12
      moving ||= Math.abs(wantY - group.rotation.y) + Math.abs(wantX - group.rotation.x) > 0.002
    }
    if (moving) invalidate()
  })

  const t = cutTimeline(clock.seconds)
  const active = match && layout.pieces.find((p) => p.stock.id === match.stock.id)

  return (
    <>
      <FitCamera layout={layout} />
      <Pointer />
      <group ref={yaw}>
        <Shelves layout={layout} raisedBin={active?.stock.bin} />
        {layout.pieces.map((piece) => (
          <PieceMesh
            key={piece.stock.id}
            piece={piece}
            active={piece === active}
            fits={fitIds?.includes(piece.stock.id) ?? false}
            dimmed={match !== undefined && piece !== active && !fitIds?.includes(piece.stock.id)}
            t={piece === active ? t : undefined}
            rects={piece === active && request && match ? cutRects(match, request) : undefined}
            onPick={onPick}
            scanned={piece.stock.id === scanId}
            turned={match?.orientation === 90}
          />
        ))}
      </group>
    </>
  )
}

/** Redraw while the pointer moves; the frame loop is idle otherwise. */
function Pointer() {
  const { gl, invalidate } = useThree()
  useEffect(() => {
    const redraw = () => invalidate()
    gl.domElement.addEventListener('pointermove', redraw)
    return () => gl.domElement.removeEventListener('pointermove', redraw)
  }, [gl, invalidate])
  return null
}

/** Pull the camera back just far enough to see the whole rack at any screen shape. */
function FitCamera({ layout }: { layout: StageLayout }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera
  const size = useThree((s) => s.size)
  useLayoutEffect(() => {
    const half = Math.tan((camera.fov * Math.PI) / 360)
    const tall = (layout.height + 0.5) / 2 / half
    const wide = (layout.width + 0.7) / 2 / half / (size.width / size.height)
    camera.position.set(0, 0, Math.max(tall, wide, 3) + 0.6)
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
  }, [camera, size, layout])
  return null
}

function Shelves({ layout, raisedBin }: { layout: StageLayout; raisedBin?: string }) {
  return (
    <>
      {layout.shelves.map((shelf) => (
        <group key={shelf.y} position={[0, shelf.y, 0]}>
          <mesh position={[0, -0.05, 0]}>
            <boxGeometry args={[layout.width + 0.6, 0.09, 0.7]} />
            <meshStandardMaterial color="#5d6b76" roughness={0.6} />
          </mesh>
          <mesh position={[0, -0.05, 0.355]}>
            <boxGeometry args={[layout.width + 0.6, 0.03, 0.01]} />
            <meshBasicMaterial color={SPARK} toneMapped={false} />
          </mesh>
          {shelf.bins.map((bin) => (
            <Label key={bin.label} onTop={bin.label === raisedBin} text={bin.label} position={[bin.x, -0.25, 0.37]} height={0.22} />
          ))}
        </group>
      ))}
    </>
  )
}

/** A stamped tag. Drawn on a canvas so no font file has to be loaded by the 3D code. */
function Label({ text, position, height: wanted, onTop = false, maxWidth }: { text: string; position: [number, number, number]; height: number; onTop?: boolean; maxWidth?: number }) {
  const shown = text.length > 12 ? `${text.slice(0, 11)}…` : text
  const width = 40 + shown.length * 30
  const height = maxWidth ? Math.min(wanted, (maxWidth * 80) / width) : wanted
  const texture = useMemo(
    () =>
      canvasTexture(width, 80, (c) => {
        c.fillStyle = '#fbfaf6'
        c.fillRect(0, 0, width, 80)
        c.fillStyle = '#14171f'
        c.font = '600 46px ui-monospace, Menlo, Consolas, monospace'
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillText(shown, width / 2, 44)
      }),
    [shown, width],
  )
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <mesh position={position} renderOrder={onTop ? 3 : 0}>
      <planeGeometry args={[(height * width) / 80, height]} />
      {/* "transparent" puts it in the last drawing pass, after the raised piece. */}
      <meshBasicMaterial map={texture} toneMapped={false} depthTest={!onTop} transparent={onTop} />
    </mesh>
  )
}

interface PieceProps {
  piece: StagePiece
  active: boolean
  fits: boolean
  dimmed: boolean
  t?: ReturnType<typeof cutTimeline>
  rects?: Rect[]
  onPick?: (id: string) => void
  scanned: boolean
  turned: boolean
}

function PieceMesh({ piece, active, fits, dimmed, t, rects, onPick, scanned, turned }: PieceProps) {
  const invalidate = useThree((s) => s.invalidate)
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  useSyncExternalStore(onPictures, pictureVersion)
  const texture = materialTexture(piece.stock.materialKey)
  useEffect(() => invalidate(), [texture, invalidate])
  const see = piece.stock.materialKey === 'acrylic' || piece.stock.materialKey === 'polycarbonate'

  // The chosen piece comes off the shelf, to the front and middle, as big as the view allows.
  const present = t?.present ?? 0
  const half = Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360)
  const front = 1.4
  const visible = 2 * half * Math.max(0.1, camera.position.z - front)
  const grow = Math.min((visible * 0.57) / piece.h, (visible * (size.width / size.height) * 0.6) / piece.w)
  const scale = 1 + (grow - 1) * present
  const position: [number, number, number] = [piece.x * (1 - present), piece.y * (1 - present), front * present + (scanned ? 0.45 : 0)]
  const unit = (um: number) => um / UM_PER_UNIT
  // On a small screen the whole rack is far away, so the stamped IDs grow, as far as the piece is wide.
  const boost = Math.min(2.4, Math.max(1, 700 / size.width))

  return (
    <group position={position} scale={[scale, scale, 1]} rotation={[-0.12 * present, 0, 0]}>
      <mesh
        onClick={onPick ? () => onPick(piece.stock.id) : undefined}
        renderOrder={active ? 1 : 0}
      >
        <boxGeometry args={[piece.w, piece.h, DEPTH]} />
        <meshStandardMaterial
          map={texture}
          color={dimmed && !scanned ? '#7f8890' : '#ffffff'}
          metalness={piece.stock.materialKey.startsWith('aluminum') ? 0.25 : 0}
          roughness={0.5}
          transparent={see && !active}
          opacity={see && !active ? 0.85 : 1}
        />
      </mesh>
      {scanned && !active && <Outline segments={rectEdges(piece.w, piece.h)} z={DEPTH / 2 + 0.02} width={0.06} color="#ffffff" />}
      {fits && !active && <Outline segments={rectEdges(piece.w, piece.h)} z={DEPTH / 2 + 0.01} width={0.035 / scale} />}
      {!active && <Label text={piece.stock.displayId} position={[0, -piece.h / 2 + 0.13 * boost, DEPTH / 2 + 0.012]} height={0.17 * boost} maxWidth={piece.w * 0.96} />}
      {active && rects && t && (
        <Cut rects={rects.map((r) => ({ x: unit(r.x), y: unit(r.y), w: unit(r.w), h: unit(r.h) }))} t={t} scale={scale} turned={turned} />
      )}
    </group>
  )
}

const rectEdges = (w: number, h: number) =>
  tracePath([{ x: -w / 2, y: -h / 2, w, h }], 1).segments

function Outline({ segments, z, width, color = SPARK }: { segments: [[number, number], [number, number]][]; z: number; width: number; color?: string }) {
  return (
    <>
      {segments.map(([a, b], i) => (
        <mesh key={i} position={[(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z]}>
          <boxGeometry args={[Math.abs(b[0] - a[0]) + width, Math.abs(b[1] - a[1]) + width, width / 2]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </>
  )
}

function Cut({ rects, t, scale, turned }: { turned: boolean; rects: Rect[]; t: ReturnType<typeof cutTimeline>; scale: number }) {
  const { segments, head } = tracePath(rects, t.trace)
  const front = DEPTH / 2 + 0.012
  const cutting = t.trace > 0 && t.trace < 1
  // A turned part arrives the way it was typed in (red), then swings round to where it fits.
  const turning = turned && t.present === 1 && t.trace === 0
  return (
    <>
      {turning &&
        rects.map((r, i) => (
          <group key={i} position={[r.x + r.w / 2, r.y + r.h / 2, front + 0.02]} rotation={[0, 0, (1 - t.turn) * (Math.PI / 2)]}>
            <Outline segments={rectEdges(r.w, r.h)} z={0} width={0.03 / scale} color={t.turn < 1 ? '#b3261e' : SPARK} />
          </group>
        ))}
      {t.lift > 0 &&
        rects.map((r, i) => (
          <group key={i} position={[r.x + r.w / 2, r.y + r.h / 2, DEPTH / 2 + 0.01 + 0.08 * t.lift]}>
            <mesh>
              <boxGeometry args={[r.w, r.h, 0.02]} />
              <meshBasicMaterial color={SPARK} transparent opacity={0.35 + 0.6 * t.lift} toneMapped={false} />
            </mesh>
            <Outline segments={rectEdges(r.w, r.h)} z={0.015} width={0.03 / scale} color="#15181b" />
          </group>
        ))}
      {t.lift === 0 && <Outline segments={segments} z={front} width={0.028 / scale} />}
      {cutting && (
        <group position={[head[0], head[1], front]} scale={[1 / scale, 1 / scale, 1]}>
          <Spark seed={t.trace} />
          <CutterHead />
        </group>
      )}
    </>
  )
}

/** The hot spot: a soft glow and a few sparks thrown from the kerf. */
function Spark({ seed }: { seed: number }) {
  const glow = useMemo(
    () =>
      canvasTexture(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 2, 64, 64, 62)
        g.addColorStop(0, '#ffffff')
        g.addColorStop(0.25, '#ff9a4d')
        g.addColorStop(1, 'rgba(255,106,43,0)')
        c.fillStyle = g
        c.fillRect(0, 0, 128, 128)
      }),
    [],
  )
  useEffect(() => () => glow.dispose(), [glow])
  const geometry = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(30 * 3), 3))
    return g
  }, [])
  useEffect(() => () => geometry.dispose(), [geometry])
  useLayoutEffect(() => {
    const at = geometry.getAttribute('position') as BufferAttribute
    for (let i = 0; i < at.count; i++) {
      const angle = i * 2.4 + seed * 90
      const reach = ((i * 0.37 + seed * 23) % 1) * 0.55
      at.setXYZ(i, Math.cos(angle) * reach, Math.sin(angle) * reach - reach * reach, 0.05 + reach * 0.3)
    }
    at.needsUpdate = true
  }, [geometry, seed])
  return (
    <>
      <sprite scale={[0.42, 0.42, 1]} position={[0, 0, 0.04]}>
        <spriteMaterial map={glow} depthTest={false} />
      </sprite>
      <points geometry={geometry}>
        <pointsMaterial color="#c4470f" size={0.045} />
      </points>
    </>
  )
}

/** The model from src/assets/cutter-head.glb when there is one, or a plain nozzle. */
const headFile = Object.values(
  import.meta.glob<string>('../assets/cutter-head.glb', { eager: true, query: '?url', import: 'default' }),
)[0]
let headModel: Promise<Group> | undefined

function CutterHead() {
  const [model, setModel] = useState<Group | null>(null)
  useEffect(() => {
    if (!headFile) return
    let live = true
    headModel ??= new GLTFLoader().loadAsync(headFile).then(({ scene }) => {
      // Scale to a fixed height and stand the nozzle tip on the origin.
      const box = new Box3().setFromObject(scene)
      const size = box.getSize(new Vector3())
      const center = box.getCenter(new Vector3())
      const holder = new Group()
      scene.position.set(-center.x, -box.min.y, -center.z)
      // There is no environment map, so bare metal would render black.
      scene.traverse((part) => {
        if (part instanceof Mesh && part.material instanceof MeshStandardMaterial) part.material.metalness = Math.min(0.35, part.material.metalness)
      })
      holder.add(scene)
      holder.scale.setScalar(0.85 / size.y)
      return holder
    })
    headModel.then(
      (g) => live && setModel(g.clone()),
      () => {},
    )
    return () => {
      live = false
    }
  }, [])
  return (
    <group position={[0, 0.02, 0.22]} rotation={[0.25, 0, 0]}>
      {model ? (
        <primitive object={model} />
      ) : (
        <>
          <mesh position={[0, 0.12, 0]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.09, 0.2, 24]} />
            <meshStandardMaterial color="#c9822a" metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <cylinderGeometry args={[0.12, 0.12, 0.4, 24]} />
            <meshStandardMaterial color="#3a404c" metalness={0.7} roughness={0.35} />
          </mesh>
        </>
      )}
    </group>
  )
}

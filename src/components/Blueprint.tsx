import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../lib/hooks'

const MINOR = 24
const MAJOR = 5
/** Offcuts drawn faintly in the background: center as a share of the page, size in grid squares. */
const GHOSTS = [
  { x: 0.05, y: 0.86, w: 11, h: 6, tilt: -7 },
  { x: 0.94, y: 0.2, w: 6, h: 11, tilt: 9 },
  { x: 0.6, y: 0.93, w: 14, h: 5, tilt: 3 },
  { x: 0.55, y: 0.12, w: 8, h: 5, tilt: -4 },
]
const DRAW_MS = 1600

/**
 * The front pages sit on a blueprint. It draws itself once, then only moves with the mouse:
 * the grid lights up around the pointer and a crosshair reads out where it is.
 * Nothing here can be pressed or read aloud.
 */
export function Blueprint() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const still = prefersReducedMotion()
    const start = performance.now()
    let frame = 0
    let width = 0
    let height = 0
    const pointer = { x: 0, y: 0, wantX: 0, wantY: 0, glow: 0, want: 0 }

    const grid = (style: string, every: number) => {
      c.strokeStyle = style
      c.lineWidth = 1
      c.beginPath()
      for (let x = 0.5; x < width; x += MINOR * every) {
        c.moveTo(x, 0)
        c.lineTo(x, height)
      }
      for (let y = 0.5; y < height; y += MINOR * every) {
        c.moveTo(0, y)
        c.lineTo(width, y)
      }
      c.stroke()
    }

    const draw = (now: number) => {
      frame = 0
      const t = still ? 1 : Math.min(1, (now - start) / DRAW_MS)
      pointer.x += (pointer.wantX - pointer.x) * 0.22
      pointer.y += (pointer.wantY - pointer.y) * 0.22
      pointer.glow += (pointer.want - pointer.glow) * 0.14
      c.clearRect(0, 0, width, height)
      grid('rgb(150 200 226 / 0.085)', 1)
      grid('rgb(150 200 226 / 0.17)', MAJOR)

      for (const g of GHOSTS) {
        const w = g.w * MINOR
        const h = g.h * MINOR
        const around = 2 * (w + h)
        const eased = 1 - (1 - t) ** 3
        c.save()
        c.translate(g.x * width, g.y * height)
        c.rotate((g.tilt * Math.PI) / 180)
        c.strokeStyle = 'rgb(150 200 226 / 0.42)'
        c.setLineDash([around * eased, around])
        c.strokeRect(-w / 2, -h / 2, w, h)
        c.setLineDash([5, 5])
        c.strokeStyle = `rgb(150 200 226 / ${0.28 * eased})`
        c.strokeRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20)
        c.restore()
      }

      if (pointer.glow > 0.01) {
        const { x, y, glow } = pointer
        // The grid again, brighter, showing only near the pointer.
        c.save()
        c.beginPath()
        c.arc(x, y, 210, 0, Math.PI * 2)
        c.clip()
        const light = c.createRadialGradient(x, y, 0, x, y, 210)
        light.addColorStop(0, `rgb(150 214 245 / ${0.7 * glow})`)
        light.addColorStop(1, 'rgb(150 214 245 / 0)')
        c.strokeStyle = light
        c.beginPath()
        for (let gx = Math.floor((x - 210) / MINOR) * MINOR + 0.5; gx < x + 210; gx += MINOR) {
          c.moveTo(gx, y - 210)
          c.lineTo(gx, y + 210)
        }
        for (let gy = Math.floor((y - 210) / MINOR) * MINOR + 0.5; gy < y + 210; gy += MINOR) {
          c.moveTo(x - 210, gy)
          c.lineTo(x + 210, gy)
        }
        c.stroke()
        c.restore()
        // The crosshair, with a tick every grid square along the top and left edges.
        c.strokeStyle = `rgb(255 138 85 / ${0.75 * glow})`
        c.setLineDash([2, 6])
        c.beginPath()
        c.moveTo(Math.round(x) + 0.5, 0)
        c.lineTo(Math.round(x) + 0.5, height)
        c.moveTo(0, Math.round(y) + 0.5)
        c.lineTo(width, Math.round(y) + 0.5)
        c.stroke()
        c.setLineDash([])
        c.fillStyle = `rgb(255 160 118 / ${0.95 * glow})`
        c.font = "600 11px 'JetBrains Mono Variable', ui-monospace, Consolas, monospace"
        const flip = x > width - 110
        c.textAlign = flip ? 'right' : 'left'
        c.fillText(`${Math.round(x)} × ${Math.round(y)}`, x + (flip ? -10 : 10), Math.max(14, y - 10))
      }
      const settling =
        Math.abs(pointer.wantX - pointer.x) + Math.abs(pointer.wantY - pointer.y) > 0.4 || Math.abs(pointer.want - pointer.glow) > 0.01
      if (t < 1 || settling) ask()
    }
    const ask = () => {
      frame ||= requestAnimationFrame(draw)
    }
    const resize = () => {
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      width = canvas.clientWidth
      height = canvas.clientHeight
      canvas.width = width * ratio
      canvas.height = height * ratio
      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      ask()
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return
      const box = canvas.getBoundingClientRect()
      pointer.wantX = event.clientX - box.left
      pointer.wantY = event.clientY - box.top
      // Appears where the mouse is, not sliding in from the corner.
      if (pointer.want === 0) {
        pointer.x = pointer.wantX
        pointer.y = pointer.wantY
      }
      pointer.want = 1
      ask()
    }
    const leave = () => {
      pointer.want = 0
      ask()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    if (!still) {
      window.addEventListener('pointermove', move)
      document.documentElement.addEventListener('pointerleave', leave)
    }
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])
  return <canvas ref={ref} className="blueprint" aria-hidden="true" />
}

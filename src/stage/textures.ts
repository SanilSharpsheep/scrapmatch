import { CanvasTexture, RepeatWrapping, SRGBColorSpace, Texture, TextureLoader } from 'three'
import type { MaterialKey } from '../domain/types'
import { MATERIAL_TONE } from '../lib/materialTone'

/**
 * A texture per material. A picture in src/assets (tex-plywood.jpg and so on) is
 * used when there is one. Until it has loaded, or without one, the material is
 * drawn by hand, so the rack never shows blank boards.
 */
const files = import.meta.glob<string>('../assets/tex-*.jpg', { eager: true, query: '?url', import: 'default' })
const NAME: Record<MaterialKey, string> = {
  'aluminum-6061-t6': 'aluminum',
  'aluminum-5052-h32': 'aluminum',
  acrylic: 'acrylic',
  polycarbonate: 'polycarbonate',
  'birch-plywood': 'plywood',
  hdpe: 'hdpe',
}

export function canvasTexture(width: number, height: number, draw: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const c = canvas.getContext('2d')
  if (c) draw(c)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function drawn(key: MaterialKey): CanvasTexture {
  return canvasTexture(256, 256, (c) => {
    c.fillStyle = MATERIAL_TONE[key].base
    c.fillRect(0, 0, 256, 256)
    // A fixed pseudo-random scatter, so the rack looks the same on every visit.
    let seed = 7
    const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const stroke = (color: string, x: number, y: number, w: number, h: number) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    if (key.startsWith('aluminum'))
      for (let i = 0; i < 700; i++) stroke(i % 2 ? 'rgba(255,255,255,.35)' : 'rgba(80,90,100,.14)', next() * 256, next() * 256, 20 + next() * 60, 1)
    else if (key === 'birch-plywood')
      for (let i = 0; i < 90; i++) stroke('rgba(140,100,45,.22)', next() * 256 - 40, i * 3 + next() * 3, 60 + next() * 200, 1 + next())
    else if (key === 'hdpe') for (let i = 0; i < 900; i++) stroke('rgba(120,130,122,.3)', next() * 256, next() * 256, 2, 2)
    else for (let i = 0; i < 6; i++) stroke('rgba(255,255,255,.28)', i * 46 + next() * 20, 0, 3 + next() * 16, 256)
  })
}

const cache = new Map<MaterialKey, Texture>()

const listeners = new Set<() => void>()
let version = 0

/** For useSyncExternalStore: tells a 3D view when a picture has arrived. */
export const onPictures = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}
export const pictureVersion = () => version

export function materialTexture(key: MaterialKey): Texture {
  let texture = cache.get(key)
  if (!texture) {
    texture = drawn(key)
    cache.set(key, texture)
    const url = files[`../assets/tex-${NAME[key]}.jpg`]
    if (url) {
      new TextureLoader().load(url, (picture) => {
        picture.colorSpace = SRGBColorSpace
        picture.wrapS = picture.wrapT = RepeatWrapping
        picture.anisotropy = 8
        cache.set(key, picture)
        version++
        listeners.forEach((changed) => changed())
      })
    }
  }
  return texture
}

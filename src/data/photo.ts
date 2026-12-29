export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
// Large phone photos pass 8 MB. The pixel limits below are what protect memory.
const MAX_FILE_BYTES = 25 * 1024 * 1024
const MAX_SOURCE_SIDE = 12_000
const MAX_SOURCE_PIXELS = 60_000_000
const MAX_THUMBNAIL_SIDE = 1200

export class PhotoProblem extends Error {}

/** Check a file, open it as a picture, and draw it no larger than maxSide. */
async function drawPhoto(file: File, maxSide: number): Promise<HTMLCanvasElement> {
  if (!PHOTO_TYPES.includes(file.type)) {
    throw new PhotoProblem('That file type is not supported. Use a JPEG, PNG or WebP photo.')
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new PhotoProblem('That photo is larger than 25 MB. Choose a smaller one.')
  }
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const { naturalWidth: w, naturalHeight: h } = image
    if (!w || !h) throw new PhotoProblem('That file could not be opened as a photo. Choose another one.')
    if (w > MAX_SOURCE_SIDE || h > MAX_SOURCE_SIDE || w * h > MAX_SOURCE_PIXELS) {
      throw new PhotoProblem(`That photo is ${w} × ${h} pixels, which is too large. Choose a smaller one.`)
    }
    const scale = Math.min(1, maxSide / Math.max(w, h))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * scale))
    canvas.height = Math.max(1, Math.round(h * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new PhotoProblem('This browser could not process the photo. You can save without one.')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
  if (!blob) throw new PhotoProblem('This browser could not process the photo. You can save without one.')
  return blob
}

/**
 * Shrink a photo inside the browser. Drawing it to a canvas and saving the
 * canvas makes a brand new image, which also leaves the original file's
 * location and camera details behind. The original is never stored.
 */
export const makeThumbnail = async (file: File): Promise<Blob> => toJpeg(await drawPhoto(file, MAX_THUMBNAIL_SIDE), 0.82)

export interface OpenedPhoto {
  /** A temporary address. Whoever opens the photo has to release it. */
  url: string
  width: number
  height: number
}

/** A larger copy for marking corners. It is never saved. */
export async function openPhoto(file: File): Promise<OpenedPhoto> {
  const canvas = await drawPhoto(file, 2800)
  return { url: URL.createObjectURL(await toJpeg(canvas, 0.92)), width: canvas.width, height: canvas.height }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () =>
      reject(new PhotoProblem('That file could not be opened as a photo. Choose another one.'))
    image.src = url
  })
}

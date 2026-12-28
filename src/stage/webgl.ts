let webgl: boolean | undefined

/** Whether this browser can draw the 3D views. Checked once. */
export function hasWebGL(): boolean {
  if (webgl === undefined) {
    const gl = document.createElement('canvas').getContext('webgl2')
    webgl = gl !== null
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return webgl
}

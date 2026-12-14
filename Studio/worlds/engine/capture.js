import * as T from 'three'
// Capture the actual site once, with the key light and its cached shadows.
// Prefiltering this HDR cube gives rough surfaces a broad reflected fill.
export function capture(ctx, renderer) {
  const cube = new T.WebGLCubeRenderTarget(128, { type: T.HalfFloatType })
  const probe = new T.CubeCamera(0.08, 190, cube)
  probe.position.set(...ctx.probe)
  if (ctx.water) ctx.water.visible = false
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  probe.update(renderer, ctx.scene)
  const pmrem = new T.PMREMGenerator(renderer)
  const env = pmrem.fromCubemap(cube.texture)
  ctx.scene.environment = env.texture
  ctx.scene.environmentIntensity = 0.48
  if (ctx.water) ctx.water.visible = true
  cube.dispose()
  pmrem.dispose()
  return env
}

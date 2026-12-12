import * as T from 'three'
import { lens } from './lens'
import { mechanism } from './pump'
import { destroy, softboxes } from './studio'
import { terminal } from './port'
import { factory } from './line'

export type PhysicalShot = 'port' | 'pump' | 'line' | 'return' | 'hero'
export function createPhysical(renderer: T.WebGLRenderer) {
  const env = softboxes(renderer)
  const optics = lens(renderer)
  const pump = mechanism(env.texture)
  const port = terminal(env.texture)
  const line = factory(env.texture)
  const shadows = renderer.shadowMap
  return {
    draw(shot: PhysicalShot, progress: number) {
      const current = renderer.getRenderTarget()
      const mapping = renderer.toneMapping
      const exposure = renderer.toneMappingExposure
      const autoClear = renderer.autoClear
      const saved = {
        enabled: shadows.enabled,
        autoUpdate: shadows.autoUpdate,
        type: shadows.type,
        needsUpdate: shadows.needsUpdate,
      }
      try {
        shadows.enabled = shadows.autoUpdate = true
        shadows.type = T.PCFShadowMap
        renderer.autoClear = true
        renderer.toneMapping = T.ACESFilmicToneMapping
        const stage = shot === 'port' ? port : shot === 'line' ? line : pump
        const t = T.MathUtils.clamp(progress, 0, 1)
        const frame = shot === 'hero' ? pump.hero(t) : stage.set(t, shot === 'return')
        renderer.toneMappingExposure = frame.exposure
        optics.render(stage.world, stage.camera, frame.focus, frame.iris, frame.reveal)
      } finally {
        renderer.setRenderTarget(current)
        renderer.toneMapping = mapping
        renderer.toneMappingExposure = exposure
        renderer.autoClear = autoClear
        Object.assign(shadows, saved)
      }
    },
    dispose() {
      for (const stage of [port, pump, line]) destroy(stage.world)
      env.dispose()
      optics.dispose()
    },
  }
}

declare module 'sherpa-onnx-node' {
  export interface GenerationConfigOptions { sid: number; speed: number; silenceScale: number }
  export class GenerationConfig {
    constructor(options: GenerationConfigOptions)
  }
  export class OfflineTts {
    constructor(config: unknown)
    generate(input: { text: string; generationConfig: GenerationConfig }): { samples: Float32Array; sampleRate: number }
  }
  export function writeWave(filename: string, data: { samples: Float32Array; sampleRate: number }): void
  const _default: { OfflineTts: typeof OfflineTts; GenerationConfig: typeof GenerationConfig; writeWave: typeof writeWave }
  export default _default
}

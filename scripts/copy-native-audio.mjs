import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

const platform = process.platform === 'win32' ? 'win' : process.platform
const destination = join('dist', 'node_modules')
mkdirSync(destination, { recursive: true })
for (const name of ['sherpa-onnx-node', 'sherpa-onnx-' + platform + '-' + process.arch]) {
  const source = join('node_modules', name)
  if (existsSync(source)) cpSync(source, join(destination, name), { recursive: true })
}

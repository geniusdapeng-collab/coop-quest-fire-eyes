import { resolve } from 'node:path'

const bundledLibraryPath = resolve('dist/node_modules/sherpa-onnx-linux-x64')
const current = process.env.LD_LIBRARY_PATH
if (!current?.includes(bundledLibraryPath)) {
  process.env.LD_LIBRARY_PATH = [bundledLibraryPath, current].filter(Boolean).join(':')
}

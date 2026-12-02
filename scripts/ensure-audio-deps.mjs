import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

async function main() {
  try {
    await execFileAsync('python3', ['-c', 'import edge_tts'], { timeout: 12_000 })
    console.log('edge-tts is available')
  } catch {
    console.log('Installing edge-tts and audio generation dependencies...')
    try {
      await execFileAsync('python3', ['-m', 'pip', 'install', '--user', '-r', 'scripts/requirements-audio.txt'], { timeout: 240_000 })
      console.log('Audio dependencies installed')
    } catch (error) {
      console.warn('Optional edge-tts installation failed; Web Speech and local VITS fallbacks remain available.')
      console.warn(error?.message ?? error)
    }
  }
}

await main()

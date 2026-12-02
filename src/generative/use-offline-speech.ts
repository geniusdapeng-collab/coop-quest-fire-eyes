import { useEffect } from 'react'
import { trpc } from '@/providers/trpc'
import { playGenerativeWav, speakGenerativeLines, stopGenerativeSpeech } from './speech'
import type { RoleEmotion } from '@contracts/generative'

export function useSpeakLines(lines: { roleId: string; line: string; emotion?: RoleEmotion }[]): void {
  const speak = trpc.fireRun.speak.useMutation()
  const key = JSON.stringify(lines)
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      for (const line of lines) {
        if (line.line === '正在组织语言…') continue
        if (cancelled) return
        try {
          const result = await speak.mutateAsync({ text: line.line, roleId: line.roleId, emotion: line.emotion ?? 'neutral' })
          if (cancelled) return
          if (result.available && result.audioBase64) {
            const played = await playGenerativeWav(result.audioBase64, result.format, line.line)
            if (!played) speakGenerativeLines([line])
          } else {
            speakGenerativeLines([line])
          }
        } catch {
          if (!cancelled) speakGenerativeLines([line])
        }
      }
    }
    void run()
    return () => { cancelled = true; stopGenerativeSpeech() }
  }, [key])
}

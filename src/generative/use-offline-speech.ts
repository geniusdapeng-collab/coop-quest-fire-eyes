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
        if (cancelled) return
        try {
          let fallbackUsed = false
          const fallbackTimer = window.setTimeout(() => {
            fallbackUsed = true
            speakGenerativeLines([line])
          }, 5000)
          const result = await speak.mutateAsync({ text: line.line, roleId: line.roleId, emotion: line.emotion ?? 'neutral' })
          window.clearTimeout(fallbackTimer)
          if (cancelled) return
          if (fallbackUsed) {
            await new Promise((resolve) => window.setTimeout(resolve, Math.min(5000, line.line.length * 160 + 400)))
            continue
          }
          if (result.available && result.audioBase64) {
            const played = await playGenerativeWav(result.audioBase64, result.format)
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

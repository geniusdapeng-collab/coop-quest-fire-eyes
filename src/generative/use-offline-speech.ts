import { useEffect } from 'react'
import { trpc } from '@/providers/trpc'
import { playGenerativeWav, speakGenerativeLines, stopGenerativeSpeech } from './speech'

export function useSpeakLines(lines: { roleId: string; line: string }[]): void {
  const speak = trpc.fireRun.speak.useMutation()
  const key = JSON.stringify(lines)
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      for (const line of lines) {
        if (cancelled) return
        try {
          const result = await speak.mutateAsync({ text: line.line, roleId: line.roleId })
          if (cancelled) return
          if (result.available && result.audioBase64) {
            const played = await playGenerativeWav(result.audioBase64)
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

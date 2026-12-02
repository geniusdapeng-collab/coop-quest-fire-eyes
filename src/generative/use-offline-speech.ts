import { useEffect } from 'react'
import { trpc } from '@/providers/trpc'
import { playGenerativeResponses, stopGenerativeSpeech } from './speech'
import type { RoleEmotion } from '@contracts/generative'

export function useSpeakLines(lines: { roleId: string; line: string; emotion?: RoleEmotion }[]): void {
  const speak = trpc.fireRun.speak.useMutation()
  const key = JSON.stringify(lines)
  useEffect(() => {
    void playGenerativeResponses(lines, (line) => speak.mutateAsync({
      text: line.line,
      roleId: line.roleId,
      emotion: line.emotion ?? 'neutral',
    }))
    return stopGenerativeSpeech
  }, [key])
}

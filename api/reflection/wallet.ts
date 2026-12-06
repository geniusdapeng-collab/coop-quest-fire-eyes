import type { RunState } from '../../contracts/generative'
import { REFLECTION_CASES } from '../../contracts/reflection-catalog'
import {
  OPENING_BALANCE, POCKETS, POCKET_NAMES, moneyText, transferMoves, type Obligation, type ProposalCard, type Receipt, type ReflectionState,
} from '../../contracts/reflection'

export const emptyPockets = () => ({ care: 0, future: 0, joy: 0 })

export function availableTotal(state: ReflectionState): number {
  return state.wallet ? state.wallet.unassigned + POCKETS.reduce((sum, pocket) => sum + state.wallet!.available[pocket], 0) : 0
}

export function receipt(
  state: ReflectionState, id: string, at: number, item: Omit<Receipt, 'id' | 'at'>,
): Receipt {
  const saved = { ...item, id, at }
  state.receipts.push(saved)
  return saved
}

export function executeProposal(state: ReflectionState, card: ProposalCard, userId: string, now: number): Receipt {
  if (card.kind === 'grant') {
    if (state.wallet || state.stage !== 'funding' || card.amount !== OPENING_BALANCE || state.initialMeaning?.status === 'proposed' || !state.initialMeaning) {
      throw new Error('Opening grant is not ready')
    }
    state.wallet = {
      credited: card.amount, available: emptyPockets(), unassigned: card.amount, paid: 0, grantReceipt: userId,
    }
    return receipt(state, userId, now, { kind: 'grant', label: '开局模拟资金', amount: card.amount })
  }
  const wallet = state.wallet
  if (!wallet) throw new Error('Wallet is required')
  if (card.kind === 'budget') {
    if (state.stage !== 'budget' || !POCKETS.every(pocket => Number.isSafeInteger(card.distribution[pocket]) && card.distribution[pocket] >= 0)
      || POCKETS.reduce((sum, pocket) => sum + card.distribution[pocket], 0) !== wallet.unassigned) {
      throw new Error('Allocation does not match the opening wallet')
    }
    wallet.available = { ...card.distribution }
    wallet.unassigned = 0
    return receipt(state, userId, now, { kind: 'budget', label: '三只钱袋已分配', amount: 0 })
  }
  if (card.kind === 'transfer') {
    const moves = transferMoves(card)
    if (new Set(moves.map(move => move.from)).size !== moves.length ||
        moves.some(move => move.from === card.to || !Number.isSafeInteger(move.amount) ||
          move.amount <= 0 || wallet.available[move.from] < move.amount)) {
      throw new Error('Transfer exceeds the selected pocket')
    }
    const amount = moves.reduce((sum, move) => sum + move.amount, 0)
    if (card.purchase && (state.stage !== 'decision' || card.sceneId !== REFLECTION_CASES[state.sceneIndex]?.id ||
        amount !== card.purchase.quote.total - wallet.available[card.to])) {
      throw new Error('Transfer does not match the purchase shortfall')
    }
    for (const move of moves) wallet.available[move.from] -= move.amount
    wallet.available[card.to] += amount
    const routes = moves.map(move => POCKET_NAMES[move.from] + ' → ' + POCKET_NAMES[card.to] + ' ' + moneyText(move.amount))
    return receipt(state, userId, now, { kind: 'transfer', label: routes.join('；'), amount: 0 })
  }
  if (state.stage !== 'decision' || !card.sceneId) throw new Error('Choice is not ready')
  const quote = card.quote
  const pocket = card.pocket
  if (quote && quote.total > 0) {
    if (!pocket || wallet.available[pocket] < quote.total) throw new Error('Insufficient funds in the selected pocket')
    wallet.available[pocket] -= quote.total
    wallet.paid += quote.now
    state.obligations.push(...quote.future.map((charge, index) => ({
      ...charge, id: userId + ':' + index, dueChapter: state.chapter + charge.afterChapters,
      orderId: userId, pocket, locked: charge.amount,
    })))
  }
  const paid = quote?.now ?? 0
  const saved = receipt(state, userId, now, {
    kind: paid || quote?.total ? 'purchase' : 'decision', label: quote?.label ?? (
      card.choice === 'delay' ? '留到明天再看' : '放回商品'
    ), amount: -paid, sceneId: card.sceneId, pocket, orderId: quote?.total ? userId : undefined,
    future: quote ? quote.total - paid : undefined,
  })
  state.decisions.push({
    receiptId: userId, sceneId: card.sceneId, choice: card.choice, label: saved.label,
    amount: paid, total: quote?.total ?? 0, at: now, revisitAt: card.revisitAt,
  })
  if (!state.visited.includes(card.sceneId)) state.visited.push(card.sceneId)
  return saved
}

export function settleDue(state: ReflectionState, now: number): Receipt[] {
  const wallet = state.wallet
  if (!wallet) return []
  const due = state.obligations.filter(item => item.dueChapter <= state.chapter && item.locked > 0)
  const settled = due.map(item => {
    wallet.paid += item.locked
    const saved = receipt(state, item.id, now, {
      kind: 'due', label: item.label, amount: -item.locked, orderId: item.orderId, pocket: item.pocket,
    })
    item.amount -= item.locked
    item.locked = 0
    return saved
  })
  state.obligations = state.obligations.filter(item => item.amount > 0)
  return settled
}

export function migrateWallet(state: ReflectionState, legacy: RunState, now: number) {
  const cash = Math.max(0, Math.round(legacy.cash * 100))
  let unlocked = cash
  const obligations: Obligation[] = [...legacy.futureCharges].sort((a, b) => a.dueChapter - b.dueChapter)
    .map((item, index) => {
      const amount = Math.max(0, Math.round(item.amount * 100))
      const locked = Math.min(unlocked, amount)
      unlocked -= locked
      return {
        id: 'legacy:' + item.id + ':' + index, orderId: item.orderId ?? item.id, label: item.label,
        dueChapter: item.dueChapter <= legacy.chapter ? 1 : item.dueChapter - legacy.chapter + 1,
        pocket: 'care', amount, locked,
      }
    })
  const paid = Math.max(0, Math.round((legacy.paid - legacy.creditUsed) * 100))
  state.obligations = obligations
  state.wallet = { credited: cash + paid, available: emptyPockets(), unassigned: unlocked, paid, legacyCredit: Math.round(legacy.creditUsed * 100) }
  state.receipts = legacy.history.map((item, index) => ({
    id: 'legacy-history:' + index, kind: 'legacy', label: item.title + ' · ' + item.action,
    amount: Math.round(item.amount * 100), at: now, orderId: item.orderId,
  }))
}

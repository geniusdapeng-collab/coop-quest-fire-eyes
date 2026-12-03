import type { SceneSpec } from './generative'

export function quoteScene(scene: Pick<SceneSpec, 'basePrice' | 'shipping' | 'discount' | 'upsells'> & Partial<Pick<SceneSpec, 'futureCharges'>>, upsellIds?: string[]) {
  const selectedUpsells = scene.upsells.filter((item) => upsellIds?.includes(item.id) ?? item.selectedByDefault)
  const extras = selectedUpsells.reduce((sum, item) => sum + item.price, 0)
  const base = scene.basePrice + scene.shipping - scene.discount
  const payable = Math.max(0, base + extras)
  const futureCharges = scene.futureCharges ?? []
  const futureTotal = futureCharges.reduce((sum, charge) => sum + charge.amount, 0)
  return { selectedUpsells, basePayable: Math.max(0, base), payable, futureCharges, futureTotal, totalCommitment: payable + futureTotal }
}

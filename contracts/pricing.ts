import type { SceneSpec } from './generative'

export function quoteScene(scene: Pick<SceneSpec, 'basePrice' | 'shipping' | 'discount' | 'upsells'>, upsellIds?: string[]) {
  const selectedUpsells = scene.upsells.filter((item) => upsellIds?.includes(item.id) ?? item.selectedByDefault)
  const extras = selectedUpsells.reduce((sum, item) => sum + item.price, 0)
  const base = scene.basePrice + scene.shipping - scene.discount
  return { selectedUpsells, basePayable: Math.max(0, base), payable: Math.max(0, base + extras) }
}

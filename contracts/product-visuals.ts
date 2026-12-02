export const VISUAL_KEYS = [
  'membership', 'coffee', 'course', 'quiz', 'cup', 'coat', 'storage', 'concert',
  'drink', 'meal', 'noodles', 'curry', 'burger', 'barbecue', 'hotpot', 'projector',
  'phone-stand', 'desk', 'travel', 'hot-spring', 'portrait', 'aroma', 'spa',
  'pottery', 'photography-course', 'handcraft', 'digital-guide', 'theatre',
  'camping', 'bag', 'gardening', 'celebration', 'cookware', 'neutral',
] as const

export type ProductVisualKey = (typeof VISUAL_KEYS)[number]

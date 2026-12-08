/** "1 link", "2 links", "1,000 links": a count and its noun, singular only for exactly one. */
export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

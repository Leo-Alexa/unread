import type { Mood } from '../db'

const KEYWORDS: Record<Mood, string[]> = {
  Cosy: ['cozy', 'cosy', 'found family', 'friendship', 'small town', 'gentle', 'baking', 'tea'],
  Dark: ['horror', 'grimdark', 'war', 'murder', 'violence', 'dystopia', 'gothic', 'revenge', 'crime'],
  Adventurous: ['adventure', 'quest', 'epic', 'fantasy', 'voyage', 'exploration', 'heist', 'space opera'],
  Emotional: ['grief', 'loss', 'family', 'coming of age', 'literary fiction', 'death', 'memoir'],
  Funny: ['humor', 'humour', 'comedy', 'satire', 'comic', 'humorous'],
  Mysterious: ['mystery', 'detective', 'suspense', 'thriller', 'secret', 'puzzle', 'labyrinth'],
  'Thought-provoking': ['philosophy', 'science fiction', 'politics', 'ethics', 'history', 'psychology', 'society', 'nonfiction'],
  Romantic: ['romance', 'love stories', 'love', 'courtship'],
}

export function inferMoods(subjects: string[]): Mood[] {
  const s = subjects.map((x) => x.toLowerCase())
  return (Object.keys(KEYWORDS) as Mood[]).filter((m) => KEYWORDS[m].some((k) => s.some((x) => x.includes(k)))).slice(0, 3)
}

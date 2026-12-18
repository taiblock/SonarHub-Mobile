// Keep compatibility with owner-tagged entries from earlier personal builds.
export const cacheOwner = (id: string, revision?: string, generation = 0) => JSON.stringify([id, revision, generation])

export const readCachedUrl = (entry: unknown, owner: string): string => {
  if (!entry || typeof entry !== 'object' || !('owner' in entry) || !('url' in entry)) return ''
  return entry.owner === owner && typeof entry.url === 'string' ? entry.url : ''
}

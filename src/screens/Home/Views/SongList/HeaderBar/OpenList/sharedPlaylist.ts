type Source = 'kw' | 'wy' | 'tx'
type Shared = { source: Source, id: string }
const numeric = /^[1-9]\d{0,15}$/
const supported = (source: string): source is Source => source === 'kw' || source === 'wy' || source === 'tx'
const credential = /(?:[?&#])(?:token|access_token|auth|session|cookie|key|signature)=/i

export const parseSharedPlaylist = (input: string, selected: string): Shared | null => {
  if (input.length > 2048 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(input)) return null
  const value = input.trim()
  if (numeric.test(value)) return supported(selected) ? { id: value, source: selected } : null
  const links = value.match(/https?:\/\/[^\s<>"'，。；！）】》]+/gi)
  if (links?.length !== 1 || credential.test(links[0])) return null
  const link = /^https?:\/\/([a-z0-9.-]+)(\/[^\s\\]*)$/i.exec(links[0])
  if (!link) return null
  const host = link[1].toLowerCase(), path = link[2]
  if (host === 'music.163.com') {
    const actual = path.startsWith('/#/') ? path.slice(2) : path
    const query = /^\/(?:m\/)?playlist\?([^#]+)$/i.exec(actual)?.[1]
    const ids = query?.split('&').filter(key => /^id=/i.test(key)) ?? []
    const id = ids.length === 1 ? ids[0].slice(3) : ''
    return numeric.test(id) ? { source: 'wy', id } : null
  }
  if (host === 'kuwo.cn' || host === 'www.kuwo.cn') {
    const id = /^\/playlist_detail\/([1-9]\d{0,15})\/?(?:[?#].*)?$/i.exec(path)?.[1]
    return id ? { source: 'kw', id } : null
  }
  if (host === 'y.qq.com') {
    const id = /^\/n\/(?:ryqq|yqq)\/playlist\/([1-9]\d{0,15})\/?(?:[?#].*)?$/i.exec(path)?.[1]
    return id ? { source: 'tx', id } : null
  }
  return null
}

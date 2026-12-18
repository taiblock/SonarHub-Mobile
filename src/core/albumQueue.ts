import { playSourcePlaylist } from './discoveryPlayback'

// Only providers with an album-detail adapter may offer this action.
// Album titles and artist names are not unique, and must never be used to infer membership.
const albumKey = (music: LX.Music.MusicInfo) => {
  if (music.source === 'local') return null
  const id = music.meta.albumId
  if (typeof id === 'number' && !Number.isSafeInteger(id)) return null
  if ((typeof id !== 'string' && typeof id !== 'number') || !/^[1-9]\d{0,18}$/.test(String(id))) return null
  switch (music.source) {
    case 'kw': return 'digest-13__' + String(id)
    case 'kg':
    case 'mg': return 'album__' + String(id)
    default: return null
  }
}

export const canPlayAlbum = (music: LX.Music.MusicInfo) => albumKey(music) !== null

export const playAlbum = async(music: LX.Music.MusicInfo, ordered = false) => {
  const id = albumKey(music)
  if (id && music.source !== 'local') await playSourcePlaylist(music.source, id, undefined, 0, false, ordered)
}

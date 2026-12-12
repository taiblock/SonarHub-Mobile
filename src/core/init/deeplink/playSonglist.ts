// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { playSourcePlaylist } from '@/core/discoveryPlayback'

export const playSonglist = async(source: LX.OnlineSource, link: string, playIndex?: number) => {
  if (!link) return
  const index = Number.isSafeInteger(playIndex) ? Math.max(0, (playIndex ?? 1) - 1) : 0
  await playSourcePlaylist(source, decodeURIComponent(link), undefined, index, true)
}

// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import leaderboardState, { type Board, type ListDetailInfo } from '@/store/leaderboard/state'
import leaderboardActions from '@/store/leaderboard/action'
import { createSourcePages } from './sourcePages'
import musicSdk from '@/utils/musicSdk'

/**
 * 获取排行榜内单页歌曲
 * @param id 排行榜id  {souce}__{bangId}
 * @param isRefresh 是否跳过缓存
 * @returns
 */
export const setListDetailInfo = (id: string) => {
  clearListDetail()
  const [source] = id.split('__') as [LX.OnlineSource, string]
  leaderboardActions.setListDetailInfo(source, id)
}
export const setListDetail = (result: ListDetailInfo, id: string, page: number) => {
  return leaderboardActions.setListDetail(result, id, page)
}

export const clearListDetail = () => {
  leaderboardActions.clearListDetail()
}

const setBoard = (board: Board, source: LX.OnlineSource) => {
  leaderboardActions.setBoard(board, source)
}

const details = createSourcePages<ListDetailInfo>(async(source, id, page) => {
  const provider = musicSdk[source]?.leaderboard
  if (!provider) throw new Error('Unavailable chart source')
  return provider.getList(id, page)
})

export const getBoardsList = async(source: LX.OnlineSource) => {
  // const source = (await getLeaderboardSetting()).source as LX.OnlineSource
  if (leaderboardState.boards[source]) return leaderboardState.boards[source].list
  const board = await (musicSdk[source]?.leaderboard.getBoards() as Promise<Board>)
  setBoard(board, source)
  return leaderboardState.boards[source]!.list
}

export const getListDetail = async(id: string, page: number, isRefresh = false) => {
  const [source, bangId] = id.split('__') as [LX.OnlineSource, string]
  return details.page(source, bangId, page, isRefresh)
}

export const getListDetailAll = async(id: string, isRefresh = false) => {
  const [source, bangId] = id.split('__') as [LX.OnlineSource, string]
  return details.all(source, bangId, isRefresh)
}

export const chartMessageKey = (error: unknown) => {
  const code = (error as { code?: unknown } | null)?.code
  switch (code) {
    case 'chart_access':
    case 'chart_missing':
    case 'chart_busy':
    case 'chart_network':
    case 'chart_timeout':
    case 'chart_format':
    case 'chart_rejected':
      return code
    default:
      return 'list_error'
  }
}

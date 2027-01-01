// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import { chartMessageKey, getListDetail, setListDetail, setListDetailInfo } from '@/core/leaderboard'
import boardState from '@/store/leaderboard/state'
import { handlePlay } from './listAction'

// export type MusicListProps = Pick<OnlineListProps,
// 'onLoadMore'
// | 'onPlayList'
// | 'onRefresh'
// >

export interface MusicListType {
  loadList: (source: LX.OnlineSource, listId: string) => void
  playAll: (source: LX.OnlineSource, listId: string) => void
}

export default forwardRef<MusicListType, {}>((props, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const isUnmountedRef = useRef(false)
  const requestRef = useRef(0)
  const loadingRef = useRef(false)
  const retryPageRef = useRef(0)

  const loadPage = async(id: string, page: number, mode: 'open' | 'refresh' | 'more') => {
    const request = ++requestRef.current
    const current = () => !isUnmountedRef.current && request === requestRef.current && boardState.listDetailInfo.id === id
    loadingRef.current = true
    retryPageRef.current = 0
    listRef.current?.setStatus(mode === 'refresh' ? 'refreshing' : 'loading')
    try {
      const detail = await getListDetail(id, page, mode === 'refresh')
      if (!current()) return
      const result = setListDetail(detail, id, page)
      const render = () => {
        if (!current()) return
        loadingRef.current = false
        listRef.current?.setList(result.list, page > 1)
        if (!result.list.length) {
          retryPageRef.current = 1
          listRef.current?.setStatus('empty', { key: 'chart_empty_retry' })
        } else {
          listRef.current?.setStatus(result.maxPage <= page ? 'end' : 'idle')
        }
      }
      if (mode === 'open') requestAnimationFrame(render)
      else render()
    } catch (error) {
      if (!current()) return
      loadingRef.current = false
      retryPageRef.current = page
      listRef.current?.setStatus('error', {
        key: chartMessageKey(error),
        atTop: page === 1 && !!boardState.listDetailInfo.list.length,
      })
    }
  }

  useImperativeHandle(ref, () => ({
    playAll(source, id) {
      const current = boardState.listDetailInfo
      if (isUnmountedRef.current || !id || current.id !== id || current.source !== source) return
      void handlePlay(id, current.list.filter(row => !row.meta?.chartOnly), 0, 'current')
    },
    async loadList(source, id) {
      const detail = boardState.listDetailInfo
      if (detail.id === id && detail.source === source && detail.list.length) {
        if (loadingRef.current || retryPageRef.current) return
        listRef.current?.setList(detail.list)
        listRef.current?.setStatus(detail.maxPage <= detail.page ? 'end' : 'idle')
        return
      }
      listRef.current?.setList([])
      setListDetailInfo(id)
      return loadPage(id, 1, 'open')
    },
  }))

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
      // Invalidate outstanding work when a remounted page reuses this ref.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      requestRef.current++
    }
  }, [])


  const handlePlayList: OnlineListProps['onPlayList'] = (index, item) => {
    const listDetailInfo = boardState.listDetailInfo
    if (listDetailInfo.list[index]?.id !== item.id || listDetailInfo.list[index]?.source !== item.source) return
    void handlePlay(listDetailInfo.id, listDetailInfo.list, index)
  }
  const handleRefresh: OnlineListProps['onRefresh'] = () => {
    const { id } = boardState.listDetailInfo
    if (!id || isUnmountedRef.current) return
    void loadPage(id, 1, 'refresh')
  }
  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    const detail = boardState.listDetailInfo
    if (!detail.id || loadingRef.current || isUnmountedRef.current) return
    const page = retryPageRef.current || (detail.list.length ? detail.page + 1 : 1)
    if (page > detail.maxPage && page > 1) return
    void loadPage(detail.id, page, page === 1 ? 'refresh' : 'more')
  }

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    onRefresh={handleRefresh}
    onLoadMore={handleLoadMore}
    checkHomePagerIdle
    rowType='medium'
   />
})

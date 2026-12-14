// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import { getListDetail, setListDetail, setListDetailInfo } from '@/core/leaderboard'
import boardState from '@/store/leaderboard/state'
import { handlePlay } from './listAction'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { startInOrder } from '@/core/collectionOrder'

// export type MusicListProps = Pick<OnlineListProps,
// 'onLoadMore'
// | 'onPlayList'
// | 'onRefresh'
// >

export interface MusicListType {
  loadList: (source: LX.OnlineSource, listId: string) => void
}

export default forwardRef<MusicListType, {}>((props, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const isUnmountedRef = useRef(false)
  const requestRef = useRef(0)
  useImperativeHandle(ref, () => ({
    async loadList(source, id) {
      const request = ++requestRef.current
      const listDetailInfo = boardState.listDetailInfo
      if (listDetailInfo.id == id && listDetailInfo.source == source && listDetailInfo.list.length) {
        listRef.current?.setList(listDetailInfo.list)
        listRef.current?.setStatus(listDetailInfo.maxPage <= listDetailInfo.page ? 'end' : 'idle')
      } else {
        listRef.current?.setList([])
        listRef.current?.setStatus('loading')
        const page = 1
        setListDetailInfo(id)
        return getListDetail(id, page).then((listDetail) => {
          if (isUnmountedRef.current || request !== requestRef.current) return
          const result = setListDetail(listDetail, id, page)
          if (isUnmountedRef.current) return
          requestAnimationFrame(() => {
            if (isUnmountedRef.current || request !== requestRef.current) return
            listRef.current?.setList(result.list)
            listRef.current?.setStatus(boardState.listDetailInfo.maxPage <= page ? 'end' : 'idle')
          })
        }).catch(() => {
          if (isUnmountedRef.current || request !== requestRef.current) return
          listRef.current?.setStatus('error')
        })
      }
    },
  }), [])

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
    const page = 1
    const id = boardState.listDetailInfo.id
    const request = ++requestRef.current
    listRef.current?.setStatus('refreshing')
    getListDetail(id, page, true).then((listDetail) => {
      if (isUnmountedRef.current || request !== requestRef.current || boardState.listDetailInfo.id !== id) return
      const result = setListDetail(listDetail, id, page)
      listRef.current?.setList(result.list)
      listRef.current?.setStatus(boardState.listDetailInfo.maxPage <= page ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current || request !== requestRef.current || boardState.listDetailInfo.id !== id) return
      listRef.current?.setStatus('error')
    })
  }
  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    listRef.current?.setStatus('loading')
    const id = boardState.listDetailInfo.id
    const request = ++requestRef.current
    const page = boardState.listDetailInfo.list.length ? boardState.listDetailInfo.page + 1 : 1
    getListDetail(id, page).then((listDetail) => {
      if (isUnmountedRef.current || request !== requestRef.current || boardState.listDetailInfo.id !== id) return
      const result = setListDetail(listDetail, id, page)
      listRef.current?.setList(result.list, true)
      listRef.current?.setStatus(boardState.listDetailInfo.maxPage <= page ? 'end' : 'idle')
    }).catch(() => {
      if (isUnmountedRef.current || request !== requestRef.current || boardState.listDetailInfo.id !== id) return
      listRef.current?.setStatus('error')
    })
  }

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    onRefresh={handleRefresh}
    onLoadMore={handleLoadMore}
    ListHeaderComponent={<Button style={{ paddingVertical: 8 }} onPress={() => {
      const { id, list } = boardState.listDetailInfo
      if (id) startInOrder(() => handlePlay(id, list))
    }}><Text style={{ textAlign: 'center' }}>{global.i18n.t('play_list_order')}</Text></Button>}
    checkHomePagerIdle
    rowType='medium'
   />
})


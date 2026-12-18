// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import OnlineList, { type OnlineListType, type OnlineListProps } from '@/components/OnlineList'
import CollectionPlayControl from '@/components/common/CollectionPlayControl'
import { getListDetail, setListDetail, setListDetailInfo } from '@/core/songlist'
import songlistState from '@/store/songlist/state'
import { handlePlay } from './listAction'
import Header, { type HeaderType } from './Header'
import { useListInfo } from './state'

export interface MusicListProps {
  componentId: string
}

export interface MusicListType {
  loadList: (source: LX.OnlineSource, listId: string) => void
}

export default forwardRef<MusicListType, MusicListProps>(({ componentId }, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const headerRef = useRef<HeaderType>(null)
  const isUnmountedRef = useRef(false)
  const info = useListInfo()

  const revision = useRef(0)
  const load = async(source: LX.OnlineSource, id: string, page: number, refresh = false) => {
    const request = ++revision.current
    const current = () => !isUnmountedRef.current && request === revision.current &&
      songlistState.listDetailInfo.id === id && songlistState.listDetailInfo.source === source
    listRef.current?.setStatus(refresh ? 'refreshing' : 'loading')
    try {
      const detail = await getListDetail(id, source, page, refresh)
      if (!current()) return
      const result = setListDetail(detail, id, page)
      if (page === 1) {
        headerRef.current?.setInfo({
          name: (info.name || detail.info.name) ?? '',
          // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
          desc: detail.info.desc || info.desc || '',
          playCount: info.play_count ?? detail.info.play_count ?? '',
          imgUrl: info.img ?? detail.info.img,
        })
      }
      listRef.current?.setList(result.list, page > 1)
      listRef.current?.setStatus(result.maxPage <= page ? 'end' : 'idle')
    } catch {
      if (current()) listRef.current?.setStatus('error')
    }
  }

  useImperativeHandle(ref, () => ({
    async loadList(source, id) {
      setListDetailInfo(source, id)
      listRef.current?.setList([])
      headerRef.current?.setInfo({
        name: info.name ?? '',
        desc: info.desc ?? '',
        playCount: info.play_count ?? '',
        imgUrl: info.img,
      })
      await load(source, id, 1)
    },
  }))

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])


  const handlePlayList: OnlineListProps['onPlayList'] = (index, item) => {
    const listDetailInfo = songlistState.listDetailInfo
    if (listDetailInfo.list[index]?.id !== item.id || listDetailInfo.list[index]?.source !== item.source) return
    void handlePlay(listDetailInfo.id, listDetailInfo.source, listDetailInfo.list, index)
  }
  const handleRefresh: OnlineListProps['onRefresh'] = () => {
    const { id, source } = songlistState.listDetailInfo
    void load(source, id, 1, true)
  }
  const handleLoadMore: OnlineListProps['onLoadMore'] = () => {
    const { id, source, list, page } = songlistState.listDetailInfo
    void load(source, id, list.length ? page + 1 : 1)
  }

  const header = useMemo(() => (
    <>
      <Header ref={headerRef} componentId={componentId} />
      <CollectionPlayControl onPlay={() => {
        const { id, source } = info
        const detail = songlistState.listDetailInfo
        const shown = detail.id === id && detail.source === source ? detail.list : undefined
        if (id) void handlePlay(id, source, shown, 0, 'current')
      }} />
    </>
  ), [componentId, info.id, info.source])

  return <OnlineList
    ref={listRef}
    onPlayList={handlePlayList}
    onRefresh={handleRefresh}
    onLoadMore={handleLoadMore}
    ListHeaderComponent={header}
    // progressViewOffset={}
   />
})


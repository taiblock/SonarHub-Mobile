import { useRef, forwardRef, useImperativeHandle } from 'react'
// import { Icon } from '@/components/common/Icon'
// import { navigations } from '@/navigation'
import Modal, { type ModalType } from './Modal'
import { type Source } from '@/store/songlist/state'
import HeaderControlButton from '@/components/common/HeaderControlButton'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'

// export interface OpenListProps {
//   onTagChange: (name: string, id: string) => void
// }

export interface OpenListType {
  setInfo: (source: Source) => void
}

export default forwardRef<OpenListType, {}>((props, ref) => {
  const modalRef = useRef<ModalType>(null)
  const songlistInfoRef = useRef<{ source: Source }>({ source: 'kw' })

  useImperativeHandle(ref, () => ({
    setInfo(source) {
      songlistInfoRef.current.source = source
    },
  }))

  const handleOpenSonglist = (id: string, source: Source) => {
    const home = commonState.componentIds.home
    if (!home) return
    navigations.pushSonglistDetailScreen(home, {
      play_count: undefined, id, author: '', name: '', img: undefined, desc: undefined, source,
    })
  }

  return (
    <>
      <HeaderControlButton label="打开分享歌单" testID="sonar-open-shared-playlist"
        onPress={() => modalRef.current?.show(songlistInfoRef.current.source)} />
      <Modal ref={modalRef} onOpenId={handleOpenSonglist} />
    </>
  )
})

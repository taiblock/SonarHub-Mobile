// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef, useImperativeHandle, forwardRef, useState, useEffect, useCallback, useMemo } from 'react'
import SearchTipList, { type SearchTipListProps as _SearchTipListProps, type SearchTipListType } from '@/components/SearchTipList'
import { debounce } from '@/utils'
import { searchListMusic } from './listAction'
import Button from '@/components/common/Button'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { View } from 'react-native'
import { scaleSizeH } from '@/utils/pixelRatio'
import { getListMusics } from '@/core/list'
import listState from '@/store/list/state'

type SearchTipListProps = _SearchTipListProps<LX.Music.MusicInfo>
interface ListMusicSearchProps {
  onScrollToInfo: (info: LX.Music.MusicInfo) => void
}
export const ITEM_HEIGHT = scaleSizeH(46)

export interface ListMusicSearchType {
  search: (keyword: string, height: number) => void
  hide: () => void
}

export default forwardRef<ListMusicSearchType, ListMusicSearchProps>(({ onScrollToInfo }, ref) => {
  const searchTipListRef = useRef<SearchTipListType<LX.Music.MusicInfo>>(null)
  const [visible, setVisible] = useState(false)
  const request = useRef({ generation: 0, keyword: '' }).current
  const theme = useTheme()

  // Keep the debounce per mounted list. A late load must never cancel a newer query or refill a cleared field.
  const filter = useMemo(() => debounce((id: string, keyword: string, token: number, list: LX.List.ListMusics) => {
    if (request.generation === token && listState.activeListId === id) {
      searchTipListRef.current?.setList(searchListMusic(list, keyword))
    }
  }, 200), [request])
  const refresh = useCallback((id: string, keyword: string, token: number) => {
    void getListMusics(id).then(list => {
      if (request.generation === token && listState.activeListId === id) filter(id, keyword, token, list)
    }).catch(() => {
      if (request.generation === token) searchTipListRef.current?.setList([])
    })
  }, [filter, request])
  const hide = useCallback(() => {
    request.generation++
    request.keyword = ''
    searchTipListRef.current?.setList([])
  }, [request])

  useImperativeHandle(ref, () => ({
    search(keyword, height) {
      if (!keyword) {
        hide()
        return
      }
      const token = ++request.generation
      const show = () => {
        if (token !== request.generation) return
        request.keyword = keyword
        searchTipListRef.current?.setHeight(height)
        refresh(listState.activeListId, keyword, token)
      }
      if (visible) show()
      else {
        setVisible(true)
        requestAnimationFrame(show)
      }
    },
    hide,
  }))

  useEffect(() => {
    const updateList = (id: string) => {
      if (request.keyword) refresh(id, request.keyword, ++request.generation)
    }
    const handleChange = (ids: string[]) => {
      if (!ids.includes(listState.activeListId)) return
      updateList(listState.activeListId)
    }

    global.state_event.on('mylistToggled', updateList)
    global.app_event.on('myListMusicUpdate', handleChange)

    return () => {
      request.generation++
      global.state_event.off('mylistToggled', updateList)
      global.app_event.off('myListMusicUpdate', handleChange)
    }
  }, [refresh, request])

  const renderItem = ({ item, index }: { item: LX.Music.MusicInfo, index: number }) => {
    return (
      <Button style={styles.item} onPress={() => { onScrollToInfo(item) }} key={index}>
        <View style={styles.itemName}>
          <Text numberOfLines={1}>{item.name}</Text>
          <Text style={styles.subName} numberOfLines={1} size={12} color={theme['c-font-label']}>{item.singer} ({item.meta.albumName})</Text>
        </View>
        <Text style={styles.itemSource} size={12} color={theme['c-font-label']}>{item.source}</Text>
      </Button>
    )
  }
  const getkey: SearchTipListProps['keyExtractor'] = item => item.id
  const getItemLayout: SearchTipListProps['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }

  return (
    visible
      ? <SearchTipList
          ref={searchTipListRef}
          renderItem={renderItem}
          onPressBg={hide}
          keyExtractor={getkey}
          getItemLayout={getItemLayout}
        />
      : null
  )
})


const styles = createStyle({
  item: {
    height: ITEM_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 15,
    paddingRight: 15,
    // backgroundColor: 'rgba(0, 0, 0, 0.2)',
  },
  itemName: {
    flexGrow: 1,
    flexShrink: 1,
  },
  subName: {
    marginTop: 2,
  },
  itemSource: {
    flexGrow: 0,
    flexShrink: 0,
  },
})


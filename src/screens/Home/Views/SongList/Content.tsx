// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, TouchableOpacity, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import { getSongListSetting, saveSongListSetting } from '@/utils/data'
import { loadPlaylists, loadTags } from '@/core/discoveryFeed'
import songlistState, { type ListInfoItem, type Source } from '@/store/songlist/state'
import SourceSelector, { type SourceSelectorType } from './HeaderBar/SourceSelector'
import DiscoverySearchBar from '@/screens/Home/components/DiscoverySearchBar'
import { openSearch } from '@/screens/Home/Vertical/searchNavigation'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import PlaylistRail from '@/screens/Home/components/PlaylistRail'
import OpenList, { type OpenListType } from './HeaderBar/OpenList'
import { DiscoveryPicks, useDiscoveryDay } from '@/screens/Home/components/DiscoveryPicks'

interface Shelf { id: string, title: string, items: ListInfoItem[], page: number, maxPage: number }
export default () => {
  const theme = useTheme()
  const density = useInterfaceDensity()
  const selector = useRef<SourceSelectorType>(null)
  const publicList = useRef<OpenListType>(null)
  const requests = useRef({ generation: 0, pending: new Set<string>() })
  const day = useDiscoveryDay()
  const [provider, setProvider] = useState<Source>()
  const [shelves, setShelves] = useState<Shelf[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const load = useCallback(async(source: Source) => {
    const id = ++requests.current.generation
    requests.current.pending.clear()
    setProvider(source)
    publicList.current?.setInfo(source)
    setShelves([]); setLoading(true); setError(false)
    try {
      if (!songlistState.sortList[source]?.length) throw new Error('No playlist provider')
      const append = async(section: { id: string, title: string }) => {
        try {
          const result = await loadPlaylists(source, section.id)
          if (requests.current.generation !== id) return
          const items = [...new Map(result.list.map(item => [item.id, item])).values()]
          if (items.length) setShelves(prev => [...prev, { ...section, items, page: 1, maxPage: result.maxPage || Math.ceil(result.total / result.limit) || 1 }])
        } catch {
          // Keep working shelves even when a provider has no support for one category.
          if (requests.current.generation === id) setError(true)
        }
      }
      // Don't put the first usable row behind the tags request and four sequential category fetches.
      const tagsRequest = loadTags(source).catch(() => null)
      await append({ id: '', title: '全部歌单' })
      const tags = await tagsRequest
      const hotTags = [...new Map((tags?.hotTag ?? []).filter(tag => tag.id && tag.name).map(tag => [tag.id, tag])).values()]
      for (const tag of hotTags.slice(0, 4)) {
        if (requests.current.generation !== id) return
        await append({ id: tag.id, title: tag.name })
      }
    } catch {
      if (requests.current.generation === id) setError(true)
    } finally {
      if (requests.current.generation === id) setLoading(false)
    }
  }, [])
  const sourceRef = useRef<Source>('kw')
  useEffect(() => {
    const request = requests.current
    const generation = request.generation
    void getSongListSetting().catch(() => ({ source: sourceRef.current })).then(info => {
      if (request.generation !== generation) return
      sourceRef.current = info.source
      selector.current?.setSource(info.source)
      void load(info.source)
    })
    return () => { request.generation++ }
  }, [load])
  const changeSource = (source: Source) => { sourceRef.current = source; void saveSongListSetting({ source, tagId: '', tagName: '' }); void load(source) }
  const loadMore = async(section: Shelf) => {
    if (requests.current.pending.has(section.id) || section.page >= section.maxPage) return
    const source = sourceRef.current
    const sort = songlistState.sortList[source]?.[0]?.id
    if (!sort) return
    const current = requests.current.generation
    requests.current.pending.add(section.id)
    try {
      const result = await loadPlaylists(source, section.id, section.page + 1)
      if (requests.current.generation !== current) return
      setShelves(previous => previous.map(shelf => {
        if (shelf.id !== section.id || shelf.page !== section.page) return shelf
        const items = [...new Map([...shelf.items, ...result.list].map(item => [item.id, item])).values()]
        return { ...shelf, page: section.page + 1, maxPage: items.length > shelf.items.length ? shelf.maxPage : section.page, items }
      }))
    } catch {
      // Scroll again to retry.
    } finally {
      if (requests.current.generation === current) requests.current.pending.delete(section.id)
    }
  }
  const rail = (section: Shelf) => <PlaylistRail key={section.id || 'all'} title={section.title} items={section.items} loadMore={() => { void loadMore(section) }} />
  return <View style={{ flex: 1, backgroundColor: theme['c-content-background'] }}>
    <DiscoverySearchBar onPress={openSearch} action={<SourceSelector ref={selector} onSourceChange={changeSource} />} />
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: discoveryMetrics.inset }}>
      <OpenList ref={publicList} />
    </View>
    <ScrollView contentContainerStyle={{ paddingVertical: discoveryMetrics.gap, gap: density.sectionGap }}>
      {shelves[0] ? rail(shelves[0]) : null}
      {provider ? <DiscoveryPicks key={provider + day} source={provider} day={day} /> : null}
      {shelves.slice(1).map(rail)}
      {loading ? <Text size={13} color={theme['c-font-label']} style={{ marginHorizontal: discoveryMetrics.inset }}>正在加载歌单…</Text> : null}
      {!loading && !shelves.length ? <TouchableOpacity onPress={() => { void load(sourceRef.current) }} style={{ padding: discoveryMetrics.inset }}><Text size={density.fontSize}>{error ? '歌单加载失败，点击重试' : '暂无歌单，点击重试'}</Text></TouchableOpacity> : null}
    </ScrollView>
  </View>
}

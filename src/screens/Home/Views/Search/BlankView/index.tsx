// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { Icon } from '@/components/common/Icon'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { discoveryMetrics } from '@/screens/Home/components/DiscoveryShelf'
import { DiscoveryPicks, PlaylistPicks, TopicPicks, useDiscoveryDay } from '@/screens/Home/components/DiscoveryPicks'
import HistorySearch, { type HistorySearchType } from './HistorySearch'
import HotSearch, { type HotSearchType } from './HotSearch'
import RankingShortcuts, { type RankingShortcutsType } from './RankingShortcuts'
import { SearchSections, useSearchSections } from './SearchSections'

interface BlankViewProps {
  onSearch: (keyword: string, forceMusic?: boolean) => void
  source: LX.OnlineSource | 'all'
}

export default ({ onSearch, source }: BlankViewProps) => {
  const { settings, save } = useSearchSections()
  const day = useDiscoveryDay()
  const provider = source === 'all' ? 'kw' : source
  const rankingRef = useRef<RankingShortcutsType>(null)
  const hotSearchRef = useRef<HotSearchType>(null)
  const historySearchRef = useRef<HistorySearchType>(null)
  const [hasHistory, setHasHistory] = useState(false)
  const [hasCharts, setHasCharts] = useState(false)
  const [hasTerms, setHasTerms] = useState(false)
  const t = useI18n()
  const theme = useTheme()
  const density = useInterfaceDensity()

  useEffect(() => {
    if (settings?.charts) rankingRef.current?.show(source)
  }, [source, settings?.charts])
  useEffect(() => {
    if (settings?.terms) hotSearchRef.current?.show(source)
  }, [source, settings?.terms])
  useEffect(() => {
    if (settings?.history) historySearchRef.current?.show()
  }, [settings?.history])
  if (!settings) return null
  const musicSearch = (name: string) => { onSearch(name, true) }
  const picks = settings.daily || settings.personal || settings.artists
  const empty = !(settings.history && hasHistory) && !(settings.charts && hasCharts) && !(settings.terms && hasTerms) &&
    !picks && !settings.playlists && !settings.douyin && !settings.folk

  return (
    <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled>
      <View style={[styles.content, { gap: density.railGap }]}>
        {settings.history ? <HistorySearch ref={historySearchRef} onSearch={onSearch} onHasContent={setHasHistory} /> : null}
        {settings.terms ? <HotSearch ref={hotSearchRef} onSearch={onSearch} onHasContent={setHasTerms} /> : null}
        <SearchSections provider={provider} settings={settings} save={save} />
        {settings.charts ? <RankingShortcuts ref={rankingRef} onHasContent={setHasCharts}
          onSearchFolk={settings.folk ? () => { musicSearch('民谣') } : undefined} /> : null}
        {settings.playlists ? <PlaylistPicks key={provider} source={provider} /> : null}
        {picks ? <DiscoveryPicks key={provider + day} source={provider} day={day} daily={settings.daily}
          personal={settings.personal} onArtist={settings.artists ? musicSearch : undefined} /> : null}
        {settings.douyin ? <TopicPicks key={'douyin:' + provider + day} topic="douyin" source={provider} day={day} onSearch={musicSearch} /> : null}
        {settings.folk ? <TopicPicks key={'folk:' + provider + day} topic="folk" source={provider} day={day} onSearch={musicSearch} /> : null}
        {empty ? (
          <View style={styles.welcome}>
            <Icon name="search-2" rawSize={20} color={theme['c-font-label']} />
            <Text size={13} color={theme['c-font-label']}>{t('search_music_artist_playlist')}</Text>
          </View>
        ) : null}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingTop: 0, paddingBottom: discoveryMetrics.sectionGap, gap: discoveryMetrics.gap },
  welcome: { alignItems: 'center', justifyContent: 'center', paddingTop: 24, paddingHorizontal: discoveryMetrics.inset, gap: 7 },
})

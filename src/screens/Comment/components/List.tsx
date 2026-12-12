// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, TouchableOpacity, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import CommentFloor from './CommentFloor'
import { filterList, type Comment, type CommentInfo } from '../utils'

export interface CommentPageProps {
  musicInfo: LX.Music.MusicInfoOnline
  onUpdateTotal: (total: number) => void
}

type Request = (track: LX.Music.MusicInfoOnline, page: number, limit: number) => Promise<CommentInfo>
type Phase = 'loading' | 'refreshing' | 'idle' | 'end' | 'error'

const renderComment = ({ item }: { item: Comment }) => <CommentFloor comment={item} />
const keyForComment = (item: Comment) => String(item.id)

// The parent keys each tab to its track. A disposed or superseded request must
// never repopulate another track's list, change its total, or lock pagination.
export default ({ musicInfo, onUpdateTotal, request }: CommentPageProps & { request: Request }) => {
  const theme = useTheme()
  const t = useI18n()
  const [rows, setRows] = useState<Comment[]>([])
  const [phase, setPhase] = useState<Phase>('loading')
  const { current: session } = useRef({ token: 0, busy: false })
  const nextPage = useRef(1)
  const retryPage = useRef(1)

  const load = useCallback(async(page: number, refreshing = false) => {
    if (session.busy && !refreshing) return
    const current = ++session.token
    session.busy = true
    retryPage.current = page
    setPhase(refreshing ? 'refreshing' : 'loading')
    try {
      const { comments, maxPage, total } = await request(musicInfo, page, 15)
      if (current !== session.token) return
      if (!Array.isArray(comments)) throw new Error('Invalid comment response')
      const batch = filterList(comments)
      setRows(previous => page === 1 ? batch : filterList(previous.concat(batch)))
      if (page === 1) onUpdateTotal(total)
      nextPage.current = page + 1
      setPhase(batch.length && page < maxPage ? 'idle' : 'end')
    } catch {
      if (current === session.token) setPhase('error')
    } finally {
      if (current === session.token) session.busy = false
    }
  }, [musicInfo, onUpdateTotal, request, session])

  useEffect(() => {
    void load(1)
    return () => { ++session.token; session.busy = false }
  }, [load, session])

  const isEmpty = !rows.length
  const status = phase === 'error'
    ? (
        <TouchableOpacity accessibilityRole="button" testID="sonar-comment-retry"
          style={[styles.retry, { backgroundColor: theme['c-primary-alpha-900'] }]}
          onPress={() => { void load(retryPage.current) }}>
          <Text color={theme['c-primary-font-active']} size={14}>{t('comment_load_retry')}</Text>
        </TouchableOpacity>
      )
    : phase === 'loading' || (isEmpty && phase === 'refreshing')
      ? <ActivityIndicator accessibilityLabel={t('list_loading')} color={theme['c-primary']} />
      : phase === 'end'
        ? <Text color={theme['c-font-label']} size={14}>{t(isEmpty ? 'comment_empty' : 'list_end')}</Text>
        : null

  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={isEmpty ? styles.empty : styles.content}
      data={rows}
      initialNumToRender={8}
      onEndReachedThreshold={0.35}
      removeClippedSubviews={false}
      renderItem={renderComment}
      keyExtractor={keyForComment}
      onEndReached={() => { if (phase === 'idle' && nextPage.current > 1) void load(nextPage.current) }}
      refreshControl={<RefreshControl colors={[theme['c-primary']]} refreshing={phase === 'refreshing'} onRefresh={() => { void load(1, true) }} />}
      ListEmptyComponent={<View style={styles.status}>{status}</View>}
      ListFooterComponent={!isEmpty && status ? <View style={styles.status}>{status}</View> : null}
    />
  )
}

const styles = createStyle({
  list: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 14 },
  empty: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16 },
  status: { minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  retry: { minHeight: 44, borderRadius: 7, paddingHorizontal: 16, justifyContent: 'center' },
})

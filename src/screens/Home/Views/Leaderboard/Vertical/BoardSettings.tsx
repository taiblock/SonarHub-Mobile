import { useState } from 'react'
import { FlatList, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { headerControlMetrics } from '@/components/common/headerControl'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import HeaderControlButton from '@/components/common/HeaderControlButton'
import { useTheme } from '@/store/theme/hook'
import { visibleLeaderboardBoards } from '@/core/leaderboardVisibility'
import type { BoardItem } from '@/store/leaderboard/state'
import { useI18n } from '@/lang'

interface Props {
  boards: BoardItem[]
  hidden?: readonly string[]
  active: string
  onClose: () => void
  onPlayCurrent?: () => void
  onSave: (ids: string[]) => Promise<void>
}

export default ({ boards, hidden, active, onClose, onPlayCurrent, onSave }: Props) => {
  const theme = useTheme()
  const t = useI18n()
  const density = useInterfaceDensity()
  const [shown, setShown] = useState(() => new Set(visibleLeaderboardBoards(boards, hidden).map(item => item.id)))
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const toggle = (id: string) => {
    if (saving) return
    if (shown.has(id) && shown.size === 1) { setNotice('至少保留一个榜单'); return }
    setNotice('')
    const next = new Set(shown)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setShown(next)
  }
  const save = async() => {
    if (saving || !shown.size) return
    setSaving(true); setNotice('')
    try {
      await onSave(boards.filter(board => !shown.has(board.id)).map(board => board.id))
      onClose()
    } catch {
      setSaving(false); setNotice('保存失败，请重试')
    }
  }

  // Keep primary actions reachable even in split screen or landscape with large system text.
  const { height, fontScale } = useWindowDimensions()
  const compact = height < 480 || fontScale > 1.35
  const header = (
    <View style={styles.header}>
      <View style={styles.heading}>
        <Text size={density.titleSize} style={styles.bold}>榜单设置</Text>
        <Text size={13} color={theme['c-font-label']}>显示 {shown.size} / {boards.length}</Text>
      </View>
      <Text size={13} color={theme['c-font-label']}>选择要显示在当前音源的榜单。</Text>
      <View style={styles.actions}>
        <HeaderControlButton label="全选" onPress={() => { if (!saving) { setShown(new Set(boards.map(item => item.id))); setNotice('') } }} />
        {active ? <HeaderControlButton label="只留当前" onPress={() => { if (!saving) { setShown(new Set([active])); setNotice('') } }} /> : null}
        {active && onPlayCurrent ? <HeaderControlButton label={t('play_all')} testID="sonar-board-settings-play-all"
          onPress={() => { if (!saving) onPlayCurrent() }} /> : null}
      </View>
    </View>
  )

  return <Modal visible transparent animationType="slide" onRequestClose={() => { if (!saving) onClose() }}>
    <View style={styles.scrim}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no" onPress={() => { if (!saving) onClose() }} />
      <View accessibilityViewIsModal style={[styles.sheet, compact && styles.compactSheet, { backgroundColor: theme['c-content-background'] }]}>
        <View style={[styles.grip, { backgroundColor: theme['c-border-background'] }]} />
        {!compact ? header : null}
        <FlatList ListHeaderComponent={compact ? header : undefined} data={boards} extraData={shown} keyExtractor={item => item.id}
          style={styles.list} renderItem={({ item }) => {
            const checked = shown.has(item.id)
            return <Pressable accessibilityRole="checkbox" accessibilityLabel={item.name} accessibilityState={{ checked, disabled: saving }} disabled={saving}
              onPress={() => { toggle(item.id) }} style={[styles.item, { borderBottomColor: theme['c-border-background'] }]}>
              <View style={[styles.check, { borderColor: theme['c-font-label'], backgroundColor: checked ? theme['c-primary-input-background'] : 'transparent' }]}>
                {checked ? <Text size={14} style={styles.bold}>✓</Text> : null}
              </View>
              <Text numberOfLines={1} size={density.fontSize} style={styles.itemLabel}>{item.name}</Text>
              {item.id === active ? <Text size={12} color={theme['c-font-label']}>当前</Text> : null}
            </Pressable>
          }} />
        {notice ? <Text accessibilityLiveRegion="polite" size={13} style={styles.notice}>{notice}</Text> : null}
        <View style={styles.footer}>
          <HeaderControlButton label="取消" onPress={() => { if (!saving) onClose() }} />
          <HeaderControlButton label={saving ? '保存中…' : '保存设置'} onPress={() => { void save() }} />
        </View>
      </View>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.48)' },
  sheet: { alignSelf: 'center', width: '100%', maxWidth: 560, height: '76%', borderTopLeftRadius: headerControlMetrics.sheetRadius, borderTopRightRadius: headerControlMetrics.sheetRadius, paddingHorizontal: 20, paddingBottom: 12, gap: 8 },
  grip: { width: 32, height: 4, borderRadius: 2, alignSelf: 'center', marginTop: 8, marginBottom: 4 },
  compactSheet: { height: '94%', paddingHorizontal: 14 },
  header: { gap: 8 },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  bold: { fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { flex: 1 },
  item: { minHeight: headerControlMetrics.touchHeight, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 2, borderBottomWidth: StyleSheet.hairlineWidth },
  itemLabel: { flex: 1 },
  check: { width: 20, height: 20, borderWidth: 1, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: 8 },
  notice: { paddingVertical: 3 },
})

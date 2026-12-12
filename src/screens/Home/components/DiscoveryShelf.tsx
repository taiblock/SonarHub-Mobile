import { headerControlMetrics } from '@/components/common/headerControl'
import type { ReactNode } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'

// Both browse surfaces share the same leading edge and card rhythm.
export const discoveryMetrics = { ...headerControlMetrics, inset: 12, gap: 8, sectionGap: 12, cardWidth: 112 } as const

export const discoveryRailStyle = { paddingHorizontal: discoveryMetrics.inset, gap: discoveryMetrics.gap }

export const DiscoveryShelf = ({ title, action, children, compact = false }: { title: string, action?: ReactNode, children: ReactNode, compact?: boolean }) => (
  <View>
    <View style={[styles.heading, compact && styles.compactHeading]}>
      <Text accessibilityRole="header" size={useInterfaceDensity().titleSize} style={styles.title}>{title}</Text>
      {action}
    </View>
    {children}
  </View>
)

export const DiscoveryRail = ({ children, testID }: { children: ReactNode, testID: string }) => (
  <ScrollView horizontal nestedScrollEnabled testID={testID} keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false}
    style={styles.rail} contentContainerStyle={{ ...discoveryRailStyle, gap: useInterfaceDensity().railGap }}>
    {children}
  </ScrollView>
)

// Every keyword is a plain text action. Its 44dp hit target is separate from visual spacing.
export const SearchWords = ({ words, onSearch, onRemove, expanded, testID }: {
  words: string[]
  onSearch: (keyword: string) => void
  onRemove?: (keyword: string) => void
  expanded?: boolean
  testID: string
}) => {
  const density = useInterfaceDensity()
  const items = words.map(keyword => (
    <TouchableOpacity key={keyword} accessibilityRole="button" accessibilityLabel={keyword}
      accessibilityHint={onRemove ? '长按删除这条记录' : undefined}
      style={styles.word} onPress={() => { onSearch(keyword) }}
      onLongPress={onRemove ? () => { onRemove(keyword) } : undefined}>
      <Text numberOfLines={1} size={density.fontSize}>{keyword}</Text>
    </TouchableOpacity>
  ))
  return expanded
    ? <View testID={testID} style={{ ...styles.wrap, columnGap: density.railGap }}>{items}</View>
    : <DiscoveryRail testID={testID}>{items}</DiscoveryRail>
}

const styles = StyleSheet.create({
  word: { minHeight: discoveryMetrics.touchHeight, minWidth: discoveryMetrics.touchHeight, maxWidth: 168, justifyContent: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: discoveryMetrics.inset, columnGap: discoveryMetrics.gap },
  compactHeading: { marginBottom: 0 },
  heading: { minHeight: 22, marginBottom: headerControlMetrics.gap, paddingHorizontal: discoveryMetrics.inset, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontWeight: '600', flexShrink: 1 },
  rail: { flexGrow: 0 },
})

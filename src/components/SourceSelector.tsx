// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { forwardRef, type Ref, useImperativeHandle, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import DorpDownMenu, { type DorpDownMenuProps as _DorpDownMenuProps } from '@/components/common/DorpDownMenu'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'

import { useSettingValue } from '@/store/setting/hook'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import { shortSourceLabel, headerControlMetrics, headerControlSurface } from '@/components/common/headerControl'
import { createStyle } from '@/utils/tools'

type Sources = Readonly<Array<LX.OnlineSource | 'all'>>

export interface SourceSelectorProps<S extends Sources> {
  fontSize?: number
  compact?: boolean
  shortNames?: boolean
  center?: _DorpDownMenuProps<any>['center']
  onSourceChange: (source: S[number]) => void
}

export interface SourceSelectorType<S extends Sources> {
  setSourceList: (list: S, activeSource: S[number]) => void
}

export const useSourceListI18n = (list: Sources, shortNames = false) => {
  const sourceNameType = useSettingValue('common.sourceNameType')
  const t = useI18n()
  return useMemo(() => {
    return list.map(s => {
      const name = t(`source_${sourceNameType}_${s}`)
      return { label: shortNames ? shortSourceLabel(name) : name, action: s }
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, shortNames, sourceNameType, t])
}

const Component = <S extends Sources>({ fontSize = 15, center, compact, shortNames, onSourceChange }: SourceSelectorProps<S>, ref: Ref<SourceSelectorType<S>>) => {
  const sourceNameType = useSettingValue('common.sourceNameType')
  const theme = useTheme()
  const [list, setList] = useState([] as unknown as S)
  const [source, setSource] = useState<S[number]>('kw')
  const t = useI18n()

  useImperativeHandle(ref, () => ({
    setSourceList(list, activeSource) {
      setList(list)
      setSource(activeSource)
    },
  }), [])

  const density = useInterfaceDensity()
  const sourceList_t = useSourceListI18n(list, shortNames)
  const name = t(`source_${sourceNameType}_${source}`)

  type DorpDownMenuProps = _DorpDownMenuProps<typeof sourceList_t>

  const handleChangeSource: DorpDownMenuProps['onPress'] = ({ action }) => {
    onSourceChange(action)
    setSource(action)
  }

  return (
    <DorpDownMenu
      menus={sourceList_t}
      center={center}
      onPress={handleChangeSource}
      fontSize={compact ? density.fontSize : fontSize}
      activeId={source}
    >
      <View style={compact ? (shortNames ? compactStyles.briefSource : compactStyles.compactSource) : styles.sourceMenu}>
        {compact ? <View pointerEvents="none" style={[density.frame, headerControlSurface(theme)]} /> : null}
        <Text style={{ textAlign: center ? 'center' : 'left', flexShrink: compact ? 1 : 0 }} numberOfLines={1} size={compact ? density.fontSize : fontSize}>{shortNames ? shortSourceLabel(name) : name}</Text>
        {compact ? <View pointerEvents="none" style={[compactStyles.chevron, { borderColor: theme['c-font-label'] }]} /> : null}
      </View>
    </DorpDownMenu>
  )
}

export default forwardRef(Component) as <S extends Sources>(p: SourceSelectorProps<S> & { ref?: Ref<SourceSelectorType<S>> }) => JSX.Element | null


const compactStyles = StyleSheet.create({
  chevron: { width: 6, height: 6, borderRightWidth: 1, borderBottomWidth: 1, transform: [{ rotate: '45deg' }] },
  briefSource: { minWidth: 60, maxWidth: 108, height: headerControlMetrics.touchHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 7 },
  compactSource: { minWidth: 80, maxWidth: 118, height: headerControlMetrics.touchHeight, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: headerControlMetrics.gap, paddingHorizontal: 8 },
})

const styles = createStyle({
  sourceMenu: {
    height: '100%',
    justifyContent: 'center',
    // paddingTop: 12,
    // paddingBottom: 12,
    paddingLeft: 15,
    paddingRight: 15,
    // backgroundColor: '#ccc',

  },
})

import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { Keyboard, KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { headerControlMetrics } from '@/components/common/headerControl'
import { SourceButton, useSourceColors } from '@/screens/Home/Views/Setting/settings/Basic/UserApiEditModal/sourceUi'
import { type Source } from '@/store/songlist/state'
import { parseSharedPlaylist } from './sharedPlaylist'

export interface ModalType { show: (source: Source) => void }
interface Props { onOpenId: (id: string, source: Source) => void }
const choices = [{ id: 'kw', label: '小蜗' }, { id: 'wy', label: '小芸' }, { id: 'tx', label: '小秋' }] as const

export default forwardRef<ModalType, Props>(({ onOpenId }, ref) => {
  const colors = useSourceColors()
  const [visible, setVisible] = useState(false)
  const [selected, select] = useState<Source>('kw')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const epoch = useRef(0)
  const prepared = parseSharedPlaylist(input, selected)
  const close = () => { ++epoch.current; setVisible(false); Keyboard.dismiss() }
  useImperativeHandle(ref, () => ({ show(source) {
    ++epoch.current; select(source); setInput(''); setError(''); setVisible(true)
  } }))
  const paste = async() => {
    const request = ++epoch.current
    try {
      const text = await Clipboard.getString()
      if (epoch.current !== request) return
      if (text.length > 2048) { setError('链接过长，复制公开歌单的原链接再试。'); return }
      setInput(text); setError(text.trim() ? '' : '剪贴板没有可打开的链接。')
    } catch { if (epoch.current === request) setError('没有读到剪贴板，可以手动粘贴。') }
  }
  const confirm = () => {
    if (!prepared) { setError('请选择来源后输入歌单 ID，或使用受支持的公开链接。'); return }
    close(); onOpenId(prepared.id, prepared.source)
  }
  return visible ? <Modal visible transparent animationType="fade" onRequestClose={close}>
    <KeyboardAvoidingView style={styles.shade} behavior="height">
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
      <View style={[styles.panel, { backgroundColor: colors.page, borderColor: colors.line }]} accessibilityViewIsModal>
        <View style={styles.heading}>
          <Text size={17} style={styles.bold} accessibilityRole="header">打开分享歌单</Text>
          <SourceButton label="粘贴" icon="clipboard-outline" kind="soft" onPress={() => { void paste() }} />
        </View>
        <Input autoCapitalize="none" autoCorrect={false} maxLength={2048} returnKeyType="go"
          accessibilityLabel="公开歌单链接或 ID" placeholder="公开歌单链接或 ID" value={input}
          onChangeText={text => { ++epoch.current; setInput(text); setError('') }} onSubmitEditing={confirm}
          style={[styles.input, { backgroundColor: colors.input, borderColor: colors.line }]} />
        <View style={styles.sources} accessibilityRole="tablist">
          {choices.map(({ id, label }) => <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label}
            accessibilityState={{ selected: (prepared?.source ?? selected) === id }}
            style={[styles.choice, { backgroundColor: (prepared?.source ?? selected) === id ? colors.tint : colors.panel }]}
            onPress={() => { select(id); setError('') }}>
            <Text size={13} color={(prepared?.source ?? selected) === id ? colors.accent : colors.secondary}>{label}</Text>
          </Pressable>)}
        </View>
        {error ? <Text size={12} accessibilityLiveRegion="polite" color={colors.danger}>{error}</Text> : null}
        <View style={styles.actions}>
          <SourceButton label="取消" kind="quiet" onPress={close} />
          <SourceButton label="打开" kind="primary" icon="arrow-right" disabled={!prepared} onPress={confirm} />
        </View>
      </View>
    </KeyboardAvoidingView>
  </Modal> : null
})

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(11,14,22,.48)', padding: 14, alignItems: 'center', justifyContent: 'center' },
  panel: { width: '100%', maxWidth: 470, borderWidth: StyleSheet.hairlineWidth, borderRadius: headerControlMetrics.sheetRadius, padding: 13, gap: 8 },
  heading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  bold: { fontWeight: '700', flexShrink: 1 },
  input: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: headerControlMetrics.radius, paddingHorizontal: 10 },
  sources: { flexDirection: 'row', gap: 5 },
  choice: { minHeight: 48, flexBasis: 0, flexGrow: 1, alignItems: 'center', justifyContent: 'center', borderRadius: headerControlMetrics.radius },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
})

import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import Text from '@/components/common/Text'
import AuthorizedDownload from '@/screens/Home/Views/Setting/settings/Other/AuthorizedDownload'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'

export type AuthorizedDownloadContext = { name: string, collection: boolean }

export default function AuthorizedDownloadModal({ context, onClose }: {
  context: AuthorizedDownloadContext | null
  onClose: () => void
}) {
  const t = useI18n()
  const theme = useTheme()
  if (!context) return null
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>
    <View style={styles.shade}>
      <ScrollView keyboardShouldPersistTaps="handled" style={[styles.panel, { backgroundColor: theme['c-content-background'] }]}>
        <AuthorizedDownload context={context} />
        <Pressable accessibilityRole="button" style={styles.close} onPress={onClose}>
          <Text>{t('close')}</Text>
        </Pressable>
      </ScrollView>
    </View>
  </Modal>
}

const styles = StyleSheet.create({
  shade: { flex: 1, backgroundColor: 'rgba(0,0,0,0.48)', justifyContent: 'center', alignItems: 'center' },
  panel: { width: '90%', maxWidth: 460, flexGrow: 0, flexShrink: 1, maxHeight: '85%', borderRadius: 12, padding: 12 },
  close: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
})

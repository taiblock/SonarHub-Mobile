// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { Keyboard, Modal, Pressable, StyleSheet, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import { headerControlMetrics } from '@/components/common/headerControl'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useUserApiList } from '@/store/userApi'
import List from './List'
import ImportBtn from './ImportBtn'
import { useSourceColors } from './sourceUi'

export default ({ onClose }: { onClose: () => void }) => {
  const t = useI18n()
  const colors = useSourceColors()
  const installed = useUserApiList()
  const density = useInterfaceDensity()
  const close = () => {
    Keyboard.dismiss()
    onClose()
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
        <View style={[styles.sheet, { backgroundColor: colors.page }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" size={density.titleSize} style={styles.heading}>{t('user_api_title')}</Text>
            <Text size={density.fontSize} color={colors.secondary}>已安装 {installed.length}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} style={styles.icon} onPress={close}>
              <MaterialCommunityIcons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <List />
          <ImportBtn />
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: 'rgba(5, 9, 17, 0.42)' },
  sheet: { width: '100%', maxWidth: 580, maxHeight: '94%', minHeight: 0, flexShrink: 1, borderTopLeftRadius: headerControlMetrics.sheetRadius, borderTopRightRadius: headerControlMetrics.sheetRadius, paddingTop: 6, paddingBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6 },
  heading: { fontWeight: '700', flex: 1 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})

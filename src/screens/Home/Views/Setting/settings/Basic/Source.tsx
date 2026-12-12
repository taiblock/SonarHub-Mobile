// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useStatus, useUserApiList } from '@/store/userApi'
import apiSourceInfo from '@/utils/musicSdk/api-source-info'
import UserApiEditModal from './UserApiEditModal'
import { sourceStatus, useSourceColors } from './UserApiEditModal/sourceUi'

export default memo(() => {
  const t = useI18n()
  const colors = useSourceColors()
  const [visible, setVisible] = useState(false)
  const installed = useUserApiList()
  const status = useStatus()
  const current = useSettingValue('common.apiSource')
  const source = installed.find(api => api.id === current)
  const base = apiSourceInfo.find(api => api.id === current && !api.disabled)
  const description = source ? source.name + ' · ' + sourceStatus(status)
    : base?.name ?? (installed.length ? '已安装 ' + installed.length + ' 个，点按选择' : '手动导入本地文件或 HTTPS 直链')
  const failed = source && !status.status && status.message !== 'initing'
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={t('user_api_title') + '，' + description} onPress={() => { setVisible(true) }}
        style={({ pressed }) => [styles.row, { borderColor: colors.line, backgroundColor: pressed ? colors.tint : colors.page }]}>
        <View style={[styles.icon, { backgroundColor: colors.tint }]}>
          <MaterialCommunityIcons name="waveform" size={21} color={colors.accent} />
        </View>
        <View style={styles.labels}>
          <Text size={14} style={styles.title}>{t('user_api_title')}</Text>
          <Text size={12} numberOfLines={1} ellipsizeMode="middle" color={failed ? colors.danger : colors.secondary}>{description}</Text>
        </View>
        <MaterialCommunityIcons name="chevron-right" color={colors.secondary} size={20} />
      </Pressable>
      {visible ? <UserApiEditModal onClose={() => { setVisible(false) }} /> : null}
    </View>
  )
})

const styles = StyleSheet.create({
  row: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, gap: 10, flexDirection: 'row', alignItems: 'center', minHeight: 56 },
  labels: { flex: 1, gap: 3 },
  title: { fontWeight: '600' },
  icon: { height: 34, width: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
})

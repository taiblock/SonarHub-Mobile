// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { memo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import SubTitle from '../../components/SubTitle'
import Button from '../../components/Button'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import ListImportExport, { type ListImportExportType } from './ListImportExport'

export default memo(() => {
  const t = useI18n()
  const ref = useRef<ListImportExportType>(null)
  const [busy, setBusy] = useState(false)

  return (
    <>
      <SubTitle title={t('setting_backup_part')}>
        <View style={styles.list} accessibilityState={{ busy }}>
          <Button disabled={busy} onPress={() => ref.current?.import()}>{t('setting_backup_part_import_list')}</Button>
          <Button disabled={busy} onPress={() => ref.current?.export()}>{t('setting_backup_part_export_list')}</Button>
          {busy ? (
            <View accessibilityLiveRegion="polite">
              <Text size={12}>{t('sonar_backup_busy')}</Text>
            </View>
          ) : null}
        </View>
      </SubTitle>
      <ListImportExport ref={ref} onBusy={setBusy} />
    </>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    rowGap: 6,
  },
})

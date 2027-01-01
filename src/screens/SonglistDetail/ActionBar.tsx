// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useState } from 'react'
import { View } from 'react-native'
import Button from '@/components/common/Button'
import AuthorizedDownloadModal, { type AuthorizedDownloadContext } from '@/components/common/AuthorizedDownloadModal'

import { createStyle } from '@/utils/tools'
import { pop } from '@/navigation'
import { useTheme } from '@/store/theme/hook'
import commonState from '@/store/common/state'
import Text from '@/components/common/Text'
import { handleCollect, handlePlay } from './listAction'
import songlistState from '@/store/songlist/state'
import { useI18n } from '@/lang'
import { useListInfo } from './state'
// import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()
  const info = useListInfo()
  const [download, setDownload] = useState<AuthorizedDownloadContext | null>(null)

  const back = () => {
    void pop(commonState.componentIds.songlistDetail!)
  }

  const handlePlayAll = () => {
    const detail = songlistState.listDetailInfo
    const shown = detail.id === info.id && detail.source === info.source ? detail.list : undefined
    if (info.id) void handlePlay(info.id, info.source, shown, 0, 'current')
  }

  const handleCollection = () => {
    if (!songlistState.listDetailInfo.info.name) return
    void handleCollect(info.id, info.source, songlistState.listDetailInfo.info.name || info.name)
  }

  return (
    <View style={styles.container}>
      <Button accessibilityRole="button" accessibilityLabel={t('collect_songlist')} onPress={handleCollection} style={styles.controlBtn}>
        <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('collect_songlist')}</Text>
      </Button>
      <Button accessibilityRole="button" accessibilityLabel={t('play')} onPress={handlePlayAll} style={styles.controlBtn}>
        <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('play')}</Text>
      </Button>
      <Button accessibilityRole="button" accessibilityLabel={t('authorized_download_list_action')} onPress={() => setDownload({ name: info.name, collection: true })} style={styles.controlBtn}>
        <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('authorized_download_list_action')}</Text>
      </Button>
      <AuthorizedDownloadModal context={download} onClose={() => setDownload(null)} />
      <Button accessibilityRole="button" accessibilityLabel={t('back')} onPress={back} style={styles.controlBtn}>
        <Text style={{ ...styles.controlBtnText, color: theme['c-button-font'] }}>{t('back')}</Text>
      </Button>
    </View>
  )
})

const styles = createStyle({
  container: {
    flexDirection: 'row',
    width: '100%',
    flexGrow: 0,
    flexShrink: 0,
  },
  controlBtn: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  controlBtnText: {
    fontSize: 13,
    textAlign: 'center',
  },
})


// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useState } from 'react'
import { TouchableOpacity } from 'react-native'
import Image, { getSize } from '@/components/common/Image'
import { createStyle } from '@/utils/tools'
import Text from '@/components/common/Text'
import { scaleSizeH } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'

const MAX_IMAGE_HEIGHT = scaleSizeH(260)

export default ({ url, maxWidth }: { url: string, maxWidth: number }) => {
  const [size, setSize] = useState<{ width: number, height: number } | null>(null)
  const [loading, setLoading] = useState(false)
  const theme = useTheme()
  const t = useI18n()
  const load = () => {
    if (loading || !url) return
    setLoading(true)
    getSize(url, (width, height) => {
      if (width > 0 && height > 0) setSize({ width, height })
      setLoading(false)
    }, () => { setLoading(false) })
  }

  if (size && maxWidth > 0) {
    const scale = Math.min(1, maxWidth / size.width, MAX_IMAGE_HEIGHT / size.height)
    return <Image url={url} style={{ width: size.width * scale, height: size.height * scale, borderRadius: 6 }} onError={() => { setSize(null) }} />
  }
  return (
    <TouchableOpacity accessibilityRole="button" disabled={loading} style={[styles.link, { backgroundColor: theme['c-primary-alpha-900'] }]} onPress={load}>
      <Text size={13} color={theme['c-primary-font-active']}>{t(loading ? 'list_loading' : 'comment_show_image')}</Text>
    </TouchableOpacity>
  )
}

const styles = createStyle({
  link: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 6 },
})

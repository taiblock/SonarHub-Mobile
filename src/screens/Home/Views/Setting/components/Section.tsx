// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { View } from 'react-native'

import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { headerControlMetrics } from '@/components/common/headerControl'
import { useInterfaceDensity } from '@/components/common/InterfaceDensity'
import Text from '@/components/common/Text'


interface Props {
  title: string
  children: React.ReactNode | React.ReactNode[]
}

export default ({ title, children }: Props) => {
  const theme = useTheme()
  const density = useInterfaceDensity()

  return (
    <View style={{ ...styles.container, marginBottom: density.sectionGap, borderColor: theme['c-border-background'] }}>
      <Text style={styles.title} size={density.titleSize} >{title}</Text>
      <View>
        {children}
      </View>
    </View>
  )
}


const styles = createStyle({
  container: {
    borderWidth: 1,
    borderRadius: headerControlMetrics.radius,
    padding: 12,
    marginBottom: 12,
  },
  title: {
    fontWeight: '600',
    marginBottom: 10,
    // lineHeight: 16,
  },
})

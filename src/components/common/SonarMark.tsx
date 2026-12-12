import { Image } from 'react-native'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const mark = require('@/resources/images/sonar.png')

export default ({ size }: { size: number }) => (
  <Image source={mark} accessibilityLabel="Sonar Hub" style={{ width: size, height: size }} />
)

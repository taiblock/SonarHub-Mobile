// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { Navigation } from 'react-native-navigation'

let launched = false
const handlers: Array<() => void> = []


export const listenLaunchEvent = () => {
  Navigation.events().registerAppLaunchedListener(() => {
    // console.log('Register app launched listener', launched)
    launched = true
    for (const handler of handlers) setImmediate(handler)
  })
}

export const onAppLaunched = (handler: () => void) => {
  handlers.push(handler)
  if (launched) {
    setImmediate(handler)
  }
}

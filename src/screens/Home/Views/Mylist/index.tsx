// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import MusicList from './MusicList'
import MyList from './MyList'

export default () => {
  const [showLists, setShowLists] = useState(true)
  useEffect(() => {
    const changeVisible = (value: boolean) => { setShowLists(value) }
    global.app_event.on('changeLoveListVisible', changeVisible)
    return () => { global.app_event.off('changeLoveListVisible', changeVisible) }
  }, [])
  return <View style={{ flex: 1 }}>
    <View style={{ flex: 1, display: showLists ? 'flex' : 'none', paddingHorizontal: 14, paddingTop: 8 }}><MyList /></View>
    <View style={{ flex: 1, display: showLists ? 'none' : 'flex' }}><MusicList /></View>
  </View>
}

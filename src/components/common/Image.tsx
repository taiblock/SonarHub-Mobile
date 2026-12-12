// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { BorderRadius } from '@/theme'
import { createStyle } from '@/utils/tools'
import { type ComponentProps, memo, useCallback, useEffect, useMemo, useState } from 'react'
import { View, type ViewProps, StyleSheet, Image as FastImage } from 'react-native'
// import FastImage, { type FastImageProps } from 'react-native-fast-image'
import { useLayout } from '@/utils/hooks'
// export type { OnLoadEvent } from 'react-native-fast-image'

export interface ImageProps extends ViewProps {
  style: ComponentProps<typeof FastImage>['style']
  url?: string | number | null
  cache?: boolean
  fadeDuration?: number
  resizeMode?: ComponentProps<typeof FastImage>['resizeMode']
  onError?: (url: string | number) => void
}


export const defaultHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36',
}

const EmptyPic = memo(({ style, nativeID }: { style: ImageProps['style'], nativeID: ImageProps['nativeID'] }) => {
  const { onLayout, width } = useLayout()
  const disc = width * 0.72
  return (
    <View accessible={false} testID="sonar-artwork-placeholder"
      style={StyleSheet.compose(styles.emptyPic, style)} onLayout={onLayout} nativeID={nativeID}>
      {[1, 0.76, 0.52].map((scale, index) => <View key={scale} style={[styles.groove, {
        width: disc * scale,
        height: disc * scale,
        borderRadius: disc * scale / 2,
        borderColor: index === 0 ? '#4C8C96' : '#2C536B',
      }]} />)}
      <View style={styles.wave}>{[0.46, 0.78, 0.46].map((scale, index) => <View key={index} style={{
        width: Math.max(1, disc * 0.1),
        height: disc * scale * 0.68,
        borderRadius: disc * 0.09,
        marginHorizontal: disc * 0.035,
        backgroundColor: '#91E4D5',
      }} />)}</View>
    </View>
  )
})

const Image = memo(({ url, cache, fadeDuration, resizeMode = 'cover', style, onError, nativeID }: ImageProps) => {
  const [isError, setError] = useState(false)
  const handleError = useCallback(() => {
    setError(true)
    onError?.(url!)
  }, [onError, url])
  useEffect(() => {
    setError(false)
  }, [url])
  let uri = typeof url == 'number'
    ? FastImage.resolveAssetSource(url).uri
    : url?.startsWith('/')
      ? 'file://' + url
      : url
  const showDefault = useMemo(() => !uri || isError, [isError, uri])
  return (
    showDefault ? <EmptyPic style={style} nativeID={nativeID} />
      : (
          <FastImage
            style={style}
            source={{
              uri: uri!,
              headers: defaultHeaders,
              cache: cache === false ? 'reload' : 'force-cache',
              // priority: FastImage.priority.normal,
              // cache: cache === false ? 'web' : 'immutable',
            }}
            onError={handleError}
            resizeMode={resizeMode}
            fadeDuration={fadeDuration}
            nativeID={nativeID}
          />
        )
  )
}, (prevProps, nextProps) => {
  return prevProps.url == nextProps.url &&
    prevProps.fadeDuration === nextProps.fadeDuration &&
    prevProps.style == nextProps.style &&
    prevProps.nativeID == nextProps.nativeID
})

export const getSize = (uri: string, success: (width: number, height: number) => void, failure?: (error: any) => void) => {
  FastImage.getSize(uri, success, failure)
}
export const clearMemoryCache = async() => {
  // return Promise.all([FastImage.clearMemoryCache(), FastImage.clearDiskCache()])
}
export default Image

const styles = createStyle({
  emptyPic: {
    borderRadius: BorderRadius.normal,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#14243E',
    overflow: 'hidden',
  },
  groove: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth },
  wave: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
})

// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { type ComponentProps, memo, useCallback, useEffect, useMemo, useState } from 'react'
import { type ViewProps, Image as FastImage } from 'react-native'
import { View } from 'react-native'
import { Icon } from './Icon'
import { useTheme } from '@/store/theme/hook'
// import FastImage, { type FastImageProps } from 'react-native-fast-image'
// export type { OnLoadEvent } from 'react-native-fast-image'

export interface ImageProps extends ViewProps {
  style: ComponentProps<typeof FastImage>['style']
  url?: string | number | null
  cache?: boolean
  songPlaceholder?: boolean
  fadeDuration?: number
  resizeMode?: ComponentProps<typeof FastImage>['resizeMode']
  onError?: (url: string | number) => void
}


export const defaultHeaders = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/69.0.3497.100 Safari/537.36',
}

const EmptyPic = memo(({ style, nativeID }: { style: ImageProps['style'], nativeID: ImageProps['nativeID'] }) => {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const sonarArtwork = require('@/resources/images/sonar.png')
  return <FastImage accessible={false} testID="sonar-artwork-placeholder" source={sonarArtwork}
    resizeMode="contain" style={style} nativeID={nativeID} />
})

const SongPlaceholder = memo(({ style, nativeID }: { style: ImageProps['style'], nativeID: ImageProps['nativeID'] }) => {
  const theme = useTheme()
  return <View accessible={false} testID="sonar-missing-song-cover" nativeID={nativeID}
    style={[style, { backgroundColor: theme['c-primary-background-hover'], alignItems: 'center', justifyContent: 'center' }]}>
    <Icon name="music-note" rawSize={16} color={theme['c-font-label']} />
  </View>
})

const Image = memo(({ url, cache, songPlaceholder, fadeDuration, resizeMode = 'cover', style, onError, nativeID }: ImageProps) => {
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
    showDefault ? songPlaceholder
      ? <SongPlaceholder style={style} nativeID={nativeID} />
      : <EmptyPic style={style} nativeID={nativeID} />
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
    prevProps.songPlaceholder === nextProps.songPlaceholder &&
    prevProps.resizeMode === nextProps.resizeMode &&
    prevProps.cache === nextProps.cache &&
    prevProps.onError === nextProps.onError &&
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

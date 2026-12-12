// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { useRef, forwardRef, useImperativeHandle, useState } from 'react'
import type { TextInput } from 'react-native'
import SearchField from '@/components/common/SearchField'
import { useI18n } from '@/lang'

export interface SearchInputProps {
  onChangeText: (text: string) => void
  onSubmit: (text: string) => void
  onClear: () => void
  onBlur: () => void
  onTouchStart: () => void
}

export interface SearchInputType {
  setText: (text: string) => void
  getText: () => string
  blur: () => void
}

export default forwardRef<SearchInputType, SearchInputProps>(({ onChangeText, onSubmit, onClear, onBlur, onTouchStart }, ref) => {
  const t = useI18n()
  const [text, setText] = useState('')
  const inputRef = useRef<TextInput>(null)
  useImperativeHandle(ref, () => ({
    setText,
    getText: () => text.trim(),
    blur() { inputRef.current?.blur() },
  }), [text])

  return (
    <SearchField
      ref={inputRef}
      placeholder={t('search_music_artist_playlist')}
      value={text}
      onChangeText={value => {
        setText(value)
        if (value.trim()) onChangeText(value.trim())
        else onClear()
      }}
      onFocus={onTouchStart}
      onBlur={onBlur}
      onSubmitEditing={({ nativeEvent }) => { onSubmit(nativeEvent.text.trim()) }}
      onTouchStart={onTouchStart}
    />
  )
})

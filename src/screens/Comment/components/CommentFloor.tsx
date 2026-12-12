// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { memo, useState } from 'react'
import { View } from 'react-native'
import { BorderWidths } from '@/theme'
import { Icon } from '@/components/common/Icon'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { type Comment } from '../utils'
import Text from '@/components/common/Text'
import { useLayout } from '@/utils/hooks'
import { useI18n } from '@/lang'
import Image from '@/components/common/Image'
import CommentImage from './CommentImage'
import CommentText from './CommentText'
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'

const CommentFloor = memo(({ comment, nested = false }: {
  comment: Comment
  nested?: boolean
}) => {
  const theme = useTheme()
  const t = useI18n()
  const [failed, setFailed] = useState<string | number>()
  const { onLayout, width } = useLayout()
  const meta = [comment.timeStr, comment.location ? t('location', { location: comment.location }) : null].filter(Boolean).join(' · ')

  return (
    <View style={nested ? styles.nested : [styles.row, { borderBottomColor: theme['c-list-header-border-bottom'] }]}>
      {!nested && (comment.avatar && failed !== comment.avatar
        ? <Image url={comment.avatar} onError={setFailed} style={styles.avatar} />
        : <MaterialCommunityIcons name="account-circle" size={34} color={theme['c-font-label']} accessible={false} />)}
      <View style={styles.content}>
        <View style={styles.info}>
          <Text selectable numberOfLines={1} style={styles.name} size={nested ? 13 : 14}>
            {comment.userName}
          </Text>
          {comment.likedCount != null ? (
            <View style={styles.like}>
              <Icon name="thumbs-up" color={theme['c-font-label']} size={13} />
              <Text numberOfLines={1} size={12} color={theme['c-font-label']}>{comment.likedCount}</Text>
            </View>
          ) : null}
        </View>
        {meta ? <Text numberOfLines={1} size={11} color={theme['c-font-label']} style={styles.meta}>{meta}</Text> : null}
        {comment.text ? <CommentText text={comment.text} /> : null}
        {comment.images?.length ? (
          <View style={styles.images} onLayout={onLayout}>
            {comment.images.map((url, index) => <CommentImage key={url + String(index)} url={url} maxWidth={width} />)}
          </View>
        ) : null}
        {comment.reply?.length ? (
          <View style={nested ? styles.thread : [styles.replies, { backgroundColor: theme['c-primary-alpha-900'] }]}>
            {comment.reply.map(c => <CommentFloor comment={c} nested key={c.id} />)}
          </View>
        ) : null}
      </View>
    </View>
  )
})

const styles = createStyle({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, paddingVertical: 13, borderBottomWidth: BorderWidths.normal },
  nested: { flexDirection: 'row', paddingVertical: 6 },
  avatar: { width: 34, height: 34, borderRadius: 17 },
  content: { flex: 1, minWidth: 0 },
  info: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  name: { flex: 1, fontWeight: '600' },
  meta: { marginTop: 2 },
  like: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '42%' },
  images: { marginTop: 6, width: '100%', gap: 6 },
  replies: { marginTop: 10, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 7 },
  thread: { marginTop: 6 },
})

export default CommentFloor

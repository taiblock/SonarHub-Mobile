// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { getNewComment } from './utils'
import List, { type CommentPageProps } from './components/List'

export default (props: CommentPageProps) => <List {...props} request={getNewComment} />

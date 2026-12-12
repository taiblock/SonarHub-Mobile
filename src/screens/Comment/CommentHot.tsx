// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { getHotComment } from './utils'
import List, { type CommentPageProps } from './components/List'

export default (props: CommentPageProps) => <List {...props} request={getHotComment} />

import commonState from '@/store/common/state'
import { setNavActiveId } from '@/core/common'
import type { InitState } from '@/store/common/state'
let previous: InitState['navActiveId'] = 'nav_songlist'
export const openSearch = () => { if (commonState.navActiveId !== 'nav_search') previous = commonState.navActiveId; setNavActiveId('nav_search') }
export const closeSearch = () => { setNavActiveId(previous) }

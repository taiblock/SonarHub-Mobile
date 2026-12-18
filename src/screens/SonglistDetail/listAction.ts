// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { createList } from '@/core/list'
import type { CollectionPlaybackSelection } from '@/core/collectionOrder'
import { playSourcePlaylist } from '@/core/discoveryPlayback'
import { getListDetailAll } from '@/core/songlist'
import listState from '@/store/list/state'
import syncSourceList from '@/core/syncSourceList'
import { confirmDialog, toMD5, toast } from '@/utils/tools'
import { type Source } from '@/store/songlist/state'

const getListId = (id: string, source: LX.OnlineSource) => `${source}__${id}`

export const handlePlay = async(id: string, source: Source, list?: LX.Music.MusicInfoOnline[], index = 0, ordered: boolean | CollectionPlaybackSelection = false) => {
  await playSourcePlaylist(source, id, list, index, false, ordered)
}

export const handleCollect = async(id: string, source: Source, name: string) => {
  const listId = getListId(id, source)

  const targetList = listState.userList.find(l => l.source === source && (l.sourceListId === id || l.sourceListId === listId))
  if (targetList) {
    const confirm = await confirmDialog({
      message: global.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: global.i18n.t('list_import_part_button_cancel'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    await syncSourceList(targetList).catch(() => { toast(global.i18n.t('list_error')) })
    return
  }

  const list = await getListDetailAll(source, id).catch(() => null)
  if (!list) {
    toast(global.i18n.t('list_error'))
    return
  }
  await createList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: id,
  })
  toast(global.i18n.t('collect_success'))
}

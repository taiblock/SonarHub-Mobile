// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { createList } from '@/core/list'
import type { CollectionPlaybackSelection } from '@/core/collectionOrder'
import { playSourceQueue } from '@/core/discoveryPlayback'
import { getListDetail, getListDetailAll } from '@/core/leaderboard'
import listState from '@/store/list/state'
import syncSourceList from '@/core/syncSourceList'
import { confirmDialog, toMD5, toast } from '@/utils/tools'


const getListId = (id: string) => `board__${id}`

export const handlePlay = async(id: string, list?: LX.Music.MusicInfoOnline[], index = 0, ordered: boolean | CollectionPlaybackSelection = false) => {
  if (list?.[index]?.meta?.chartOnly) {
    toast(global.i18n.t('chart_preview_only'))
    return
  }
  const allowed = (rows: LX.Music.MusicInfoOnline[]) => rows.filter(track => !track.meta?.chartOnly)
  const safeIndex = list ? (index === 0 ? 0 : allowed(list.slice(0, index)).length) : index
  const [source] = id.split('__') as [LX.OnlineSource, string]
  await playSourceQueue({
    id: getListId(id),
    source,
    first: async() => {
      const result = await getListDetail(id, 1)
      return { ...result, list: allowed(result.list) }
    },
    all: async() => allowed(await getListDetailAll(id)),
    rows: list ? allowed(list) : undefined,
    index: safeIndex,
    ordered,
  })
}

export const handleCollect = async(id: string, name: string, source: LX.OnlineSource) => {
  const listId = getListId(id)
  const targetList = listState.userList.find(l => l.sourceListId == listId)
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

  const list = await getListDetailAll(id).catch(() => null)
  if (!list) {
    toast(global.i18n.t('list_error'))
    return
  }
  await createList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: listId,
  })
  toast(global.i18n.t('collect_success'))
}

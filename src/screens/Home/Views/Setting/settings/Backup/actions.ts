// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { LIST_IDS } from '@/config/constant'
import { createList, getListMusics, overwriteList, overwriteListFull, overwriteListMusics } from '@/core/list'
import { filterMusicList, fixNewMusicInfoQuality, toNewMusicInfo } from '@/utils'
import { log } from '@/utils/log'
import { confirmDialog, handleReadFile, handleSaveFile, showImportTip, toast } from '@/utils/tools'
import listState from '@/store/list/state'
import { mergePlaylistBackup } from './playlistBackup'

type FullList = LX.List.MyDefaultListInfoFull | LX.List.MyLoveListInfoFull | LX.List.UserListInfoFull

const getAllLists = async() => {
  const headers = [listState.defaultList, listState.loveList, ...listState.userList].map(item => ({ ...item }))
  const lists: FullList[] = []
  for (let i = 0; i < headers.length; i += 4) {
    const batch = await Promise.all(headers.slice(i, i + 4).map(async info => ({
      ...info, list: await getListMusics(info.id),
    })))
    lists.push(...batch)
  }
  return lists
}

const importOldListData = async(lists: FullList[]) => {
  const merged = mergePlaylistBackup(await getAllLists(), lists, rows => filterMusicList(rows.map(m => toNewMusicInfo(m))))
  await overwriteListFull(merged)
}
const importNewListData = async(lists: FullList[]) => {
  const merged = mergePlaylistBackup(await getAllLists(), lists, rows => filterMusicList(rows).map(m => fixNewMusicInfoQuality(m)))
  await overwriteListFull(merged)
}

const commitListPart = async(listData: LX.ConfigFile.MyListInfoPart['data'], position: number) => {
  if (!Array.isArray(listData.list) || !listData.id || typeof listData.name !== 'string') throw Error('Invalid playlist')
  const targetList = listState.allList.find(l => l.id === listData.id)
  if (targetList) {
    const confirm = await confirmDialog({
      message: global.i18n.t('list_import_part_confirm', { importName: listData.name, localName: targetList.name }),
      cancelButtonText: global.i18n.t('list_import_part_button_cancel'),
      confirmButtonText: global.i18n.t('list_import_part_button_confirm'),
      bgClose: false,
    })
    if (confirm) {
      listData.name = targetList.name
      await overwriteList(listData)
      return
    }
    listData.id += '__' + Date.now()
  }
  const userList = listData as LX.List.UserListInfoFull
  await createList({
    name: userList.name,
    id: userList.id,
    list: userList.list,
    source: userList.source,
    sourceListId: userList.sourceListId,
    position: Math.max(position, -1),
  })
}

export const handleImportListPart = async(listData: LX.ConfigFile.MyListInfoPart['data'], position: number = listState.userList.length) => {
  try {
    await commitListPart(listData, position)
    toast(global.i18n.t('setting_backup_part_import_list_tip_success'))
  } catch (err) {
    log.error(err)
    toast(global.i18n.t('setting_backup_part_import_list_tip_error'))
  }
}

const showConfirm = async() => {
  return confirmDialog({
    message: global.i18n.t('list_import_part_confirm_tip'),
    cancelButtonText: global.i18n.t('dialog_cancel'),
    confirmButtonText: global.i18n.t('confirm_button_text'),
    bgClose: false,
  })
}
const importPlayList = async(path: string) => {
  const configData = await handleReadFile<any>(path)
  switch (configData.type) {
    case 'defautlList': // 兼容0.6.2及以前版本的列表数据
      if (!await showConfirm()) return true
      await overwriteListMusics(LIST_IDS.DEFAULT, filterMusicList((configData.data as LX.List.MyDefaultListInfoFull).list.map(m => toNewMusicInfo(m))))
      break
    case 'playList':
      if (!await showConfirm()) return true
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      await importOldListData(configData.data)
      break
    case 'playList_v2':
      if (!await showConfirm()) return true
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      await importNewListData(configData.data)
      break
    case 'allData':
      if (!await showConfirm()) return true
      // 兼容0.6.2及以前版本的列表数据
      if (configData.defaultList) await overwriteListMusics(LIST_IDS.DEFAULT, filterMusicList((configData.defaultList as LX.List.MyDefaultListInfoFull).list.map(m => toNewMusicInfo(m))))
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      else await importOldListData(configData.playList)
      break
    case 'allData_v2':
      if (!await showConfirm()) return true
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      await importNewListData(configData.playList)
      break
    case 'playListPart':
    case 'playListPart_v2': {
      const data = configData.data as LX.ConfigFile.MyListInfoPart['data']
      const tracks = configData.type === 'playListPart'
        ? filterMusicList(data.list.map(m => toNewMusicInfo(m)))
        : filterMusicList(data.list).map(m => fixNewMusicInfoQuality(m))
      if (data.list.length && !tracks.length) throw Error('No valid songs')
      await handleImportListPart({ ...data, list: tracks })
      return true
    }
    default:
      showImportTip(configData.type as string)
      return true
  }
}

export const handleImportList = async(path: string) => {
  toast(global.i18n.t('setting_backup_part_import_list_tip_unzip'))
  try {
    if (await importPlayList(path)) return
    toast(global.i18n.t('setting_backup_part_import_list_tip_success'))
  } catch (err) {
    log.error(err)
    toast(global.i18n.t('setting_backup_part_import_list_tip_error'))
  }
}

export const handleExportList = async(path: string) => {
  toast(global.i18n.t('setting_backup_part_export_list_tip_zip'))
  try {
    await handleSaveFile(path + '/lx_list.lxmc', { type: 'playList_v2', data: await getAllLists() })
    toast(global.i18n.t('setting_backup_part_export_list_tip_success'))
  } catch (err) {
    log.error(err)
    toast(global.i18n.t('setting_backup_part_export_list_tip_failed'))
  }
}

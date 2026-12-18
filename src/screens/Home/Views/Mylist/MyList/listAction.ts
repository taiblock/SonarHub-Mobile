// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { addListMusics, getListMusics, removeListMusics, removeUserList, setFetchingListStatus, updateListMusics } from '@/core/list'
import { confirmDialog, handleReadFile, handleSaveFile, showImportTip, toast } from '@/utils/tools'
import syncSourceList from '@/core/syncSourceList'
import { log } from '@/utils/log'
import { filterFileName, filterMusicList, fixNewMusicInfoQuality, formatPlayTime2, toNewMusicInfo } from '@/utils'
import { handleImportListPart } from '@/screens/Home/Views/Setting/settings/Backup/actions'
import { readMetadata, scanAudioFiles, type MusicMetadataFull } from '@/utils/localMediaMetadata'
import settingState from '@/store/setting/state'
import { type FileType } from '@/utils/fs'

export const handleRemove = (listInfo: LX.List.UserListInfo) => {
  void confirmDialog({
    message: global.i18n.t('list_remove_tip', { name: listInfo.name }),
    confirmButtonText: global.i18n.t('list_remove_tip_button'),
  }).then(isRemove => {
    if (!isRemove) return
    void removeUserList([listInfo.id])
  })
}

const readListData = async(path: string) => {
  const doc = await handleReadFile<{ type: string, data: LX.ConfigFile.MyListInfoPart['data'] }>(path)
  if (doc.type !== 'playListPart' && doc.type !== 'playListPart_v2') {
    showImportTip(doc.type)
    return null
  }
  const rows = doc.data.list
  const list = doc.type === 'playListPart'
    ? filterMusicList(rows.map(m => toNewMusicInfo(m)))
    : filterMusicList(rows).map(m => fixNewMusicInfoQuality(m))
  if (rows.length && !list.length) throw Error('Invalid playlist')
  return { ...doc.data, list }
}

export const handleImport = async(path: string, position: number) => {
  toast(global.i18n.t('setting_backup_part_import_list_tip_unzip'))
  try {
    const listData = await readListData(path)
    if (listData) await handleImportListPart(listData, position)
  } catch (err) {
    log.error(err)
    toast(global.i18n.t('setting_backup_part_import_list_tip_error'))
  }
}

export const handleExport = async(listInfo: LX.List.MyListInfo, path: string) => {
  toast(global.i18n.t('setting_backup_part_export_list_tip_zip'))
  try {
    await handleSaveFile(path + '/lx_list_part_' + filterFileName(listInfo.name) + '.lxmc', {
      type: 'playListPart_v2',
      data: { ...listInfo, list: await getListMusics(listInfo.id) },
    })
    toast(global.i18n.t('setting_backup_part_export_list_tip_success'))
  } catch (err) {
    log.error(err)
    toast(global.i18n.t('setting_backup_part_export_list_tip_failed'))
  }
}

export const handleSync = (listInfo: LX.List.UserListInfo) => {
  void confirmDialog({
    message: global.i18n.t('list_sync_confirm_tip', { name: listInfo.name }),
    confirmButtonText: global.i18n.t('list_remove_tip_button'),
  }).then(isSync => {
    if (!isSync) return
    void syncSourceList(listInfo).then(() => {
      toast(global.i18n.t('list_update_success', { name: listInfo.name }))
    }).catch(() => {
      toast(global.i18n.t('list_update_error', { name: listInfo.name }))
    })
  })
}

export const buildLocalMusicInfoByFilePath = (file: FileType): LX.Music.MusicInfoLocal => {
  const index = file.name.lastIndexOf('.')
  return {
    id: file.path,
    name: file.name.substring(0, index),
    singer: '',
    source: 'local',
    interval: null,
    meta: {
      albumName: '',
      filePath: file.path,
      songId: file.path,
      picUrl: '',
      ext: file.name.substring(index + 1),
    },
  }
}
export const buildLocalMusicInfo = (filePath: string, metadata: MusicMetadataFull): LX.Music.MusicInfoLocal => {
  return {
    id: filePath,
    name: metadata.name,
    singer: metadata.singer,
    source: 'local',
    interval: formatPlayTime2(metadata.interval),
    meta: {
      albumName: metadata.albumName,
      filePath,
      songId: filePath,
      picUrl: '',
      ext: metadata.ext,
    },
  }
}
// Read at most five native records at once, and drain every pending update
// before clearing the spinner. Do not schedule timers that outlive the import.
const importJobs = new Set<string>()
export const handleImportMediaFile = async(listInfo: LX.List.MyListInfo, path: string) => {
  const id = listInfo.id
  if (importJobs.has(id)) return
  importJobs.add(id)
  try {
    setFetchingListStatus(id, true)
    const files = await scanAudioFiles(path)
    if (!files.length) {
      toast(global.i18n.t('list_select_local_file_empty_tip'), 'long')
      return
    }
    const existing = new Set((await getListMusics(id)).map(item => item.id))
    await addListMusics(id, files.map(buildLocalMusicInfoByFilePath), settingState.setting['list.addMusicLocationType'])
    toast(global.i18n.t('list_select_local_file_temp_add_tip', { total: files.length }), 'long')
    let lastUpdate = Date.now()
    let pending: Array<{ id: string, musicInfo: LX.Music.MusicInfoLocal }> = []
    const failedNew: string[] = []
    let failed = 0
    for (let i = 0; i < files.length; i += 5) {
      const batch = await Promise.all(files.slice(i, i + 5).map(async file => {
        try {
          const info = await readMetadata(file.path)
          return info ? buildLocalMusicInfo(file.path, info) : null
        } catch {
          return null
        }
      }))
      for (let j = 0; j < batch.length; j++) {
        const musicInfo = batch[j]
        if (musicInfo) pending.push({ id, musicInfo })
        else {
          failed++
          const path = files[i + j].path
          if (!existing.has(path)) failedNew.push(path)
        }
      }
      if (pending.length && (pending.length >= 256 || Date.now() - lastUpdate >= 1000 || i + 5 >= files.length)) {
        await updateListMusics(pending)
        pending = []
        lastUpdate = Date.now()
      }
    }
    if (failedNew.length) await removeListMusics(id, failedNew)
    if (failed) {
      toast(global.i18n.t('list_select_local_file_result_failed_tip', { total: files.length, success: files.length - failed, failed }), 'long')
    } else toast(global.i18n.t('list_select_local_file_result_tip', { total: files.length }), 'long')
  } catch {
    toast(global.i18n.t('sonar_local_import_failed'), 'long')
  } finally {
    importJobs.delete(id)
    setFetchingListStatus(id, false)
  }
}

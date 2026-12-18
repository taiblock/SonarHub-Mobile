// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import { importUserApi } from '@/core/userApi'
import { state } from '@/store/userApi'
import { readFile } from '@/utils/fs'
import { confirmDialog, toast } from '@/utils/tools'
import { checkSyntax, scriptNotice, scriptPreview, syntaxReason } from './sourceCatalog'

export const handleImportScript = async(script: string, isCurrent = () => true, prechecked?: 'ok' | 'unknown') => {
  if (state.list.length >= 20) {
    toast('已达 20 个音源上限，请先移除不需要的音源。', 'long')
    return false
  }
  try {
    if (scriptNotice(script)) throw new Error('来源标记停用或异常，未导入。')
    const name = scriptPreview(script)
    if (!name) throw new Error('请检查脚本格式和大小。')
    const syntax = prechecked ?? await checkSyntax(script)
    if (syntax === 'empty' || syntax === 'invalid') throw new Error(syntaxReason(syntax))
    if (!isCurrent() || !await confirmDialog({
      title: '确认导入脚本？',
      message: (syntax === 'unknown' ? '未完成语法检查，仍要手动导入？\n' : '') + '脚本自报名称：' + name + '\n启用后可运行代码并发起网络请求。仅导入你信任且有权使用的脚本。导入后不会自动启用。',
      confirmButtonText: '确认导入',
    }) || !isCurrent()) return false
    if (state.list.length >= 20) throw new Error('已达 20 个音源上限。')
    await importUserApi(script)
    toast(global.i18n.t('user_api_import_success_tip'))
    return true
  } catch (error) {
    toast(global.i18n.t('user_api_import_failed_tip', { message: error instanceof Error ? error.message : '请检查音源文件' }), 'long')
    return false
  }
}

export const handleImportLocalFile = (path: string) => {
  void readFile(path).then(async script => {
    if (script == null) throw new Error('读取文件失败')
    await handleImportScript(script)
  }).catch(() => {
    toast(global.i18n.t('user_api_import_failed_tip', { message: '读取文件失败，请重新选择。' }), 'long')
  })
}

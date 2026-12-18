// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { LXM_FILE_EXT_RXP } from '@/config/constant'
import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { handleExportList, handleImportList } from './actions'

type Action = 'import' | 'export'
export interface ListImportExportType {
  import: () => void
  export: () => void
}

export default forwardRef<ListImportExportType, { onBusy: (busy: boolean) => void }>(({ onBusy }, ref) => {
  const [visible, setVisible] = useState(false)
  const choosePathRef = useRef<ChoosePathType>(null)
  const actionRef = useRef<Action | null>(null)
  const busy = useRef(false)
  const open = (action: Action) => {
    if (busy.current) return
    actionRef.current = action
    const show = () => {
      if (actionRef.current !== action || busy.current) return
      choosePathRef.current?.show({
        title: global.i18n.t(action === 'import' ? 'list_import_part_desc' : 'list_export_part_desc'),
        dirOnly: action === 'export',
        filter: LXM_FILE_EXT_RXP,
      })
    }
    if (visible) show()
    else {
      setVisible(true)
      requestAnimationFrame(show)
    }
  }
  useImperativeHandle(ref, () => ({
    import: () => { open('import') },
    export: () => { open('export') },
  }))

  const confirm = async(path: string) => {
    if (busy.current || !actionRef.current || !path) return
    const action = actionRef.current
    actionRef.current = null
    busy.current = true
    onBusy(true)
    try {
      if (action === 'import') await handleImportList(path)
      else await handleExportList(path)
    } finally {
      busy.current = false
      onBusy(false)
    }
  }
  return visible ? <ChoosePath ref={choosePathRef} onConfirm={path => { void confirm(path) }} /> : null
})

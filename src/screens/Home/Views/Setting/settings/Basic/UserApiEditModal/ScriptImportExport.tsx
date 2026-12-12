// Modified by Sonar Hub for Android, 2026-12-12. Upstream attribution: NOTICE.
import ChoosePath, { type ChoosePathType } from '@/components/common/ChoosePath'
import { USER_API_SOURCE_FILE_EXT_RXP } from '@/config/constant'
import { forwardRef, useImperativeHandle, useRef, useState, useEffect } from 'react'
import { handleImportLocalFile } from './action'

export interface ScriptImportExportType {
  import: () => void
}

export default forwardRef<ScriptImportExportType, {}>((props, ref) => {
  const [ready, setReady] = useState(false)
  const choosePathRef = useRef<ChoosePathType>(null)
  const open = () => choosePathRef.current?.show({
    title: global.i18n.t('user_api_import_desc'),
    dirOnly: false,
    filter: USER_API_SOURCE_FILE_EXT_RXP,
  })

  useEffect(() => {
    if (ready) open()
  }, [ready])

  useImperativeHandle(ref, () => ({
    import() {
      if (ready) open()
      else setReady(true)
    },
  }))

  return ready ? <ChoosePath ref={choosePathRef} onConfirm={handleImportLocalFile} /> : null
})

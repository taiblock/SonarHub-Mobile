// Modified by Sonar Hub contributors, 2026-12-16. See NOTICE.
import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import Text from '@/components/common/Text'
import { InteractionManager, View } from 'react-native'
import { createStyle } from '@/utils/tools'
import { useI18n } from '@/lang'
import CheckBox from '@/components/common/CheckBox'
import { getListMusics, setFetchingListStatus, updateListMusicPosition } from '@/core/list'
import { sortListMusicInfo } from './utils'
import { log } from '@/utils/log'

const Title = ({ title }: {
  title: string
}) => {
  return (
    <Text style={styles.title} size={16}>
      {title}
    </Text>
  )
}

export interface FormType {
  reset: () => void
  getForm: () => ([FieldName | undefined, FieldType | undefined])
}
const fieldNames = ['name', 'singer', 'album', 'time', 'source'] as const
const fieldTypes = ['up', 'down', 'random'] as const
type FieldName = typeof fieldNames[number]
type FieldType = typeof fieldTypes[number]
const CheckBoxItem = <T extends FieldName | FieldType>({ id, isActive, disabled, change }: {
  id: T
  isActive: boolean
  disabled?: boolean
  change: (id: T) => void
}) => {
  const t = useI18n()
  return (
    <CheckBox
      marginBottom={3}
      disabled={disabled}
      check={isActive}
      label={t(`list_sort_modal_by_${id}`)}
      onChange={() => { change(id) }} need />
  )
}
const Form = forwardRef<FormType, { busy: boolean }>(({ busy }, ref) => {
  const t = useI18n()
  const [name, setName] = useState<FieldName>()
  const [type, setType] = useState<FieldType>()
  useImperativeHandle(ref, () => ({
    reset() {
      setName(undefined)
      setType(undefined)
    },
    getForm() {
      return [name, type]
    },
  }))

  return (
    <View>
      <View style={styles.formSection}>
        <Text>{t('list_sort_modal_by_field')}</Text>
        <View style={styles.formList}>
          {fieldNames.map(n => <CheckBoxItem key={n} id={n} isActive={name == n} change={setName} disabled={busy || type === 'random'} />)}
        </View>
      </View>
      <View style={styles.formSection}>
        <Text>{t('list_sort_modal_by_type')}</Text>
        <View style={styles.formList}>
          {fieldTypes.map(n => <CheckBoxItem key={n} id={n} isActive={type == n} change={setType} disabled={busy} />)}
        </View>
      </View>
    </View>
  )
})

export interface ListMusicSortType {
  show: (listInfo: LX.List.MyListInfo) => void
}
const initSelectInfo = {}

// const getName = (id: string, name: string) => {
//   switch (id) {
//     case LIST_IDS.DEFAULT:
//       return global.i18n.t(name)
//     case LIST_IDS.LOVE:
//       return global.i18n.t(name)
//     default:
//       return name
//   }
// }

export default forwardRef<ListMusicSortType, {}>((props, ref) => {
  const alertRef = useRef<ConfirmAlertType>(null)
  const [title, setTitle] = useState('')
  const selectedListInfo = useRef<LX.List.MyListInfo>(initSelectInfo as LX.List.MyListInfo)
  const formTypeRef = useRef<FormType>(null)
  const [visible, setVisible] = useState(false)
  const running = useRef(false)
  const [busy, setBusy] = useState(false)
  const [sortNote, setSortNote] = useState('')
  const t = useI18n()

  const handleShow = () => {
    alertRef.current?.setVisible(true)
  }
  useImperativeHandle(ref, () => ({
    show(listInfo) {
      if (running.current) return
      setSortNote('')
      setTitle(listInfo.name)
      selectedListInfo.current = listInfo
      if (visible) handleShow()
      else {
        setVisible(true)
        requestAnimationFrame(() => {
          handleShow()
        })
      }
    },
  }))

  const handleSort = async() => {
    const form = formTypeRef.current?.getForm()
    if (running.current || !form) return
    const [name, type] = form
    if (!type || (!name && type !== 'random')) return
    const id = selectedListInfo.current.id
    running.current = true
    setBusy(true)
    setSortNote(t('sonar_sort_busy'))
    setFetchingListStatus(id, true)
    try {
      await new Promise<void>(resolve => {
        requestAnimationFrame(() => {
          void InteractionManager.runAfterInteractions(() => { resolve() })
        })
      })
      const list = [...(await getListMusics(id))]
      const previous = list.map(m => m.id)
      const sorted = sortListMusicInfo(list, type, name!, global.i18n.locale)
      const current = await getListMusics(id)
      if (current.length !== previous.length || current.some((row, i) => row.id !== previous[i])) {
        setSortNote(t('sonar_sort_changed'))
        return
      }
      const ids = sorted.map(m => m.id)
      if (ids.some((key, i) => key !== previous[i])) await updateListMusicPosition(id, 0, ids)
      alertRef.current?.setVisible(false)
    } catch (err) {
      log.error(err)
      setSortNote(t('sonar_sort_failed'))
    } finally {
      setFetchingListStatus(id, false)
      running.current = false
      setBusy(false)
    }
  }

  return (
    visible
      ? <ConfirmAlert
          ref={alertRef}
          onConfirm={handleSort}
          disabledConfirm={busy}
          disabledCancel={busy}
          bgHide={!busy}
          keyHide={!busy}
        >
          <View style={styles.renameContent}>
            <Title title={title} />
            <Form ref={formTypeRef} busy={busy} />
            {!!sortNote && <View accessibilityLiveRegion="polite" style={styles.status}><Text>{sortNote}</Text></View>}
          </View>
        </ConfirmAlert>
      : null
  )
})


const styles = createStyle({
  renameContent: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'column',
  },
  title: {
    textAlign: 'center',
    // paddingTop: 15,
    paddingBottom: 25,
  },
  status: { marginTop: 8 },
  formSection: {
    marginBottom: 15,
  },
  formList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
})



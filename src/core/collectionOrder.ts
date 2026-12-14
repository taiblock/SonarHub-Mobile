import { MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { toast } from '@/utils/tools'

/** Only explicit sequence actions change the selected playback mode. */
export const startInOrder = (start: () => Promise<void>) => {
  updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.list })
  void start().catch(() => { toast(global.i18n.t('list_error')) })
}
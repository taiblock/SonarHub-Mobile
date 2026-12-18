// Modified by Sonar Hub for Android, 2026-12-17. Upstream attribution: NOTICE.
import { requestMsg } from '../../message'

// Keep platform status and transport failures distinct. Never render the server's raw body.
export const chartError = (code = 'chart_format') => Object.assign(new Error('获取歌曲详情失败'), { code })

export const responseBody = async request => {
  let response
  try {
    response = await request
  } catch (error) {
    if (error?.name === 'AbortError' || [requestMsg.timeout, 'Aborted', 'ETIMEDOUT'].includes(error?.message)) throw chartError('chart_timeout')
    if ([requestMsg.notConnectNetwork, requestMsg.unachievable, 'Network request failed'].includes(error?.message)) throw chartError('chart_network')
    throw error
  }
  const { statusCode, body } = response ?? {}
  const code = Number(statusCode) === 200 ? Number(body?.code) : Number(statusCode)
  if (code === 200 && body && typeof body === 'object') return body
  if ([301, 401, 403, 451].includes(code)) throw chartError('chart_access')
  if ([404, 410].includes(code)) throw chartError('chart_missing')
  if ([408, 504].includes(code)) throw chartError('chart_timeout')
  if (code === 429 || (code >= 500 && code <= 599)) throw chartError('chart_busy')
  if (!Number.isFinite(code) || code === 0) throw chartError()
  throw chartError('chart_rejected')
}

export const validId = id => (typeof id === 'number' || typeof id === 'string') && /^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(Number(id))

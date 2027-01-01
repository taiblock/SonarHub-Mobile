// Modified by Sonar Hub for Android, 2026-12-17. Upstream attribution: NOTICE.
import { requestMsg } from '../../message'

// Keep platform status and transport failures distinct. Never render the server's raw body.
export const chartError = (code = 'chart_format') => Object.assign(new Error('获取歌曲详情失败'), { code })

export const statusError = status => {
  const code = Number(status)
  if ([301, 401, 403, 451].includes(code)) return chartError('chart_access')
  if ([404, 410].includes(code)) return chartError('chart_missing')
  if ([408, 504].includes(code)) return chartError('chart_timeout')
  if (code === 429 || (code >= 500 && code <= 599)) return chartError('chart_busy')
  if (!Number.isFinite(code) || code === 0) return chartError()
  return chartError('chart_rejected')
}
export const transportError = error => {
  if (error?.name === 'AbortError' || [requestMsg.timeout, 'Aborted', 'ETIMEDOUT'].includes(error?.message)) return chartError('chart_timeout')
  if ([requestMsg.notConnectNetwork, requestMsg.unachievable, 'Network request failed'].includes(error?.message)) return chartError('chart_network')
  return error
}
export const responseBody = async request => {
  let response
  try {
    response = await request
  } catch (error) {
    throw transportError(error)
  }
  const { statusCode, body } = response ?? {}
  const code = Number(statusCode) === 200 ? Number(body?.code) : Number(statusCode)
  if (code === 200 && body && typeof body === 'object') return body
  throw statusError(code)
}

export const validId = id => (typeof id === 'number' || typeof id === 'string') && /^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(Number(id))

// Read the JSON embedded in this exact official public chart page; never execute HTML.
export const parsePublicChart = (html, id) => {
  if (typeof html !== 'string' || html.length > 1_500_000 || !validId(id)) throw chartError()
  const canonical = /<link\b(?=[^>]{0,240}\brel=["']canonical["'])(?=[^>]{0,240}\bhref=["'](https:\/\/music\.163\.com\/discover\/toplist\?id=[1-9]\d*)["'])[^>]{0,240}>/i.exec(html)?.[1]
  if (canonical !== 'https://music.163.com/discover/toplist?id=' + id) throw chartError()
  const data = /<textarea\b(?=[^>]{0,200}\bid=["']song-list-pre-data["'])[^>]{0,200}>([\s\S]{1,1000000}?)<\/textarea>/i.exec(html)?.[1]
  if (!data) throw chartError()
  let rows
  try { rows = JSON.parse(data) } catch {
    try { rows = JSON.parse(data.replace(/&(quot|apos|amp|lt|gt|#34|#39);/g, (_, key) =>
      ({ quot: '"', apos: "'", amp: '&', lt: '<', gt: '>', '#34': '"', '#39': "'" })[key])) } catch { throw chartError() }
  }
  if (!Array.isArray(rows) || rows.length > 500) throw chartError()
  return rows
}

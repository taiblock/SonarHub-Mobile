import { NativeModules } from 'react-native'

// Compile using the same embedded engine that runs installed sources, in a separate
// context with no preload, no host bridges and no execution. Size is in UTF-16 units.
export const checkSyntax = async (source: string): Promise<'ok' | 'empty' | 'invalid' | 'unknown'> => {
  if (source.length > 1024 * 1024) return 'unknown'
  // Linear trivia scan: a metadata header (plus optional comments) is not a program.
  let i = source.charCodeAt(0) === 0xfeff ? 1 : 0
  while (i < source.length) {
    if (/\s/.test(source[i])) { ++i; continue }
    if (source.startsWith('//', i)) {
      i += 2
      while (i < source.length && !/[\n\r\u2028\u2029]/.test(source[i])) ++i
      continue
    }
    if (source.startsWith('/*', i)) {
      const end = source.indexOf('*/', i + 2)
      if (end < 0) return 'invalid'
      i = end + 2; continue
    }
    break
  }
  if (i === source.length) return 'empty'
  try {
    const result: unknown = await NativeModules.UserApiModule.checkSourceSyntax(source)
    return result === 'ok' || result === 'invalid' ? result : 'unknown'
  } catch { return 'unknown' }
}
export const syntaxReason = (result: string) => result === 'empty' ? '文件只有说明，没有脚本正文'
  : result === 'invalid' ? '脚本语法错误，无法解析' : '本次未能解析（超出检查上限或解析器不可用）'

// Accept only a user-entered, direct HTTPS link. Never rewrite it or discover other scripts.
export const normalizeAddress = (input: string): string | null => {
  if (input.length > 4096 || /[\x00-\x1f\x7f]/.test(input)) return null
  const value = input.trim()
  if (/[\s\\#]/.test(value) || /%(?![a-f0-9]{2})|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return null
  const match = /^https:\/\/([a-z0-9.-]+)(?::(\d{1,5}))?\/([^?]+)(?:\?.*)?$/i.exec(value)
  if (!match) return null
  const [, host, port, path] = match
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null
  const labels = host.split('.')
  if (host.length > 253 || labels.length < 2
      || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
      || !/^[a-z]/i.test(labels[labels.length - 1])
      || /\.(?:localhost|local|internal|lan|home|arpa|onion)$/i.test(host)) return null
  if (/(^|\.)github\.com$/i.test(host) || /\.git\/?$/i.test(path)) return null
  return value
}

export const scriptNotice = (script: string): 'unavailable' | 'degraded' | null => {
  if (script.length > 9_000_000) return null
  const header = /^\uFEFF?\/\*[\s\S]+?\*\//.exec(script)?.[0]
  if (!header) return null
  const states = Array.from(header.matchAll(/^\s*\*\s*@(status|availability)[ \t]+([^\r\n]+)/gim), match => match[2].trim())
  if (states.some(state => /^(?:unavailable|disabled|retired|gone|失效|停用|下线)$/i.test(state))) return 'unavailable'
  return states.some(state => /^(?:degraded|unstable|异常|不稳定)$/i.test(state)) ? 'degraded' : null
}

export const scriptPreview = (script: string): string | null => {
  if (!script || script.length > 9_000_000) return null
  const header = /^\uFEFF?\/\*[\s\S]+?\*\//.exec(script)?.[0]
  if (!header) return null
  const name = /^\s*\*\s*@name[ \t]+([^\r\n]+)/m.exec(header)?.[1]?.trim()
  const label = name?.replace(/[\u202A-\u202E\u2066-\u2069]/g, '').slice(0, 48)
  return label?.length ? label : null
}

// List only one public GitHub directory. Never trust returned content URLs.
const githubSegment = (value: string) =>
  /^(?!\.{1,2}$)[A-Za-z0-9_.-]{1,100}$/.test(value) && !value.endsWith('.lock')
const safeSegments = (value: string, optional = false) =>
  (optional && !value) || (value.length <= 200 && value.split('/').length <= 8 && value.split('/').every(githubSegment))

export const githubCatalogRequest = (repository: string, branch: string, directory: string) => {
  const value = repository.trim()
  const address = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(value)
    ? 'https://github.com/' + value : value
  const match = /^https:\/\/github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9_.-]{1,100})\/?$/.exec(address)
  const ref = branch.trim() || 'main'
  const subdir = directory.trim()
  if (!match || !githubSegment(match[2]) || /\.git$/i.test(match[2]) || !safeSegments(ref) || !safeSegments(subdir, true)) return null
  const root = match[1] + '/' + match[2]
  return { root, ref, subdir, api: 'https://api.github.com/repos/' + root + '/contents' + (subdir ? '/' + subdir : '') + '?ref=' + encodeURIComponent(ref) }
}

export const githubCatalogCandidates = (json: string, request: NonNullable<ReturnType<typeof githubCatalogRequest>>) => {
  if (json.length > 262144) throw new Error('catalog too large')
  const entries: unknown = JSON.parse(json)
  if (!Array.isArray(entries) || entries.length > 1000) throw new Error('invalid catalog')
  const found = new Map<string, { name: string, url: string }>()
  for (const entry of entries) {
    if (!entry || entry.type !== 'file' || entry.target != null || entry.submodule_git_url != null || typeof entry.name !== 'string' ||
        !githubSegment(entry.name) || !/\.js$/i.test(entry.name) || !Number.isSafeInteger(entry.size) || entry.size < 1 || entry.size > 9_000_000) continue
    const path = (request.subdir ? request.subdir + '/' : '') + entry.name
    if (entry.path !== path || found.has(path)) continue
    found.set(path, { name: entry.name, url: 'https://raw.githubusercontent.com/' + request.root + '/refs/heads/' + request.ref + '/' + path })
    if (found.size === 20) break
  }
  return [...found.values()]
}

// Saving this only changes the local form. It does not authorize a request on reopening.
export const savedGithubCatalog = (value: unknown) => {
  if (!value || typeof value !== 'object') return null
  const { repository, branch, directory } = value as Record<string, unknown>
  if (typeof repository !== 'string' || typeof branch !== 'string' || typeof directory !== 'string') return null
  const row = githubCatalogRequest(repository, branch, directory)
  return row ? { repository: 'https://github.com/' + row.root, branch: row.ref, directory: row.subdir } : null
}

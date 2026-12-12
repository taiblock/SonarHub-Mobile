// Accept only a user-entered, direct HTTPS link. Never rewrite it or discover other scripts.
export const normalizeAddress = (input: string): string | null => {
  const value = input.trim()
  if (value.length > 4096 || /[\s\\#]/.test(value)) return null
  const match = /^https:\/\/([a-z0-9.-]+|\[[a-f0-9:]+\])(?::(\d{1,5}))?\/([^?]+)(?:\?.*)?$/i.exec(value)
  if (!match) return null
  const [, host, port, path] = match
  if (port && (Number(port) < 1 || Number(port) > 65535)) return null
  if (!host.startsWith('[') && host.split('.').some(label => !label || label.startsWith('-') || label.endsWith('-'))) return null
  if (/(^|\.)github\.com$/i.test(host) || /\.git\/?$/i.test(path)) return null
  return value
}

export const scriptPreview = (script: string): string | null => {
  if (!script || script.length > 9_000_000) return null
  const header = /^\/\*[\s\S]+?\*\//.exec(script)?.[0]
  if (!header) return null
  const name = /^\s*\*\s*@name[ \t]+([^\r\n]+)/m.exec(header)?.[1]?.trim()
  const label = name?.replace(/[\u202A-\u202E\u2066-\u2069]/g, '').slice(0, 48)
  return label?.length ? label : '未命名脚本'
}

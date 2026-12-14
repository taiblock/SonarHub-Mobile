// Validate only user-supplied direct HTTPS audio links. Never derive one from a playing track.
export const parseAuthorizedAudioLink = (input: string): { url: string, host: string } | null => {
  if (input.length > 2048 || /[\x00-\x1f\x7f\\]/.test(input)) return null
  const url = input.trim()
  const match = /^https:\/\/([^/?#]+)(\/[^?#]*)(?:\?[^#]*)?$/i.exec(url)
  if (!match || /\s/.test(url) || /%(?![a-f0-9]{2})/i.test(url)) return null
  const host = match[1].toLowerCase()
  // DNS hostnames only: no credentials, port, raw IP, or local-only name.
  const labels = host.split('.')
  if (host.length > 253 || labels.length < 2 ||
      !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
      !/^[a-z][a-z0-9-]*$/.test(labels[labels.length - 1]) ||
      /\.(?:localhost|local|internal|lan)$/.test(host)) return null
  if (!/\.(?:mp3|wav|flac|m4a|aac|ogg|opus|aiff?)$/i.test(match[2])) return null
  return { url, host }
}

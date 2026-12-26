/** Small preferences kept on this phone. A phone that blocks storage still gets a working app. */
const PRE = 'dekat.'

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PRE + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(PRE + key)
    else localStorage.setItem(PRE + key, JSON.stringify(value))
  } catch {
    /* blocked or full */
  }
}

export function deviceStorage(): Storage | null {
  try {
    localStorage.setItem(`${PRE}test`, '1')
    localStorage.removeItem(`${PRE}test`)
    return localStorage
  } catch {
    return null
  }
}

export function ago(at: number, now = Date.now()): string {
  const min = Math.round((now - at) / 60_000)
  if (min < 1) return 'just now'
  if (min < 60) return `${min} min ago`
  const h = Math.round(min / 60)
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}

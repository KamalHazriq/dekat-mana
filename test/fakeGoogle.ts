import { readFileSync } from 'node:fs'
import vm from 'node:vm'

type V = string | number | boolean | Date

/** Just enough of Google Apps Script to run Code.gs. It checks behaviour, not Google itself. */
export function loadBridge(grid: V[][], opts: { tab?: string; /** How many rows and columns the app's table has room for. */ size?: [rows: number, cols: number]; tabs?: Record<string, V[][]>; web?: Record<string, FakePage>; geo?: unknown; claude?: (body: any, headers: Record<string, string>) => FakePage } = {}) {
  const props = new Map<string, string>()
  const mine = new Map<string, string>()
  const cache = new Map<string, string>()
  const fetched: string[] = []
  type Asked = { payload?: string; headers?: Record<string, string> }
  const fetchPage = (url: string, how: Asked = {}) => {
    fetched.push(url)
    const page = url === 'https://api.anthropic.com/v1/messages' && opts.claude ? opts.claude(JSON.parse(how.payload!), how.headers!) : (opts.web?.[url] ?? { code: 404, body: '' })
    return {
      getResponseCode: () => page.code,
      getHeaders: () => (page.to ? { Location: page.to } : {}),
      getContentText: () => page.body ?? '',
    }
  }
  const formulas: string[] = []
  /** As Google does: an apostrophe keeps words as words, and without one "10-15" or "24/7" turns into a day. */
  const store = (v: V): V => {
    if (typeof v !== 'string') return v
    if (v.startsWith("'")) return v.slice(1)
    const m = v.match(/^(\d{1,2})\s*[-/]\s*(\d{1,2})$/)
    if (!m) return v
    const [a, b] = [Number(m[1]), Number(m[2])]
    return b >= 1 && b <= 31 && a >= 1 && a <= 12 ? new Date(Date.UTC(2026, a - 1, b)) : a <= 31 && b >= 1 && b <= 12 ? new Date(Date.UTC(2026, b - 1, a)) : v
  }
  const copied: string[] = []
  const sheetOf = (grid: V[][], size?: [number, number]) => {
    let [rows, cols] = size ?? [Infinity, Infinity]
    const width = () => Math.max(0, ...grid.map((r) => r.length))
    const put = (r: number, c: number, v: V) => {
      if (typeof v === 'string' && /^[=+]/.test(v)) formulas.push(v)
      while (grid.length < r) grid.push([])
      while (grid[r - 1].length < c) grid[r - 1].push('')
      grid[r - 1][c - 1] = store(v)
    }
    const range = (r: number, c: number, h = 1, w = 1) => {
      if (r + h - 1 > rows || c + w - 1 > cols) throw new Error('The coordinates of the range are outside the dimensions of the sheet.')
      return cellsAt(r, c, h, w)
    }
    const cellsAt = (r: number, c: number, h: number, w: number) => ({
      getValues: () =>
        Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => grid[r - 1 + i]?.[c - 1 + j] ?? '')),
      getValue: () => grid[r - 1]?.[c - 1] ?? '',
      setValue: (v: V) => put(r, c, v),
      setValues: (vs: V[][]) => vs.forEach((row, i) => row.forEach((v, j) => put(r + i, c + j, v))),
      // Only the look and the tick box are copied, never the words.
      copyTo: (_to: unknown, what: string) => copied.push(what),
    })
    return {
      getRange: range,
      getLastRow: () => grid.length,
      getLastColumn: width,
      getMaxRows: () => (size ? rows : grid.length + 50),
      getMaxColumns: () => (size ? cols : width() + 20),
      insertRowAfter(r: number) {
        rows++
        if (r < grid.length) grid.splice(r, 0, Array(width()).fill(''))
      },
      insertColumnAfter() {
        cols++
      },
      getDataRange: () => range(1, 1, grid.length, width()),
      deleteRow: (r: number) => grid.splice(r - 1, 1),
    }
  }
  const sheets: Record<string, ReturnType<typeof sheetOf>> = { [opts.tab ?? 'places (1)']: sheetOf(grid, opts.size) }
  for (const [name, rows] of Object.entries(opts.tabs ?? {})) sheets[name] = sheetOf(rows)
  const book = {
    getId: () => 'SHEET-ID',
    getSheetByName: (n: string) => sheets[n] ?? null,
  }
  let serving = false
  /** What a test can look at or change: how often the spreadsheet was opened, whether another phone has the lock, and what kind of answer went out. */
  const google = { opened: 0, busy: false, locks: 0, answer: '' }
  const ctx: Record<string, unknown> = {
    console: { log() {} },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => {
          // Google's limit for one property.
          if (new TextEncoder().encode(v).length > 9 * 1024) throw new Error('Argument too large: value')
          props.set(k, v)
        },
        deleteProperty: (k: string) => props.delete(k),
      }),
      getUserProperties: () => ({
        getProperty: (k: string) => mine.get(k) ?? null,
        setProperty: (k: string, v: string) => void mine.set(k, v),
        deleteProperty: (k: string) => mine.delete(k),
      }),
    },
    CacheService: {
      getScriptCache: () => ({
        get: (k: string) => cache.get(k) ?? null,
        put: (k: string, v: string) => {
          // Google's limits for the name and the value.
          if (k.length > 250 || v.length > 100 * 1024) throw new Error('Argument too large')
          cache.set(k, v)
        },
        remove: (k: string) => void cache.delete(k),
        removeAll: (ks: string[]) => ks.forEach((k) => cache.delete(k)),
      }),
    },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d: Date) => d.toISOString().slice(0, 10),
      sleep() {},
    },
    Session: { getScriptTimeZone: () => 'Asia/Kuala_Lumpur' },
    SpreadsheetApp: {
      // Google: a bound script run as a web app has no "active" spreadsheet.
      getActiveSpreadsheet: () => (serving ? null : book),
      openById: (id: string) => {
        if (id !== 'SHEET-ID') throw new Error('no such spreadsheet')
        google.opened++
        return book
      },
      flush() {},
      CopyPasteType: { PASTE_FORMAT: 'format', PASTE_DATA_VALIDATION: 'validation' },
    },
    LockService: { getScriptLock: () => ({ tryLock: () => !google.busy && ++google.locks > 0, releaseLock: () => void google.locks-- }) },
    ContentService: {
      MimeType: { JSON: 'json', TEXT: 'text' },
      createTextOutput: (t: string) => ({
        setMimeType: (kind: string) => {
          google.answer = kind
          return t
        },
      }),
    },
    UrlFetchApp: { fetch: fetchPage, fetchAll: (all: ({ url: string } & Asked)[]) => all.map((r) => fetchPage(r.url, r)) },
    Maps: {
      newGeocoder() {
        const g = { setRegion: () => g, setLanguage: () => g, setBounds: () => g, geocode: () => opts.geo }
        return g
      },
    },
  }
  vm.createContext(ctx)
  vm.runInContext(readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8'), ctx)
  ;(ctx.setup as () => void)()
  serving = true
  const key = props.get('KEY') as string
  const raw = (body: string) => JSON.parse((ctx.doPost as (e: unknown) => string)({ postData: { contents: body } }))
  /** Opens the script's address with this after the "?". Google gives it both as it came and taken apart, with the first value of each name. */
  const get = (query: string) => {
    const parameters: Record<string, string[]> = {}
    for (const [k, v] of new URLSearchParams(query)) (parameters[k] ??= []).push(v)
    const parameter = Object.fromEntries(Object.entries(parameters).map(([k, all]) => [k, all[0]]))
    return (ctx.doGet as (e: unknown) => string)({ queryString: query, parameter, parameters, contentLength: -1 })
  }
  return {
    grid,
    key,
    google,
    get,
    /** Runs a function of the script that is not reached from outside, such as one in the sheet's menu. */
    run: (name: string) => (ctx[name] as () => unknown)(),
    fetched,
    formulas,
    copied,
    props,
    mine,
    cache,
    raw,
    call: (action: string, args: object = {}, k: unknown = key) => raw(JSON.stringify({ ...args, action, key: k })),
  }
}

export interface FakePage {
  code: number
  to?: string
  body?: string
}

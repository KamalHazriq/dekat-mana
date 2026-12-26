import { readFileSync } from 'node:fs'
import vm from 'node:vm'

type V = string | number | boolean | Date

/** Just enough of Google Apps Script to run Code.gs. It checks behaviour, not Google itself. */
export function loadBridge(grid: V[][], opts: { tab?: string; tabs?: Record<string, V[][]>; web?: Record<string, FakePage>; geo?: unknown; claude?: (body: any, headers: Record<string, string>) => FakePage } = {}) {
  const props = new Map<string, string>()
  const mine = new Map<string, string>()
  const cache = new Map<string, string>()
  const fetched: string[] = []
  const formulas: string[] = []
  const store = (v: V): V => (typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v)
  const copied: string[] = []
  const sheetOf = (grid: V[][]) => {
    const width = () => Math.max(0, ...grid.map((r) => r.length))
    const put = (r: number, c: number, v: V) => {
      if (typeof v === 'string' && /^[=+]/.test(v)) formulas.push(v)
      while (grid.length < r) grid.push([])
      while (grid[r - 1].length < c) grid[r - 1].push('')
      grid[r - 1][c - 1] = store(v)
    }
    const range = (r: number, c: number, h = 1, w = 1) => ({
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
      getMaxRows: () => grid.length + 50,
      insertRowAfter() {},
      getDataRange: () => range(1, 1, grid.length, width()),
      deleteRow: (r: number) => grid.splice(r - 1, 1),
    }
  }
  const sheets: Record<string, ReturnType<typeof sheetOf>> = { [opts.tab ?? 'places (1)']: sheetOf(grid) }
  for (const [name, rows] of Object.entries(opts.tabs ?? {})) sheets[name] = sheetOf(rows)
  const book = {
    getId: () => 'SHEET-ID',
    getSheetByName: (n: string) => sheets[n] ?? null,
  }
  let serving = false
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
        return book
      },
      flush() {},
      CopyPasteType: { PASTE_FORMAT: 'format', PASTE_DATA_VALIDATION: 'validation' },
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (t: string) => ({ setMimeType: () => t }),
    },
    UrlFetchApp: {
      fetchAll(all: { url: string }[]) {
        return all.map((r) => this.fetch(r.url, r))
      },
      fetch: (url: string, how: { payload?: string; headers?: Record<string, string> } = {}) => {
        fetched.push(url)
        const page = url === 'https://api.anthropic.com/v1/messages' && opts.claude ? opts.claude(JSON.parse(how.payload!), how.headers!) : (opts.web?.[url] ?? { code: 404, body: '' })
        return {
          getResponseCode: () => page.code,
          getHeaders: () => (page.to ? { Location: page.to } : {}),
          getContentText: () => page.body ?? '',
        }
      },
    },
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
  return {
    grid,
    key,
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

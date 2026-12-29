import type { Cell } from '../lib/places'
import { BackendError, type Backend, type Op } from './backend'

/**
 * The private preview inside Claude. It reads and writes the same tab through
 * the owner's own Google Sheets connector, so it needs no key. That page cannot
 * use GPS or reach map and TikTok sites, so those parts are left out here.
 */
// Given at build time (VITE_PREVIEW_SHEET) so the sheet's id is never in the repo.
const SHEET = import.meta.env.VITE_PREVIEW_SHEET as string
const TAB = "'places (1)'"
const SERVER = 'Google Sheets'

interface Mcp {
  callTool(server: string, tool: string, input: object): Promise<{ payload?: unknown }>
}
declare global {
  interface Window {
    claude?: { use(name: string): Promise<unknown> }
  }
}

const letter = (i: number): string => (i < 26 ? '' : letter(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))
const safe = (v: unknown) => (typeof v === 'string' && /^[=+-]/.test(v) ? `'${v}` : (v ?? ''))

export function artifactSheet(): Backend {
  async function call(tool: string, input: object): Promise<unknown> {
    const mcp = (await window.claude?.use('mcp').catch(() => null)) as Mcp | null | undefined
    if (!mcp) throw new BackendError('no_connector', 'This preview cannot reach your Google Sheets connector here.', true)
    try {
      const res = await mcp.callTool(SERVER, tool, { spreadsheetId: SHEET, ...input })
      return typeof res.payload === 'string' ? JSON.parse(res.payload) : res.payload
    } catch (e) {
      const err = e as { message?: string }
      throw new BackendError('connector', err.message ?? 'Google Sheets did not answer.', true)
    }
  }
  const read = async () => {
    const got = (await call('get_values', { range: `${TAB}!A1:AD2000` })) as { values?: Cell[][] } | undefined
    if (!got?.values?.length) throw new BackendError('connector', 'Google Sheets sent back an empty list.', true)
    return got.values
  }
  return {
    canRemove: false,
    list: read,
    async send(op: Op) {
      // The preview does not read the other tabs, so there is nothing to pair up.
      if (op.type === 'link' || op.type === 'dropped') return
      // Rows move when the sheet is sorted, so their positions are read again before every write.
      const values = await read()
      const head = values[0].map((h) => String(h).trim().toLowerCase())
      const idCol = head.indexOf('id')
      const ids = values.map((r) => String(r[idCol] ?? '').trim())
      if (op.type === 'add') {
        if (ids.includes(op.row.id)) return
        const row: Record<string, unknown> = {
          visited: false, ...op.row, source_tabs: 'App', added_at: new Date().toLocaleDateString('en-CA'),
        }
        await call('append_values', { range: `${TAB}!A1`, values: [head.map((h) => safe(row[h]))] })
        return
      }
      if (op.type === 'remove') {
        throw new BackendError('not_allowed', 'The preview cannot remove a row. Delete it in the sheet.', false)
      }
      const rows = op.ids.map((id) => ids.indexOf(id)).filter((i) => i > 0)
      if (!rows.length) throw new BackendError('not_found', 'That place is no longer in the sheet.', false)
      for (const r of rows) {
        for (const [name, value] of Object.entries(op.patch)) {
          const c = head.indexOf(name)
          if (c >= 0) await call('update_values', { range: `${TAB}!${letter(c)}${r + 1}`, values: [[safe(value)]] })
        }
      }
    },
  }
}

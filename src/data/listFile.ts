import { parseSheet, type Cell } from '../lib/places'
import { save } from '../lib/device'
import { markTried, putPictures } from './pictures'

/** A copy of the list with its pictures, in one file, for use before (or without) the sheet connection. */
interface ListFile {
  dekat: 1
  values: Cell[][]
  pictures?: Record<string, { data: string; fit: 'photo' | 'logo'; credit: string; page: string }>
  videos?: Record<string, string>
}

export async function readListFile(file: File): Promise<{ values: Cell[][]; count: number }> {
  let body: ListFile
  try {
    body = JSON.parse(await file.text()) as ListFile
  } catch {
    throw new Error('That is not a Dekat list file.')
  }
  if (body?.dekat !== 1 || !Array.isArray(body.values)) throw new Error('That is not a Dekat list file.')
  const count = parseSheet(body.values).length
  if (!count) throw new Error('That file has no places in it.')
  const pictures = Object.entries(body.pictures ?? {}).filter(([, p]) => /^data:image\/(webp|jpeg|png);base64,/.test(p.data))
  const ready = await Promise.all(
    pictures.map(async ([id, p]) => ({
      id, blob: await (await fetch(p.data)).blob(), fit: p.fit === 'logo' ? 'logo' as const : 'photo' as const,
      credit: String(p.credit ?? ''), page: /^https:\/\//.test(p.page) ? p.page : '',
    })),
  )
  // A phone that will not store pictures still gets the list.
  await putPictures(ready).catch(() => {})
  // Pictures were already looked for when the file was made.
  markTried(parseSheet(body.values).map((p) => p.ids[0]))
  save('videos', body.videos ?? {})
  return { values: body.values, count }
}

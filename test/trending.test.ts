import { describe, expect, it } from 'vitest'
import { loadBridge, type FakePage } from './fakeGoogle'

const HEAD = ['id', 'name', 'category', 'visited', 'source_tabs']
const page = (n: number) => ({ type: 'web_search_result', url: `https://www.guide.example/post-${n}/`, title: `Guide ${n}`, encrypted_content: 'x', page_age: 'December 1, 2026' })
const found = (name: string, n: number, more = {}) =>
  ({ name, area: 'Seksyen 7', city: 'Shah Alam', what: 'Ramen', why: 'New in December.', get: 'Shio ramen', price: 'RM20-30', until: '', source: `https://guide.example/post-${n}`, ...more })

/** Shaped like the documented answer: thinking, a search, its results, then the text. */
const answer = (places: unknown[], more = {}): FakePage => ({
  code: 200,
  body: JSON.stringify({
    content: [
      { type: 'thinking', thinking: '', signature: 's' },
      { type: 'text', text: 'I will search.' },
      { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: { query: 'viral shah alam' } },
      { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [page(1), page(2)] },
      { type: 'text', text: JSON.stringify({ places }) },
    ],
    stop_reason: 'end_turn',
    ...more,
  }),
})
const no = (code: number, message: string): FakePage => ({ code, body: JSON.stringify({ type: 'error', error: { type: 'x', message } }) })

function sheet(claude: (body: any, headers: Record<string, string>) => FakePage, key = 'sk-ant-test') {
  const b = loadBridge([[...HEAD], ['fo-00000001', 'Secret Family Place', 'food', false, 'App']], { claude })
  if (key) b.mine.set('CLAUDE_KEY', key)
  return b
}

describe('what is trending', () => {
  it('is off until a key is added, and then costs nothing', () => {
    const b = sheet(() => answer([]), '')
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).data).toEqual({ state: 'off' })
    expect(b.fetched).toEqual([])
  })
  it('asks Haiku with web search, and sends the area but never the list', () => {
    let sent: any
    let head: Record<string, string> = {}
    const b = sheet((body, headers) => {
      sent = body
      head = headers
      return answer([found('Ramen Baru', 1)])
    })
    const got = b.call('trending', { topic: 'food', area: 'Shah Alam' }).data
    expect(got).toMatchObject({ state: 'done', topic: 'food', area: 'Shah Alam' })
    expect(got.places).toEqual([{ name: 'Ramen Baru', area: 'Seksyen 7', city: 'Shah Alam', what: 'Ramen', why: 'New in December.', get: 'Shio ramen', price: 'RM20-30', until: '', source: 'https://www.guide.example/post-1/', title: 'Guide 1' }])
    expect(sent.model).toBe('claude-haiku-5-5')
    expect(sent.tools[0]).toMatchObject({ type: 'web_search_20260318', name: 'web_search', allowed_callers: ['direct'] })
    expect(head['x-api-key']).toBe('sk-ant-test')
    expect(JSON.stringify(sent)).toContain('Shah Alam')
    expect(JSON.stringify(sent)).not.toContain('Secret Family')
    // The key is nowhere in what the phone gets.
    expect(JSON.stringify(got)).not.toContain('sk-ant')
  })
  it('drops a place whose page was not in the search results', () => {
    const b = sheet(() => answer([found('Ramen Baru', 1), found('Made Up', 9), found('Bad Link', 1, { source: 'javascript:alert(1)' })]))
    expect(b.call('trending', { topic: 'food', area: 'Klang' }).data.places.map((p: { name: string }) => p.name)).toEqual(['Ramen Baru'])
  })
  it('keeps the answer for six hours, so asking twice is paid for once', () => {
    let asked = 0
    const b = sheet(() => (asked++, answer([found('Ramen Baru', 1)])))
    b.call('trending', { topic: 'food', area: 'Shah Alam' })
    b.call('trending', { topic: 'food', area: 'shah alam' })
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam', peek: true }).data.state).toBe('done')
    // Two shorter searches make one look.
    expect(asked).toBe(2)
    b.call('trending', { topic: 'food', area: 'Shah Alam', again: true })
    expect(asked).toBe(4)
  })
  it('never starts a look for a phone that only checks back', () => {
    const b = sheet(() => answer([found('Ramen Baru', 1)]))
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam', peek: true }).data).toEqual({ state: 'none' })
    b.cache.set('BUSY:food:shah alam', '1')
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).data).toEqual({ state: 'busy' })
    expect(b.fetched).toEqual([])
  })
  it('goes on when Claude pauses, sending its words back unchanged', () => {
    const more: any[] = []
    const b = sheet((body) => {
      if (body.messages.length > 1) {
        more.push(structuredClone(body))
        return { code: 200, body: JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ places: [found('Ramen Baru', 2)] }) }], stop_reason: 'end_turn' }) }
      }
      const paused = JSON.parse(answer([]).body!)
      paused.content.pop()
      return { code: 200, body: JSON.stringify({ ...paused, stop_reason: 'pause_turn' }) }
    })
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).data.places).toHaveLength(1)
    expect(more).toHaveLength(2)
    expect(more[0].messages[1].role).toBe('assistant')
    expect(more[0].messages[1].content[0]).toEqual({ type: 'thinking', thinking: '', signature: 's' })
  })
  it('puts the two searches together, one from each in turn, and names nobody twice', () => {
    const b = sheet((body) => (/viral on TikTok/.test(body.messages[0].content) ? answer([found('RAMEN baru', 2), found('Viral Satu', 2), found('Viral Dua', 1)]) : answer([found('Ramen Baru', 1), found('New One', 1)])))
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).data.places.map((p: { name: string }) => p.name)).toEqual(['Ramen Baru', 'New One', 'Viral Satu', 'Viral Dua'])
  })
  it('gives what it has when one of the two fails', () => {
    let asked = 0
    const b = sheet((body) => {
      asked++
      return /viral on TikTok/.test(body.messages[0].content) ? no(529, 'Overloaded') : answer([found('Ramen Baru', 1)])
    })
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).data.places).toHaveLength(1)
    // The good half is not asked for again while the other is tried three times.
    expect(asked).toBe(4)
  })
  it('says so when a request never comes back', () => {
    const b = sheet(() => {
      throw new Error('Timeout: https://api.anthropic.com/v1/messages')
    })
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam' }).message).toMatch(/took too long/)
  })
  it('never searches more than five times for one look', () => {
    let most = 0
    const b = sheet((body) => ((most += body.tools[0].max_uses), answer([found('Ramen Baru', 1)])))
    b.call('trending', { topic: 'date', area: 'Shah Alam' })
    expect(most).toBe(5)
  })
  it('asks again without the country when search does not know it', () => {
    const seen: unknown[] = []
    const b = sheet((body) => {
      seen.push(body.tools[0].user_location.country)
      return body.tools[0].user_location.country ? no(400, 'tools.0.user_location.country: unsupported country code') : answer([found('Ramen Baru', 1)])
    })
    expect(b.call('trending', { topic: 'cafe', area: 'Shah Alam' }).ok).toBe(true)
    expect(seen).toEqual(['MY', 'MY', undefined, undefined])
  })
  it('says what is wrong in words a person can act on', () => {
    const why = (page: FakePage) => {
      const r = sheet(() => page).call('trending', { topic: 'food', area: 'Shah Alam' })
      expect(r.error).toBe('no_trends')
      return r.message
    }
    expect(why(no(401, 'invalid x-api-key'))).toMatch(/did not accept your key/)
    expect(why(no(400, 'Your credit balance is too low to access the Claude API.'))).toMatch(/out of credit/)
    expect(why(no(400, 'Web search is not enabled for this organization.'))).toMatch(/Web search is turned off/)
    expect(why(no(529, 'Overloaded'))).toMatch(/busy/)
    expect(why(answer([], { stop_reason: 'refusal' }))).toMatch(/would not answer/)
    expect(why({ code: 200, body: JSON.stringify({ content: [{ type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }, { type: 'text', text: '{"places":[]}' }], stop_reason: 'end_turn' }) })).toMatch(/web search did not work/)
  })
  it('stops at a number of looks a day', () => {
    let asked = 0
    const b = sheet(() => (asked++, answer([found('Ramen Baru', 1)])))
    for (let i = 0; i < 25; i++) b.call('trending', { topic: 'food', area: 'Shah Alam', again: true })
    expect(asked).toBe(40)
    expect(b.call('trending', { topic: 'food', area: 'Shah Alam', again: true }).message).toMatch(/tomorrow/)
  })
  it('refuses a topic it does not know', () => {
    const b = sheet(() => answer([]))
    expect(b.call('trending', { topic: 'constructor', area: 'Shah Alam' }).error).toBe('bad_request')
    expect(b.call('trending', { topic: 'food', area: ' ' }).error).toBe('bad_request')
  })
})

describe('opening hours from the web', () => {
  const said = (hours: string, source = 'https://guide.example/post-1'): FakePage => ({
    code: 200,
    body: JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'web_search_tool_result', tool_use_id: 's', content: [page(1)] }, { type: 'text', text: JSON.stringify({ hours, source }) }] }),
  })
  it('needs the key, and sends only the name and the area', () => {
    expect(sheet(() => said('10:00-22:00'), '').call('hours', { name: 'Ramen Baru' }).data).toEqual({ state: 'off' })
    let sent: any
    const b = sheet((body) => ((sent = body), said('10:00-22:00; Tu off')))
    expect(b.call('hours', { name: 'Ramen Baru', area: 'Klang' }).data).toEqual({ state: 'done', hours: '10:00-22:00; Tu off', source: 'https://www.guide.example/post-1/' })
    expect(JSON.stringify(sent)).toContain('Ramen Baru')
    expect(JSON.stringify(sent)).not.toContain('Secret Family')
    expect(sent.tools[0].max_uses).toBe(2)
  })
  it('says nothing rather than guess', () => {
    expect(sheet(() => said('')).call('hours', { name: 'X' }).data).toEqual({ state: 'none' })
    expect(sheet(() => said('10:00-22:00', 'https://made.up/page')).call('hours', { name: 'X' }).data).toEqual({ state: 'none' })
    expect(sheet(() => no(401, 'invalid x-api-key')).call('hours', { name: 'X' }).message).toMatch(/did not accept your key/)
    expect(sheet(() => said('')).call('hours', {}).error).toBe('bad_request')
  })
  it('has a limit of its own for the day', () => {
    const b = sheet(() => said('10:00-22:00'))
    for (let i = 0; i < 60; i++) expect(b.call('hours', { name: 'X' }).ok).toBe(true)
    expect(b.call('hours', { name: 'X' }).message).toMatch(/tomorrow/)
    expect(b.call('trending', { topic: 'food', area: 'Klang' }).message ?? '').not.toMatch(/tomorrow/)
  })
})

import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** Stands in for Google's tool: writes down what it was asked, and says it worked. */
const TOOL = `
import { appendFileSync, writeFileSync } from 'node:fs'
const args = process.argv.slice(4)
appendFileSync(process.env.SAID, JSON.stringify(args) + '\\n')
if (args[0] === 'show-authorized-user') console.log('"loggedIn": true')
if (args[0] === 'create-script') writeFileSync('.clasp.json', JSON.stringify({ scriptId: 'script-of-' + args[args.indexOf('--parentId') + 1].slice(0, 3) }))
if (args[0] === 'create-deployment') console.log('{"deploymentId": "' + (args.includes('--deploymentId') ? args[args.indexOf('--deploymentId') + 1] : 'new-' + Math.random().toString(36).slice(2)) + '"}')
`

it('gives another sheet a script of its own, and updates the same sheet in place', () => {
  const dir = mkdtempSync(join(tmpdir(), 'connect-'))
  const tool = join(dir, 'node_modules/@google/clasp/build/src')
  mkdirSync(tool, { recursive: true })
  mkdirSync(join(dir, 'bin'))
  // Nothing is opened in a browser.
  for (const n of ['xdg-open', 'open']) writeFileSync(join(dir, 'bin', n), '#!/bin/sh\n', { mode: 0o755 })
  writeFileSync(join(tool, 'index.js'), TOOL)
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}')
  for (const f of ['connect/connect.mjs', 'connect/appsscript.json', 'apps-script/Code.gs']) copyFileSync(new URL(`../${f}`, import.meta.url), join(dir, f.split('/')[1]))
  const said = join(dir, 'said')
  const run = (sheet: string) => {
    writeFileSync(said, '')
    execFileSync(process.execPath, [join(dir, 'connect.mjs'), `https://docs.google.com/spreadsheets/d/${sheet}/edit`], { env: { ...process.env, SAID: said, PATH: `${join(dir, 'bin')}:${process.env.PATH}` }, stdio: 'pipe' })
    return { asked: readFileSync(said, 'utf8'), state: JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')) }
  }
  const [one, two] = ['one'.padEnd(40, 'x'), 'two'.padEnd(40, 'x')]
  const first = run(one).state
  const again = run(one)
  expect(again.asked).not.toContain('create-script')
  expect(again.state.url).toBe(first.url)
  const other = run(two)
  expect(other.asked).toContain('create-script')
  expect(other.state.script).toBe('script-of-two')
  expect(other.state.url).not.toBe(first.url)
}, 30_000)

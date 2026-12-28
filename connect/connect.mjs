/**
 * Puts apps-script/Code.gs into your Google Sheet and publishes it as a web app.
 * Run it again later to update the script: the address and connect code stay the same.
 *
 *   node connect.mjs "<link to your Google Sheet>"
 *
 * It uses clasp, Google's own Apps Script tool, and asks Google only for leave to
 * create and publish scripts. It never sees your password or your connect code.
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'

const HERE = dirname(fileURLToPath(import.meta.url))
const WORK = join(HERE, '.work')
const SRC = join(WORK, 'src')
const STATE = join(HERE, 'state.json')
const CLASP = join(HERE, 'node_modules', '@google', 'clasp', 'build', 'src', 'index.js')
const CODE = [join(HERE, 'Code.gs'), join(HERE, '..', 'apps-script', 'Code.gs')].find(existsSync)
/** Only what is needed to add one script to a sheet and publish it. */
const SCOPES = ['script.projects', 'script.deployments', 'script.webapp.deploy', 'userinfo.email'].map((s) => `https://www.googleapis.com/auth/${s}`)

const say = (s) => console.log(`\n${s}`)
const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
const remember = (part) => writeFileSync(STATE, JSON.stringify(Object.assign(state, part), null, 2))
const step = (name) => remember({ step: name, at: new Date().toISOString() })

const auth = join(HERE, 'google-sign-in.json')
const clasp = (args, opts = {}) => {
  const r = spawnSync(process.execPath, [CLASP, '--auth', auth, ...args], { cwd: WORK, encoding: 'utf8', ...opts })
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}` }
}

function open(url) {
  const [cmd, args] =
    process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
    : process.platform === 'darwin' ? ['open', [url]]
    : ['xdg-open', [url]]
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref()
  } catch { /* the address is printed as well */ }
}

function stop(message, detail = '') {
  step('stopped')
  remember({ problem: message, detail: detail.slice(0, 600) })
  console.error(`\n${message}\n${detail}`)
  process.exit(1)
}

const sheet = (process.argv[2] ?? state.sheet ?? '').match(/[\w-]{30,}/)?.[0]
if (!sheet) stop('Give the link to your Google Sheet, in quotes.')
if (!CODE) stop('Code.gs is missing.')
// Another sheet needs a script of its own. The one before keeps the script it has.
if (state.sheet && state.sheet.match(/[\w-]{30,}/)?.[0] !== sheet) remember({ script: undefined, deployment: undefined, url: undefined })
remember({ sheet, problem: undefined, detail: undefined })
mkdirSync(SRC, { recursive: true })

if (!existsSync(CLASP)) {
  say('Getting Google’s script tool…')
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--no-fund', '--no-audit', '--silent'], { cwd: HERE, stdio: 'inherit', shell: process.platform === 'win32' })
}

// 1. Sign in
function signIn(again) {
  step('sign-in')
  say(`1 of 3. Sign in with the Google account that owns the sheet.
   IMPORTANT: ${again ? 'last time some boxes were left empty. ' : ''}Google shows a list with empty boxes.
   Tick "Select all" (or every box), then press Continue.
   A browser window is opening.`)
  rmSync(join(WORK, '.clasp.json'), { force: true })
  writeFileSync(join(WORK, '.clasp.json'), JSON.stringify({ scriptId: 'none', rootDir: 'src' }))
  writeFileSync(join(SRC, 'appsscript.json'), JSON.stringify({ oauthScopes: SCOPES }))
  if (!clasp(['login', '--use-project-scopes'], { stdio: 'inherit' }).ok) stop('Sign-in did not finish. Run this again when you are ready.')
}
if (!clasp(['show-authorized-user', '--json']).out.includes('"loggedIn": true')) signIn(false)

// 2. Put the script in the sheet
if (!state.script) {
  step('create')
  say('2 of 3. Adding the script to your sheet…')
  let asked = false
  let retries = 0
  for (let i = 0; ; i++) {
    rmSync(join(WORK, '.clasp.json'), { force: true })
    const made = clasp(['create-script', '--title', 'Dekat', '--parentId', sheet, '--rootDir', 'src', '--json'])
    if (made.ok) break
    if (/insufficient authentication scopes/i.test(made.out)) {
      if (retries++ > 2) stop('Google still says a permission is missing.', made.out)
      clasp(['logout'])
      signIn(true)
      continue
    }
    if (!/Apps Script API/i.test(made.out)) stop('Google would not add the script to this sheet.', made.out)
    if (!asked) {
      asked = true
      step('switch')
      say('   One switch first: turn on “Google Apps Script API” on the page that is opening.\n   https://script.google.com/home/usersettings')
      open('https://script.google.com/home/usersettings')
    }
    if (i > 110) stop('The switch was not turned on in time. Run this again when you are ready.')
    await wait(5000)
  }
  remember({ script: JSON.parse(readFileSync(join(WORK, '.clasp.json'), 'utf8')).scriptId })
}
writeFileSync(join(WORK, '.clasp.json'), JSON.stringify({ scriptId: state.script, rootDir: 'src' }))

function push() {
  copyFileSync(CODE, join(SRC, 'Code.js'))
  copyFileSync(join(HERE, 'appsscript.json'), join(SRC, 'appsscript.json'))
  writeFileSync(join(SRC, 'Address.js'), `/** Written by connect.mjs. */\nvar WEB_APP = ${JSON.stringify(state.url ?? '')};\n`)
  const sent = clasp(['push', '--force'])
  if (!sent.ok) stop('Google would not take the script.', sent.out)
}
function publish() {
  const args = ['create-deployment', '--description', 'Dekat', '--json', ...(state.deployment ? ['--deploymentId', state.deployment] : [])]
  const done = clasp(args)
  const id = done.out.match(/"deploymentId":\s*"([\w-]+)"/)?.[1]
  if (!done.ok || !id) stop('Google would not publish the script.', done.out)
  remember({ deployment: id, url: `https://script.google.com/macros/s/${id}/exec` })
}

step('publish')
const first = !state.deployment
push()
publish()
if (first) {
  // The script tells phones its own address, which is only known once it is published.
  push()
  publish()
}
step('published')

if (first || process.argv.includes('--open')) {
  say('3 of 3. Your sheet is opening. In its top menu choose Dekat > Connect a phone.\n   Google asks once if the script may use your sheets. It warns that the app is not\n   verified, because it is your own script: choose Advanced, then continue.')
  open(`https://docs.google.com/spreadsheets/d/${sheet}/edit`)
}
say('Done. You can close this window.')

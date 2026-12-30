import { spawn, execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createServer as http } from 'node:http'
import { createServer as https } from 'node:https'
import { once } from 'node:events'
import { setTimeout as pause } from 'node:timers/promises'
import QRCode from 'qrcode'
import { check, hash } from '../shop/core.mjs'
import { credentials, database, validateEnvironment } from './fixtures.mjs'
import { gateway } from './gateway.mjs'

const root = join(process.env.LOCALAPPDATA, 'SneakerTurf-Staging')
const path = (name) => join(root, name)
const state = path('state.json'),
  stop = path('stop.flag'),
  qr = path('scan.png')
const local = 'https://127.0.0.1:5443'
// DNS for a new Quick Tunnel can take several minutes to reach public resolvers.
const tunnelWait = 10 * 60 * 1000
const action = process.argv[2] || 'status'
const remove = (f) => {
  if (existsSync(f)) unlinkSync(f)
}
function status() {
  try {
    const st = JSON.parse(readFileSync(state, 'utf8'))
    process.kill(st.pid, 0)
    return st
  } catch {
    return null
  }
}
function display(s) {
  if (!s) return console.log('Staging is stopped.')
  console.log('Private staging ·', s.phase)
  if (s.phase === 'verified') {
    console.log(s.origin + '/', s.origin + '/shop', s.origin + '/admin/login', qr)
  } else console.log('Local TLS only ·', local, '· Remote access has not been verified.')
}
async function serve() {
  validateEnvironment()
  check(!status(), 'Another staging worker is running.')
  const save = (phase, origin) => writeFileSync(state, JSON.stringify({ phase, origin, pid: process.pid }))
  save('starting', null)
  remove(qr)
  remove(stop)
  let db,
    child,
    remote,
    loop,
    done = false
  async function shutdown(code = 0) {
    if (done) return
    done = true
    if (child && !child.killed) child.kill()
    for (const server of [remote, loop])
      if (server) {
        server.close()
        server.closeAllConnections()
      }
    try {
      await db?.stop()
    } catch {
      console.error('Could not stop the staging database cleanly. Check postgres.log before restarting.')
      code = 1
    } finally {
      remove(qr)
      remove(state)
      remove(stop)
      process.exit(code)
    }
  }
  try {
    const accounts = credentials(root)
    db = await database(root, accounts)
    loop = https({ pfx: readFileSync(path('loopback.pfx')) }, gateway(db, accounts, local))
    loop.listen(5443, '127.0.0.1')
    await once(loop, 'listening')
    save('local', local)
    process.once('SIGTERM', () => shutdown())
    process.once('SIGINT', () => shutdown())
    setInterval(() => {
      if (existsSync(stop)) void shutdown()
    }, 500)
    if (process.argv.includes('--local')) return
    const exe = path('cloudflared.exe')
    const expected = '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'
    if (!existsSync(exe))
      execFileSync(
        'curl.exe',
        [
          '-fsSL',
          'https://github.com/cloudflare/cloudflared/releases/download/2026.12.2/cloudflared-windows-amd64.exe',
          '-o',
          exe,
        ],
        { windowsHide: true },
      )
    check(hash(readFileSync(exe)) === expected, 'Unverified tunnel executable')
    let handler, origin
    remote = http((req, res) => {
      if (!handler) {
        res.writeHead(503)
        res.end()
        return
      }
      handler(req, res)
    })
    remote.listen(0, '127.0.0.1')
    await once(remote, 'listening')
    const endpoint = 'http://127.0.0.1:' + remote.address().port
    writeFileSync(path('empty.yml'), '{}')
    child = spawn(
      exe,
      [
        'tunnel',
        '--config',
        path('empty.yml'),
        '--no-autoupdate',
        '--metrics',
        '127.0.0.1:0',
        '--protocol',
        'http2',
        '--url',
        endpoint,
      ],
      { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] },
    )
    const disconnected = () => {
      handler = null
      if (!done) {
        remove(qr)
        save('disconnected', local)
      }
    }
    child.once('exit', disconnected)
    child.once('error', disconnected)
    const parse = (buf) => {
      const msg = buf.toString()
      if (/ERR|WARN|Registered tunnel/.test(msg))
        console.log(msg.replace(/\b[a-f0-9-]{24,}\b/gi, '…').slice(0, 260))
      const found = msg.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/)
      if (!origin && found) {
        origin = found[0]
        handler = gateway(db, accounts, origin, true)
        console.log('Checking private endpoint', origin)
      }
    }
    child.stdout.on('data', parse)
    child.stderr.on('data', parse)
    const deadline = Date.now() + tunnelWait
    for (let i = 0; Date.now() < deadline && !done && child.exitCode === null; i++) {
      await pause(i < 12 ? 1600 : 5000)
      if (!origin) continue
      try {
        const send = (url, init) =>
          fetch(origin + url, { ...init, signal: AbortSignal.timeout(7000), redirect: 'manual' })
        const gate = await send('/')
        check(
          gate.status === 401 &&
            gate.headers.get('x-turf-trial') === 'protected' &&
            (await gate.text()).includes('Tester sign in'),
        )
        const a = accounts[0]
        const response = await send('/', {
          method: 'POST',
          headers: { Origin: origin },
          body: new URLSearchParams({ tester: a.tester, accessKey: a.accessKey }),
        })
        check(response.status === 303)
        const cookie = response.headers
          .getSetCookie()
          .find((x) => x.startsWith('__Host-turf-access='))
          .split(';')[0]
        const headers = { Cookie: cookie, Origin: origin }
        for (const route of ['/', '/shop', '/admin/login']) {
          const page = await send(route, { headers })
          check(page.ok && (await page.text()).includes('STAGING WEBSITE'))
        }
        const r = await send('/api/store/catalog', {
          headers: { ...headers, 'Content-Type': 'application/json', 'X-Store': '1' },
          method: 'POST',
          body: '{}',
        })
        check(r.ok && Array.isArray((await r.json()).inventory))
        await send('/exit-test', { method: 'POST', headers })
        if (!done && handler) {
          await QRCode.toFile(qr, origin + '/', { width: 480, margin: 4 })
          save('verified', origin)
        }
        return
      } catch (e) {
        if (i % 5 === 0) console.log('Endpoint check pending', e.cause?.code || e.name)
      }
    }
    disconnected()
    child.kill()
  } catch (err) {
    console.error('Startup failed', err?.code || err?.name, err?.message?.slice(0, 110))
    await shutdown(1)
  }
}
async function main() {
  if (action === 'serve') return serve()
  if (action === 'status') return display(status())
  if (action === 'stop') {
    if (status()) {
      writeFileSync(stop, 'stop')
      for (let i = 0; i < 120 && status(); i++) await pause(250)
    }
    return display(status())
  }
  if (action === 'reset') {
    const s = status()
    check(s, 'Start staging first.')
    const url = s.origin + '/admin#Test-lab'
    console.log('Sign in as your test admin and confirm Reset Staging Data at', url)
    if (s.phase === 'verified')
      execFileSync('rundll32.exe', ['url.dll,FileProtocolHandler', url], { windowsHide: true })
    return
  }
  check(action === 'start')
  validateEnvironment()
  if (!status()) {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', resolve('staging/prepare.ps1')], {
      windowsHide: true,
    })
    remove(state)
    const { openSync } = await import('node:fs')
    const log = openSync(path('service.log'), 'w')
    const worker = spawn(process.execPath, [resolve('staging/run.mjs'), 'serve', ...process.argv.slice(3)], {
      detached: true,
      stdio: ['ignore', log, log],
      windowsHide: true,
    })
    worker.unref()
    const deadline = Date.now() + tunnelWait + 65000
    for (let i = 0; Date.now() < deadline; i++) {
      await pause(1000)
      if (worker.exitCode !== null) throw Error('See private service.log for the staging startup error.')
      const s = status()
      if (i === 59 && s?.phase === 'local' && !process.argv.includes('--local'))
        console.log('Waiting for the private HTTPS address. DNS verification may take up to 10 minutes.')
      if (
        s &&
        (s.phase === 'verified' ||
          s.phase === 'disconnected' ||
          (s.phase === 'local' && process.argv.includes('--local')))
      )
        break
    }
  }
  const s = status()
  display(s)
  if (s?.phase === 'verified')
    console.log(await QRCode.toString(s.origin + '/', { type: 'terminal', small: true }))
}
main().catch((err) => {
  console.error(err.message)
  process.exitCode = 1
})

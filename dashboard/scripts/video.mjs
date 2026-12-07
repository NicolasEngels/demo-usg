// Record the 2-minute demo video (run `make video`).
//
// 1. Each scene's narration is synthesised with macOS `say`; its length sets the scene length.
// 2. Playwright drives the built dashboard (vite preview) at 1600x900 with a visible cursor
//    and burned-in captions, and records the screen.
// 3. ffmpeg lays the narration on the timeline and writes two MP4 files:
//    docs/video/fan360-demo.mp4         synthetic voice + captions
//    docs/video/fan360-demo-silent.mp4  captions only (to record your own voice over it)
import { execFileSync, spawn } from 'node:child_process'
import { mkdir, readdir, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const OUT = `${ROOT}docs/video/`
const TMP = `${OUT}.build/`
const PORT = 4174
const BASE = `http://localhost:${PORT}`
const W = 1600
const H = 900
const VOICE = process.env.VOICE ?? 'Daniel'
const RATE = process.env.RATE ?? '190'
const GAP_MS = 350 // breathing room after each narration

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

// ------------------------------------------------------------------ title cards (plain HTML)
const FONTS = '<link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Manrope:wght@400;600;700;800&display=swap" rel="stylesheet">'
const card = (body, dark = true) => `<!doctype html><html><head>${FONTS}<style>
  *{box-sizing:border-box;margin:0} body{width:${W}px;height:${H}px;display:flex;flex-direction:column;
  justify-content:center;align-items:center;font-family:Manrope,sans-serif;
  background:${dark ? '#0B2D50' : '#F6F7F9'};color:${dark ? '#fff' : '#0B2D50'};text-align:center}
  h1{font-family:'DM Serif Display',serif;font-weight:400;font-size:96px;letter-spacing:.5px}
  h2{font-family:'DM Serif Display',serif;font-weight:400;font-size:52px}
  .y{color:#FDD516} .mark{background:linear-gradient(transparent 55%,#FDD516 55%);padding:0 .15em}
  .muted{opacity:.72} .small{font-size:18px} .dot{display:inline-block;width:28px;height:28px;border-radius:50%;background:#FDD516;margin-right:18px;vertical-align:middle}
  .tag{display:inline-block;background:#FDD516;color:#0B2D50;font-weight:800;font-size:18px;letter-spacing:2px;padding:4px 10px;border-radius:6px;vertical-align:middle;margin-left:14px}
  .boxes{display:flex;gap:28px;margin-top:56px} .box{width:440px;background:#fff;border:1px solid #E3E8EE;border-radius:20px;padding:26px;text-align:left;box-shadow:0 8px 30px rgba(11,45,80,.06)}
  .box h3{font-size:24px;margin-bottom:16px} .row{font-family:ui-monospace,Menlo,monospace;font-size:17px;padding:10px 12px;border-radius:10px;background:#F6F7F9;margin-top:10px;transition:all .5s}
  .bad{transition:all .5s;border-bottom:3px solid transparent} .show .bad{background:#FFEFB0;border-bottom-color:#e0a800}
  .note{margin-top:44px;font-size:26px;font-weight:700;opacity:0;transition:opacity .6s} .show .note{opacity:1}
  .flow{display:flex;align-items:center;gap:14px;margin-top:60px} .step{background:#fff;color:#0B2D50;border-radius:16px;padding:20px 22px;font-weight:700;font-size:21px;min-width:180px}
  .step span{display:block;font-weight:500;font-size:15px;opacity:.7;margin-top:6px} .arrow{font-size:30px;color:#FDD516}
  .stack{margin-top:56px;display:flex;gap:16px;justify-content:center;flex-wrap:wrap} .pill{border:1px solid rgba(255,255,255,.3);border-radius:999px;padding:10px 20px;font-size:19px}
  .pill.y{border-color:#FDD516}
  </style></head><body>${body}</body></html>`

const TITLE = card(`
  <h1><span class="dot"></span>Fan 360°<span class="tag">DEMO</span></h1>
  <p style="font-size:32px;margin-top:28px">One view of every supporter</p>
  <p class="muted" style="font-size:22px;margin-top:40px">A data engineering demo by <b>Nicolas Engels</b><br>for the IT &amp; Data Engineer role</p>
  <p class="muted small" style="position:absolute;top:40px">Fictitious data · Unofficial · Not affiliated with Royale Union Saint-Gilloise</p>`)

const PROBLEM = card(`
  <h2>Three tools that don't talk to each other</h2>
  <div class="boxes">
    <div class="box"><h3>🎟 Ticketing</h3>
      <div class="row"><span class="bad">JEAN.DUPONT@MAILBOX.EXAMPLE </span></div>
      <div class="row">Jean <span class="bad">DUPONT</span> · <span class="bad">B-1060</span></div></div>
    <div class="box"><h3>🛍 Webshop</h3>
      <div class="row"><span class="bad">jd1974@inbox.example</span></div>
      <div class="row">Jean <span class="bad">Dupond</span> · 1060</div>
      <div class="row"><span class="bad">TEST ORDER · qa+3@shop.example</span></div></div>
    <div class="box"><h3>✉ Newsletter</h3>
      <div class="row">Jean.Dupont@Mailbox.example</div>
      <div class="row">Jean · <span class="bad">no surname · no postcode</span></div></div>
  </div>
  <p class="note">Same person · 3 spellings · 2 emails · test orders in the middle</p>`, false)

const ARCHITECTURE = card(`
  <h2>Under the hood</h2>
  <div class="flow">
    <div class="step">3 exports<span>CSV · JSON</span></div><div class="arrow">→</div>
    <div class="step">Staging &amp; cleaning<span>SQL · PostgreSQL</span></div><div class="arrow">→</div>
    <div class="step">Identity resolution<span>Python · rapidfuzz</span></div><div class="arrow">→</div>
    <div class="step">fan_360<span>one row per supporter</span></div><div class="arrow">→</div>
    <div class="step">Dashboard<span>React · static · Vercel</span></div>
  </div>
  <p class="muted" style="margin-top:56px;font-size:20px">Pipeline: ~20 seconds · 38 automated tests · every record traceable</p>
  <div class="stack">
    <span class="pill y">Microsoft Fabric / Data Factory</span><span class="pill y">Power BI</span>
    <span class="pill y">Daily schedule</span><span class="pill y">GDPR consents</span>
  </div>
  <p class="muted small" style="margin-top:18px">At the club</p>`)

const END = card(`
  <h1><span class="dot"></span>Fan 360°<span class="tag">DEMO</span></h1>
  <p style="font-size:30px;margin-top:36px"><b>demo-usg-5pib.vercel.app</b></p>
  <p class="muted" style="font-size:22px;margin-top:12px">github.com/NicolasEngels/demo-usg</p>
  <p style="font-size:24px;margin-top:44px">Nicolas Engels</p>
  <p class="muted small" style="position:absolute;top:40px">Fictitious data · Unofficial · Not affiliated with Royale Union Saint-Gilloise</p>`)

// ------------------------------------------------------------------ overlay: cursor + captions
let cursor = { x: W / 2, y: H / 2 }

async function overlay(page) {
  await page.evaluate(() => {
    if (document.getElementById('__cur')) return
    const style = document.createElement('style')
    style.textContent = `
      #__cap{position:fixed;left:50%;bottom:34px;transform:translateX(-50%);max-width:1180px;width:max-content;
        background:rgba(11,45,80,.94);color:#fff;font:600 23px/1.4 Manrope,sans-serif;padding:12px 24px;
        border-radius:12px;z-index:2147483646;text-align:center;transition:opacity .25s;box-shadow:0 6px 24px rgba(0,0,0,.18)}
      #__cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483647;pointer-events:none;
        transition:transform .03s linear;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
      .__ripple{position:fixed;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;border:3px solid #FDD516;
        z-index:2147483645;pointer-events:none;animation:__r .55s ease-out forwards}
      @keyframes __r{from{transform:scale(.3);opacity:1}to{transform:scale(1.4);opacity:0}}`
    document.head.appendChild(style)
    const cap = Object.assign(document.createElement('div'), { id: '__cap' })
    cap.style.opacity = '0'
    const cur = document.createElement('div')
    cur.id = '__cur'
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M3 2l7 19 2.6-7.6L20 11z" fill="#0B2D50" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>'
    document.body.append(cap, cur)
    document.addEventListener('mousemove', (e) => { cur.style.transform = `translate(${e.clientX - 3}px,${e.clientY - 2}px)` }, true)
    document.addEventListener('mousedown', (e) => {
      const r = Object.assign(document.createElement('div'), { className: '__ripple' })
      r.style.left = `${e.clientX}px`; r.style.top = `${e.clientY}px`
      document.body.appendChild(r); setTimeout(() => r.remove(), 600)
    }, true)
  })
  await page.mouse.move(cursor.x, cursor.y)
}

const setCaption = (page, text) => page.evaluate((t) => {
  const c = document.getElementById('__cap')
  if (!c) return
  c.textContent = t
  c.style.opacity = t ? '1' : '0'
}, text).catch(() => {})

async function moveTo(page, target, ms = 700) {
  let x, y
  if (Array.isArray(target)) [x, y] = target
  else {
    const b = await target.boundingBox()
    x = b.x + b.width / 2; y = b.y + b.height / 2
  }
  const from = { ...cursor }
  const steps = Math.max(8, Math.round(ms / 16))
  for (let i = 1; i <= steps; i++) {
    const t = ease(i / steps)
    await page.mouse.move(from.x + (x - from.x) * t, from.y + (y - from.y) * t)
    await sleep(ms / steps)
  }
  cursor = { x, y }
}

async function click(page, locator) {
  await moveTo(page, locator)
  await sleep(150)
  await page.mouse.down(); await sleep(70); await page.mouse.up()
}

async function scrollTo(page, y, ms = 1200) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'smooth' }), y)
  await sleep(ms)
}

async function scrollToEl(page, selector, offset = 110, ms = 1200) {
  const y = await page.evaluate(([sel, off]) => {
    const el = document.querySelector(sel)
    return el ? el.getBoundingClientRect().top + window.scrollY - off : 0
  }, [selector, offset])
  await scrollTo(page, y, ms)
}

async function scrollToCard(page, title, offset = 100, ms = 1300) {
  const y = await page.evaluate(([t, off]) => {
    const h = [...document.querySelectorAll('main section h2')].find((e) => e.textContent.trim() === t)
    return h ? h.closest('section').getBoundingClientRect().top + window.scrollY - off : 0
  }, [title, offset])
  await scrollTo(page, y, ms)
}

async function showCard(page, html) {
  await page.setContent(html, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await overlay(page)
}

async function navClick(page, label) {
  const link = page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: label })
  await moveTo(page, link, 450)
  await page.mouse.down(); await sleep(60); await page.mouse.up()
  await page.waitForLoadState('networkidle')
  await sleep(200)
}

// ------------------------------------------------------------------ the scenes
// `enter` prepares the screen (not narrated), `act` runs while the narration plays.
const scenes = [
  {
    say: 'Fan 360: a data engineering demo for the I.T. and Data Engineer role at Union Saint-Gilloise. All the data is fictitious.',
    enter: (p) => showCard(p, TITLE),
  },
  {
    say: 'A club knows its supporters through three tools that don\'t talk to each other: ticketing, the webshop, and the newsletter.',
    enter: (p) => showCard(p, PROBLEM),
    act: async (p) => { await moveTo(p, [520, 470], 1200); await sleep(1500); await moveTo(p, [1080, 470], 1400) },
  },
  {
    say: 'The same person appears with three spellings, two email addresses, and test orders mixed in. So: who are our fans, and who should we talk to?',
    act: async (p) => {
      await p.evaluate(() => document.body.classList.add('show'))
      await moveTo(p, [800, 560], 1500)
    },
  },
  {
    say: 'Here is one view of every supporter. 10,263 records across the three tools are really 6,064 people. 2,372 season-ticket holders this season, and 73 percent renewed.',
    enter: async (p) => {
      await p.goto(BASE + '/', { waitUntil: 'networkidle' })
      await p.evaluate(() => document.fonts.ready)
      await overlay(p)
    },
    act: async (p) => {
      await moveTo(p, p.getByText('Unique supporters', { exact: true }), 1000)
      await sleep(3800)
      await moveTo(p, p.getByText('Season-ticket holders', { exact: true }), 900)
      await sleep(2600)
      await moveTo(p, p.getByText('Renewal rate', { exact: true }), 900)
    },
  },
  {
    say: 'The webshop peaks at the kit launch, at Christmas, and at the end of the season: the right moments to talk to these buyers.',
    act: async (p) => {
      await scrollTo(p, 160, 900)
      const chart = p.locator('section', { hasText: 'Webshop revenue by month' }).locator('.recharts-bar-rectangle')
      const n = await chart.count()
      await moveTo(p, chart.nth(n - 7), 1000) // December 2025
      await sleep(2200)
      await moveTo(p, chart.nth(n - 2), 900) // May 2026
    },
  },
  {
    say: 'This is the page that matters. 1,018 shop buyers have never had a season ticket, and 712 holders did not renew.',
    enter: async (p) => { await scrollTo(p, 0, 350); await navClick(p, 'Opportunities') },
    act: async (p) => {
      await moveTo(p, p.locator('h1 .mark-yellow'), 900)
      await sleep(3000)
      await moveTo(p, p.locator('main header b').first(), 900)
    },
  },
  {
    say: 'Each list comes with its value, and exports in one click to the C.R.M. About 108,000 euros is realistic with two campaigns.',
    act: async (p) => {
      await click(p, p.getByRole('button', { name: /Export CSV/ }).first())
      await sleep(500)
      await scrollToCard(p, 'Season-ticket prospects', 90, 900)
      await moveTo(p, p.getByText(/^Expected at/).first(), 700)
      await sleep(1200)
      await scrollTo(p, 620, 1100)
      await moveTo(p, [700, 520], 700)
    },
  },
  {
    say: 'Every supporter gets one profile, searchable by name or email.',
    enter: async (p) => { await scrollTo(p, 0, 350); await navClick(p, 'Fan profile') },
    act: async (p) => {
      const box = p.getByPlaceholder(/Search/)
      await click(p, box)
      await box.pressSequentially('meryem el', { delay: 140 })
      await sleep(900)
      await click(p, p.locator('ul button', { hasText: 'FAN-01191' }))
      await sleep(700)
    },
  },
  {
    say: 'And every piece of data shows where it comes from. This shop order used another email and a typo in the name: it was linked on name and postcode, at 97 percent.',
    act: async (p) => {
      await scrollToCard(p, 'Where this data comes from', 100, 1300)
      const row = p.getByText(/Name \+ postcode/).first()
      await moveTo(p, row, 1100)
      await sleep(2500)
      await moveTo(p, p.getByText('meryem.elmansouri@post.example', { exact: false }).first(), 900)
    },
  },
  {
    say: 'The quality page shows what was cleaned, what was removed, and how accurate the matching is: 99.8 percent, with a review queue for doubtful cases.',
    enter: async (p) => { await scrollTo(p, 0, 350); await navClick(p, 'Data quality') },
    act: async (p) => {
      await moveTo(p, p.locator('main .bg-union-navy').first(), 800)
      await sleep(1800)
      await scrollToEl(p, 'main .bg-union-yellow-1', 260, 1400)
      await moveTo(p, p.locator('main .bg-union-yellow-1').first(), 700)
      await sleep(1200)
      await moveTo(p, p.getByText('Supporters flagged for review'), 700)
    },
  },
  {
    say: 'Under the hood: Python and S.Q.L. on PostgreSQL, fully tested, running in twenty seconds. At the club, it would run on Fabric or Data Factory, with Power B.I., a daily schedule, and G.D.P.R. consents built in.',
    enter: (p) => showCard(p, ARCHITECTURE),
    act: async (p) => { await moveTo(p, [800, 430], 1500); await sleep(5000); await moveTo(p, [800, 700], 1500) },
  },
  {
    say: 'The result: a season-ticket campaign aimed at the right thousand people, a renewal list ready in June, and numbers everyone at the club agrees on.',
    enter: async (p) => {
      await p.goto(BASE + '/opportunities', { waitUntil: 'networkidle' })
      await p.evaluate(() => document.fonts.ready)
      await overlay(p)
    },
    act: async (p) => {
      await moveTo(p, p.locator('h1 .mark-yellow'), 1000)
      await sleep(2500)
      await scrollToCard(p, 'Lapsed season-ticket holders', 90, 1500)
    },
  },
  {
    say: 'Thanks for watching.',
    enter: (p) => showCard(p, END),
    hold: 1800,
  },
]

// ------------------------------------------------------------------ build
function duration(file) {
  return Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString()) * 1000
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).ok) return } catch { /* not up yet */ }
    await sleep(250)
  }
  throw new Error(`Preview server did not start on ${url}`)
}

await rm(TMP, { recursive: true, force: true })
await mkdir(TMP, { recursive: true })

console.log(`▸ Narration (${VOICE}, ${RATE} wpm)`)
scenes.forEach((s, i) => {
  s.audio = `${TMP}${String(i).padStart(2, '0')}.aiff`
  execFileSync('say', ['-v', VOICE, '-r', RATE, '-o', s.audio, s.say])
  s.ms = duration(s.audio)
})
console.log(`  ${(scenes.reduce((a, s) => a + s.ms + GAP_MS, 0) / 1000).toFixed(1)} s of narration`)

console.log('▸ Recording')
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
let videoFile
const starts = []
try {
  await waitForServer(BASE)
  const browser = await chromium.launch()
  const context = await browser.newContext({
    viewport: { width: W, height: H }, recordVideo: { dir: TMP, size: { width: W, height: H } },
  })
  const page = await context.newPage()
  const t0 = Date.now()
  await page.goto(BASE + '/', { waitUntil: 'networkidle' }) // warm the cache

  for (const [i, s] of scenes.entries()) {
    const entered = Date.now()
    if (s.enter) await s.enter(page)
    s.enterMs = Date.now() - entered
    await sleep(250)
    const start = Date.now() - t0
    starts.push(start)
    // captions: one sentence at a time, timed by its share of the narration
    // 'I.T.' is spelled out for the voice; captions show 'IT' (keeping a sentence-ending period)
    const parts = s.say
      .replace(/\b((?:[A-Z]\.){2,})(\s+[A-Z0-9])?/g, (_, abbr, next) => abbr.replace(/\./g, '') + (next ? `.${next}` : ''))
      .split(/(?<=[.?!:])\s+(?=[A-Z0-9])/)
    const total = parts.reduce((a, t) => a + t.length, 0)
    let offset = 0
    const timers = parts.map((t) => {
      const at = (offset / total) * s.ms
      offset += t.length
      return setTimeout(() => setCaption(page, t), at)
    })
    await Promise.all([s.act?.(page), sleep(s.ms + GAP_MS + (s.hold ?? 0))])
    timers.forEach(clearTimeout)
    if (i < scenes.length - 1) await setCaption(page, '')
    const sceneMs = Date.now() - t0 - start
    console.log(`  scene ${String(i + 1).padStart(2)}  enter ${(s.enterMs / 1000).toFixed(1)}s  narration ${(s.ms / 1000).toFixed(1)}s  on screen ${(sceneMs / 1000).toFixed(1)}s`)
  }
  const end = Date.now() - t0
  await context.close()
  await browser.close()
  videoFile = TMP + (await readdir(TMP)).find((f) => f.endsWith('.webm'))
  starts.push(end)
} finally {
  server.kill()
}

console.log('▸ Assembling MP4')
const first = starts[0]
const total = (starts.at(-1) - first) / 1000
const inputs = scenes.flatMap((s) => ['-i', s.audio])
const delays = scenes.map((_, i) => `[${i + 1}:a]adelay=${starts[i] - first}|${starts[i] - first}[a${i}]`).join(';')
const mix = `${delays};${scenes.map((_, i) => `[a${i}]`).join('')}amix=inputs=${scenes.length}:normalize=0,apad[aout]`
const videoArgs = ['-ss', String(first / 1000), '-i', videoFile]
const encode = ['-t', total.toFixed(2), '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '25', '-movflags', '+faststart']
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...videoArgs, ...inputs, '-filter_complex', mix,
  '-map', '0:v', '-map', '[aout]', ...encode, '-c:a', 'aac', '-b:a', '160k', `${OUT}fan360-demo.mp4`])
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...videoArgs, '-an', ...encode, `${OUT}fan360-demo-silent.mp4`])
console.log(`✔ docs/video/fan360-demo.mp4 and fan360-demo-silent.mp4 (${total.toFixed(1)} s)`)

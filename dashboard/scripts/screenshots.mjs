// Capture the dashboard pages into docs/screenshots (run `make screenshots`).
// Starts `vite preview` on the built app, then uses Playwright's Chromium.
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const PORT = 4173
const BASE = `http://localhost:${PORT}`
const OUT = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url))

const shots = [
  { name: '01-overview', path: '/', viewport: { width: 1600, height: 900 } },
  { name: '02-opportunities', path: '/opportunities', viewport: { width: 1600, height: 900 } },
  { name: '03-fan-profile', path: '/fans', viewport: { width: 1600, height: 900 } },
  { name: '04-data-quality', path: '/quality', viewport: { width: 1600, height: 900 } },
  { name: '05-opportunities-mobile', path: '/opportunities', viewport: { width: 390, height: 844 }, mobile: true },
]

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { if ((await fetch(url)).ok) return } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`Preview server did not start on ${url}`)
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
try {
  await waitForServer(BASE)
  await mkdir(OUT, { recursive: true })
  const browser = await chromium.launch()
  for (const s of shots) {
    const context = await browser.newContext({
      viewport: s.viewport, deviceScaleFactor: 2, isMobile: !!s.mobile, hasTouch: !!s.mobile,
    })
    const page = await context.newPage()
    await page.goto(BASE + s.path, { waitUntil: 'networkidle' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(400)
    await page.screenshot({ path: `${OUT}${s.name}.png` })
    console.log(`✔ ${s.name}.png`)
    await context.close()
  }
  await browser.close()
} finally {
  server.kill()
}

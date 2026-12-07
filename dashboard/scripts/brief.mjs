// Two-page A4 brief for non-technical readers (HR, commercial director), run `make brief`.
// Figures are read from the exported JSON so the PDF always matches the dashboard.
// Optional: VIDEO_URL=https://... make brief   adds the video link.
import { execFileSync } from 'node:child_process'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import QRCode from 'qrcode'

const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const DATA = `${ROOT}dashboard/public/data/`
const SHOTS = `${ROOT}docs/screenshots/`
const TMP = `${ROOT}docs/.brief-build/`
const OUT = `${ROOT}docs/Nicolas-Engels-Fan360.pdf`

const DEMO_URL = 'https://demo-usg-5pib.vercel.app/'
const REPO_URL = 'https://github.com/NicolasEngels/demo-usg'
const VIDEO_URL = process.env.VIDEO_URL ?? ''

const json = async (f) => JSON.parse(await readFile(DATA + f, 'utf8'))
const ov = await json('overview.json')
const opp = await json('opportunities.json')
const q = await json('quality.json')
const check = (m) => q.checks.find((c) => c.metric === m).value

const int = (n) => Math.round(n).toLocaleString('en-GB')
const k = (n) => `€${Math.round(n / 1000)}k`

// screenshots -> compact JPEGs embedded in the page
await rm(TMP, { recursive: true, force: true })
await mkdir(TMP, { recursive: true })
async function img(name, width = 1800) {
  const out = `${TMP}${name}.jpg`
  execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '82', '-Z', String(width), `${SHOTS}${name}.png`, '--out', out], { stdio: 'ignore' })
  return `data:image/jpeg;base64,${(await readFile(out)).toString('base64')}`
}
const shotOpp = await img('02-opportunities', 2000)
const shotFan = await img('03-fan-profile')
const shotDq = await img('04-data-quality')
const qr = await QRCode.toDataURL(DEMO_URL, { margin: 0, width: 400, color: { dark: '#0B2D50', light: '#FFFFFF' } })

const f = {
  fans: int(ov.kpis.unique_fans),
  records: int(ov.kpis.raw_customer_records),
  prospects: int(opp.prospects.count),
  lapsed: int(opp.lapsed.count),
  expected: k(opp.prospects.expected_value + opp.lapsed.expected_value),
  potential: k(opp.prospects.potential_value + opp.lapsed.potential_value),
  prospectRate: Math.round(opp.prospects.conversion_rate * 100),
  lapsedRate: Math.round(opp.lapsed.conversion_rate * 100),
  renewal: (ov.kpis.renewal_rate * 100).toFixed(1),
  sth: int(ov.kpis.sth_current),
  precision: check('eval_pair_precision').toFixed(1),
  multi: check('multi_source_fans').toFixed(0),
  testOrders: int(check('test_orders')),
  emails: int(check('emails_fixed')),
}

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=Manrope:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 0 }
  * { box-sizing: border-box; margin: 0; padding: 0 }
  body { font-family: Manrope, sans-serif; color: #0B2D50; font-size: 10.5pt; line-height: 1.45; -webkit-print-color-adjust: exact; print-color-adjust: exact }
  .page { width: 210mm; height: 297mm; position: relative; overflow: hidden; page-break-after: always; background: #fff }
  .band { background: #0B2D50; color: #fff; padding: 9mm 15mm 8mm; display: flex; justify-content: space-between; align-items: center }
  .logo { font-family: 'DM Serif Display', serif; font-size: 22pt; display: flex; align-items: center; gap: 3mm }
  .logo .dot { width: 5mm; height: 5mm; border-radius: 50%; background: #FDD516 }
  .tag { background: #FDD516; color: #0B2D50; font-family: Manrope; font-weight: 800; font-size: 7pt; letter-spacing: .15em; padding: .6mm 1.8mm; border-radius: 1mm }
  .band .who { text-align: right; font-size: 8.5pt; opacity: .85; line-height: 1.5 }
  .content { padding: 9mm 15mm 0 }
  .eyebrow { font-size: 7.5pt; font-weight: 800; letter-spacing: .16em; text-transform: uppercase; color: #0674B0 }
  h1 { font-family: 'DM Serif Display', serif; font-weight: 400; font-size: 27pt; line-height: 1.12; margin-top: 2mm }
  h2 { font-family: 'DM Serif Display', serif; font-weight: 400; font-size: 17pt; line-height: 1.2; margin-bottom: 3.5mm }
  .mark { background: linear-gradient(transparent 58%, #FDD516 58%); padding: 0 .08em }
  .lead { font-size: 11.5pt; color: #33475c; margin-top: 3.5mm; max-width: 165mm }
  .problem { display: grid; grid-template-columns: 1.25fr 1fr; gap: 7mm; margin-top: 7mm; align-items: center }
  .problem p { color: #33475c }
  .tools { display: flex; gap: 2.5mm; flex-wrap: wrap }
  .tool { border: 1px solid #E3E8EE; border-radius: 2.5mm; padding: 2.5mm 3.2mm; font-weight: 700; font-size: 9.5pt; background: #F6F7F9 }
  .tool small { display: block; font-weight: 500; color: #4B5B6E; font-size: 8pt }
  .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3.5mm; margin-top: 7mm }
  .kpi { border: 1px solid #E3E8EE; border-radius: 3mm; padding: 4mm 3.5mm 3.5mm; position: relative; overflow: hidden }
  .kpi::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 1.2mm; background: #FDD516 }
  .kpi b { display: block; font-size: 20pt; font-weight: 800; letter-spacing: -.02em; line-height: 1.1 }
  .kpi span { display: block; font-size: 8.5pt; color: #4B5B6E; margin-top: 1.5mm; line-height: 1.35 }
  figure { margin-top: 7mm }
  figure img { width: 100%; display: block; border-radius: 2.5mm; border: 1px solid #E3E8EE }
  .hero img { height: 80mm; object-fit: cover; object-position: top }
  figcaption { font-size: 8pt; color: #4B5B6E; margin-top: 1.8mm }
  .footer { position: absolute; left: 15mm; right: 15mm; bottom: 9mm; display: flex; align-items: center; gap: 5mm; border-top: 1px solid #E3E8EE; padding-top: 5mm }
  .footer img { width: 20mm; height: 20mm }
  .footer .cta b { font-size: 11pt } .footer .cta { flex: 1 }
  .footer .cta a { color: #0674B0; text-decoration: none; font-weight: 700 }
  .disclaimer { font-size: 7.5pt; color: #4B5B6E; margin-top: 1.2mm }
  .benefits { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4mm }
  .benefit { background: #FFF8E3; border-radius: 3mm; padding: 4.5mm 4mm }
  .benefit h3 { font-size: 10.5pt; font-weight: 800; margin-bottom: 1.5mm }
  .benefit p { font-size: 9pt; color: #33475c }
  .shots { display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; margin-top: 7mm }
  .shots figure { margin-top: 0 }
  .how { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm 7mm; margin-top: 1mm }
  .shots + section { margin-top: 7mm }
  .step { display: flex; gap: 3mm }
  .step .n { flex: none; width: 6.5mm; height: 6.5mm; border-radius: 50%; background: #0B2D50; color: #FDD516; font-weight: 800; font-size: 9pt; display: grid; place-items: center }
  .step b { display: block; font-size: 10pt } .step span { font-size: 9pt; color: #33475c }
  .skills { display: flex; flex-wrap: wrap; gap: 2mm; margin-top: 5mm }
  .skill { border: 1px solid #0674B0; color: #0674B0; border-radius: 99mm; padding: .9mm 3mm; font-size: 8.5pt; font-weight: 700 }
  .club { margin-top: 5mm; background: #0B2D50; color: #fff; border-radius: 3mm; padding: 4.5mm 5mm; font-size: 9.5pt }
  .club b { color: #FDD516 }
  section + section { margin-top: 8mm }
</style></head><body>

<div class="page">
  <div class="band">
    <div class="logo"><span class="dot"></span>Fan 360°<span class="tag">DEMO</span></div>
    <div class="who"><b>Nicolas Engels</b><br>Application · IT &amp; Data Engineer</div>
  </div>
  <div class="content">
    <p class="eyebrow">Portfolio project · built for this application</p>
    <h1>One view of every supporter,<br><span class="mark">to sell more season tickets</span></h1>
    <p class="lead">A working prototype showing how the club could connect its ticketing, webshop and
      newsletter data to know who its supporters really are, and who to talk to next.</p>

    <div class="problem">
      <p><b>The problem.</b> Each tool keeps its own customer list, with its own mistakes: the same
        supporter appears under different spellings and email addresses, and staff test orders get
        counted as sales. Nobody can reliably answer <i>“how many supporters do we have, and who
        should we call?”</i></p>
      <div class="tools">
        <div class="tool">🎟 Ticketing<small>tickets &amp; season tickets</small></div>
        <div class="tool">🛍 Webshop<small>jerseys, scarves…</small></div>
        <div class="tool">✉ Newsletter<small>subscribers</small></div>
      </div>
    </div>

    <div class="kpis">
      <div class="kpi"><b>${f.fans}</b><span>real supporters behind ${f.records} records in 3 tools</span></div>
      <div class="kpi"><b>${f.prospects}</b><span>shop buyers who never had a season ticket</span></div>
      <div class="kpi"><b>${f.lapsed}</b><span>season-ticket holders who did not renew</span></div>
      <div class="kpi"><b>${f.expected}</b><span>realistic revenue from two targeted campaigns*</span></div>
    </div>

    <figure class="hero">
      <img src="${shotOpp}" alt="Opportunities page">
      <figcaption>The “Opportunities” page: both target lists, valued and ready to export to the CRM or newsletter tool.
        * ${f.potential} potential, at ${f.prospectRate}% conversion and ${f.lapsedRate}% win-back.</figcaption>
    </figure>
  </div>

  <div class="footer">
    <img src="${qr}" alt="QR code to the live demo">
    <div class="cta">
      <b>Try it live:</b> <a href="${DEMO_URL}">${DEMO_URL.replace('https://', '').replace(/\/$/, '')}</a>
      <div class="disclaimer">Works on phone and desktop, no login. Unofficial demo · Fictitious data · Not affiliated with Royale Union Saint-Gilloise.</div>
    </div>
  </div>
</div>

<div class="page">
  <div class="band">
    <div class="logo"><span class="dot"></span>Fan 360°<span class="tag">DEMO</span></div>
    <div class="who"><b>Nicolas Engels</b><br>Application · IT &amp; Data Engineer</div>
  </div>
  <div class="content">
    <section>
      <h2>What it would bring to the club</h2>
      <div class="benefits">
        <div class="benefit"><h3>Sell more season tickets</h3>
          <p>Target the ${f.prospects} supporters who already buy jerseys and come to matches, at the right moment: kit launch, Christmas, end of season.</p></div>
        <div class="benefit"><h3>Keep the holders we have</h3>
          <p>A renewal call list ready in June: who did not renew, how long they were with the club, what they paid. Today ${f.renewal}% renew.</p></div>
        <div class="benefit"><h3>One set of numbers</h3>
          <p>Marketing, ticketing and the shop see the same supporters and the same figures, with duplicates and test orders removed.</p></div>
      </div>
    </section>

    <div class="shots">
      <figure><img src="${shotFan}" alt="Fan profile"><figcaption>Fan profile: tickets, orders and newsletter in one place, with the source of every piece of data.</figcaption></figure>
      <figure><img src="${shotDq}" alt="Data quality"><figcaption>Data quality, in plain words: ${f.emails} emails corrected, ${f.testOrders} test orders removed, matching ${f.precision}% accurate.</figcaption></figure>
    </div>

    <section>
      <h2>How I built it, in one day</h2>
      <div class="how">
        <div class="step"><span class="n">1</span><div><b>Connected three platforms</b><span>Ticketing, webshop and newsletter exports loaded automatically into one database.</span></div></div>
        <div class="step"><span class="n">2</span><div><b>Cleaned and matched the data</b><span>Duplicates, typos and second email addresses resolved: ${f.multi}% of supporters were spread over several tools.</span></div></div>
        <div class="step"><span class="n">3</span><div><b>Built a single supporter view</b><span>One record per fan with spend, attendance, season tickets and a clear segment.</span></div></div>
        <div class="step"><span class="n">4</span><div><b>Made it usable by the business</b><span>A simple online dashboard and one-click exports for campaigns.</span></div></div>
      </div>
      <div class="skills">
        <span class="skill">SQL</span><span class="skill">Python</span><span class="skill">ETL / ELT</span>
        <span class="skill">Platform integration</span><span class="skill">Data quality</span>
        <span class="skill">Single customer view</span><span class="skill">Dashboards</span><span class="skill">Automated tests</span>
      </div>
      <div class="club"><b>At the club</b>, the same approach would run on Microsoft Fabric or Azure Data Factory with
        Power BI, refreshed every day, with GDPR consents respected in every export.</div>
    </section>
  </div>

  <div class="footer">
    <img src="${qr}" alt="QR code to the live demo">
    <div class="cta">
      <b>Live demo:</b> <a href="${DEMO_URL}">${DEMO_URL.replace('https://', '').replace(/\/$/, '')}</a>
      ${VIDEO_URL ? ` · <b>2-min video:</b> <a href="${VIDEO_URL}">${VIDEO_URL.replace(/^https?:\/\//, '')}</a>` : ''}
      <br><b>Code:</b> <a href="${REPO_URL}">${REPO_URL.replace('https://', '')}</a>
      <div class="disclaimer">Unofficial demo by Nicolas Engels · Fictitious data · Not affiliated with Royale Union Saint-Gilloise</div>
    </div>
  </div>
</div>
</body></html>`

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent(html, { waitUntil: 'networkidle' })
await page.evaluate(() => document.fonts.ready)
await page.pdf({ path: OUT, format: 'A4', printBackground: true, preferCSSPageSize: true })
// PNG previews of both pages, for a quick visual check
await page.setViewportSize({ width: 794, height: 1123 })
const pages = page.locator('.page')
for (let i = 0; i < await pages.count(); i++) await pages.nth(i).screenshot({ path: `${TMP}page-${i + 1}.png` })
await browser.close()
console.log(`✔ docs/Nicolas-Engels-Fan360.pdf`)

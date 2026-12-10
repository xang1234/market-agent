// Records the README hero on a live stack: asks QUESTION in a new chat, reads the
// verdict, opens the first revenue figure's SEC source, and sweeps the price chart.
// Writes OUT/hero.gif (1200 px, 12 fps). Frames come from Chrome's screencast as
// PNG, since a webm's codec noise changes every pixel and the GIF then redraws
// each frame whole. The analyst's working time plays at 8x.
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const { ROOT, WEB_URL, OUT } = process.env
const QUESTION = process.env.QUESTION || 'compare GOOGL, AMZN and MSFT as hyperscalers'
const { chromium } = createRequire(join(ROOT, 'web/package.json'))('@playwright/test')
mkdirSync(join(OUT, 'png'), { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })
const page = await context.newPage()
const frames = []
const cdp = await context.newCDPSession(page)
cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
  const file = join(OUT, 'png', `${String(frames.length).padStart(5, '0')}.png`)
  writeFileSync(file, Buffer.from(data, 'base64'))
  frames.push({ file, ts: metadata.timestamp })
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
})
await cdp.send('Page.startScreencast', { format: 'png', maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 })
const marks = {}
const mark = (name) => { marks[name] = Date.now() / 1000 }

await page.goto(`${WEB_URL}/chat`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1200)
const box = page.getByPlaceholder('Ask about a company, theme, screen, or prior artifact')
await box.click()
await box.pressSequentially(QUESTION, { delay: 45 })
await page.waitForTimeout(500)
await page.keyboard.press('Enter')
mark('submitted')
await page.getByText(/^Price return/).first().waitFor({ timeout: 240_000 })
await page.getByText('Delayed 15m').first().waitFor({ timeout: 60_000 })
mark('answered')
await page.waitForTimeout(800)

const scroller = page.locator('div.flex-1.overflow-auto').first()
const glide = (to, ms) => scroller.evaluate((el, [to, ms]) => new Promise((done) => {
  const from = el.scrollTop, start = performance.now()
  const step = (now) => {
    const t = Math.min(1, (now - start) / ms)
    el.scrollTop = from + (to - from) * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)
    t < 1 ? requestAnimationFrame(step) : done()
  }
  requestAnimationFrame(step)
}), [to, ms])
const offset = async (locator) => scroller.evaluate((el, target) => target.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop, await locator.elementHandle())

await glide(0, 400)
await page.waitForTimeout(2400)
const bars = page.getByText(/^Revenue\s*fiscal years/).first()
await glide((await offset(bars)) - 110, 1100)
await page.waitForTimeout(1600)
const barsTop = (await bars.boundingBox()).y
const figures = page.locator('text=/^\\$[0-9.]+[BT]$/')
let figure
for (let i = 0; i < await figures.count() && !figure; i++) {
  const at = await figures.nth(i).boundingBox()
  if (at && at.y > barsTop) figure = figures.nth(i)
}
await figure.hover()
await page.waitForTimeout(400)
await figure.click()
await page.waitForTimeout(3000)
await page.getByRole('button', { name: 'Close' }).click()
await page.waitForTimeout(500)
const chart = page.getByText(/^Price return/).first()
await glide((await offset(chart)) - 120, 1000)
await page.waitForTimeout(500)
const at = await chart.boundingBox()
for (let x = at.x + 60; x <= at.x + 820; x += 14) { await page.mouse.move(x, at.y + 160); await page.waitForTimeout(30) }
await page.waitForTimeout(1800)
mark('end')
await cdp.send('Page.stopScreencast')
await context.close()
await browser.close()

// Each frame lasts until the next one; the screencast sends a frame only when the page changes.
const fastFrom = marks.submitted + 1.5
const lines = ['ffconcat version 1.0']
frames.forEach((frame, i) => {
  let duration = (frames[i + 1]?.ts ?? marks.end) - frame.ts
  if (frame.ts >= fastFrom && frame.ts < marks.answered) duration /= 8
  if (duration > 0) lines.push(`file '${frame.file}'`, `duration ${duration.toFixed(4)}`)
})
lines.push(`file '${frames.at(-1).file}'`)
writeFileSync(join(OUT, 'frames.ffconcat'), lines.join('\n') + '\n')
const raw = join(OUT, 'raw.gif')
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', join(OUT, 'frames.ffconcat'), '-filter_complex',
  'fps=12,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle', raw])
execFileSync('gifsicle', ['-O3', '--lossy=30', raw, '-o', join(OUT, 'hero.gif')])
console.log(join(OUT, 'hero.gif'))

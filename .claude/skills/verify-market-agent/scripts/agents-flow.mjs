// A thesis agent on the Agents page, the way a user makes one: a typed thesis on the
// subject, its conditions drafted (or typed from CONDITIONS), and two runs. Exits 1
// unless after the two runs every condition shows two dated assessments, newest
// first, each citing F or C refs or saying not enough evidence, and at 390 px
// nothing scrolls sideways. Records each run's model calls from the dev-api log.
// Saves what it saw to OUT.
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { ROOT, WEB_URL, LISTING_ID, TICKER, OUT, CONDITIONS } = process.env
const { chromium } = createRequire(join(ROOT, 'web/package.json'))('@playwright/test')
mkdirSync(OUT, { recursive: true })

const checks = []
const check = (name, ok, detail) => checks.push({ name, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) })
const timings = {}
const agentName = `${TICKER} thesis ${new Date().toISOString().slice(0, 19)}`
let failure = null
const LLM_LOG = join(ROOT, '.dev/logs/dev-api.log')
const logSize = () => (existsSync(LLM_LOG) ? statSync(LLM_LOG).size : 0)
const llmCallsSince = (from) => (existsSync(LLM_LOG) ? (readFileSync(LLM_LOG).subarray(from).toString().match(/^\[llm\] /gm) ?? []).length : null)

const readHistory = (page) => page.locator('[data-condition-id]').evaluateAll((conditions) => conditions.map((condition) => ({
  condition_id: condition.getAttribute('data-condition-id'),
  summary: condition.querySelector('summary')?.textContent ?? '',
  entries: [...condition.querySelectorAll('li[data-assessment-id]')].map((entry) => ({
    assessed_at: entry.querySelector('time')?.getAttribute('datetime') ?? '',
    badges: [...entry.querySelectorAll('span.rounded.border')].map((badge) => badge.textContent ?? ''),
    refs: [...entry.querySelectorAll('[data-inspection-kind], [data-inspect-result]')].map((ref) => ref.textContent ?? ''),
  })),
})))

async function runOnce(page, label) {
  const row = page.locator('li', { has: page.locator('h3', { hasText: agentName }) })
  const response = page.waitForResponse((res) => res.request().method() === 'POST' && /\/v1\/agents\/[^/]+\/runs$/.test(new URL(res.url()).pathname), { timeout: 150_000 })
  const started = Date.now()
  const logFrom = logSize()
  await row.getByRole('button', { name: 'Run', exact: true }).click()
  const run = await (await response).json()
  timings[`${label}_ms`] = Date.now() - started
  timings[`${label}_llm_calls`] = llmCallsSince(logFrom)
  check(`${label} completed`, run.status === 'completed', run.error ?? run.status)
  await page.waitForTimeout(1_000)
  const history = await readHistory(page)
  for (const summary of await page.locator('[data-condition-id] summary').all()) await summary.click()
  await page.screenshot({ path: join(OUT, `${label}.png`), fullPage: true })
  return history
}

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  try {
    await page.goto(`${WEB_URL}/agents`)
    await page.locator('[name="agent-name"]').fill(agentName, { timeout: 30_000 })
    await page.locator('[name="agent-thesis"]').fill(`${TICKER} keeps growing revenue while holding its gross margin.`)
    await page.locator('[name="static-subject-refs"]').fill(`listing:${LISTING_ID}`)
    await page.getByRole('button', { name: 'Create agent' }).click()
    await page.locator('h3', { hasText: agentName }).waitFor({ timeout: 30_000 })
    await page.locator('li', { has: page.locator('h3', { hasText: agentName }) }).getByRole('button', { name: 'View', exact: true }).click()
    if (CONDITIONS) {
      const conditions = JSON.parse(readFileSync(CONDITIONS, 'utf8'))
      for (let index = 0; index < conditions.length; index += 1) {
        await page.getByRole('button', { name: 'Add condition' }).click()
        for (const field of ['statement', 'falsifier', 'horizon']) await page.locator(`[name="thesis-condition-${index}-${field}"]`).fill(conditions[index][field])
      }
    } else {
      const drafted = page.waitForResponse((res) => res.request().method() === 'POST' && res.url().endsWith('/thesis/draft'), { timeout: 120_000 })
      await page.getByRole('button', { name: 'Suggest conditions' }).click()
      const response = await drafted
      check('conditions drafted', response.ok(), `HTTP ${response.status()}`)
    }
    const drafted = await page.locator('textarea[name$="-statement"]').evaluateAll((fields) => fields.map((field) => field.value))
    check('every condition has a statement', drafted.length > 0 && drafted.every((text) => text.trim().length > 0), drafted)
    await page.screenshot({ path: join(OUT, 'drafted.png'), fullPage: true })
    const saved = page.waitForResponse((res) => res.request().method() === 'PUT' && res.url().endsWith('/thesis'), { timeout: 30_000 })
    await page.getByRole('button', { name: 'Save thesis' }).click()
    check('thesis saved', (await saved).ok())

    const first = await runOnce(page, 'assessed')
    const cites = (entry) => entry.refs.some((ref) => /^(Inspect \w+ evidence )?[FC] · /.test(ref)) || entry.badges.includes('Not enough evidence')
    check('every condition is assessed once with F or C refs or not enough evidence',
      first.length === drafted.length && first.every((condition) => condition.entries.length === 1 && cites(condition.entries[0])), first)
    const second = await runOnce(page, 'history')
    check('every condition shows two dated assessments, newest first',
      second.length === drafted.length && second.every((condition) => condition.entries.length === 2
        && Date.parse(condition.entries[0].assessed_at) > Date.parse(condition.entries[1].assessed_at) && condition.entries.every(cites)), second)

    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('button', { name: 'Collapse sidebar' }).click()
    const sideways = await page.evaluate(() => [...document.querySelectorAll('*')]
      .filter((element) => element.scrollWidth > element.clientWidth + 1 && (element === document.documentElement || ['auto', 'scroll'].includes(getComputedStyle(element).overflowX)))
      .map((element) => `${element.tagName}.${String(element.className).slice(0, 60)} ${element.scrollWidth}/${element.clientWidth}`))
    await page.locator('textarea[name$="-statement"]').first().scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(OUT, 'narrow.png') })
    check('at 390 px nothing scrolls sideways, the thesis editor and open history included', sideways.length === 0, sideways)
  } catch (error) {
    failure = error.message
  }
  writeFileSync(join(OUT, 'page.txt'), await page.locator('body').innerText().catch(() => ''))
  await page.screenshot({ path: join(OUT, 'final.png'), fullPage: true })
} finally {
  await browser.close()
}

const passed = failure === null && checks.every((entry) => entry.ok)
const report = { ticker: TICKER, agent: agentName, passed, failure, checks, timings, evidence: OUT }
writeFileSync(join(OUT, 'report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
process.exit(passed ? 0 : 1)

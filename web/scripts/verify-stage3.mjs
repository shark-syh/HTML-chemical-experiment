#!/usr/bin/env node
/**
 * 阶段 3「二维实验台与教学流程」浏览器 E2E。
 *
 * 在真实 Chrome/Edge 中打开已构建的实验台，验证：
 * - 初始无溶质 → 未登记反应 → 已核验 → 超出模型范围 的状态切换与不显示旧读数的门控；
 * - 定量面板的模型边界、条件、量、不确定度、依据、来源、守恒账目、诊断与安全提示；
 * - 物质的量浓度/沉淀量/气体量不编造读数，撤销/重做、搅拌与测量请求只影响记录；
 * - 加热 50 °C 标为超出模型范围且不显示数值，设回 25 °C 后重新给出已核验结果；
 * - 保存快照（带计算状态）、无定量结果保存、篡改存档不注入界面、旧存档缺 calculation 时重算；
 * - 延迟 Worker 时 pending 状态立即隐藏旧读数且 DOM 过程不出现旧结果；
 * - Worker 脚本加载失败显示 error 且不显示数值，后续操作仍不显示数值；
 * - 「数据与来源」守恒审计页在已验证/超出模型范围时分别显示实时账目或明确无账目；
 * - 390×844 移动端核心流程与无横向溢出；
 * - 主流程没有外部网络请求、console.error、pageerror 或意外失败请求。
 *
 * 复现：先在 web/ 下 `npm run build`，再 `npm run verify:stage3`。
 * 可选环境变量：STAGE3_BROWSER_PATH、CHROME_PATH、STAGE3_VERIFY_PORT（默认 4175）。
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const HERE = dirname(fileURLToPath(import.meta.url))
const WEB_DIR = resolve(HERE, '..')
const REPO_DIR = resolve(WEB_DIR, '..')
const EVIDENCE_DIR = join(REPO_DIR, 'docs', 'evidence')
const PORT = Number(process.env.STAGE3_VERIFY_PORT ?? '4175')
const BASE_URL = `http://127.0.0.1:${PORT}`
const SCHEMA = 'stage3-verification@1'
const DRAFT_KEY = 'chemistry.workbench.v1'
const NOTEBOOK_KEY = 'chemistry.notebook.v1'
// 足够长的延迟让「计算中」中间态稳定可截图；每个计算只延迟一次，总耗时仍可接受。
const WORKER_DELAY_MS = 2500

const checks = []
function check(condition, label, detail = '') {
  if (!condition) throw new Error(`检查未通过：${label}${detail ? `（${detail}）` : ''}`)
  checks.push(label)
  console.log(`  [ok] ${label}`)
}
function checkEqual(actual, expected, label) {
  check(
    JSON.stringify(actual) === JSON.stringify(expected),
    label,
    `实际 ${JSON.stringify(actual)}，期望 ${JSON.stringify(expected)}`
  )
}
const normalize = text => (text ?? '').replace(/\s+/g, ' ').trim()
const sleep = ms => new Promise(resolvePromise => setTimeout(resolvePromise, ms))

function findBrowser() {
  const candidates = [
    process.env.STAGE3_BROWSER_PATH,
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ].filter(Boolean)
  const found = candidates.find(candidate => existsSync(candidate))
  if (!found) throw new Error('没有找到可用的 Chrome/Edge；请设置 STAGE3_BROWSER_PATH。')
  return found
}

async function waitForServer(url, server, timeoutMs = 30000) {
  const started = Date.now()
  let lastError = null
  while (Date.now() - started < timeoutMs) {
    if (server.exitCode !== null) {
      throw new Error(`vite preview 提前退出（exit ${server.exitCode}）：${server.output.slice(-1200)}`)
    }
    try {
      const response = await fetch(url)
      if (response.ok) return
      lastError = new Error(`HTTP ${response.status}`)
    } catch (error) {
      lastError = error
    }
    await sleep(200)
  }
  throw new Error(`等待 Vite 预览超时：${lastError?.message ?? 'unknown'}`)
}

async function stopServer(server) {
  if (!server || server.exitCode !== null) return
  const exited = new Promise(resolvePromise => server.once('exit', resolvePromise))
  server.kill()
  await Promise.race([exited, sleep(4000)])
}

function attachDiagnostics(page) {
  const diagnostics = { consoleErrors: [], pageErrors: [], requests: [], failedRequests: [], dialogs: [] }
  page.on('console', message => {
    if (message.type() === 'error') diagnostics.consoleErrors.push(message.text())
  })
  page.on('pageerror', error => diagnostics.pageErrors.push(error.message))
  page.on('request', request => diagnostics.requests.push(request.url()))
  page.on('requestfailed', request =>
    diagnostics.failedRequests.push({ url: request.url(), failure: request.failure()?.errorText ?? 'unknown' })
  )
  page.on('dialog', async dialog => {
    diagnostics.dialogs.push(dialog.message())
    await dialog.dismiss()
  })
  return diagnostics
}

/** 读取当前页面可观察状态；只做读，不改变实验。 */
async function snapshot(page) {
  return page.evaluate(() => {
    const norm = text => (text ?? '').replace(/\s+/g, ' ').trim()
    const q = selector => document.querySelector(selector)
    const txt = selector => {
      const element = q(selector)
      return element ? norm(element.textContent) : null
    }
    const panel = q('[data-testid="calculation-panel"]')
    const quantities = [...document.querySelectorAll('[data-testid^="calc-quantity-"]')].map(element => ({
      id: (element.getAttribute('data-testid') ?? '').replace(/^calc-quantity-/, ''),
      text: norm(element.textContent)
    }))
    const conservationRows = [...document.querySelectorAll('[data-testid="conservation-table"] tbody tr')].map(
      element => ({
        id: (element.getAttribute('data-testid') ?? '').replace(/^conservation-/, ''),
        text: norm(element.textContent),
        verdict: norm(element.lastElementChild?.textContent)
      })
    )
    const reading = q('.reading-metric')
    const liveRows = [...document.querySelectorAll('[data-testid="live-audit-table"] tbody tr')].map(element => ({
      id: (element.getAttribute('data-testid') ?? '').replace(/^live-audit-/, ''),
      text: norm(element.textContent),
      verdict: norm(element.lastElementChild?.textContent)
    }))
    const dc = q('[data-testid="data-center"]')
    return {
      phase: panel?.getAttribute('data-phase') ?? null,
      status: txt('[data-testid="calc-status"]'),
      busy: panel?.getAttribute('aria-busy') ?? null,
      summary: txt('[data-testid="calc-summary"]'),
      stateNote: txt('[data-testid="calc-state-note"]'),
      model: txt('[data-testid="calc-model"]'),
      conditions: txt('[data-testid="calc-conditions"]'),
      totals: txt('[data-testid="calc-totals"]'),
      quantities,
      hasQuantitiesTable: Boolean(q('[data-testid="calc-quantities"]')),
      conservationBadge: txt('[data-testid="conservation-badge"]'),
      hasConservation: Boolean(q('[data-testid="calc-conservation"]')),
      conservationRows,
      reading: txt('[data-testid="metric-reading"]'),
      readingTitle: reading?.getAttribute('title') ?? null,
      readings: [...document.querySelectorAll('.observation .reading')].map(element => norm(element.textContent)),
      outsideReasons: txt('[data-testid="calc-outside-reasons"]'),
      message: txt('[data-testid="calc-message"]'),
      error: txt('[data-testid="calc-error"]'),
      bases: txt('[data-testid="calc-bases"]'),
      uncertainties: txt('[data-testid="calc-uncertainties"]'),
      assumptions: txt('[data-testid="calc-assumptions"]'),
      limitations: txt('[data-testid="calc-limitations"]'),
      citations: txt('[data-testid="calc-citations"]'),
      citationLinks: [...document.querySelectorAll('[data-testid="calc-citations"] a')].map(element =>
        element.getAttribute('href')
      ),
      diagnostics: txt('[data-testid="calc-diagnostics"]'),
      safety: txt('[data-testid="calc-safety"]'),
      toast: txt('[role="status"]'),
      title: txt('.bench-header h1'),
      dialogOpen: Boolean(q('dialog[open]')),
      dialogTitle: txt('dialog[open] #modal-title'),
      dataCenter: {
        open: Boolean(dc),
        activeTab: dc?.getAttribute('data-active-tab') ?? null,
        stats: {
          reagents: txt('[data-testid="data-stat-reagents"] strong'),
          constants: txt('[data-testid="data-stat-constants"] strong'),
          sources: txt('[data-testid="data-stat-sources"] strong'),
          issues: txt('[data-testid="data-stat-issues"] strong')
        },
        liveHasResult: q('[data-testid="live-calculation-audit"]')?.getAttribute('data-has-result') ?? null,
        liveText: txt('[data-testid="live-calculation-audit"]'),
        liveSummary: txt('[data-testid="live-audit-summary"]'),
        liveBadge: txt('[data-testid="live-audit-badge"]'),
        liveRows,
        auditResults: txt('[data-testid="audit-results"]')
      },
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth
    }
  })
}

async function waitForStatus(page, text, timeout = 30000) {
  await page.waitForFunction(
    expected => {
      const panel = document.querySelector('[data-testid="calculation-panel"]')
      const status = document.querySelector('[data-testid="calc-status"]')
      return panel?.getAttribute('data-phase') === 'ready' && (status?.textContent ?? '').includes(expected)
    },
    text,
    { timeout }
  )
}

async function waitForSummary(page, text, timeout = 30000) {
  await page.waitForFunction(
    expected => (document.querySelector('[data-testid="calc-summary"]')?.textContent ?? '').includes(expected),
    text,
    { timeout }
  )
}

async function waitForReading(page, text, timeout = 10000) {
  await page.waitForFunction(
    expected => (document.querySelector('[data-testid="metric-reading"]')?.textContent ?? '').trim() === expected,
    text,
    { timeout }
  )
}

async function clickTool(page, name) {
  await page.getByRole('button', { name, exact: true }).click()
}

async function chooseReagent(page, id) {
  await page.locator(`[data-reagent-id="${id}"]`).first().click()
}

async function runForm(page) {
  await page.locator('form .run').click()
}

async function addReagent(page, id) {
  await clickTool(page, '加入')
  await chooseReagent(page, id)
  await runForm(page)
}

async function waitForDialogClosed(page) {
  await page.waitForFunction(() => !document.querySelector('dialog[open]'), null, { timeout: 5000 })
}

async function openNotebook(page) {
  await page.locator('.top nav button').filter({ hasText: '我的实验' }).click()
  await page.waitForFunction(
    () => document.querySelector('dialog[open] #modal-title')?.textContent?.trim() === '我的实验',
    null,
    { timeout: 5000 }
  )
}

async function closeDialog(page) {
  await page.locator('dialog[open] button[aria-label="关闭"]').click()
  await waitForDialogClosed(page)
}

async function saveExperiment(page, name) {
  await page.locator('.top button.save').click()
  await page.locator('dialog[open] input').fill(name)
  await page.locator('dialog[open] form button.primary').click()
  await waitForDialogClosed(page)
}

async function restoreFromNotebook(page, title, statusText) {
  await openNotebook(page)
  await page.locator('dialog[open] button.choice').filter({ hasText: title }).first().click()
  await page.waitForFunction(
    expected => (document.querySelector('dialog[open] .modal-content')?.textContent ?? '').includes(expected),
    `打开「${title}」`,
    { timeout: 5000 }
  )
  await page.locator('dialog[open] button.primary').filter({ hasText: '打开实验' }).click()
  await waitForDialogClosed(page)
  await waitForStatus(page, statusText)
}

async function readStorage(page) {
  return page.evaluate(
    ([draftKey, notebookKey]) => {
      const draftRaw = localStorage.getItem(draftKey)
      const notebookRaw = localStorage.getItem(notebookKey)
      return {
        draftRaw,
        notebookRaw,
        draft: draftRaw ? JSON.parse(draftRaw) : null,
        notebook: notebookRaw ? JSON.parse(notebookRaw) : []
      }
    },
    [DRAFT_KEY, NOTEBOOK_KEY]
  )
}

async function openDataAudit(page) {
  await page.locator('[data-testid="nav-data"]').click()
  await page.locator('[data-testid="data-center"]').waitFor({ timeout: 5000 })
  await page.locator('[data-testid="data-tab-audit"]').click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="data-center"]')?.getAttribute('data-active-tab') === 'audit',
    null,
    { timeout: 5000 }
  )
  return snapshot(page)
}

const QUANTITY_IDS_VERIFIED = ['ph', 'excess-strong-acid', 'excess-strong-base', 'h-plus-aq', 'oh-minus-aq']
// 守恒审计按“加入试剂的元素记账”列出 Na、Cl 与净电荷；水中的 H/O 由模型保守处理，不在反应元素账目中重复列出。
const CONSERVATION_IDS = ['Na', 'Cl', 'charge']

function checkCommonVerified(snap, label) {
  check(snap.phase === 'ready', `${label}：计算阶段为 ready`)
  check(snap.status === '已核验 verified', `${label}：状态标为「已核验 verified」`, snap.status)
  check(snap.summary?.startsWith('已核验（verified）：强酸强碱中和') === true, `${label}：摘要说明已核验强酸强碱中和`)
  check(snap.summary?.includes('守恒审计通过') === true, `${label}：摘要注明守恒审计通过`)
  checkEqual(
    snap.quantities.map(item => item.id),
    QUANTITY_IDS_VERIFIED,
    `${label}：定量结果输出 5 个量`
  )
  check(
    snap.quantities.every(item => item.text.endsWith('已计算')),
    `${label}：5 个量均标为已计算`
  )
  check(snap.quantities[0].text.includes('7.00'), `${label}：pH 定量值四舍五入为 7.00`, snap.quantities[0].text)
  check(snap.reading === '7.00 ± 0.1', `${label}：观察区 pH 读数为 7.00 ± 0.1`, snap.reading)
  check(snap.readingTitle?.includes('不是实验测量误差') === true, `${label}：读数标题说明容差不是实验测量误差`)
  check(snap.conservationBadge === '守恒审计通过', `${label}：守恒徽标显示通过`)
  checkEqual(
    snap.conservationRows.map(item => item.id),
    CONSERVATION_IDS,
    `${label}：守恒账目逐项列出加入试剂涉及的 Na、Cl 与净电荷`
  )
  check(
    snap.conservationRows.every(item => item.verdict === '通过'),
    `${label}：每条守恒账目判定通过`
  )
  check(
    snap.model?.includes('v1-equilibrium-0.7.0') === true &&
      snap.model?.includes('v1.0.0') === true &&
      snap.model?.includes('phreeqc-wasm') === true &&
      snap.model?.includes('数据 v0.7.0') === true &&
      snap.model?.includes('可信度：高') === true,
    `${label}：展示模型边界、版本、引擎、数据版本与可信度`,
    snap.model
  )
  check(
    snap.conditions?.includes('298.1 K（25 °C）') === true &&
      snap.conditions?.includes('1 bar') === true &&
      snap.conditions?.includes('0.12 kg') === true,
    `${label}：定量条件记录 25 °C、1 bar 与模型水质量`,
    snap.conditions
  )
  check(
    snap.totals?.includes('H+(aq) 0.001 mol') === true &&
      snap.totals?.includes('Na+(aq) 0.001 mol') === true &&
      snap.totals?.includes('Cl-(aq) 0.001 mol') === true,
    `${label}：分析组分输入列出 H⁺、Na⁺、Cl⁻ 的物质的量`,
    snap.totals
  )
  check(
    snap.bases?.includes('pH = −log₁₀ a(H⁺)') === true && snap.bases?.includes('不来自内核列') === true,
    `${label}：各项数值的依据包含 pH 依据与投料计量依据`
  )
  check(
    snap.uncertainties?.includes('验收对照口径，不是实验测量误差') === true,
    `${label}：不确定度说明区分验收容差与实验误差`
  )
  check(
    snap.citationLinks?.length > 0 && snap.citationLinks.every(link => link?.startsWith('http')),
    `${label}：引用来源均有外部链接`
  )
  check(
    snap.citations?.includes('phreeqc') === true ||
      snap.citations?.includes('USGS') === true ||
      snap.citations?.includes('PHREEQC') === true,
    `${label}：引用面板列出定量模型来源`
  )
  check(
    snap.assumptions?.includes('实验台按 1.00 mL 液体 ≈ 1.00 g 水') === true,
    `${label}：假设包含体积折算为水的质量`
  )
  check(
    snap.limitations?.includes('限制与不适用范围') === true &&
      snap.limitations?.includes('不是实验测量真值') === true &&
      snap.limitations?.includes('不包含动力学') === true,
    `${label}：限制与不适用范围可查看并注明不是实验测量真值、不含动力学`
  )
  check(
    snap.diagnostics?.includes('worker runsOnInstance=') === true &&
      snap.diagnostics?.includes('worker components=') === true,
    `${label}：诊断含 Worker 实例运行计数与内核输出`
  )
  check(
    snap.safety?.includes('安全提示（虚拟实验）') === true &&
      snap.safety?.includes('盐酸') === true &&
      snap.safety?.includes('氢氧化钠') === true &&
      snap.safety?.includes('安全信息核对日期') === true,
    `${label}：安全提示列出已用溶质、核对日期与虚拟实验限定`
  )
}

function checkNonQuantitative(snap, label, expectedStatus) {
  check(snap.phase === 'ready', `${label}：计算阶段为 ready`)
  check(snap.status === expectedStatus, `${label}：状态标为「${expectedStatus}」`, snap.status)
  check(snap.quantities.length === 0 && !snap.hasQuantitiesTable, `${label}：不显示定量结果表或任何数值`)
  check(!snap.hasConservation && snap.conservationBadge === null, `${label}：不显示守恒账目`)
  check(snap.reading === '—', `${label}：指标读数为 —`, snap.reading)
  check(snap.bases === null && snap.uncertainties === null, `${label}：不显示估计算法的数值依据或不确定度`)
}

async function desktopMainFlow(browser, record) {
  console.log('\n[桌面 1440×1000] 主流程：状态、定量面板、加热、保存与恢复…')
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.main = { steps: {}, screenshots: [] })
  const snapshots = []
  const take = async (label, extra = {}) => {
    const current = await snapshot(page)
    flow.steps[label] = { ...current, ...extra }
    snapshots.push({ label, at: new Date().toISOString(), phase: current.phase, status: current.status })
    return current
  }

  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor({ timeout: 15000 })

  // 1. 初始状态
  let s = await take('initial')
  check(s.phase === 'idle' && s.status === '等待加入溶质', '初始：无溶质时状态为 idle「等待加入溶质」')
  check(s.summary === null && s.quantities.length === 0 && !s.hasConservation, '初始：不显示任何定量结果或守恒账目')
  check(
    s.reading === '—' && s.readingTitle === '尚无当前状态的定量结果。',
    '初始：观察区读数为 — 并说明尚无当前状态结果'
  )
  check(
    s.readings.some(text => text.includes('100 mL')),
    '初始：预置 100 mL 水',
    JSON.stringify(s.readings)
  )

  // 2. 单独加入 HCl → no-reaction；测量 pH 只记录请求，仍不报读数
  await addReagent(page, 'hcl')
  await waitForStatus(page, '未登记反应 no-reaction')
  s = await take('hcl-no-reaction')
  checkNonQuantitative(s, '单独 HCl', '未登记反应 no-reaction')
  check(s.summary?.includes('未观察到已登记的可观察反应') === true, '单独 HCl：摘要说明未登记可观察反应')
  check(s.readingTitle?.includes('no-reaction') === true, '单独 HCl：读数标题说明 no-reaction 不报告读数')
  check(
    s.readings.some(text => text.includes('110 mL')),
    '加入 HCl：累计体积 110 mL'
  )
  check(s.quantities.length === 0, '单独 HCl：不把无反应当作 0 或中性 pH 输出')
  check(s.safety?.includes('盐酸') === true, '单独 HCl：加入后即显示所用盐酸的虚拟实验安全提示')

  await clickTool(page, '测量')
  await runForm(page)
  await page.waitForFunction(
    () => document.querySelector('.reading-metric')?.getAttribute('title')?.includes('no-reaction'),
    null,
    { timeout: 5000 }
  )
  s = await take('hcl-measure-ph')
  check(s.status === '未登记反应 no-reaction' && s.reading === '—', '测量请求后单独 HCl 仍为 no-reaction，读数仍为 —')
  check(
    s.readingTitle?.includes('没有登记定量规则') === true,
    '测量 pH 在 no-reaction 时说明没有登记定量规则而非输出估算值'
  )

  // 3. 加入 NaOH → verified；全量 UI 字段校验
  await addReagent(page, 'naoh')
  await waitForStatus(page, '已核验 verified')
  s = await take('verified')
  checkCommonVerified(s, 'HCl + NaOH')
  check(
    s.readings.some(text => text.includes('120 mL')),
    '加入 NaOH：累计体积 120 mL'
  )
  check(s.scrollWidth <= s.innerWidth, '桌面已验证状态无横向溢出', `${s.scrollWidth}/${s.innerWidth}`)
  const verifiedShot = join(EVIDENCE_DIR, 'stage3-verified-desktop.png')
  await page.screenshot({ path: verifiedShot, fullPage: true })
  flow.screenshots.push('docs/evidence/stage3-verified-desktop.png')
  const verifiedSnapshot = s

  // 4. 保存已验证快照（localStorage 只存实验与结果；草稿不携带结果）
  const beforeSave = await readStorage(page)
  check(beforeSave.draft?.calculation === undefined, '自动草稿只保存 Experiment，不保存 calculation')
  check(!(beforeSave.draftRaw ?? '').includes('"quantities"'), '自动草稿原文不含定量结果 quantities')
  await saveExperiment(page, '阶段3验收：中和')
  await page.waitForFunction(
    () => (document.querySelector('[role="status"]')?.textContent ?? '').includes('实验与保存时的计算状态已保存到本机'),
    null,
    { timeout: 5000 }
  )
  let storage = await readStorage(page)
  s = await take('after-save-verified')
  check(s.toast?.includes('实验与保存时的计算状态已保存到本机') === true, '保存已验证实验：提示计算状态一并保存')
  check(
    storage.notebook.length === 1 && storage.notebook[0].experiment.title === '阶段3验收：中和',
    '保存后「我的实验」新增 1 条命名记录'
  )
  let saved = storage.notebook[0]
  check(saved.calculation?.status === 'verified', '保存快照携带 status=verified 的计算结果')
  check(saved.calculation?.model?.boundaryId === 'v1-equilibrium-0.7.0', '保存快照携带模型边界 v1-equilibrium-0.7.0')
  check(
    saved.calculation?.quantities?.length === 5 && saved.calculation?.conservation?.passes === true,
    '保存快照携带 5 个量与通过的守恒审计'
  )
  check(
    saved.experiment?.entries?.length === 4 &&
      saved.experiment.entries[0].kind === 'pour' &&
      saved.experiment.entries[0].reagentId === 'h2o' &&
      saved.experiment.entries[0].preset === true,
    '保存快照的实验含 4 条记录（预置 100 mL 水 + 加入 HCl、测量 pH、加入 NaOH）'
  )
  check((await readStorage(page)).draft?.calculation === undefined, '命名保存后自动草稿仍不携带计算结果')

  // 5. 数据与来源：15 试剂 / 11 常数 / 12 来源，实时守恒账目与实验台一致
  let dc = await openDataAudit(page)
  await take('data-audit-verified')
  check(
    dc.dataCenter.stats.reagents === '15' &&
      dc.dataCenter.stats.constants === '11' &&
      dc.dataCenter.stats.sources === '12' &&
      dc.dataCenter.stats.issues === '0',
    '数据中心概览为 15 试剂、11 常数、12 来源、0 个结构问题',
    JSON.stringify(dc.dataCenter.stats)
  )
  check(dc.dataCenter.liveHasResult === 'true', '已验证时守恒审计页标记存在实时结果')
  check(
    dc.dataCenter.liveSummary?.includes('已核验 verified') === true &&
      dc.dataCenter.liveSummary?.includes('v1-equilibrium-0.7.0') === true,
    '实时账目说明模型状态与边界',
    dc.dataCenter.liveSummary
  )
  check(dc.dataCenter.liveBadge === '守恒审计通过', '数据中心的实时守恒徽标显示通过')
  check(
    dc.dataCenter.liveRows.length === CONSERVATION_IDS.length &&
      dc.dataCenter.liveRows.every(row => row.verdict === '通过'),
    '数据中心的实时账目逐项通过',
    JSON.stringify(dc.dataCenter.liveRows)
  )
  checkEqual(
    dc.dataCenter.liveRows.map(row => row.id),
    CONSERVATION_IDS,
    '数据中心的实时账目项目与实验台面板一致'
  )
  check(
    dc.dataCenter.auditResults?.includes('当前实验台定量结果 1 条') === true,
    '登记审计计数把当前实验台结果单列为 1 条'
  )
  const auditShot = join(EVIDENCE_DIR, 'stage3-data-audit-desktop.png')
  await page.screenshot({ path: auditShot })
  flow.screenshots.push('docs/evidence/stage3-data-audit-desktop.png')
  await closeDialog(page)
  s = await take('data-audit-closed')
  check(s.phase === 'ready' && s.status === '已核验 verified', '关闭数据中心后实验台状态与结果保持不变')

  // 6. 测量指标：物质的量浓度不编造 mol/L；切回 pH 后读数恢复；撤销/重做只影响记录
  await clickTool(page, '测量')
  await page.locator('select[aria-label="测量项目"]').selectOption('物质的量浓度')
  await runForm(page)
  await waitForReading(page, '—')
  s = await take('measure-molarity')
  check(s.status === '已核验 verified' && s.reading === '—', '已核验状态下测量物质的量浓度：读数显示 —，保留已核验计算')
  check(
    s.readingTitle?.includes('不输出 mol/L 浓度') === true,
    '物质的量浓度缺读数时说明模型不输出 mol/L，不把 mol/kg 水当作 mol/L'
  )
  check(s.quantities[0].text.includes('7.00'), '测量物质的量浓度不改变已核验的 pH 定量结果')
  await page.locator('select[aria-label="测量项目"]').selectOption('pH')
  await runForm(page)
  await waitForReading(page, '7.00 ± 0.1')
  s = await take('measure-ph-restored')
  check(s.reading === '7.00 ± 0.1' && s.status === '已核验 verified', '切回 pH 后观察区读数恢复为 7.00 ± 0.1')

  // 7. 加入 NaCl → 3 种溶质超出边界；撤销/重做切换 verified ↔ outside-model
  await addReagent(page, 'nacl')
  await waitForStatus(page, '超出模型范围 outside-model')
  s = await take('outside-three-solutes')
  checkNonQuantitative(s, '三种溶质', '超出模型范围 outside-model')
  check(
    s.summary?.includes('溶质种类 3 种超过本版上限 2 种') === true,
    '三种溶质：摘要说明 3 种超过本版上限 2 种',
    s.summary
  )
  check(
    s.outsideReasons?.includes('溶质种类 3 种超过本版上限 2 种（同一试剂多次加入先合并）') === true,
    '三种溶质：列出溶质种类的越界理由'
  )
  check(s.outsideReasons?.includes('模型边界 v1-equilibrium-0.7.0 v1.0.0') === true, '三种溶质：列出模型边界原文')
  check(s.readingTitle?.includes('不报告读数、不估算外推') === true, '三种溶质：读数说明超出边界不报告也不外推')
  check(
    s.readings.some(text => text.includes('130 mL')),
    '加入 NaCl：累计体积 130 mL'
  )
  const outsideShot = join(EVIDENCE_DIR, 'stage3-outside-model.png')
  await page.screenshot({ path: outsideShot, fullPage: true })
  flow.screenshots.push('docs/evidence/stage3-outside-model.png')

  // 超出模型范围时，审计页必须明确无实时账目
  dc = await openDataAudit(page)
  await take('data-audit-outside')
  check(dc.dataCenter.liveHasResult === 'false', '超出模型范围时审计页标记没有实时账目')
  check(
    dc.dataCenter.liveText?.includes('超出模型范围 outside-model') === true &&
      dc.dataCenter.liveText?.includes('没有守恒账目可审计，也不提供数值读数') === true,
    '超出模型范围时审计页明确没有守恒账目、不提供数值',
    dc.dataCenter.liveText
  )
  check(
    dc.dataCenter.liveBadge === null && dc.dataCenter.liveRows.length === 0,
    '超出模型范围时审计页不显示守恒徽标或账目行'
  )
  check(
    dc.dataCenter.auditResults?.includes('当前实验台定量结果 0 条') === true,
    '超出模型范围时实验台实时审计计数为 0'
  )
  await closeDialog(page)

  await page.locator('button[aria-label="撤销"]').click()
  await waitForStatus(page, '已核验 verified')
  await waitForReading(page, '7.00 ± 0.1')
  s = await take('undo-nacl')
  check(s.phase === 'ready' && s.status === '已核验 verified', '撤销加入 NaCl 后重新为已核验')
  check(s.quantities.map(item => item.id).join(',') === QUANTITY_IDS_VERIFIED.join(','), '撤销后定量结果表恢复 5 个量')
  check(s.toast === '已撤销上一步', '撤销提示「已撤销上一步」', s.toast)

  await page.locator('button[aria-label="重做"]').click()
  await waitForStatus(page, '超出模型范围 outside-model')
  s = await take('redo-nacl')
  checkNonQuantitative(s, '重做 NaCl', '超出模型范围 outside-model')
  await page.locator('button[aria-label="撤销"]').click()
  await waitForStatus(page, '已核验 verified')
  s = await take('undo-nacl-again')
  checkCommonVerified(s, '撤销 NaCl 后')

  // 8. 搅拌只记录操作，不改变当前化学状态或读数
  await clickTool(page, '搅拌')
  await runForm(page)
  await page.waitForFunction(
    () => (document.querySelector('[role="status"]')?.textContent ?? '').includes('搅拌'),
    null,
    { timeout: 5000 }
  )
  s = await take('stir')
  check(
    s.phase === 'ready' && s.status === '已核验 verified' && s.reading === '7.00 ± 0.1',
    '搅拌后当前已核验结果与读数保持不变'
  )
  check(s.quantities.length === 5, '搅拌不增加或删除定量结果')

  // 9. 加热到 50 °C → outside-model（温度理由），设回 25 °C → verified
  await clickTool(page, '加热')
  await runForm(page)
  await waitForSummary(page, '温度 323.15 K 不在本版模型范围')
  s = await take('heat-50')
  checkNonQuantitative(s, '加热 50 °C', '超出模型范围 outside-model')
  check(
    s.summary?.includes('温度 323.15 K 不在本版模型范围：只支持 25 °C（298.15 K）') === true,
    '加热 50 °C：摘要说明只支持 25 °C、不做温度外推'
  )
  check(
    s.outsideReasons?.includes('不做温度外推或温度相关数据插值') === true,
    '加热 50 °C：越界理由说明不做温度外推或插值'
  )
  check(
    s.conditions?.includes('323.1 K（50 °C）') === true && s.conditions?.includes('1 bar') === true,
    '加热 50 °C：结果条件记录实际温度 323.1 K（50 °C）与压力'
  )
  check(
    s.reading === '—' && s.readingTitle?.includes('不报告读数、不估算外推') === true,
    '加热 50 °C：读数为 — 且不估算外推'
  )
  check(
    s.readings.some(text => text.includes('120 mL')),
    '加热不改变累计体积（仍为 120 mL）'
  )
  check(s.quantities.length === 0 && !s.hasConservation, '加热 50 °C：不显示定量数值或守恒账目')

  await page.locator('input#目标温度').fill('25')
  await runForm(page)
  await waitForStatus(page, '已核验 verified')
  s = await take('heat-back-25')
  checkCommonVerified(s, '设回 25 °C')
  check(s.conditions?.includes('298.1 K（25 °C）') === true, '设回 25 °C：条件记录 298.1 K（25 °C）并重新给出定量结果')
  check(s.outsideReasons === null, '设回 25 °C：不再显示越界理由')
  check(s.reading === '7.00 ± 0.1', '设回 25 °C：读数恢复 7.00 ± 0.1')

  // 10. 自动草稿（不含结果）刷新后重新计算
  const draftBeforeReload = (await readStorage(page)).draft
  check(draftBeforeReload?.calculation === undefined, '刷新前自动草稿不携带 calculation 字段')
  check(
    draftBeforeReload?.entries?.length > 3 && draftBeforeReload?.title === '阶段3验收：中和',
    '刷新前自动草稿保存标题与全部操作记录'
  )
  await page.reload({ waitUntil: 'networkidle' })
  await waitForStatus(page, '已核验 verified')
  s = await take('reload-draft')
  checkCommonVerified(s, '刷新草稿后')
  check(s.title === '阶段3验收：中和', '刷新后来自草稿的标题保持为「阶段3验收：中和」', s.title)
  check(
    s.readings.some(text => text.includes('120 mL')),
    '刷新后按草稿重新计算得到同样的 120 mL 与已核验结果'
  )
  flow.reloadRecomputed = {
    phaseBefore: verifiedSnapshot.phase,
    summaryBefore: verifiedSnapshot.summary,
    summaryAfter: s.summary,
    sameSummary: verifiedSnapshot.summary === s.summary,
    sameQuantities: JSON.stringify(verifiedSnapshot.quantities) === JSON.stringify(s.quantities)
  }
  check(
    flow.reloadRecomputed.sameSummary && flow.reloadRecomputed.sameQuantities,
    '刷新重算的摘要与 5 个定量值与刷新前完全一致'
  )

  // 11. 篡改已保存快照的 calculation：恢复时只能重算，不能把篡改值注入界面
  await page.evaluate(key => {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    const calculation = list[0].calculation
    calculation.summary = '伪造摘要：已被篡改的旧快照'
    calculation.quantities.find(item => item.id === 'ph').value.value = 13.37
    calculation.conservation.passes = false
    localStorage.setItem(key, JSON.stringify(list))
  }, NOTEBOOK_KEY)
  await addReagent(page, 'nacl')
  await waitForStatus(page, '超出模型范围 outside-model')
  s = await take('before-restore-tampered')
  check(s.status === '超出模型范围 outside-model', '恢复篡改快照前先把当前状态改为 outside-model，确保恢复会重新计算')
  await restoreFromNotebook(page, '阶段3验收：中和', '已核验 verified')
  s = await take('restore-tampered-recomputed')
  checkCommonVerified(s, '恢复被篡改快照后')
  check(
    !JSON.stringify(s).includes('伪造摘要') && !JSON.stringify(s).includes('13.37'),
    '被篡改快照的伪造摘要与 13.37 没有进入界面'
  )
  check(
    s.title === '阶段3验收：中和' && s.readings.some(text => text.includes('120 mL')),
    '恢复的是保存时的实验（中和标题、120 mL）'
  )
  check(s.reading === '7.00 ± 0.1', '恢复后按当前模型重算，读数显示 7.000，而非快照中的篡改值')
  const notebookAfterTamper = (await readStorage(page)).notebook
  check(
    notebookAfterTamper[0].calculation.summary.includes('伪造摘要'),
    '（负向对照）本机快照中的篡改字段未被程序悄悄清理，只在实际计算时被忽略'
  )

  // 12. 旧存档删除 calculation 字段：可恢复并按当前模型重算
  await page.evaluate(key => {
    const list = JSON.parse(localStorage.getItem(key) ?? '[]')
    const legacy = JSON.parse(JSON.stringify(list[0]))
    delete legacy.calculation
    legacy.experiment.title = '阶段3验收：旧存档'
    legacy.at = Date.now() - 2000
    list.unshift(legacy)
    localStorage.setItem(key, JSON.stringify(list))
  }, NOTEBOOK_KEY)
  await addReagent(page, 'nacl')
  await waitForStatus(page, '超出模型范围 outside-model')
  await openNotebook(page)
  await page.locator('dialog[open] button.choice').first().waitFor()
  const notebookListTexts = await page.locator('dialog[open] button.choice').allTextContents()
  flow.notebookListAfterLegacy = notebookListTexts.map(normalize)
  check(notebookListTexts.length === 2, '手动加入旧存档后「我的实验」显示 2 条记录')
  check(
    notebookListTexts[0].includes('阶段3验收：旧存档') && !notebookListTexts[0].includes('保存时：'),
    '旧存档（无 calculation）的列表项不显示保存时状态行'
  )
  const notebookShot = join(EVIDENCE_DIR, 'stage3-notebook-desktop.png')
  await page.screenshot({ path: notebookShot })
  flow.screenshots.push('docs/evidence/stage3-notebook-desktop.png')
  await page.locator('dialog[open] button.choice').first().click()
  await page.locator('dialog[open] button.primary').filter({ hasText: '打开实验' }).click()
  await waitForDialogClosed(page)
  await waitForStatus(page, '已核验 verified')
  s = await take('restore-legacy-recomputed')
  checkCommonVerified(s, '恢复旧存档后')
  check(s.title === '阶段3验收：旧存档', '旧存档标题恢复为「阶段3验收：旧存档」')
  const afterLegacyStorage = await readStorage(page)
  check(afterLegacyStorage.notebook[0].calculation === undefined, '旧存档恢复后落盘的草稿不凭空写回 calculation 字段')
  check(afterLegacyStorage.draft?.calculation === undefined, '旧存档恢复后草稿仍只含实验记录')

  // 13. 保存非定量状态（outside-model）：快照记录状态但无可注入数值，恢复按当前模型重算
  await addReagent(page, 'nacl')
  await waitForStatus(page, '超出模型范围 outside-model')
  await saveExperiment(page, '阶段3验收：超出边界')
  await page.waitForFunction(
    () => (document.querySelector('[role="status"]')?.textContent ?? '').includes('实验与保存时的计算状态已保存到本机'),
    null,
    { timeout: 5000 }
  )
  storage = await readStorage(page)
  saved = storage.notebook[0]
  check(
    storage.notebook.length === 3 && saved.experiment.title === '阶段3验收：超出边界',
    '保存 outside-model 状态后新增第 3 条记录'
  )
  check(saved.calculation?.status === 'outside-model', '非定量保存的快照只记录 outside-model 状态')
  // outside-model 结果按契约保留一个 value:null 的「定量结果」占位项（界面不呈现），
  // 这里只要求不含任何可用数值、且没有守恒账目；不要误把占位项当成可注入的定量结果。
  check(
    Array.isArray(saved.calculation?.quantities) &&
      saved.calculation.quantities.every(quantity => quantity.value === null) &&
      saved.calculation?.conservation === null,
    '非定量快照没有可用的定量数值或守恒账目可注入',
    JSON.stringify(saved.calculation?.quantities)
  )
  s = await take('after-save-outside')
  checkNonQuantitative(s, '保存 outside-model 后', '超出模型范围 outside-model')
  await openNotebook(page)
  const outsideItem = await page.locator('dialog[open] button.choice').first().textContent()
  check(
    outsideItem?.includes('保存时：超出模型范围 outside-model') === true &&
      outsideItem?.includes('v1-equilibrium-0.7.0') === true,
    '非定量快照在实验列表中标出保存时的状态与模型版本',
    normalize(outsideItem)
  )
  await closeDialog(page)
  await page.locator('button[aria-label="撤销"]').click()
  await waitForStatus(page, '已核验 verified')
  s = await take('before-restore-outside')
  check(s.status === '已核验 verified', '恢复非定量快照前撤销 NaCl，当前状态回到已核验')
  await restoreFromNotebook(page, '阶段3验收：超出边界', '超出模型范围 outside-model')
  s = await take('restore-outside-recomputed')
  checkNonQuantitative(s, '恢复超出边界快照后', '超出模型范围 outside-model')
  check(s.title === '阶段3验收：超出边界', '恢复后标题为「阶段3验收：超出边界」')
  check(s.summary?.includes('溶质种类 3 种超过本版上限 2 种') === true, '恢复后按当前模型重新得到 3 种溶质的越界判定')

  // 14. 诊断与网络
  const external = diagnostics.requests.filter(
    url => !url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')
  )
  flow.diagnostics = diagnostics
  flow.externalRequests = external
  check(external.length === 0, '桌面主流程没有外部网络请求', JSON.stringify(external.slice(0, 5)))
  check(
    diagnostics.consoleErrors.length === 0 && diagnostics.pageErrors.length === 0,
    '桌面主流程无 console.error 或 pageerror',
    JSON.stringify({ console: diagnostics.consoleErrors, page: diagnostics.pageErrors })
  )
  check(
    diagnostics.failedRequests.length === 0,
    '桌面主流程无失败请求',
    JSON.stringify(diagnostics.failedRequests.slice(0, 5))
  )
  check(diagnostics.dialogs.length === 0, '桌面主流程没有意外的原生 dialog')
  await context.close()
  return snapshots
}

async function idleSaveFlow(browser, record) {
  console.log('\n[新浏览器上下文] 无定量结果（idle）时保存与提示…')
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.idleSave = {})
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor()
  let s = await snapshot(page)
  check(s.phase === 'idle', '空闲上下文初始为 idle')
  await saveExperiment(page, '阶段3验收：空草稿')
  await page.waitForFunction(
    () => (document.querySelector('[role="status"]')?.textContent ?? '').includes('当前无定量结果'),
    null,
    { timeout: 5000 }
  )
  s = await snapshot(page)
  const storage = await readStorage(page)
  flow.toast = s.toast
  flow.snapshotKeys = Object.keys(storage.notebook[0] ?? {})
  check(s.toast === '实验已保存到本机（当前无定量结果）', '空草稿保存提示没有当前定量结果', s.toast)
  check(
    storage.notebook.length === 1 && storage.notebook[0].experiment.title === '阶段3验收：空草稿',
    '空草稿仍可保存为命名实验'
  )
  check(storage.notebook[0].calculation === undefined, '无定量结果快照不写 calculation 字段')
  check(
    !storage.notebookRaw.includes('"quantities"') && !storage.notebookRaw.includes('"conservation"'),
    '无定量结果快照原文没有 quantities 或 conservation'
  )
  await openNotebook(page)
  const item = normalize(await page.locator('dialog[open] button.choice').first().textContent())
  flow.listItem = item
  check(item.includes('阶段3验收：空草稿') && !item.includes('保存时：'), '无定量结果记录在列表中不显示保存时状态行')
  await closeDialog(page)
  check(
    diagnostics.consoleErrors.length === 0 &&
      diagnostics.pageErrors.length === 0 &&
      diagnostics.failedRequests.length === 0,
    '无定量结果保存流程无报错或失败请求'
  )
  await context.close()
}

async function estimatedFlow(browser, record) {
  console.log('\n[新浏览器上下文] 估算结果的状态、依据、限制与守恒展示…')
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.estimated = {})
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor()
  await addReagent(page, 'cacl2')
  await waitForStatus(page, '未登记反应 no-reaction')
  await addReagent(page, 'na2co3')
  await waitForStatus(page, '估算 estimated')
  const s = await snapshot(page)
  flow.state = s
  const badgeClass = await page.locator('[data-testid="calc-status"]').getAttribute('class')
  const solid = s.quantities.find(item => item.id === 'calcium-carbonate-solid')
  check(s.phase === 'ready', '估算：计算阶段为 ready')
  check(s.status === '估算 estimated', '估算：状态标为「估算 estimated」，不标为已核验', s.status)
  check(badgeClass?.includes('status-estimated') === true, '估算：状态徽标使用独立的估算样式', badgeClass ?? '')
  check(
    s.summary?.startsWith('估算（estimated') === true && s.summary?.includes('内核 Calcite 相') === true,
    '估算：摘要以「估算（estimated…）」开头并说明依赖的内核物相',
    s.summary
  )
  check(
    s.stateNote?.includes('规则、数据或基准覆盖不足') === true && s.stateNote?.includes('假设、限制与可信度') === true,
    '估算：状态说明要求和假设、限制与可信度一起阅读',
    s.stateNote
  )
  check(s.model?.includes('可信度：中等') === true, '估算：模型条目标为中等可信度', s.model)
  check(
    solid !== undefined && solid.text.includes('估算') && solid.text.includes('mol'),
    '估算：沉淀量行标为估算并带单位',
    solid?.text ?? ''
  )
  check(
    s.quantities.some(item => item.id === 'calcium-aq') && s.quantities.some(item => item.id === 'ph'),
    '估算：同时显示溶解钙、pH 等定量项'
  )
  check(
    /^\d+\.\d{2}$/.test(s.reading ?? '') && s.readingTitle?.includes('容差是验收对照口径') === true,
    '估算：观察区按当前指标给出两位小数的估算 pH，且不虚构未给定量容差',
    s.reading ?? ''
  )
  check(s.conservationBadge === '守恒审计通过', '估算：守恒审计通过徽标仍独立显示', s.conservationBadge ?? '')
  check(s.hasConservation && s.conservationRows.length > 0, '估算：给出元素与电荷守恒账目行')
  check(
    s.uncertainties?.includes('未给定量不确定度') === true,
    '估算：不确定度说明明确未给定量不确定度',
    s.uncertainties ?? ''
  )
  check(
    s.assumptions?.includes('假设') === true &&
      s.assumptions?.includes('Calcite') === true &&
      s.assumptions?.includes('1.00 mL 液体') === true,
    '估算：假设可查看，包含 Calcite 数据不一致与实验台体积折算假设',
    s.assumptions ?? ''
  )
  check(
    s.limitations?.includes('不得标为 verified') === true && s.limitations?.includes('多晶型') === true,
    '估算：限制说明禁止标为 verified，并披露晶型/动力学局限',
    s.limitations ?? ''
  )
  check(s.bases !== null && s.bases.includes('Calcite'), '估算：各项数值可展开查看依据')
  check(s.diagnostics?.includes('worker runsOnInstance=') === true, '估算：诊断显示结果来自真实浏览器 Worker')
  const shot = join(EVIDENCE_DIR, 'stage3-estimated-desktop.png')
  await page.screenshot({ path: shot, fullPage: true })
  flow.screenshot = 'docs/evidence/stage3-estimated-desktop.png'
  check(
    diagnostics.consoleErrors.length === 0 &&
      diagnostics.pageErrors.length === 0 &&
      diagnostics.failedRequests.length === 0,
    '估算流程无 console.error、pageerror 或失败请求'
  )
  const external = diagnostics.requests.filter(
    url => !url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')
  )
  check(external.length === 0, '估算流程没有外部网络请求')
  await context.close()
}

async function pendingStaleFlow(browser, record) {
  console.log('\n[延迟 Worker] pending 状态门控与 DOM 全轨迹…')
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
  await context.addInitScript(delayMs => {
    const NativeWorker = window.Worker
    function DelayedWorker(...args) {
      const worker = new NativeWorker(...args)
      const original = worker.postMessage.bind(worker)
      worker.postMessage = (message, ...rest) => {
        setTimeout(() => original(message, ...rest), delayMs)
      }
      return worker
    }
    DelayedWorker.prototype = NativeWorker.prototype
    Object.assign(DelayedWorker, {
      CONNECTING: NativeWorker.CONNECTING,
      OPEN: NativeWorker.OPEN,
      CLOSING: NativeWorker.CLOSING,
      CLOSED: NativeWorker.CLOSED
    })
    window.Worker = DelayedWorker
  }, WORKER_DELAY_MS)
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.pending = { delayMs: WORKER_DELAY_MS, traces: {} })
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor()
  check((await snapshot(page)).phase === 'idle', '延迟 Worker 的上下文初始仍为 idle（尚未请求）')

  const installTrace = () =>
    page.evaluate(() => {
      if (window.__stage3Observer) window.__stage3Observer.disconnect()
      window.__stage3Trace = []
      const record = () => {
        const q = selector => document.querySelector(selector)
        const text = selector => q(selector)?.textContent ?? null
        window.__stage3Trace.push({
          t: Math.round(performance.now()),
          phase: q('[data-testid="calculation-panel"]')?.getAttribute('data-phase') ?? null,
          status: text('[data-testid="calc-status"]')?.trim() ?? null,
          reading: text('[data-testid="metric-reading"]')?.trim() ?? null,
          summary: text('[data-testid="calc-summary"]') ? true : false,
          quantities: q('[data-testid="calc-quantity-ph"]') !== null,
          volume: q('.observation .reading')?.textContent?.replace(/\s+/g, ' ').trim() ?? null
        })
      }
      record()
      window.__stage3Observer = new MutationObserver(record)
      window.__stage3Observer.observe(document.body, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-phase', 'title']
      })
    })
  const readTrace = () =>
    page.evaluate(() => {
      window.__stage3Observer?.disconnect()
      return window.__stage3Trace
    })

  await addReagent(page, 'hcl')
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('[data-testid="calculation-panel"]')
      return panel?.getAttribute('data-phase') === 'pending'
    },
    null,
    { timeout: 5000 }
  )
  let s = await snapshot(page)
  check(
    s.phase === 'pending' && s.status === '计算中' && s.busy === 'true',
    '发出计算后立即进入 pending（aria-busy=true）'
  )
  check(
    s.summary === null && s.quantities.length === 0 && !s.hasConservation,
    'pending 时不显示旧摘要、任意量或守恒账目'
  )
  check(
    s.reading === '—' && s.message?.includes('计算完成前不显示任何读数或旧结果') === true,
    'pending 时读数为 — 且面板说明不显示旧结果'
  )
  // 截图必须发生在 pending 窗口内：先保存「计算中」的实际界面，再等待结果。
  const pendingShot = join(EVIDENCE_DIR, 'stage3-pending.png')
  await page.screenshot({ path: pendingShot })
  flow.pendingScreenshot = 'docs/evidence/stage3-pending.png'
  await waitForStatus(page, '未登记反应 no-reaction')

  await clickTool(page, '测量')
  await runForm(page)
  await addReagent(page, 'naoh')
  // 在已延迟的请求上等待 pending，然后检查旧状态 no-reaction 被隐藏
  await page.waitForFunction(
    () => document.querySelector('[data-testid="calculation-panel"]')?.getAttribute('data-phase') === 'pending',
    null,
    { timeout: 5000 }
  )
  s = await snapshot(page)
  check(
    s.phase === 'pending' && s.summary === null && s.reading === '—',
    '从 no-reaction 切换到计算时 pending 立即隐藏旧状态信息与读数'
  )
  await waitForStatus(page, '已核验 verified')
  await waitForReading(page, '7.00 ± 0.1')
  s = await snapshot(page)
  check(
    s.phase === 'ready' && s.status === '已核验 verified' && s.quantities.length === 5,
    '延迟 Worker 计算完成后显示完整的已核验结果'
  )
  check(s.diagnostics?.includes('worker runsOnInstance=') === true, '延迟上下文中诊断仍来自真实 Worker')

  // 记录 DOM 全轨迹：加入 NaCl（体积 120→130）后，一旦界面显示 130 mL，绝不能同时显示旧的 7.00/已核验摘要
  await installTrace()
  await addReagent(page, 'nacl')
  await waitForStatus(page, '超出模型范围 outside-model')
  await page.waitForFunction(
    () => document.querySelector('[data-testid="calculation-panel"]')?.getAttribute('data-phase') === 'ready',
    null,
    { timeout: 5000 }
  )
  const traceAdd = await readTrace()
  const after130 = traceAdd.filter(sample => sample.volume?.includes('130 mL'))
  flow.traces.addNaCl = { samples: traceAdd.length, afterVolumeChanged: after130.length }
  check(after130.length > 0, 'DOM 轨迹捕捉到加入 NaCl 后累计体积变为 130 mL 的渲染')
  check(
    after130.some(sample => sample.phase === 'pending'),
    'DOM 轨迹显示：130 mL 首次出现的渲染已是 pending，而非旧 ready 状态'
  )
  // 新的 outside-model 结果本身会有「超出模型范围」的新摘要（不是旧摘要），所以这里
  // 用旧读数 / 旧已验证状态识别残留，而不是用「是否存在任何摘要」。
  const stale = after130.filter(sample => sample.reading === '7.00 ± 0.1' || sample.status === '已核验 verified')
  check(
    stale.length === 0,
    'DOM 轨迹中体积已为 130 mL 的任何采样都没有旧读数 7.00 或旧的已验证状态',
    JSON.stringify(stale.slice(0, 3))
  )
  check(
    after130.some(sample => sample.phase === 'pending' && sample.summary === false),
    'DOM 轨迹包含 pending 且没有旧摘要的中间态'
  )
  check(
    after130.every(sample => sample.quantities === false),
    'DOM 轨迹中体积已为 130 mL 的任何采样都没有旧定量结果表'
  )
  check(
    after130.some(sample => sample.phase === 'pending' && sample.reading === '—'),
    'DOM 轨迹包含 pending 且读数为 — 的中间态'
  )
  const finalOutside = await snapshot(page)
  checkNonQuantitative(finalOutside, '延迟上下文加入 NaCl 后', '超出模型范围 outside-model')

  // 记录撤销轨迹：体积回到 120 的第一个渲染必须是 pending，不得直接拿 outside-model 的旧状态糊弄
  await installTrace()
  await page.locator('button[aria-label="撤销"]').click()
  await waitForStatus(page, '已核验 verified')
  await waitForReading(page, '7.00 ± 0.1')
  const traceUndo = await readTrace()
  const after120 = traceUndo.filter(sample => sample.volume?.includes('120 mL'))
  flow.traces.undoNaCl = { samples: traceUndo.length, afterVolumeChanged: after120.length }
  check(
    after120.some(sample => sample.phase === 'pending'),
    '撤销 NaCl 后 120 mL 首次出现的渲染为 pending'
  )
  const staleOnUndo = after120.filter(sample => sample.reading === '7.00 ± 0.1' && sample.phase !== 'ready')
  check(staleOnUndo.length === 0, '撤销后 pending 状态从不夹带新的 7.00 读数')
  check(
    traceUndo.every(sample => !(sample.phase === 'pending' && sample.summary === true)),
    '撤销过程中 pending 阶段从未显示旧摘要'
  )
  const finalVerified = await snapshot(page)
  checkCommonVerified(finalVerified, '延迟上下文撤销后')

  check(
    diagnostics.consoleErrors.length === 0 && diagnostics.pageErrors.length === 0,
    '延迟 Worker 流程无 console.error 或 pageerror',
    JSON.stringify({ c: diagnostics.consoleErrors, p: diagnostics.pageErrors })
  )
  const failed = diagnostics.failedRequests
  check(failed.length === 0, '延迟 Worker 流程无失败请求', JSON.stringify(failed.slice(0, 3)))
  flow.diagnostics = diagnostics
  await context.close()
}

async function workerFailureFlow(browser, record) {
  console.log('\n[拦截 Worker 脚本] 加载失败与后续操作仍显示 error、不显示数值…')
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'zh-CN' })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.workerFailure = {})
  await page.route(/\/assets\/chemistryWorker-[^/]*\.js$/, route => route.abort('failed'))
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor()
  let s = await snapshot(page)
  check(s.phase === 'idle', 'Worker 脚本被阻断但尚无请求时保持 idle，不伪造错误')
  await addReagent(page, 'hcl')
  await page.waitForFunction(
    () => document.querySelector('[data-testid="calculation-panel"]')?.getAttribute('data-phase') === 'error',
    null,
    { timeout: 15000 }
  )
  s = await snapshot(page)
  check(s.phase === 'error' && s.status === '计算失败' && s.busy === 'false', 'Worker 加载失败后进入 error「计算失败」')
  check(
    s.error?.includes('计算未完成，未输出定量结果') === true &&
      s.error?.includes('计算 Worker 加载失败或意外中止') === true,
    '错误面板说明计算未完成、未输出定量结果并指出 Worker 加载失败',
    s.error
  )
  check(
    s.summary === null && s.quantities.length === 0 && !s.hasQuantitiesTable && !s.hasConservation,
    'error 状态不显示摘要、定量结果或守恒账目'
  )
  check(s.reading === '—' && s.readingTitle === '尚无当前状态的定量结果。', 'error 状态读数显示 —，不保留旧读数')
  check(s.safety === null, 'error 状态不输出部分 Ready 内容（含安全/依据等）')
  flow.firstError = s.error
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage3-error-state.png') })
  flow.screenshot = 'docs/evidence/stage3-error-state.png'
  await addReagent(page, 'naoh')
  await sleep(400)
  s = await snapshot(page)
  check(s.phase === 'error' && s.status === '计算失败', 'Worker 失败后再次加入 NaOH 仍为 error，不一直 pending')
  check(
    s.summary === null && s.quantities.length === 0 && s.reading === '—',
    '失败后的后续操作仍不显示任何数值或旧读数'
  )
  check(s.error?.includes('Worker 加载失败或意外中止') === true, '后续请求复用记住的 Worker 故障信息，不会无限等待')
  const dc = await openDataAudit(page)
  check(
    dc.dataCenter.liveHasResult === 'false' && dc.dataCenter.liveBadge === null,
    'error 状态的数据中心审计页没有实时账目或通过徽标'
  )
  check(
    dc.dataCenter.liveText?.includes('当前草稿没有可展示的定量结果') === true,
    'error 状态的数据中心明确当前草稿没有可展示的定量结果',
    dc.dataCenter.liveText
  )
  await closeDialog(page)

  const workerFailures = diagnostics.failedRequests.filter(item => /chemistryWorker-/.test(item.url))
  flow.expectedWorkerFailures = workerFailures
  check(workerFailures.length >= 1, '确实拦截到了 chemistryWorker 脚本请求（负向故障注入生效）')
  check(
    diagnostics.failedRequests.every(item => /chemistryWorker-/.test(item.url)),
    '除被注入的 chemistryWorker 脚本外没有其它失败请求',
    JSON.stringify(diagnostics.failedRequests)
  )
  check(
    diagnostics.pageErrors.length === 0,
    'Worker 加载失败没有未捕获 pageerror',
    JSON.stringify(diagnostics.pageErrors)
  )
  const unexpectedConsole = diagnostics.consoleErrors.filter(
    text => !/ERR_FAILED|Failed to load resource|workerscript/i.test(text)
  )
  flow.unexpectedConsoleErrors = unexpectedConsole
  check(
    unexpectedConsole.length === 0,
    'Worker 加载失败没有意外的 console.error',
    JSON.stringify(diagnostics.consoleErrors)
  )
  flow.diagnostics = diagnostics
  await context.close()
}

async function mobileFlow(browser, record) {
  console.log('\n[手机 390×844] 核心流程、无横向溢出与截图…')
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'zh-CN' })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  const flow = (record.mobile = { steps: {} })
  await page.goto(BASE_URL, { waitUntil: 'networkidle' })
  await page.locator('[data-testid="calculation-panel"]').waitFor({ state: 'attached' })
  let s = await snapshot(page)
  flow.steps.initial = { phase: s.phase, status: s.status, scrollWidth: s.scrollWidth, innerWidth: s.innerWidth }
  check(s.phase === 'idle', '手机初始为 idle')
  check(s.scrollWidth <= s.innerWidth, '手机初始无横向溢出', `${s.scrollWidth}/${s.innerWidth}`)

  const mobileNav = name => page.locator('.mobile-nav button').filter({ hasText: name }).click()
  await mobileNav('试剂与器材')
  await chooseReagent(page, 'hcl')
  await runForm(page)
  await waitForStatus(page, '未登记反应 no-reaction')
  s = await snapshot(page)
  checkNonQuantitative(s, '手机单独 HCl', '未登记反应 no-reaction')
  await mobileNav('试剂与器材')
  await chooseReagent(page, 'naoh')
  await runForm(page)
  await waitForStatus(page, '已核验 verified')
  await mobileNav('观察与记录')
  await page.locator('[data-testid="calculation-panel"]').scrollIntoViewIfNeeded()
  s = await snapshot(page)
  flow.steps.verified = s
  checkCommonVerified(s, '手机 HCl + NaOH')
  check(s.scrollWidth <= s.innerWidth, '手机已验证状态无页面横向溢出', `${s.scrollWidth}/${s.innerWidth}`)
  const box = await page.locator('[data-testid="calculation-panel"]').boundingBox()
  flow.calculationPanelBox = box
  check(
    box !== null && box.x >= -1 && box.x + box.width <= 390 + 1,
    '手机上的计算面板完整落在视口宽度内',
    JSON.stringify(box)
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage3-mobile-verified.png'), fullPage: false })
  flow.screenshot = 'docs/evidence/stage3-mobile-verified.png'
  // 向下滚动，确认移动端能到达守恒账目表
  await page.locator('[data-testid="calc-conservation"]').scrollIntoViewIfNeeded()
  const consBox = await page.locator('[data-testid="calc-conservation"]').boundingBox()
  flow.conservationBox = consBox
  check(
    consBox !== null && consBox.x >= -1 && consBox.x + consBox.width <= 390 + 1,
    '手机上的守恒账目完整落在视口宽度内',
    JSON.stringify(consBox)
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage3-mobile-conservation.png'), fullPage: false })
  flow.screenshotConservation = 'docs/evidence/stage3-mobile-conservation.png'
  const external = diagnostics.requests.filter(
    url => !url.startsWith(BASE_URL) && !url.startsWith('data:') && !url.startsWith('blob:')
  )
  flow.diagnostics = diagnostics
  check(external.length === 0, '手机流程没有外部网络请求', JSON.stringify(external.slice(0, 5)))
  check(
    diagnostics.consoleErrors.length === 0 && diagnostics.pageErrors.length === 0,
    '手机流程无 console.error 或 pageerror',
    JSON.stringify({ c: diagnostics.consoleErrors, p: diagnostics.pageErrors })
  )
  check(
    diagnostics.failedRequests.length === 0,
    '手机流程无失败请求',
    JSON.stringify(diagnostics.failedRequests.slice(0, 3))
  )
  await context.close()
}

async function main() {
  if (!existsSync(join(WEB_DIR, 'dist', 'index.html'))) {
    throw new Error('没有找到 web/dist/index.html；请先在 web/ 下运行 `npm run build`。')
  }
  const browserPath = findBrowser()
  mkdirSync(EVIDENCE_DIR, { recursive: true })
  console.log(`浏览器：${browserPath}`)
  console.log(`节点：${process.version}；平台：${process.platform} ${process.arch}`)
  const server = spawn(
    process.execPath,
    [
      join(WEB_DIR, 'node_modules', 'vite', 'bin', 'vite.js'),
      'preview',
      '--host',
      '127.0.0.1',
      '--port',
      String(PORT),
      '--strictPort'
    ],
    { cwd: WEB_DIR, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true }
  )
  server.output = ''
  server.stdout.on('data', chunk => {
    server.output += chunk.toString()
  })
  server.stderr.on('data', chunk => {
    server.output += chunk.toString()
  })
  let browser = null
  try {
    await waitForServer(BASE_URL, server)
    browser = await chromium.launch({
      executablePath: browserPath,
      headless: true,
      args: [
        '--disable-background-networking',
        '--disable-component-update',
        '--disable-default-apps',
        '--disable-sync',
        '--no-first-run',
        '--no-default-browser-check'
      ]
    })
    const startedAt = new Date().toISOString()
    const record = {}
    const screenshots = []
    const mainSnapshots = await desktopMainFlow(browser, record)
    screenshots.push(...(record.main.screenshots ?? []))
    await idleSaveFlow(browser, record)
    await estimatedFlow(browser, record)
    screenshots.push(record.estimated.screenshot)
    await pendingStaleFlow(browser, record)
    await workerFailureFlow(browser, record)
    screenshots.push(record.workerFailure.screenshot)
    await mobileFlow(browser, record)
    screenshots.push(record.mobile.screenshot, record.mobile.screenshotConservation)
    const verifiedAt = new Date().toISOString()
    const summary = {
      schema: SCHEMA,
      verifiedAt,
      startedAt,
      environment: {
        browserVersion: browser.version(),
        browserExecutable: basename(browserPath),
        browserDriver: `playwright-core ${JSON.parse(readFileSync(join(WEB_DIR, 'node_modules', 'playwright-core', 'package.json'), 'utf8')).version}`,
        node: process.version,
        platform: `${process.platform} ${process.arch}`,
        previewBaseUrl: BASE_URL,
        viewportDesktop: '1440x1000',
        viewportMobile: '390x844',
        pendingWorkerDelayMs: WORKER_DELAY_MS,
        evidenceDir: 'docs/evidence'
      },
      counts: {
        checks: checks.length,
        desktopStages: mainSnapshots.length,
        screenshots: [...new Set(screenshots)].length
      },
      snapshots: mainSnapshots,
      ...record,
      screenshots: [...new Set(screenshots)],
      checks,
      result: 'passed'
    }
    const outPath = join(EVIDENCE_DIR, 'stage3-verification.json')
    writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
    console.log(`\n全部 ${checks.length} 项阶段 3 E2E 检查通过。`)
    console.log(`已保存：${outPath}`)
  } catch (error) {
    console.error(`\n[FAILED] ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
    if (server.output) console.error(`\n[vite preview 输出]\n${server.output.slice(-3000)}`)
    process.exitCode = 1
  } finally {
    if (browser) await browser.close().catch(() => {})
    await stopServer(server)
    process.exit(process.exitCode ?? 0)
  }
}

await main()

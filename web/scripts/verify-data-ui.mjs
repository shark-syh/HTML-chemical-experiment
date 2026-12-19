#!/usr/bin/env node
/**
 * 数据面板浏览器 E2E（阶段 3 接入后更新）：在真实 Chrome/Edge 里打开已构建的实验台，验证：
 * - 从货架选中试剂 → 观察区「查看试剂数据与来源」→ 弹窗初始定位到该试剂；
 * - 15 种试剂（基础 13 + 阶段 2 追加的 NH₄Cl、BaCl₂）的安全摘要、引用、审计判定都可逐项查看；
 * - 11 个常数（含 BaSO4 / Ka2 冲突备选）、15 行审计、12 个来源、边界与未决都可切换；
 * - 当前实验台定量结果的守恒账目与登记账目分开呈现；
 * - 关闭后主实验台不产生定量读数、不改变已加试剂；
 * - 390 px 移动端无横向溢出，可从底部导航打开面板；
 * - 页面运行期间没有外部网络请求、没有 console.error / pageerror。
 *
 * 复现：先在 web/ 下 `npm run build`，再 `npm run verify:data-ui`。
 * 可选环境变量：DATA_UI_BROWSER_PATH（浏览器可执行文件）、DATA_UI_VERIFY_PORT（默认 4174）。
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
const PORT = Number(process.env.DATA_UI_VERIFY_PORT ?? '4174')
const BASE_URL = `http://127.0.0.1:${PORT}`
const SCHEMA = 'stage1-data-ui-verification@1'

const REAGENT_IDS = [
  'hcl',
  'naoh',
  'h2so4',
  'cuso4',
  'nacl',
  'na2co3',
  'h2o',
  'koh',
  'cacl2',
  'hac',
  'nahco3',
  'kcl',
  'agno3',
  'nh4cl',
  'bacl2'
]
// 阶段 2 追加的两试剂只直接核对 PubChem，安全记录口径与基础 13 种不同。
const ADDED_REAGENT_IDS = new Set(['nh4cl', 'bacl2'])
const EXPECTED_CONSTANTS = 11
const EXPECTED_SPECIES = 24

const checks = []
function check(condition, label, detail = '') {
  if (!condition) throw new Error(`检查未通过：${label}${detail ? `（${detail}）` : ''}`)
  checks.push(label)
  console.log(`  [ok] ${label}`)
}
const normalize = text => (text ?? '').replace(/\s+/g, ' ').trim()
const counts = { reagentDetails: 0, constantCards: 0, auditRows: 0, sourceCards: 0, caveats: 0 }

function findBrowser() {
  const candidates = [
    process.env.DATA_UI_BROWSER_PATH,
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
  if (!found) throw new Error('没有找到可用的 Chrome/Edge；请设置 DATA_UI_BROWSER_PATH。')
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
    await new Promise(resolvePromise => setTimeout(resolvePromise, 200))
  }
  throw new Error(`等待 Vite 预览超时：${lastError?.message ?? 'unknown'}`)
}

async function stopServer(server) {
  if (!server || server.exitCode !== null) return
  const exited = new Promise(resolvePromise => server.once('exit', resolvePromise))
  server.kill()
  await Promise.race([exited, new Promise(resolvePromise => setTimeout(resolvePromise, 4000))])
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

async function tableSnapshot(page) {
  return page.evaluate(() => {
    const text = selector => {
      const element = document.querySelector(selector)
      return element ? (element.textContent ?? '').replace(/\s+/g, ' ').trim() : null
    }
    return {
      dialogOpen: document.querySelectorAll('dialog[open]').length,
      dataCenterVisible: document.querySelector('[data-testid="data-center"]') !== null,
      activeTab: document.querySelector('[data-testid="data-center"]')?.getAttribute('data-active-tab') ?? null,
      detailId: document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') ?? null,
      statReagents: text('[data-testid="data-stat-reagents"] strong'),
      statConstants: text('[data-testid="data-stat-constants"] strong'),
      statSources: text('[data-testid="data-stat-sources"] strong'),
      statIssues: text('[data-testid="data-stat-issues"] strong'),
      readingValues: [...document.querySelectorAll('.observation .reading')].map(element =>
        (element.textContent ?? '').replace(/\s+/g, ' ').trim()
      ),
      addedText: text('.contents .added'),
      dialogHeader: text('dialog[open] .modal-frame > header h2'),
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth
    }
  })
}

async function openTab(page, tab) {
  await page.locator(`[data-testid="data-tab-${tab}"]`).click()
  await page.waitForFunction(
    expected => document.querySelector('[data-testid="data-center"]')?.getAttribute('data-active-tab') === expected,
    tab,
    { timeout: 5000 }
  )
}

async function desktopChecks(browser, record) {
  console.log('\n[桌面 1440×1000] 从实验台进入数据面板…')
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai'
  })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('section[aria-label="实验台"]', { timeout: 30000 })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.waitForTimeout(450)

  const before = await tableSnapshot(page)
  check(before.dialogOpen === 0 && before.dataCenterVisible === false, '初始不显示数据面板（非预加载弹窗）')
  check(
    before.readingValues.some(value => value.includes('pH 值') && value.includes('—')),
    '初始 pH 读数仍为“—”，不因数据面板存在而出现定量值',
    JSON.stringify(before.readingValues)
  )
  const navInfo = await page.evaluate(() => ({
    title: document.title,
    nav: [...document.querySelectorAll('nav[aria-label="主导航"] button')].map(button =>
      (button.textContent ?? '').replace(/\s+/g, ' ').trim()
    ),
    navDataVisible: Boolean(document.querySelector('[data-testid="nav-data"]')?.clientWidth),
    entryVisible: Boolean(document.querySelector('[data-testid="open-data-center"]')?.clientWidth),
    shelfCount: document.querySelectorAll('.shelf [data-reagent-id]').length
  }))
  record.desktop.navigation = navInfo
  check(navInfo.title === '实验台 · 化学实验室', '实验台标题保持不变', navInfo.title)
  check(
    navInfo.navDataVisible && navInfo.nav.length === 4 && navInfo.nav.includes('数据与来源'),
    '顶部主导航新增「数据与来源」入口',
    JSON.stringify(navInfo.nav)
  )
  check(navInfo.shelfCount === 15, '货架显示 15 种试剂（基础 13 + 阶段 2 追加 2）', `count=${navInfo.shelfCount}`)
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-lab-entry.png') })

  // 从货架选 CuSO4 → 观察区入口 → 数据面板应定位到 CuSO4
  await page.locator('.shelf [data-reagent-id="cuso4"]').click()
  await page.locator('[data-testid="open-data-center"]').click()
  await page.waitForSelector('dialog[open] [data-testid="data-center"]', { timeout: 10000 })
  await page.waitForFunction(
    () => document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') === 'cuso4',
    null,
    { timeout: 5000 }
  )
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.waitForTimeout(250)
  const opened = await tableSnapshot(page)
  record.desktop.openedFromLab = opened
  check(opened.dialogOpen === 1 && opened.dataCenterVisible === true, '观察区入口打开唯一的数据面板弹窗')
  check(opened.activeTab === 'reagents', '数据面板默认打开「试剂与安全」分区', `tab=${opened.activeTab}`)
  check(
    opened.detailId === 'cuso4',
    '从 CuSO₄ 的入口打开时定位到 CuSO₄，而不是固定写死 HCl 或 H₂O',
    `detail=${opened.detailId}`
  )
  check(normalize(opened.dialogHeader).includes('数据与来源'), '弹窗标题为「数据与来源」', opened.dialogHeader)
  check(
    opened.statReagents === '15' &&
      opened.statConstants === String(EXPECTED_CONSTANTS) &&
      String(opened.statIssues) === '0',
    '概览统计：15 试剂、11 常数、0 结构问题',
    JSON.stringify({ r: opened.statReagents, c: opened.statConstants, i: opened.statIssues })
  )

  // 逐项检查 15 种试剂
  const reagentIds = await page
    .locator('.dc-reagent-choice')
    .evaluateAll(elements => elements.map(element => element.getAttribute('data-reagent-id')))
  record.desktop.reagentIds = reagentIds
  check(
    JSON.stringify(reagentIds) === JSON.stringify(REAGENT_IDS),
    '试剂选择器列出预期的 15 种试剂（无 Fe 占位）',
    JSON.stringify(reagentIds)
  )
  record.desktop.reagentDetails = []
  for (const id of REAGENT_IDS) {
    await page.locator(`.dc-reagent-choice[data-reagent-id="${id}"]`).click()
    await page.waitForFunction(
      expected =>
        document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') === expected,
      id,
      { timeout: 3000 }
    )
    const item = await page.evaluate(() => {
      const detail = document.querySelector('[data-testid="reagent-detail"]')
      const safety = detail?.querySelector('[data-testid="reagent-safety"]')
      const audit = detail?.querySelector('[data-testid="reagent-audit"]')
      return {
        id: detail?.getAttribute('data-reagent-id') ?? null,
        name: detail?.querySelector('.dc-detail-head h3')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        summary: safety?.querySelector(':scope > p')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        safetyTag:
          safety?.querySelector('.dc-block-head .dc-soft-tag')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        safetyText: safety?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        safetyCitationCount: safety?.querySelectorAll('.dc-citations a').length ?? 0,
        safetyReview:
          safety?.querySelector('[data-testid="reagent-safety-review"]')?.textContent?.replace(/\s+/g, ' ').trim() ??
          null,
        auditPass: audit?.getAttribute('data-pass') ?? null,
        auditText: audit?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
        footnote: detail?.querySelector('.dc-facts')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      }
    })
    record.desktop.reagentDetails.push(item)
    counts.reagentDetails += 1
    check(item.id === id, `试剂 ${id} 详情切换正确`, `detail=${item.id}`)
    check(
      item.safetyText.length > 30 && item.safetyCitationCount >= (ADDED_REAGENT_IDS.has(id) ? 1 : 2),
      `试剂 ${id} 显示安全摘要与对应来源引用`,
      `len=${item.safetyText.length}, citations=${item.safetyCitationCount}`
    )
    check(
      Boolean(
        item.safetyReview?.includes('直接核对 · 2026-12-18') &&
        (ADDED_REAGENT_IDS.has(id)
          ? item.safetyReview?.includes('PubChem')
          : item.safetyReview?.includes('ICSC') && item.safetyReview?.includes('ECHA'))
      ),
      `试剂 ${id} 显示安全资料直接核对日期、来源与范围`,
      item.safetyReview?.slice(0, 100)
    )
    check(item.auditPass === 'true', `试剂 ${id} 的元素/电荷记账审计通过`, `data-pass=${item.auditPass}`)
  }
  const cuso4 = record.desktop.reagentDetails.find(item => item.id === 'cuso4')
  const hcl = record.desktop.reagentDetails.find(item => item.id === 'hcl')
  check(
    Boolean(cuso4?.summary.includes('铜') || cuso4?.summary.includes('Cu')),
    'CuSO₄ 的安全摘要确为对应试剂内容（非占位符）',
    cuso4?.summary
  )
  check(
    Boolean(hcl?.summary.includes('盐酸') || hcl?.summary.includes('氯化氢')),
    'HCl 的安全摘要含盐酸/氯化氢口径说明',
    hcl?.summary
  )

  await page.locator('.dc-reagent-choice[data-reagent-id="cuso4"]').click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') === 'cuso4'
  )
  await page.locator('.dc-reagent-choice[data-reagent-id="hcl"]').click()
  await page.waitForFunction(
    () => document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') === 'hcl'
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-reagents.png') })
  const assumptionCountBefore = await page.locator('.dc-assumptions li').count()
  check(assumptionCountBefore === 0, '假设与边界默认折叠')
  await page.locator('.dc-disclosure').click()
  await page.waitForTimeout(120)
  const assumptionCount = await page.locator('.dc-assumptions li').count()
  const expanded = await page.locator('.dc-disclosure').getAttribute('aria-expanded')
  check(assumptionCount >= 4 && expanded === 'true', '可展开 HCl 的假设与边界，条数 > 3', `count=${assumptionCount}`)
  await page.locator('.dc-reagent-choice[data-reagent-id="naoh"]').click()
  await page.waitForTimeout(120)
  check((await page.locator('.dc-disclosure').getAttribute('aria-expanded')) === 'false', '切换试剂后假设折叠状态复位')

  // 常数与备选冲突
  console.log('\n[常数] 检查 11 个常数、来源引用与两处冲突备选…')
  await openTab(page, 'constants')
  await page.waitForSelector('[data-testid="constant-card"]')
  const constants = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="constant-card"]')].map(card => ({
      id: card.getAttribute('data-constant-id'),
      text: (card.textContent ?? '').replace(/\s+/g, ' ').trim(),
      alternates:
        card.querySelector('[data-testid="constant-alternates"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      citations: [...card.querySelectorAll('details .dc-citations a')].map(link => link.getAttribute('href'))
    }))
  )
  counts.constantCards = constants.length
  record.desktop.constants = constants
  check(
    constants.length === EXPECTED_CONSTANTS,
    `常数页显示 ${EXPECTED_CONSTANTS} 张常数卡`,
    `count=${constants.length}`
  )
  const baso4 = constants.find(item => item.id === 'ksp-baso4')
  const ka2 = constants.find(item => item.id === 'ka2-h2co3')
  check(
    Boolean(baso4?.text.includes('1.10000 × 10⁻¹⁰') && baso4?.text.includes('2.30000 × 10⁻⁸')),
    'BaSO₄ 卡同时展示主值 IUPAC 1.1×10⁻¹⁰ 与 OpenStax 备选 2.3×10⁻⁸',
    baso4?.text.slice(0, 240)
  )
  check(
    Boolean(baso4?.alternates?.includes('来源存在分歧') && baso4?.alternates?.includes('不参与当前计算')),
    'BaSO₄ 备选值明确标注来源分歧且不参与计算',
    baso4?.alternates
  )
  check(
    Boolean(ka2?.text.includes('4.70000 × 10⁻¹¹') && ka2?.text.includes('5.60000 × 10⁻¹¹')),
    'Ka₂(H₂CO₃) 卡同时展示 4.7×10⁻¹¹ 与 5.6×10⁻¹¹ 备选',
    ka2?.text.slice(0, 240)
  )
  check(
    constants.filter(item => item.alternates).length === 2,
    '仅 BaSO₄ 与 Ka₂(H₂CO₃) 两张卡带冲突备选，共 2 张',
    `count=${constants.filter(item => item.alternates).length}`
  )
  const baso4Card = page.locator('[data-testid="constant-card"][data-constant-id="ksp-baso4"]')
  await baso4Card.scrollIntoViewIfNeeded()
  await baso4Card.locator('summary').click()
  await page.waitForTimeout(200)
  const refLinks = await baso4Card
    .locator('details .dc-citations a')
    .evaluateAll(links => links.map(link => link.getAttribute('href')))
  const alternateLinks = await baso4Card
    .locator('.dc-alternate .dc-citations a')
    .evaluateAll(links => links.map(link => link.getAttribute('href')))
  check(
    refLinks.some(href => href?.includes('iupac')) && alternateLinks.some(href => href?.includes('openstax')),
    'BaSO₄ 卡主值引用指向 IUPAC、备选值引用指向 OpenStax，可逐项追溯',
    JSON.stringify({ main: refLinks, alternates: alternateLinks })
  )
  record.desktop.baso4CitationLinks = { main: refLinks, alternates: alternateLinks }
  await page.waitForTimeout(150)
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-constants.png') })

  // 记账审计
  console.log('\n[审计] 检查 24 物种、13 试剂与结果 0 条…')
  await openTab(page, 'audit')
  await page.waitForSelector('[data-testid="reagent-audit-table"]')
  const audit = await page.evaluate(() => {
    const text = selector => document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null
    const rows = [...document.querySelectorAll('[data-testid="reagent-audit-table"] tbody tr')]
    return {
      registry: text('[data-testid="audit-registry"]'),
      species: text('[data-testid="audit-species"]'),
      reagents: text('[data-testid="audit-reagents"]'),
      results: text('[data-testid="audit-results"] strong'),
      resultsNote: text('[data-testid="audit-results"] small'),
      rows: rows.map(row => ({
        reagentId: row.getAttribute('data-reagent-audit'),
        pass: row.getAttribute('data-pass'),
        text: (row.textContent ?? '').replace(/\s+/g, ' ').trim()
      })),
      bodyText: document.querySelector('#dc-panel-audit')?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
    }
  })
  counts.auditRows = audit.rows.length
  record.desktop.audit = audit
  check(audit.rows.length === 15, '守恒审计表逐行列出来 15 种试剂', `rows=${audit.rows.length}`)
  check(
    audit.rows.every(row => row.pass === 'true'),
    '15 行试剂记账审计全部通过',
    JSON.stringify(audit.rows.filter(row => row.pass !== 'true'))
  )
  check(
    JSON.stringify(audit.rows.map(row => row.reagentId)) === JSON.stringify(REAGENT_IDS),
    '审计表行顺序与 15 种试剂一致'
  )
  check(Boolean(audit.registry?.includes('validateRegistry 未报告问题')), '结构校验显示 0 项问题', audit.registry)
  check(
    Boolean(audit.species?.includes(`${EXPECTED_SPECIES} / ${EXPECTED_SPECIES}`)),
    '24 / 24 个物种化学式核对通过',
    audit.species
  )
  check(Boolean(audit.reagents?.includes('15 / 15')), '15 / 15 个试剂分析组分审计通过', audit.reagents)
  check(
    audit.results === '0' && Boolean(audit.resultsNote?.includes('当前实验台定量结果 0 条')),
    '初始无加料时结果审计为 0 条，并区分登记反应结果与当前实验台结果',
    `${audit.results} / ${audit.resultsNote}`
  )
  check(
    audit.rows.find(row => row.reagentId === 'h2o')?.text.includes('H 2→2') &&
      audit.rows.find(row => row.reagentId === 'h2o')?.text.includes('O 1→1'),
    'H₂O 的审计行展示逐元素账目 H 2→2、O 1→1',
    audit.rows.find(row => row.reagentId === 'h2o')?.text
  )
  await page.locator('.dc-species-details summary').click()
  await page.waitForTimeout(150)
  const speciesPassing = await page.locator('.dc-species-grid span.pass').count()
  check(speciesPassing === EXPECTED_SPECIES, '展开后 24 个物种逐项显示通过', `count=${speciesPassing}`)
  check(
    audit.bodyText.includes('这些通过没有证明什么') && audit.bodyText.includes('阶段 3 接入实验台的守恒审计'),
    '审计页保留“这些通过没有证明什么”与阶段 3 接入审计说明'
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-audit.png') })

  // 来源与许可
  console.log('\n[来源] 检查来源卡、非商业许可与引用链接…')
  await openTab(page, 'sources')
  await page.waitForSelector('[data-testid="source-card"]')
  const sources = await page.evaluate(() =>
    [...document.querySelectorAll('[data-testid="source-card"]')].map(card => ({
      id: card.getAttribute('data-source-id'),
      text: (card.textContent ?? '').replace(/\s+/g, ' ').trim(),
      links: [...card.querySelectorAll('.dc-source-links a')].map(link => link.getAttribute('href'))
    }))
  )
  counts.sourceCards = sources.length
  record.desktop.sources = sources
  record.desktop.sourceCount = sources.length
  check(sources.length === 12, '来源与许可页完整列出 12 个来源', `count=${sources.length}`)
  const openstax = sources.find(source => source.id === 'openstax-chemistry-2e')
  check(
    Boolean(openstax?.text.includes('非商业') && openstax?.text.includes('CC-BY-NC-SA-4.0')),
    'OpenStax 卡明确标注非商业许可 CC BY-NC-SA 4.0',
    openstax?.text.slice(0, 240)
  )
  check(
    Boolean(openstax?.links.some(href => href?.includes('creativecommons.org/licenses/by-nc-sa/4.0'))),
    'OpenStax 许可文本链接指向 CC BY-NC-SA 4.0 原文',
    JSON.stringify(openstax?.links)
  )
  const allSourceLinks = sources.flatMap(source => source.links)
  check(
    allSourceLinks.length >= 10 && allSourceLinks.every(href => typeof href === 'string' && /^https:\/\//.test(href)),
    '所有来源链接都是显式 https 外链，不以隐藏请求加载',
    `count=${allSourceLinks.length}`
  )
  const iupac = sources.find(source => source.id === 'iupac-didac-e16')
  check(Boolean(iupac && /IUPAC|DIDAC/.test(iupac.text)), '来源清单包含 IUPAC DIDAC E16（BaSO₄ 主值来源）')
  const icsc = sources.find(source => source.id === 'icsc')
  check(
    Boolean(icsc && /ICSC/.test(icsc.text) && icsc.text.includes('INCHEM')),
    '来源清单包含 ICSC 安全卡并注明 INCHEM 镜像全文'
  )
  const echa = sources.find(source => source.id === 'echa-clp-inventory')
  check(
    Boolean(echa && /ECHA/.test(echa.text) && echa.text.includes('C&L') && echa.text.includes('仅引用事实数据')),
    '来源清单包含 ECHA C&L Inventory，保守按 citation-only 展示',
    echa?.text.slice(0, 200)
  )
  const sourceWarning = await page.locator('#dc-panel-sources .dc-warning').innerText()
  check(
    sourceWarning.includes('ECHA 原始通知') &&
      sourceWarning.includes('已通过 INCHEM 镜像') &&
      sourceWarning.includes('未完成独立清权'),
    '来源页提示同步了 ICSC/ECHA 的 2026-12-18 核对进展与剩余权利缺口',
    normalize(sourceWarning).slice(0, 180)
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-sources.png') })

  // 边界与未决
  console.log('\n[边界与未决] 检查 caveat 状态与关键风险披露…')
  await openTab(page, 'limits')
  await page.waitForSelector('[data-testid="caveat-list"]')
  const limits = await page.evaluate(() => ({
    caveats: [...document.querySelectorAll('.dc-caveat')].map(item => ({
      id: item.getAttribute('data-caveat-id'),
      state: item.getAttribute('data-caveat-state'),
      text: (item.textContent ?? '').replace(/\s+/g, ' ').trim()
    })),
    bodyText: document.querySelector('#dc-panel-limits')?.textContent?.replace(/\s+/g, ' ').trim() ?? '',
    boundaries: [...document.querySelectorAll('.dc-boundary')].map(item => item.getAttribute('data-boundary-id'))
  }))
  counts.caveats = limits.caveats.length
  record.desktop.limits = limits
  check(limits.caveats.length >= 14, '边界与未决逐条列出 ≥14 个事项', `count=${limits.caveats.length}`)
  const byCaveat = Object.fromEntries(limits.caveats.map(item => [item.id, item]))
  const required = [
    'wasm-provenance',
    'phreeqc-database-rights',
    'teacher-review',
    'openstax-license',
    'iupac-baso4',
    'icsc-niosh',
    'echa-notifications',
    'textbook-pages',
    'baso4-conflict',
    'ka2-conflict',
    'data-ui',
    'quantitative',
    'temperature-range',
    'real-lab',
    'browser-e2e',
    'format-scope'
  ]
  record.desktop.missingCaveatIds = required.filter(id => !byCaveat[id])
  check(
    required.every(id => byCaveat[id]),
    '关键风险与验收反馈均有对应 caveat（含 id 可审计）',
    JSON.stringify(record.desktop.missingCaveatIds)
  )
  for (const id of required) {
    check(Boolean(byCaveat[id]?.text.length > 20), `caveat ${id} 有说明文字`, byCaveat[id]?.text.slice(0, 80))
  }
  check(
    !limits.bodyText.includes('Fe 仅登记为占位元素') && !limits.bodyText.includes('13 种元素'),
    'Fe 占位描述已移除，边界说明不再写 13 种元素'
  )
  check(
    limits.bodyText.includes('来自注册表') && limits.boundaries.includes('phase1-data-layer'),
    '边界页仍保留注册表模型边界原文'
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-limits.png') })

  // 关闭弹窗后主实验台状态保持
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0, null, { timeout: 5000 })
  await page.waitForTimeout(200)
  const after = await tableSnapshot(page)
  record.desktop.afterClose = after
  check(after.dialogOpen === 0 && after.dataCenterVisible === false, 'Escape 可关闭数据面板')
  check(
    JSON.stringify(after.readingValues) === JSON.stringify(before.readingValues),
    '关闭后观察区读数与打开前完全一致（仍为“—”，未写入 pH）',
    JSON.stringify({ before: before.readingValues, after: after.readingValues })
  )
  check(
    after.addedText === before.addedText,
    '只读浏览没有改变已加试剂/实验用量',
    JSON.stringify({ before: before.addedText, after: after.addedText })
  )

  // 顶部导航再次打开，应仍定位到当前所选 CuSO4
  await page.locator('[data-testid="nav-data"]').click()
  await page.waitForSelector('dialog[open] [data-testid="data-center"]', { timeout: 5000 })
  await page.waitForFunction(
    () => document.querySelector('[data-testid="reagent-detail"]')?.getAttribute('data-reagent-id') === 'cuso4',
    null,
    { timeout: 5000 }
  )
  const reopened = await tableSnapshot(page)
  record.desktop.reopenedFromNav = reopened
  check(
    reopened.detailId === 'cuso4',
    '从顶部「数据与来源」再次打开时仍定位到实验台当前试剂 CuSO₄',
    `detail=${reopened.detailId}`
  )
  await page.locator('dialog[open] .modal-frame > header button[aria-label="关闭"]').click()
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0, null, { timeout: 5000 })

  const externalRequests = diagnostics.requests.filter(
    url => !url.startsWith(`${BASE_URL}/`) && !url.startsWith('blob:') && !url.startsWith('data:')
  )
  record.desktop.network = { requestCount: diagnostics.requests.length, externalRequests }
  check(
    externalRequests.length === 0,
    '桌面端整个流程没有外部网络请求（仅本地 origin）',
    JSON.stringify(externalRequests)
  )
  check(diagnostics.consoleErrors.length === 0, '桌面端无 console.error', JSON.stringify(diagnostics.consoleErrors))
  check(diagnostics.pageErrors.length === 0, '桌面端无未捕获异常（pageerror）', JSON.stringify(diagnostics.pageErrors))
  check(diagnostics.failedRequests.length === 0, '桌面端无失败的资源请求', JSON.stringify(diagnostics.failedRequests))
  check(diagnostics.dialogs.length === 0, '桌面端没有被触发的浏览器原生对话框', JSON.stringify(diagnostics.dialogs))
  record.desktop.diagnostics = diagnostics
  await context.close()
}

async function mobileChecks(browser, record) {
  console.log('\n[移动端 390×844] 检查响应式布局与底部导航入口…')
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
    timezoneId: 'Asia/Shanghai'
  })
  const page = await context.newPage()
  const diagnostics = attachDiagnostics(page)
  await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
  await page.waitForSelector('section[aria-label="实验台"]', { timeout: 30000 })
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  await page.waitForTimeout(450)
  const initial = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
    navDataVisible: Boolean(document.querySelector('[data-testid="nav-data"]')?.clientWidth),
    mobileNav: [...document.querySelectorAll('.mobile-nav button')].map(button =>
      (button.textContent ?? '').replace(/\s+/g, ' ').trim()
    )
  }))
  record.mobile.initial = initial
  check(
    initial.scrollWidth <= 391,
    '移动端主实验台无横向溢出',
    `scrollWidth=${initial.scrollWidth}, innerWidth=${initial.innerWidth}`
  )
  check(initial.navDataVisible, '移动端顶部数据图标可见（文字折叠）')
  check(initial.mobileNav.includes('观察与记录'), '移动端底部导航含「观察与记录」', JSON.stringify(initial.mobileNav))

  await page.locator('[data-testid="nav-data"]').click()
  await page.waitForSelector('dialog[open] [data-testid="data-center"]', { timeout: 10000 })
  await page.waitForTimeout(450)
  const open = await page.evaluate(() => {
    const dialog = document.querySelector('dialog[open]')
    const rect = dialog?.getBoundingClientRect()
    const body = document.querySelector('[data-testid="data-center"]')
    return {
      rect: rect
        ? {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
          }
        : null,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      dialogScrollWidth: dialog?.scrollWidth ?? null,
      dialogClientWidth: dialog?.clientWidth ?? null,
      contentScrollWidth: body?.scrollWidth ?? null,
      contentClientWidth: body?.clientWidth ?? null,
      activeTab: body?.getAttribute('data-active-tab') ?? null
    }
  })
  record.mobile.open = open
  check(
    open.rect !== null && open.rect.x >= 0 && open.rect.y >= 0 && open.rect.x + open.rect.width <= open.innerWidth + 1,
    '移动端数据弹窗完整落在 390 px 视口内',
    JSON.stringify(open.rect)
  )
  check(
    open.scrollWidth <= 391,
    '移动端打开数据弹窗后页面无横向溢出',
    `scrollWidth=${open.scrollWidth}, innerWidth=${open.innerWidth}`
  )
  check(
    open.contentScrollWidth === null || open.contentScrollWidth <= (open.contentClientWidth ?? 0) + 1,
    '数据弹窗内容自身无横向溢出',
    JSON.stringify({ s: open.contentScrollWidth, c: open.contentClientWidth })
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-mobile.png') })

  await openTab(page, 'constants')
  await page.waitForSelector('[data-testid="constant-card"]')
  check(
    (await page.locator('[data-testid="constant-card"]').count()) === EXPECTED_CONSTANTS,
    '移动端常数页同样加载 11 张卡'
  )
  await openTab(page, 'limits')
  await page.waitForSelector('.dc-caveat')
  check((await page.locator('.dc-caveat').count()) >= 14, '移动端边界页同样加载 caveat 列表')
  await page.locator('dialog[open] .modal-frame > header button[aria-label="关闭"]').click()
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0, null, { timeout: 5000 })
  check(true, '移动端关闭按钮可关闭数据弹窗')

  // 底部导航“观察与记录”→ 面板入口 → 定位到当前试剂
  await page.locator('.mobile-nav button').filter({ hasText: '观察与记录' }).click()
  await page.waitForTimeout(300)
  const entryVisible = await page.locator('[data-testid="open-data-center"]').isVisible()
  check(entryVisible, '移动端可从「观察与记录」看到数据面板入口')
  await page.locator('[data-testid="open-data-center"]').click()
  await page.waitForSelector('dialog[open] [data-testid="data-center"]', { timeout: 10000 })
  await page.waitForTimeout(250)
  const mobileDetail = await tableSnapshot(page)
  record.mobile.fromInspector = mobileDetail
  check(
    mobileDetail.detailId === 'hcl' && mobileDetail.activeTab === 'reagents',
    '移动端从观察区入口打开数据面板并定位到当前试剂 HCl',
    `detail=${mobileDetail.detailId}, tab=${mobileDetail.activeTab}`
  )
  await page.screenshot({ path: join(EVIDENCE_DIR, 'stage1-data-mobile-detail.png') })
  await page.locator('dialog[open] .modal-frame > header button[aria-label="关闭"]').click()
  await page.waitForFunction(() => document.querySelectorAll('dialog[open]').length === 0, null, { timeout: 5000 })

  const externalRequests = diagnostics.requests.filter(
    url => !url.startsWith(`${BASE_URL}/`) && !url.startsWith('blob:') && !url.startsWith('data:')
  )
  record.mobile.network = { requestCount: diagnostics.requests.length, externalRequests }
  check(externalRequests.length === 0, '移动端流程没有外部网络请求', JSON.stringify(externalRequests))
  check(
    diagnostics.consoleErrors.length === 0 && diagnostics.pageErrors.length === 0,
    '移动端无 console.error 或 pageerror',
    JSON.stringify({ c: diagnostics.consoleErrors, p: diagnostics.pageErrors })
  )
  record.mobile.diagnostics = diagnostics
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
    if (!browser) {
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
    }
    const browserVersion = browser.version()
    const record = { desktop: {}, mobile: {} }
    const startedAt = new Date().toISOString()
    await desktopChecks(browser, record)
    await mobileChecks(browser, record)
    const verifiedAt = new Date().toISOString()

    const summary = {
      schema: SCHEMA,
      verifiedAt,
      startedAt,
      environment: {
        browserVersion,
        browserExecutable: basename(browserPath),
        browserDriver: `playwright-core ${JSON.parse(readFileSync(join(WEB_DIR, 'node_modules', 'playwright-core', 'package.json'), 'utf8')).version}`,
        node: process.version,
        platform: `${process.platform} ${process.arch}`,
        previewBaseUrl: BASE_URL,
        viewportDesktop: '1440x1000',
        viewportMobile: '390x844',
        timezone: 'Asia/Shanghai',
        evidenceDir: 'docs/evidence'
      },
      counts,
      ...record,
      screenshots: [
        'docs/evidence/stage1-lab-entry.png',
        'docs/evidence/stage1-data-reagents.png',
        'docs/evidence/stage1-data-constants.png',
        'docs/evidence/stage1-data-audit.png',
        'docs/evidence/stage1-data-sources.png',
        'docs/evidence/stage1-data-limits.png',
        'docs/evidence/stage1-data-mobile.png',
        'docs/evidence/stage1-data-mobile-detail.png'
      ],
      checks,
      result: 'passed'
    }
    const outPath = join(EVIDENCE_DIR, 'stage1-data-ui-verification.json')
    writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
    console.log(`\n全部 ${checks.length} 项数据面板 E2E 检查通过。`)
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

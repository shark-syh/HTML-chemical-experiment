#!/usr/bin/env node
/**
 * 阶段 0 浏览器实测：在真实浏览器（系统 Chrome / Edge）中打开已构建的 Vite 预览，
 * 验证 PHREEQC WASM 确实运行在 Web Worker、三组基准通过、错误探针有效、
 * 导出文件可回读、且页面没有外部网络请求。
 *
 * 复现：先 `npm run build`，再 `npm run verify:feasibility`。
 * 可选环境变量：PHREEQC_BROWSER_PATH（浏览器可执行文件）、PHREEQC_VERIFY_PORT（默认 4173）。
 */
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const HERE = dirname(fileURLToPath(import.meta.url))
const WEB_DIR = resolve(HERE, '..')
const REPO_DIR = resolve(WEB_DIR, '..')
const EVIDENCE_DIR = join(REPO_DIR, 'docs', 'evidence')
const PORT = Number(process.env.PHREEQC_VERIFY_PORT ?? '4173')
const BASE_URL = `http://127.0.0.1:${PORT}`
const PAGE_URL = `${BASE_URL}/feasibility.html`
const WASM_PATH = join(WEB_DIR, 'public', 'third_party', 'phreeqc', 'phreeqc.wasm')
const DB_PATH = join(WEB_DIR, 'public', 'third_party', 'phreeqc', 'phreeqc.dat')
const EVIDENCE_SCHEMA = 'phreeqc-feasibility-evidence@1'
const VERIFICATION_SCHEMA = 'phreeqc-feasibility-browser-verification@1'

const checks = []
function check(condition, label, detail = '') {
  if (!condition) {
    throw new Error(`检查未通过：${label}${detail ? `（${detail}）` : ''}`)
  }
  checks.push(label)
  console.log(`  [ok] ${label}`)
}

function normalize(text) {
  return (text ?? '').replace(/\s+/g, ' ').trim()
}

function sha256(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex')
}

function findBrowser() {
  const candidates = [
    process.env.PHREEQC_BROWSER_PATH,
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
  if (!found) {
    throw new Error('没有找到可用的 Chrome/Edge。请设置 PHREEQC_BROWSER_PATH 指向浏览器的可执行文件。')
  }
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

async function waitForDone(page) {
  await page.waitForFunction(
    () => document.querySelector('[data-testid="feasibility-app"]')?.getAttribute('data-feasibility-status') === 'done',
    null,
    { timeout: 60000 }
  )
}

function readPageSnapshot(page) {
  return page.evaluate(() => {
    const text = selector => {
      const element = document.querySelector(selector)
      return element ? (element.textContent ?? '').replace(/\s+/g, ' ').trim() : null
    }
    const cards = [...document.querySelectorAll('article[data-benchmark-pass]')].map(element => ({
      testId: element.getAttribute('data-testid'),
      pass: element.getAttribute('data-benchmark-pass'),
      primary: element.querySelector('[data-testid^="primary-"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null
    }))
    return {
      status:
        document.querySelector('[data-testid="feasibility-app"]')?.getAttribute('data-feasibility-status') ?? null,
      instrumentStatus: text('[data-testid="instrument-status"]'),
      benchmarkCount: text('[data-testid="benchmark-count"]'),
      errorCount: text('[data-testid="error-count"]'),
      cards,
      errorSuiteVisible: document.querySelector('[data-testid="error-suite"]') !== null,
      recoveryResult: text('[data-testid="recovery-result"]'),
      exportEnabled:
        document.querySelector('[data-testid="export-evidence"]') instanceof HTMLButtonElement &&
        !document.querySelector('[data-testid="export-evidence"]').disabled,
      exportNote: text('.fs-export-note'),
      documentScrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      documentHeight: document.documentElement.scrollHeight,
      title: document.title
    }
  })
}

async function main() {
  if (!existsSync(join(WEB_DIR, 'dist', 'feasibility.html'))) {
    throw new Error('没有找到 web/dist/feasibility.html；请先在 web/ 下运行 `npm run build`。')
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
  let summary = null
  try {
    await waitForServer(PAGE_URL, server)
    console.log(`Vite 预览就绪：${PAGE_URL}`)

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
    const browserVersion = browser.version()

    // ---------- 1. 桌面：真实运行、基准、错误探针、导出 ----------
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai',
      acceptDownloads: true
    })
    const page = await context.newPage()
    const consoleErrors = []
    const pageErrors = []
    const requests = []
    const failedRequests = []
    page.on('console', message => {
      if (message.type() === 'error') consoleErrors.push(message.text())
    })
    page.on('pageerror', error => pageErrors.push(error.message))
    page.on('request', request => requests.push(request.url()))
    page.on('requestfailed', request =>
      failedRequests.push({ url: request.url(), failure: request.failure()?.errorText ?? 'unknown' })
    )

    console.log('\n[桌面 1440×1000] 打开试件并等待真实计算…')
    const startedAt = Date.now()
    await page.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await waitForDone(page)
    const wallClockToDoneMs = Date.now() - startedAt
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await page.waitForTimeout(350)

    const desktop = await readPageSnapshot(page)
    console.log(`  页面就绪耗时（含导航与字体等待前）：约 ${wallClockToDoneMs} ms`)
    check(
      desktop.status === 'done',
      '桌面页面状态为 done（真实 Worker 已完成全部计算，而非静态预填）',
      `status=${desktop.status}`
    )
    check(desktop.benchmarkCount === '3 / 3', '页面显示 3 / 3 组定量基准通过', `实际=${desktop.benchmarkCount}`)
    check(
      desktop.cards.length === 3 && desktop.cards.every(card => card.pass === 'true'),
      '三个基准卡片均标记通过',
      JSON.stringify(desktop.cards)
    )
    check(desktop.errorCount === '4 / 4', '页面显示 4 / 4 个错误探针被拦截', `实际=${desktop.errorCount}`)
    check(desktop.errorSuiteVisible === true, '错误探针结果区已渲染')
    check(
      normalize(desktop.recoveryResult).includes('异常后恢复验证：通过'),
      '异常后同一个 Worker 恢复计算通过',
      desktop.recoveryResult
    )
    check(desktop.exportEnabled === true, '完成后“导出证据 JSON”按钮可用')
    check(consoleErrors.length === 0, '主页面无 console.error', JSON.stringify(consoleErrors))
    check(pageErrors.length === 0, '主页面无未捕获异常（pageerror）', JSON.stringify(pageErrors))
    check(failedRequests.length === 0, '主页面无失败的资源请求', JSON.stringify(failedRequests))

    // 下载并回读浏览器现场导出的证据文档
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 15000 }),
      page.click('[data-testid="export-evidence"]')
    ])
    const evidencePath = join(EVIDENCE_DIR, 'feasibility-browser-evidence.json')
    await download.saveAs(evidencePath)
    await page.waitForTimeout(200)
    const finalDesktop = await readPageSnapshot(page)
    check(
      normalize(finalDesktop.exportNote).includes('已生成证据 JSON'),
      '导出后页面给出本地生成提示',
      finalDesktop.exportNote
    )

    const evidence = JSON.parse(readFileSync(evidencePath, 'utf8'))
    const expectedWasmSha = sha256(WASM_PATH)
    const expectedDbSha = sha256(DB_PATH)
    console.log('\n[导出证据回读] 校验输入、参考、误差、哈希与错误探针…')
    check(evidence.schema === EVIDENCE_SCHEMA, `导出 JSON schema 为 ${EVIDENCE_SCHEMA}`, `实际=${evidence.schema}`)
    check(
      typeof evidence.exportedAt === 'string' && !Number.isNaN(Date.parse(evidence.exportedAt)),
      '导出 JSON 带有效 exportedAt 时间戳',
      evidence.exportedAt
    )
    check(evidence.stage === 'stage-0-chemical-kernel-feasibility', '导出 JSON 标记为阶段 0 证据')
    check(evidence.kernel?.worker === true, '内核信息声明运行在 worker: true（Worker 上下文回报）')
    check(
      evidence.kernel?.engineVersion?.startsWith('3.8.6'),
      '内核自报版本为 3.8.6 系列',
      evidence.kernel?.engineVersion
    )
    check(
      evidence.kernel?.detectedVersion?.startsWith('3.8.6'),
      '内核日志检测版本为 3.8.6 系列',
      evidence.kernel?.detectedVersion
    )
    check(
      evidence.kernel?.npmPackage === 'phreeqc' && evidence.kernel?.npmVersion === '0.1.0-alpha.1',
      '记录预编译 npm 包来源与版本',
      `${evidence.kernel?.npmPackage}@${evidence.kernel?.npmVersion}`
    )
    check(
      evidence.kernel?.wasmSha256?.toLowerCase() === expectedWasmSha,
      '页面回报的 WASM SHA-256 与本地 vendor 文件一致',
      evidence.kernel?.wasmSha256
    )
    check(
      evidence.kernel?.databaseSha256?.toLowerCase() === expectedDbSha,
      '页面回报的数据库 SHA-256 与本地 vendor 文件一致',
      evidence.kernel?.databaseSha256
    )
    check(evidence.kernel?.wasmBytes === readFileSync(WASM_PATH).length, '页面回报的 WASM 字节数与本地 vendor 文件一致')
    check(
      evidence.kernel?.databaseBytes === readFileSync(DB_PATH).length,
      '页面回报的数据库字节数与本地 vendor 文件一致'
    )
    check(
      Number.isFinite(evidence.workerWallMs) && evidence.workerWallMs > 0,
      '导出记录本次 Worker 基准墙钟耗时（> 0）',
      `workerWallMs=${evidence.workerWallMs}`
    )
    check(
      Number.isFinite(evidence.kernel?.wasmInitMs) && evidence.kernel.wasmInitMs > 0,
      '导出记录 WebAssembly 初始化耗时（> 0）',
      `wasmInitMs=${evidence.kernel?.wasmInitMs}`
    )
    check(
      Number.isFinite(evidence.kernel?.resourceFetchMs) && evidence.kernel.resourceFetchMs >= 0,
      '导出记录 Worker 本地资源获取耗时',
      `resourceFetchMs=${evidence.kernel?.resourceFetchMs}`
    )

    check(Array.isArray(evidence.benchmarks) && evidence.benchmarks.length === 3, '导出仅包含三组基准结果')
    for (const result of evidence.benchmarks) {
      const definition = evidence.benchmarkDefinitions?.find(item => item.id === result.id)
      check(
        result.ok === true && result.pass === true,
        `基准 ${result.id} 真实运行且判定通过`,
        JSON.stringify({ ok: result.ok, pass: result.pass, error: result.error })
      )
      check(
        Boolean(
          definition?.input?.includes('SOLUTION 1') &&
          definition?.input?.includes('SELECTED_OUTPUT') &&
          definition?.input?.includes('END')
        ),
        `基准 ${result.id} 导出完整 PHREEQC 输入（含 SOLUTION、SELECTED_OUTPUT 与 END）`
      )
      check(
        Boolean(definition?.reference?.ph?.basis && definition?.reference?.ph?.derivation),
        `基准 ${result.id} 导出参考 pH 的值、依据与推导`
      )
      check(
        Object.keys(result.molalities ?? {}).length > 0,
        `基准 ${result.id} 导出物种质量摩尔浓度`,
        Object.keys(result.molalities ?? {}).join(', ')
      )
      check(
        result.selectedOutput?.rows?.length > 0 && result.selectedOutput?.columns?.length > 0,
        `基准 ${result.id} 导出非空原始 SELECTED_OUTPUT 表`,
        `rows=${result.selectedOutput?.rows?.length}, cols=${result.selectedOutput?.columns?.length}`
      )
      check(
        Boolean(
          result.selectedOutput.rows.some(row =>
            Object.values(row).some(value => typeof value === 'number' && Number.isFinite(value))
          )
        ),
        `基准 ${result.id} 原始表保留数值（非仅格式化文本）`
      )
      check(
        Number.isFinite(result.timing?.runMs) && result.timing.runMs > 0,
        `基准 ${result.id} 记录内核运行耗时`,
        `runMs=${result.timing?.runMs}`
      )
      check(
        Object.keys(result.diagnostics ?? {}).length > 0 && Array.isArray(result.diagnostics?.logs),
        `基准 ${result.id} 带有诊断与内核日志`
      )
    }
    const acid = evidence.benchmarks.find(item => item.id === 'acid-base')
    const barite = evidence.benchmarks.find(item => item.id === 'precipitation')
    const gas = evidence.benchmarks.find(item => item.id === 'gas')
    check(acid?.targets?.ph?.pass === true, 'NH4Cl 基准的 pH 目标误差在 ±0.1 内', JSON.stringify(acid?.targets?.ph))
    check(
      barite?.targets?.amount?.pass === true,
      'BaSO4 基准的沉淀量相对误差在 ±5% 内',
      JSON.stringify(barite?.targets?.amount)
    )
    check(
      gas?.targets?.ph?.pass === true && gas?.targets?.amount?.pass === true,
      '碳酸盐产气基准的 pH 与 CO2(g) 物质的量均在容差内',
      JSON.stringify(gas?.targets)
    )
    check(
      typeof barite?.equilibriumPhases?.Barite === 'number' &&
        barite.equilibriumPhases.Barite > 0.0049 &&
        barite.equilibriumPhases.Barite < 0.005 &&
        Math.abs(barite.equilibriumPhases.Barite - barite.targets.amount.measured) < 1e-12,
      'BaSO4 基准中 Barite 平衡相原始报告约 0.005 mol 且与主结果一致',
      JSON.stringify(barite?.equilibriumPhases)
    )
    check(
      typeof gas?.gas?.co2Mol === 'number' && gas.gas.co2Mol > 0,
      '碳酸盐产气基准报告了 CO2(g) 气相量',
      JSON.stringify(gas?.gas)
    )

    check(Boolean(evidence.errorSuite?.passed), '导出错误套件整体 passed=true')
    check(
      evidence.errorSuite?.probes?.length === 4 && evidence.errorSuite.probes.every(probe => probe.passed === true),
      '四个错误探针均按预期错误类别被拦截',
      JSON.stringify(
        evidence.errorSuite?.probes?.map(probe => ({
          id: probe.id,
          code: probe.error?.code,
          outcome: probe.outcome,
          passed: probe.passed
        }))
      )
    )
    check(
      evidence.errorSuite?.recovery?.passed === true,
      '导出记录异常后恢复计算通过',
      evidence.errorSuite?.recovery?.message
    )
    check(
      evidence.errorSuite?.probes?.some(probe => probe.error?.code === 'DATABASE_REJECTED'),
      '坏数据库输入映射为 DATABASE_REJECTED'
    )
    check(
      evidence.errorSuite?.probes?.some(probe => probe.error?.code === 'INPUT_REJECTED'),
      '未知元素输入映射为 INPUT_REJECTED'
    )
    check(
      evidence.errorSuite?.probes?.some(probe => probe.error?.code === 'EMPTY_INPUT'),
      '空输入映射为 EMPTY_INPUT'
    )
    check(
      evidence.errorSuite?.probes?.some(probe => probe.error?.code === 'ENGINE_EXCEPTION'),
      '未知相输入映射为 ENGINE_EXCEPTION'
    )
    check(
      evidence.browser?.origin === BASE_URL && evidence.browser?.pageUrl?.startsWith(BASE_URL),
      '导出记录本次本地页面 origin 与 URL',
      `${evidence.browser?.origin} | ${evidence.browser?.pageUrl}`
    )
    check(
      evidence.browser?.viewport?.width === 1440 && evidence.browser?.viewport?.height === 1000,
      '导出记录实际桌面视口 1440×1000'
    )
    check(
      evidence.benchmarkDefinitions?.length === 3 &&
        evidence.benchmarkDefinitions.every(item => item.id && item.input && item.reference),
      '导出附带三组基准的完整原始定义与参考数据'
    )
    check(
      Boolean(evidence.errorProbeDefinitions?.invalidDatabase?.databaseText?.length > 0) &&
        evidence.errorProbeDefinitions?.inputProbes?.length === 3,
      '导出附带错误探针定义（含坏数据库文本）'
    )

    const externalRequests = requests.filter(
      url => !url.startsWith(`${BASE_URL}/`) && !url.startsWith('blob:') && !url.startsWith('data:')
    )
    const localRequests = requests.filter(url => url.startsWith(`${BASE_URL}/`))
    check(
      externalRequests.length === 0,
      '主页面运行期间没有任何外部网络请求（仅本地 origin）',
      JSON.stringify(externalRequests)
    )
    check(
      localRequests.some(url => url.endsWith('/third_party/phreeqc/phreeqc.wasm')),
      '浏览器确实从本地 origin 获取了 phreeqc.wasm',
      JSON.stringify(localRequests)
    )
    check(
      localRequests.some(url => url.endsWith('/third_party/phreeqc/phreeqc.dat')),
      'Worker 确实从本地 origin 获取了 phreeqc.dat',
      JSON.stringify(localRequests)
    )
    check(
      localRequests.some(url => /\/assets\/worker-.*\.js$/.test(url)),
      '浏览器加载了独立的 Worker 构建产物',
      JSON.stringify(localRequests.filter(url => url.includes('worker')))
    )

    // 截图：完整页面 + 展开原始证据卡
    await page.screenshot({ path: join(EVIDENCE_DIR, 'feasibility-desktop.png'), fullPage: true })
    await page.locator('#benchmark-acid-base details.fs-details > summary').click()
    await page.waitForTimeout(250)
    check(
      await page.locator('#benchmark-acid-base details.fs-details').evaluate(element => element.open === true),
      '点击可展开输入与原始输出（details 真实打开）'
    )
    check(
      await page
        .locator('#benchmark-acid-base .fs-code-block')
        .first()
        .textContent()
        .then(text => Boolean(text && text.includes('SOLUTION 1'))),
      '展开后界面展示真实 PHREEQC 输入文本'
    )
    await page.locator('#benchmark-acid-base').screenshot({ path: join(EVIDENCE_DIR, 'feasibility-detail.png') })

    // ---------- 2. 窄屏：布局与再次真实运行 ----------
    console.log('\n[移动端 390×844] 检查响应式与再次真实运行…')
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      // Chromium 的整页截图在“CSS 高度 × 缩放”超过约 16384 px 时会拼接错位；
      // 移动端整页约 1 万 CSS px，使用 1× 以保证保存的截图是单页真实布局。
      deviceScaleFactor: 1,
      isMobile: true,
      hasTouch: true,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai'
    })
    const mobilePage = await mobileContext.newPage()
    const mobileErrors = []
    mobilePage.on('pageerror', error => mobileErrors.push(error.message))
    await mobilePage.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await waitForDone(mobilePage)
    await mobilePage.evaluate(async () => {
      await document.fonts.ready
    })
    await mobilePage.waitForTimeout(350)
    const mobile = await readPageSnapshot(mobilePage)
    check(
      mobile.status === 'done' &&
        mobile.benchmarkCount === '3 / 3' &&
        mobile.cards.length === 3 &&
        mobile.cards.every(card => card.pass === 'true'),
      '移动端视口下独立重跑三组基准仍全部通过'
    )
    check(mobileErrors.length === 0, '移动端页面无未捕获异常', JSON.stringify(mobileErrors))
    check(
      mobile.documentScrollWidth <= mobile.viewportWidth + 1,
      '390 px 视口下页面无横向溢出',
      `scrollWidth=${mobile.documentScrollWidth}, innerWidth=${mobile.viewportWidth}`
    )
    await mobilePage.screenshot({ path: join(EVIDENCE_DIR, 'feasibility-mobile.png'), fullPage: true })
    await mobileContext.close()

    // ---------- 3. 失败路径：阻断 WASM 资源 ----------
    console.log('\n[错误态] 新上下文拦截 phreeqc.wasm，检查失败如实呈现…')
    const errorContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai'
    })
    let abortedWasm = 0
    await errorContext.route('**/third_party/phreeqc/phreeqc.wasm', async route => {
      abortedWasm += 1
      await route.abort('failed')
    })
    const errorPage = await errorContext.newPage()
    const errorPageErrors = []
    errorPage.on('pageerror', error => errorPageErrors.push(error.message))
    await errorPage.goto(PAGE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await errorPage.waitForSelector('[data-testid="fatal-error"]', { timeout: 30000 })
    await errorPage.evaluate(async () => {
      await document.fonts.ready
    })
    await errorPage.waitForTimeout(300)
    const errorState = await errorPage.evaluate(() => {
      const root = document.querySelector('[data-testid="feasibility-app"]')
      const fatal = document.querySelector('[data-testid="fatal-error"]')
      const exportButton = document.querySelector('[data-testid="export-evidence"]')
      return {
        status: root?.getAttribute('data-feasibility-status') ?? null,
        fatalText: fatal?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        exportDisabled: exportButton instanceof HTMLButtonElement ? exportButton.disabled : null,
        passingCards: document.querySelectorAll('article[data-benchmark-pass="true"]').length,
        resultsCards: document.querySelectorAll('article[data-benchmark-pass]').length,
        benchmarkText:
          document.querySelector('[data-testid="benchmark-count"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
        errorSuiteScore: document.querySelector('[data-testid="error-suite"]') !== null,
        rawNumberCards: [...document.querySelectorAll('[data-testid^="primary-"]')].map(
          element => element.textContent?.trim() ?? ''
        )
      }
    })
    await errorPage.screenshot({ path: join(EVIDENCE_DIR, 'feasibility-error-state.png'), fullPage: true })
    check(abortedWasm >= 1, '测试确实拦截了浏览器对 phreeqc.wasm 的请求', `abortedWasm=${abortedWasm}`)
    check(errorState.status === 'error', 'WASM 资源失败后页面进入 error 状态', `status=${errorState.status}`)
    check(
      normalize(errorState.fatalText).includes('RESOURCE_FAILED') &&
        normalize(errorState.fatalText).includes('内核没有完成初始化，本页没有可采信的化学结果。'),
      '错误区展示 RESOURCE_FAILED 与“不展示可采信结果”的说明',
      errorState.fatalText
    )
    check(errorState.exportDisabled === true, '错误态下导出按钮禁用')
    check(errorState.passingCards === 0 && errorState.resultsCards === 0, '错误态下没有渲染任何基准结果或通过标记')
    check(errorState.errorSuiteScore === false, '错误态下不展示错误探针通过结果')
    check(errorState.rawNumberCards.length === 0, '错误态下没有预填/估算的“实测”数值')
    check(
      errorPageErrors.length === 0,
      '错误态页面无未捕获异常（错误被 UI 捕获并呈现）',
      JSON.stringify(errorPageErrors)
    )
    await errorContext.close()

    // ---------- 4. 回归：原有实验台入口仍可正常打开 ----------
    console.log('\n[实验台回归] 打开 / 确认阶段 0 之前的实验台仍可用…')
    const labContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
      locale: 'zh-CN',
      timezoneId: 'Asia/Shanghai'
    })
    const labPage = await labContext.newPage()
    const labConsoleErrors = []
    const labPageErrors = []
    const labRequests = []
    labPage.on('console', message => {
      if (message.type() === 'error') labConsoleErrors.push(message.text())
    })
    labPage.on('pageerror', error => labPageErrors.push(error.message))
    labPage.on('request', request => labRequests.push(request.url()))
    await labPage.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded', timeout: 30000 })
    await labPage.waitForSelector('section[aria-label="实验台"]', { timeout: 30000 })
    await labPage.evaluate(async () => {
      await document.fonts.ready
    })
    await labPage.waitForTimeout(400)
    const lab = await labPage.evaluate(() => ({
      title: document.title,
      brand: document.querySelector('.brand')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      heading: document.querySelector('.bench-header h1')?.textContent?.replace(/\s+/g, ' ').trim() ?? null,
      benchVisible: document.querySelector('section[aria-label="实验台"]') !== null,
      navButtons: [...document.querySelectorAll('nav[aria-label="主导航"] button')].map(
        button => button.textContent?.replace(/\s+/g, ' ').trim() ?? ''
      ),
      shelfVisible: document.querySelector('.shelf') !== null
    }))
    await labPage.screenshot({ path: join(EVIDENCE_DIR, 'lab-still-open.png') })
    const labExternalRequests = labRequests.filter(
      url => !url.startsWith(`${BASE_URL}/`) && !url.startsWith('blob:') && !url.startsWith('data:')
    )
    check(lab.title === '实验台 · 化学实验室', '原有实验台 / 入口标题正确', lab.title)
    check(
      lab.benchVisible && Boolean(lab.brand?.includes('化学实验室')) && Boolean(lab.heading),
      '原有实验台品牌、标题与实验台区域已渲染',
      JSON.stringify(lab)
    )
    check(
      lab.navButtons.length === 4 &&
        ['实验台', '实验库', '我的实验', '数据与来源'].every(name => lab.navButtons.includes(name)),
      '原有实验台主导航四项齐全（含 v0.6.0 数据与来源入口）',
      JSON.stringify(lab.navButtons)
    )
    check(
      labPageErrors.length === 0 && labConsoleErrors.length === 0,
      '原有实验台打开期间无 pageerror 或 console.error',
      JSON.stringify({ labPageErrors, labConsoleErrors })
    )
    check(
      labExternalRequests.length === 0,
      '原有实验台打开期间没有任何外部网络请求',
      JSON.stringify(labExternalRequests)
    )
    await labContext.close()

    // ---------- 汇总写入 ----------
    const verifiedAt = new Date().toISOString()
    summary = {
      schema: VERIFICATION_SCHEMA,
      verifiedAt,
      environment: {
        browserVersion,
        browserExecutable: basename(browserPath),
        browserDriver: `playwright-core ${JSON.parse(readFileSync(join(WEB_DIR, 'node_modules', 'playwright-core', 'package.json'), 'utf8')).version}`,
        node: process.version,
        platform: `${process.platform} ${process.arch}`,
        previewBaseUrl: BASE_URL,
        evidenceDir: 'docs/evidence',
        timezone: 'Asia/Shanghai'
      },
      workerAndPage: {
        status: desktop.status,
        benchmarkCount: desktop.benchmarkCount,
        errorCount: desktop.errorCount,
        recoveryResult: desktop.recoveryResult,
        workerWallMs: evidence.workerWallMs,
        wasmInitMs: evidence.kernel.wasmInitMs,
        resourceFetchMs: evidence.kernel.resourceFetchMs,
        engineVersion: evidence.kernel.engineVersion,
        detectedVersion: evidence.kernel.detectedVersion,
        benchmarkRunMs: Object.fromEntries(evidence.benchmarks.map(result => [result.id, result.timing.runMs])),
        benchmarkTotalMs: Object.fromEntries(evidence.benchmarks.map(result => [result.id, result.timing.totalMs])),
        acidBasePh: acid?.ph,
        baritePrecipitateMol: barite?.equilibriumPhases?.Barite,
        carbonateGasCo2Mol: gas?.gas?.co2Mol,
        mobile: {
          documentScrollWidth: mobile.documentScrollWidth,
          viewportWidth: mobile.viewportWidth,
          documentHeight: mobile.documentHeight
        }
      },
      network: {
        localRequestCount: localRequests.length,
        localRequests,
        externalRequests,
        failedRequests
      },
      console: { mainConsoleErrors: consoleErrors, mainPageErrors: pageErrors, mobilePageErrors: mobileErrors },
      exportedEvidence: {
        file: 'docs/evidence/feasibility-browser-evidence.json',
        schema: evidence.schema,
        exportedAt: evidence.exportedAt,
        bytes: readFileSync(evidencePath).length,
        sha256: sha256(evidencePath),
        suggestedFilename: download.suggestedFilename()
      },
      errorState: {
        status: errorState.status,
        abortedWasm,
        exportDisabled: errorState.exportDisabled,
        passingCards: errorState.passingCards,
        resultsCards: errorState.resultsCards,
        message: normalize(errorState.fatalText).slice(0, 600)
      },
      labSmoke: {
        pageUrl: `${BASE_URL}/`,
        title: lab.title,
        brand: lab.brand,
        heading: lab.heading,
        benchVisible: lab.benchVisible,
        shelfVisible: lab.shelfVisible,
        navButtons: lab.navButtons,
        pageErrors: labPageErrors,
        consoleErrors: labConsoleErrors,
        externalRequests: labExternalRequests,
        screenshot: 'docs/evidence/lab-still-open.png'
      },
      screenshots: [
        'docs/evidence/feasibility-desktop.png',
        'docs/evidence/feasibility-detail.png',
        'docs/evidence/feasibility-mobile.png',
        'docs/evidence/feasibility-error-state.png',
        'docs/evidence/lab-still-open.png'
      ],
      checks,
      result: 'passed'
    }
    writeFileSync(
      join(EVIDENCE_DIR, 'feasibility-browser-verification.json'),
      `${JSON.stringify(summary, null, 2)}\n`,
      'utf8'
    )
    console.log(`\n全部 ${checks.length} 项浏览器检查通过。`)
    console.log(`已保存：${join(EVIDENCE_DIR, 'feasibility-browser-verification.json')}`)
    console.log(`已保存：${evidencePath}（${summary.exportedEvidence.bytes} bytes）`)
  } catch (error) {
    console.error(`\n[FAILED] ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
    if (server.output) console.error(`\n[vite preview 输出]\n${server.output.slice(-3000)}`)
    process.exitCode = 1
  } finally {
    if (browser) await browser.close().catch(() => {})
    await stopServer(server)
  }
}

await main()

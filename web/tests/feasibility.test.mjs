import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  ACCESSED,
  BENCHMARKS,
  ERROR_PROBES,
  RECOVERY_INPUT,
  REFERENCE_SOURCES,
  referenceAcidBasePh,
  referenceBaritePrecipitation,
  referenceCarbonateGas
} from '../src/feasibility/benchmarks.ts'
import { detectEmbeddedVersion, runBenchmarks, runErrorSuite } from '../src/feasibility/engine.ts'

const vendorUrl = new URL('../public/third_party/phreeqc/', import.meta.url)
const wasmBuffer = await readFile(new URL('phreeqc.wasm', vendorUrl))
const wasmBytes = new Uint8Array(wasmBuffer)
const databaseBuffer = await readFile(new URL('phreeqc.dat', vendorUrl))
const databaseText = databaseBuffer.toString('utf8')
const glue = await import(new URL('phreeqc.js', vendorUrl))
const factory = glue.default
const phreeqc = await factory({ wasmBinary: wasmBytes, print() {}, printErr() {} })

const SHA256 = {
  'phreeqc.js': '9A7A8DBBF0B5DC1E86FA352D49210FA8DFED111C167E842F62A949F433C91A63',
  'phreeqc.wasm': 'F942966FAFBB8DCDD73D65995CA2062D1D0E4A2436E187E859FCDA8C5CC3EC0B',
  'phreeqc.dat': '59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10',
  'LICENSE.npm-phreeqc.txt': '6C6D34AC3BDD1EECE4883178371356E7CFC37729D303E9FFB4D9E88AC645EF95',
  'NOTICE.txt': 'F5C97C1C0FEA8C27096D3E7B298A627264A71683DC2DEBB374D07BAAEA168B34'
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex').toUpperCase()
}

function near(actual, expected, tolerance, label) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${label}: actual ${actual}, expected ${expected}, tolerance ${tolerance}`
  )
}

test('vendor: binaries, database and licences match recorded SHA-256 and version', async () => {
  for (const [name, expected] of Object.entries(SHA256)) {
    const bytes = await readFile(new URL(name, vendorUrl))
    assert.equal(sha256(bytes), expected, `${name} hash`)
  }
  assert.equal(wasmBuffer.byteLength, 1757887)
  assert.equal(databaseBuffer.byteLength, 53211)
  assert.equal(detectEmbeddedVersion(wasmBytes), '3.8.6-17100')
  assert.match(databaseText, /phreeqc\.dat for calculating temperature and pressure dependence/i)
  assert.match(databaseText, /SOLUTION_MASTER_SPECIES/)
  const notice = await readFile(new URL('NOTICE.txt', vendorUrl), 'utf8')
  assert.match(notice, /GEOLOGICAL SURVEY/i)
  const npmLicense = await readFile(new URL('LICENSE.npm-phreeqc.txt', vendorUrl), 'utf8')
  assert.match(npmLicense, /MIT License/i)
})

test('reference models: independently computed values are reproducible', () => {
  assert.equal(ACCESSED, '2026-12-17')
  const acid = referenceAcidBasePh()
  near(acid, 5.625957372912866, 1e-12, 'acid-base reference pH')
  const barite = referenceBaritePrecipitation()
  near(barite.precipitateMol, 0.004989511911518299, 1e-15, 'Barite reference precipitate')
  near(barite.residualMol, 1.0488088481701516e-5, 1e-16, 'Barite residual')
  const gas = referenceCarbonateGas()
  near(gas.henryK0, 0.034061037478270446, 1e-15, 'freshwater Henry K0')
  near(gas.beta, 1.2000234752, 1e-9, 'gas partition beta')
  near(gas.gasMol, 0.05446973527613802, 1e-14, 'gas reference moles')
  near(gas.ph, 3.8547830108734598, 1e-13, 'gas reference pH')
  near(gas.co2MolPerKg + gas.hco3MolPerKg + gas.gasMol, 0.1, 1e-12, 'ideal reference carbon balance')
  for (const source of Object.values(REFERENCE_SOURCES)) {
    assert.match(source.url, /^https:\/\//)
    assert.equal(source.accessed, '2026-12-17')
  }
})

test('benchmark definitions: three cases with explicit conditions, sources and tolerances', () => {
  assert.deepEqual(
    BENCHMARKS.map(item => item.id),
    ['acid-base', 'precipitation', 'gas']
  )
  assert.deepEqual(
    BENCHMARKS.map(item => item.code),
    ['A', 'B', 'C']
  )
  for (const item of BENCHMARKS) {
    assert.match(item.input, /SELECTED_OUTPUT/)
    assert.match(item.input, /END/)
    assert.ok(item.conditions.length >= 4, `${item.id} conditions`)
    assert.ok(item.reference.ph.derivation.length > 20, `${item.id} pH derivation`)
    assert.equal(item.reference.ph.source.accessed, '2026-12-17')
    assert.ok(item.tolerance.phAbs > 0)
    if (item.focus !== 'ph') {
      assert.ok(item.reference.amount, `${item.id} amount reference`)
      assert.equal(item.tolerance.amountRelative, 0.05)
    }
    for (const species of item.species) assert.match(species.column, /^m_/)
  }
  assert.equal(BENCHMARKS[0].tolerance.phAbs, 0.1)
  assert.equal(BENCHMARKS[1].reference.amount.source.url, REFERENCE_SOURCES.iupacKsp.url)
  assert.equal(BENCHMARKS[2].reference.amount.source.url, REFERENCE_SOURCES.weiss.url)
})

test('kernel: all three benchmarks pass against independent reference models and satisfy balances', () => {
  const results = runBenchmarks(phreeqc, databaseText)
  const byId = Object.fromEntries(results.map(item => [item.id, item]))

  for (const result of results) {
    assert.equal(result.ok, true, `${result.id} ok: ${JSON.stringify(result.error)}`)
    assert.equal(result.pass, true, `${result.id} pass`)
    assert.equal(result.diagnostics.databaseReturnCode, 0)
    assert.equal(result.diagnostics.runReturnCode, 0)
    assert.ok(result.diagnostics.componentCount > 0)
    assert.ok(result.selectedOutput.rows.length >= 1)
    assert.ok(result.timing.databaseLoadMs >= 0)
    assert.ok(result.timing.runMs > 0)
    assert.ok(result.timing.totalMs >= result.timing.runMs)
    assert.ok(result.waterKg > 0.99 && result.waterKg < 1.01)
    assert.equal(result.targets.ph.pass, true)
    assert.ok(result.targets.ph.absoluteError <= result.targets.ph.tolerance)
  }

  // A: 弱酸铵盐
  const acid = byId['acid-base']
  near(acid.ph, 5.666039682804664, 1e-9, 'A measured pH')
  near(acid.targets.ph.reference, 5.625957372912866, 1e-12, 'A reference pH')
  near(acid.targets.ph.absoluteError, 0.04008231, 1e-8, 'A pH error')
  near(acid.totals['N(-3)'], 0.01, 1e-12, 'A total N(-3)')
  near(acid.totals.Cl, 0.01, 1e-12, 'A total Cl')
  assert.deepEqual(Object.keys(acid.totals).sort(), ['Cl', 'N(-3)'])
  assert.ok(
    'NH4+' in acid.molalities && 'NH3' in acid.molalities && 'H+' in acid.molalities && 'OH-' in acid.molalities
  )
  near(acid.molalities['NH4+'] + acid.molalities.NH3, acid.totals['N(-3)'], 1e-9, 'A nitrogen balance')
  near(
    acid.molalities['NH4+'] + acid.molalities['H+'],
    acid.totals.Cl + acid.molalities['OH-'],
    1e-8,
    'A charge balance'
  )

  // B: 重晶石沉淀
  const barite = byId.precipitation
  assert.equal(barite.targets.amount.pass, true)
  near(barite.targets.amount.measured, 0.00498095435421363, 1e-12, 'B precipitate')
  near(barite.targets.amount.reference, 0.004989511911518299, 1e-15, 'B reference precipitate')
  near(barite.targets.amount.relativeErrorPct, -0.171511, 1e-6, 'B relative error %')
  near(barite.ph, 6.966661048121973, 1e-9, 'B measured pH')
  near(barite.targets.ph.absoluteError, -0.033338952, 1e-8, 'B pH error')
  near(barite.totals.Ba + barite.equilibriumPhases.Barite, 0.005, 1e-9, 'B barium mass balance')
  near(barite.totals['S(6)'] + barite.equilibriumPhases.Barite, 0.005, 1e-9, 'B sulfate mass balance')
  near(barite.totals.Na, 0.01, 1e-8, 'B background Na')
  near(barite.totals.Cl, 0.01, 1e-8, 'B background Cl')
  near(barite.saturationIndices.Barite, 0, 1e-6, 'B Barite SI at equilibrium')
  near(barite.molalities['Ba+2'] + barite.molalities.BaSO4, barite.totals.Ba, 1e-9, 'B dissolved Ba species')
  assert.ok('SO4-2' in barite.molalities && 'H+' in barite.molalities && 'OH-' in barite.molalities)

  // C: 碳酸氢钠酸化 + CO2 顶空
  const gas = byId.gas
  assert.equal(gas.targets.amount.pass, true)
  near(gas.ph, 3.8323423715990566, 1e-9, 'C measured pH')
  near(gas.targets.ph.absoluteError, -0.022440639, 1e-8, 'C pH error')
  near(gas.targets.amount.measured, 0.055185909739518785, 1e-12, 'C headspace CO2')
  near(gas.targets.amount.reference, 0.05446973527613802, 1e-14, 'C reference headspace CO2')
  near(gas.targets.amount.relativeErrorPct, 1.314812, 1e-6, 'C relative error %')
  near(gas.gas.co2Mol, gas.targets.amount.measured, 1e-15, 'C g_CO2(g) equals primary amount')
  near(gas.gas.pressureAtm, 1.3401270248517982, 1e-9, 'C gas pressure')
  near(gas.gas.volumeL, 1, 1e-12, 'C gas volume')
  near(gas.totals['C(4)'] + gas.gas.co2Mol, 0.1, 2e-7, 'C carbon mass balance')
  near(gas.totals.Na, 0.1, 5e-6, 'C total Na')
  near(gas.totals.Cl, 0.1, 5e-6, 'C total Cl')
  assert.ok('CO2' in gas.molalities && 'HCO3-' in gas.molalities && 'CO3-2' in gas.molalities)
  near(gas.molalities['HCO3-'], 0.00017288464026090361, 1e-12, 'C bicarbonate')
  near(gas.molalities['CO3-2'], 1.126027703986553e-10, 1e-18, 'C carbonate')

  // 只把“通过容差”当作通过；误差数值本身必须保留在结果中供审查。
  assert.ok(Math.abs(acid.targets.ph.absoluteError) <= 0.1)
  assert.ok(Math.abs(barite.targets.ph.absoluteError) <= 0.1)
  assert.ok(Math.abs(gas.targets.ph.absoluteError) <= 0.1)
  assert.ok(barite.targets.amount.relativeErrorPct > -5 && barite.targets.amount.relativeErrorPct < 5)
  assert.ok(gas.targets.amount.relativeErrorPct > -5 && gas.targets.amount.relativeErrorPct < 5)
})

test('kernel: repeated runs return identical numbers (deterministic)', () => {
  const first = runBenchmarks(phreeqc, databaseText)
  const second = runBenchmarks(phreeqc, databaseText)
  for (let i = 0; i < first.length; i += 1) {
    assert.equal(second[i].id, first[i].id)
    assert.equal(second[i].ok, true)
    assert.equal(second[i].ph, first[i].ph)
    assert.equal(second[i].primary.value, first[i].primary.value)
    assert.deepEqual(second[i].totals, first[i].totals)
    assert.deepEqual(second[i].molalities, first[i].molalities)
  }
})

test('errors: probes map to stable codes, invalid database is rejected, worker session recovers', () => {
  assert.equal(ERROR_PROBES.length, 3)
  assert.match(RECOVERY_INPUT, /Na 0\.010/)
  assert.match(RECOVERY_INPUT, /Cl 0\.010/)
  const suite = runErrorSuite(phreeqc, databaseText)
  assert.equal(suite.passed, true)
  const byId = Object.fromEntries(suite.probes.map(probe => [probe.id, probe]))
  assert.deepEqual(Object.keys(byId).sort(), ['empty-input', 'invalid-database', 'unknown-element', 'unknown-phase'])
  assert.equal(byId['empty-input'].expectedCode, 'EMPTY_INPUT')
  assert.equal(byId['unknown-element'].expectedCode, 'INPUT_REJECTED')
  assert.equal(byId['unknown-phase'].expectedCode, 'ENGINE_EXCEPTION')
  assert.equal(byId['invalid-database'].expectedCode, 'DATABASE_REJECTED')
  for (const probe of suite.probes) {
    assert.equal(probe.passed, true, `${probe.id}: ${JSON.stringify(probe)}`)
    assert.equal(probe.outcome, 'rejected')
    assert.equal(probe.error.code, probe.expectedCode)
    assert.ok(probe.elapsedMs >= 0)
  }
  assert.match(byId['unknown-phase'].error.detail, /PHREEQC\/embind 抛出数值异常码 \d+/)
  assert.match(byId['invalid-database'].error.detail, /PHREEQC\/embind 抛出数值异常码 \d+/)
  assert.match(byId['unknown-element'].error.detail, /components=0/)
  assert.equal(suite.recovery.ok, true)
  assert.equal(suite.recovery.passed, true)
  near(suite.recovery.ph, 7, 0.1, 'recovery NaCl pH')

  // 异常之后同一模块仍然能继续运行三个基准，而不是只恢复一个简单输入。
  const after = runBenchmarks(phreeqc, databaseText)
  assert.ok(after.every(item => item.ok && item.pass))
})

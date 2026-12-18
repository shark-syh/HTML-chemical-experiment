// Compare: (1) native PHREEQC 3.8.8 build from D:\chem-stage\build-native\phreeqc.exe
// with the USGS v3.8.6 phreeqc.dat database (same DB as stage-0 WASM),
// against (2) stage-0 WASM reference values from docs/evidence/feasibility-browser-evidence.json.
// Run: node compare-native-wasm.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = 'D:/chem-stage/native-cv-2026-12-18';
const REPO = 'C:/Users/hw/Desktop/化学';
const evidence = JSON.parse(fs.readFileSync(`${REPO}/docs/evidence/feasibility-browser-evidence.json`, 'utf8'));

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').toUpperCase();
}

function parseSelected(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = lines[0].split('\t').map((s) => s.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split('\t').map((s) => s.trim());
    const row = {};
    const raw = {};
    header.forEach((h, i) => {
      const s = cells[i];
      const num = Number(s);
      raw[h] = s;
      row[h] = s !== '' && Number.isFinite(num) ? num : s;
    });
    row.__raw = raw;
    return row;
  });
  return { header, rows };
}

const CH = { A: 'A_acid_base', B: 'B_barite', C: 'C_carbonate_gas' };
const CODE = { 'acid-base': 'A', precipitation: 'B', gas: 'C' };

const MAP = {
  'acid-base': {
    totals: [['N(-3)', 'N(-3)'], ['Cl', 'Cl']],
    molalities: [['NH4+', 'm_NH4+'], ['NH3', 'm_NH3'], ['H+', 'm_H+'], ['OH-', 'm_OH-']],
    si: [],
    phases: [],
    gas: [],
  },
  precipitation: {
    totals: [['Ba', 'Ba'], ['S(6)', 'S(6)'], ['Na', 'Na'], ['Cl', 'Cl']],
    molalities: [['Ba+2', 'm_Ba+2'], ['SO4-2', 'm_SO4-2'], ['BaSO4', 'm_BaSO4'], ['H+', 'm_H+'], ['OH-', 'm_OH-']],
    si: [['Barite', 'si_Barite']],
    phases: [['Barite', 'Barite']],
    gas: [],
  },
  gas: {
    totals: [['C(4)', 'C(4)'], ['Na', 'Na'], ['Cl', 'Cl']],
    molalities: [['CO2', 'm_CO2'], ['HCO3-', 'm_HCO3-'], ['CO3-2', 'm_CO3-2'], ['H+', 'm_H+'], ['OH-', 'm_OH-']],
    si: [['CO2(g)', 'si_CO2(g)']],
    phases: [],
    gas: [['co2Mol', 'g_CO2(g)'], ['pressureAtm', 'pressure'], ['volumeL', 'volume']],
  },
};

function diffEntry(group, key, wasm, native, column) {
  const d = native - wasm;
  const abs = Math.abs(d);
  const rel = abs / Math.max(Math.abs(wasm), 1e-300);
  return { group, key, column, wasm, native, diff: d, absDiff: abs, relDiff: rel };
}

const out = {
  schema: 'native-phreeqc-cross-validation@1',
  generatedAt: new Date().toISOString(),
  native: {
    executable: 'D:/chem-stage/native-cv-2026-12-18/build-3.8.6/phreeqc-3.8.6.exe',
    sha256: sha256('D:/chem-stage/native-cv-2026-12-18/build-3.8.6/phreeqc-3.8.6.exe'),
    bytes: fs.statSync('D:/chem-stage/native-cv-2026-12-18/build-3.8.6/phreeqc-3.8.6.exe').size,
    selfReportedVersion: 'banner is * PHREEQC-@VERSION@ * and date @VER_DATE@ because the v3.8.6 git tag is the pre-distribution tree; tag/release is Version 3.8.6-17100 (Jan 7/8 2025)',
    builtFrom: 'D:/chem-stage/phreeqc-3.8.6-src/iphreeqc-3.8.6 (GitHub phreeqc-dev/iphreeqc tag v3.8.6, commit 47ce8e0adbad8f9dc67a9d977c339a611ba753eb, codeload archive, source date 2025-01-08)',
    builtFromEvidence: [
      'phreeqc-dev/iphreeqc tag v3.8.6 = 47ce8e0adbad8f9dc67a9d977c339a611ba753eb; release v3.8.6 body "Version 3.8.6: January 7, 2025"',
      'codeload tar.gz D:/chem-stage/wasm-build-2026-12-18/downloads/iphreeqc-v3.8.6-codeload.tar.gz, 22,157,161 B, SHA256 5813C9FB283FD09374C836D0C37F1C2914E4A600600658D3622AF00EDBF72202',
      'tag tree embeds placeholder strings @VERSION@/@VER_DATE@ (src/phreeqcpp/class_main.cpp:319,373); release notes state version/date strings are replaced only in the generated source distribution',
      'same tag has CMakeLists.txt (project(... VERSION 3.6.3) and configure.ac (AC_INIT 3.7.6-16410)) stale, confirming tag is not the generated distribution tree',
      'built with zig 0.13.0 c++ -target x86_64-windows-gnu -O2 -std=c++11 -DDOS -D_CONSOLE; see build-3.8.6 and D:/chem-stage/wasm-build-2026-12-18/src-build/sources-3.8.6.rsp',
      'same database file SHA256 59373961D648DFBF68A40744060C1D64F57ECBEC98F4F5FB89F3A1B4213CCD10 as repo web/public/third_party/phreeqc/phreeqc.dat and tag v3.8.6 database/phreeqc.dat',
      'git tag v3.8.6 source is the only official 3.8.6 source obtained; GitHub release asset phreeqc-3.8.6-17100.tar.gz (13,017,160 B) download timed out with 0 bytes (curl 28) and was not obtained',
    ],
    sourceVersionComparedToWasm: 'native=3.8.6 tag source; WASM prebuilt self-reports 3.8.6-17100 => same-version comparison (native banner placeholders; see notes)',
  },
  database: {
    file: 'D:/chem-stage/native-cv-2026-12-18/database/phreeqc.dat',
    source: 'copy of repo web/public/third_party/phreeqc/phreeqc.dat (USGS v3.8.6 tag)',
    sha256: sha256('D:/chem-stage/native-cv-2026-12-18/database/phreeqc.dat'),
    bytes: fs.statSync('D:/chem-stage/native-cv-2026-12-18/database/phreeqc.dat').size,
  },
  wasmReference: {
    evidenceFile: 'C:/Users/hw/Desktop/化学/docs/evidence/feasibility-browser-evidence.json',
    evidenceSha256: sha256('C:/Users/hw/Desktop/化学/docs/evidence/feasibility-browser-evidence.json'),
    engineVersion: evidence.kernel.engineVersion,
    wasmSha256: evidence.kernel.wasmSha256,
    exportedAt: evidence.exportedAt,
  },
  benchmarks: [],
};

let allPass = true;
for (const b of evidence.benchmarks) {
  const code = CODE[b.id];
  const name = CH[code];
  const defDir = `${ROOT}/outputs-386/${code}`;
  const hpDir = `${ROOT}/outputs-386-hp/${code}`;
  const def = parseSelected(`${defDir}/selected.out`);
  const hp = parseSelected(`${hpDir}/selected.out`);
  const pick = (parsed) => parsed.rows.find((r) => r.state === 'react') ?? parsed.rows[parsed.rows.length - 1];
  const defRow = pick(def);
  const hpRow = pick(hp);
  const m = MAP[b.id];

  const entries = [];
  entries.push(diffEntry('scalar', 'pH', b.ph, hpRow['pH'], 'pH'));
  entries.push(diffEntry('scalar', 'pe', b.pe, hpRow['pe'], 'pe'));
  entries.push(diffEntry('scalar', 'waterKg', b.waterKg, hpRow['mass_H2O'], 'mass_H2O'));
  for (const [k, col] of m.totals) entries.push(diffEntry('total', k, b.totals[k], hpRow[col], col));
  for (const [k, col] of m.molalities) entries.push(diffEntry('molality', k, b.molalities[k], hpRow[col], col));
  for (const [k, col] of m.si) entries.push(diffEntry('saturationIndex', k, b.saturationIndices[k], hpRow[col], col));
  for (const [k, col] of m.phases) entries.push(diffEntry('equilibriumPhaseMol', k, b.equilibriumPhases[k], hpRow[col], col));
  if (b.gas) for (const [k, col] of m.gas) entries.push(diffEntry('gas', k, b.gas[k], hpRow[col], col));

  // Default-precision run vs "-high_precision true" run.
  // IMPORTANT (verified in phreeqc-3.8.8-17347/src/read.cpp:5146-5158): "-high_precision true" not only
  // formats selected output with more digits, it also sets convergence_tolerance = 1e-12. So this is a
  // tighter-convergence variant (chemistry input otherwise unchanged), not purely a formatting change.
  // Checks whether the printed default value is the rounding of the tighter-converged value.
  function printedConsistency(hpVal, rawDefault) {
    if (typeof hpVal !== 'number' || !rawDefault) return null;
    const s = rawDefault.replace(/^[+-]/, '');
    const mant = s.split(/[eE]/)[0].replace('.', '').replace(/^0+/, '');
    const sig = mant.length || 1;
    const mm = s.match(/[eE]([+-]?\d+)$/);
    let exp;
    if (mm) exp = parseInt(mm[1], 10);
    else { const v = Math.abs(Number(rawDefault)); exp = v === 0 ? 0 : Math.floor(Math.log10(v)); }
    const tol = 0.5 * Math.pow(10, exp - sig + 1) * 1.0001;
    const dv = Number(rawDefault);
    return { column: null, defaultPrinted: dv, defaultRaw: rawDefault, highPrecision: hpVal, absDiff: Math.abs(hpVal - dv), roundingTol: tol, sigDigits: sig, consistent: Math.abs(hpVal - dv) <= tol };
  }
  const roundTrip = [];
  for (const [, col] of [['pH', 'pH'], ['pe', 'pe'], ['waterKg', 'mass_H2O'], ...m.totals.map(([a, c]) => [a, c]), ...m.molalities.map(([a, c]) => [a, c]), ...m.si.map(([a, c]) => [a, c]), ...m.phases.map(([a, c]) => [a, c]), ...m.gas.map(([a, c]) => [a, c])]) {
    const r = printedConsistency(hpRow[col], defRow.__raw[col]);
    if (r) { r.column = col; roundTrip.push(r); }
  }
  const roundTripMismatches = roundTrip.filter((r) => !r.consistent).map((r) => r.column);

  // Criteria mirroring stage-0 acceptance tolerances: pH abs <= 0.1; amount relative <= 5%.
  const phE = entries.find((e) => e.key === 'pH');
  const amountKey = b.id === 'precipitation' ? 'Barite' : b.id === 'gas' ? 'co2Mol' : null;
  const amountE = amountKey ? entries.find((e) => e.key === amountKey) : null;
  const phPass = Math.abs(phE.diff) <= 0.1;
  const amountPass = amountE ? Math.abs(amountE.relDiff) <= 0.05 : null;
  const pass = phPass && (amountPass === null || amountPass);
  if (!pass) allPass = false;

  out.benchmarks.push({
    id: b.id,
    code,
    inputFile: `${ROOT}/inputs/${name}.pqi`,
    inputSha256: sha256(`${ROOT}/inputs/${name}.pqi`),
    highPrecisionInputFile: `${ROOT}/inputs-hp/${name}.pqi`,
    highPrecisionModification: 'inserted "-high_precision true" as first option of SELECTED_OUTPUT 1. Per phreeqc-3.8.8-17347/src/read.cpp:5146-5158 this also sets convergence_tolerance=1e-12, so this run is a tighter-convergence variant used to read full-precision doubles; the exact stage-0 input was run separately in outputs-386/. Chemistry keywords unchanged.',
    highPrecisionInputSha256: sha256(`${ROOT}/inputs-hp/${name}.pqi`),
    nativeDefaultOutput: `${defDir}/${name}.out`,
    nativeDefaultSelected: `${defDir}/selected.out`,
    nativeHighPrecisionOutput: `${hpDir}/${name}.out`,
    nativeHighPrecisionSelected: `${hpDir}/selected.out`,
    nativeDefaultFinalRow: defRow,
    nativeHighPrecisionFinalRow: hpRow,
    wasm: {
      ph: b.ph, pe: b.pe, waterKg: b.waterKg, totals: b.totals, molalities: b.molalities,
      saturationIndices: b.saturationIndices, equilibriumPhases: b.equilibriumPhases, gas: b.gas ?? null,
    },
    comparisons: entries,
    defaultVsTighterConvergenceRun: {
      note: 'default-precision run vs "-high_precision true" run (which also tightens convergence_tolerance to 1e-12). "consistent" means the hp value rounds to the printed default value.',
      allConsistent: roundTrip.every((r) => r.consistent),
      inconsistentColumns: roundTripMismatches,
      rows: roundTrip,
    },
    nativeDefaultVsWasm: {
      note: 'exact-input native default run (printed values, limited digits) vs WASM reference; diffAbs computed from printed native value',
      rows: entries.map((e) => ({
        key: e.key, column: e.column, wasm: e.wasm, nativeDefaultPrinted: defRow[e.column],
        nativeDefaultRaw: defRow.__raw[e.column],
        absDiffPrinted: typeof defRow[e.column] === 'number' ? Math.abs(defRow[e.column] - e.wasm) : null,
      })),
    },
    acceptanceAgainstWasmReference: {
      phAbsDiff: Math.abs(phE.diff), phToleranceAbs: 0.1, phPass,
      amountKey, amountAbsDiff: amountE ? amountE.absDiff : null, amountRelDiff: amountE ? amountE.relDiff : null,
      amountToleranceRel: 0.05, amountPass,
      pass,
    },
  });
}
out.allWithinStage0Tolerance = allPass;
const outFile = `${ROOT}/native386-vs-wasm-comparison.json`;
fs.writeFileSync(outFile, JSON.stringify(out, null, 2) + '\n', 'utf8');
console.log('wrote', outFile);
for (const b of out.benchmarks) {
  console.log(`\n== ${b.code} ${b.id} pass=${b.acceptanceAgainstWasmReference.pass} defaultVsTighterConvergence=${JSON.stringify(b.defaultVsTighterConvergenceRun.inconsistentColumns)}`);
  for (const e of b.comparisons) {
    const native = e.native;
    const wasm = e.wasm;
    const fmt = (v) => (Math.abs(v) > 0 && (Math.abs(v) < 1e-4 || Math.abs(v) >= 1e4) ? v.toExponential(12) : v.toFixed(12));
    console.log(`  ${e.group.padEnd(16)} ${e.key.padEnd(10)} wasm=${fmt(wasm)} native=${fmt(native)} absDiff=${e.absDiff.toExponential(3)} relDiff=${e.relDiff.toExponential(3)}`);
  }
}
console.log('\nALL WITHIN STAGE-0 TOLERANCE:', allPass);

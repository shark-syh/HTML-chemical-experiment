// Direct comparison: native PHREEQC 3.8.6 (rebuilt from tag v3.8.6) vs native PHREEQC 3.8.8
// (previously built from phreeqc-3.8.8-17347 release source), both with the same phreeqc.dat,
// both run with -high_precision true. Run: node compare-native-versions.mjs
import fs from 'node:fs';
const ROOT = 'D:/chem-stage/native-cv-2026-12-18';
function parseSelected(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const header = lines[0].split('\t').map((s) => s.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = line.split('\t').map((s) => s.trim());
    const row = {};
    header.forEach((h, i) => { const s = cells[i]; const n = Number(s); row[h] = s !== '' && Number.isFinite(n) ? n : s; });
    return row;
  });
  return { header, rows };
}
const out = { schema: 'native-386-vs-native-388@1', generatedAt: new Date().toISOString(), cases: [] };
for (const code of ['A', 'B', 'C']) {
  const p386 = parseSelected(`${ROOT}/outputs-386-hp/${code}/selected.out`);
  const p388 = parseSelected(`${ROOT}/outputs-hp/${code}/selected.out`);
  const pick = (p) => p.rows.find((r) => r.state === 'react') ?? p.rows[p.rows.length - 1];
  const r386 = pick(p386), r388 = pick(p388);
  // align by column position
  const rows = [];
  p386.header.forEach((h, i) => {
    const a = r386[h], b = r388[p388.header[i]];
    if (typeof a === 'number' && typeof b === 'number') {
      const d = a - b;
      rows.push({ column: h, native386: a, native388: b, absDiff: Math.abs(d), relDiff: Math.abs(d) / Math.max(Math.abs(b), 1e-300) });
    }
  });
  out.cases.push({ code, rows, maxAbsDiff: Math.max(...rows.map((r) => r.absDiff)), maxRelDiff: Math.max(...rows.map((r) => r.relDiff)) });
}
fs.writeFileSync(`${ROOT}/native386-vs-native388-comparison.json`, JSON.stringify(out, null, 2) + '\n');
for (const c of out.cases) {
  console.log(`== ${c.code} maxAbs=${c.maxAbsDiff.toExponential(3)} maxRel=${c.maxRelDiff.toExponential(3)}`);
  const keys = ['pH', 'pe', 'g_CO2(g)', 'Barite', 'pressure'];
  for (const r of c.rows) if (keys.some((k) => r.column === k || r.column.startsWith(k))) console.log(`   ${r.column.padEnd(14)} 386=${r.native386} 388=${r.native388} abs=${r.absDiff.toExponential(3)} rel=${r.relDiff.toExponential(3)}`);
}

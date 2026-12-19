# 阶段 2 反应规则与可复现计算：模型、结果语义与验证（v0.7.0 交付；v0.8.0 接入）

本文件记录 **阶段 2「反应规则与可复现计算」** 的交付内容：9 条定量反应规则、4 类结果状态、守恒审计、模型边界、与阶段 0 基准的对照以及验证结果。配套阅读：[开发计划](开发计划.md)、[开发状态](../开发状态.md)、[阶段 1 数据模型](DATA_MODEL.md)、[阶段 0 PHREEQC 可行性报告](PHREEQC_FEASIBILITY.md)、[数据来源与许可](DATA_SOURCES.md)。

> **一句话结论**：在 25 °C、1 bar 的有限条件下，领域服务 `web/src/chemistry/` 能用已登记的数据与 PHREEQC WebAssembly 内核，对 **9 条已审核反应规则** 给出可复现的定量结果，并把 **7 条标为 `verified`、2 条标为 `estimated`**；另有显式的 `no-reaction`、`outside-model`、`invalid-input` 判定。**v0.7.0 交付时只做了独立领域服务，没有接入界面；v0.8.0 阶段 3 已通过浏览器 Worker 将其接入主实验台、观察区与保存流程，并限定 `supportedGuides`，详见 §13。** 下文 §1–§12 保留了阶段 2 的历史交付与验证记录；当前界面接入状态以 §13 与 [开发状态](../开发状态.md) 为准。

## 1. 入口、文件与命令

| 路径 | 作用 |
| --- | --- |
| `web/src/chemistry/types.ts` | 阶段 2 内部类型：`ReactionRule`、`CalculationRequest`、`ChemistryKernel`、`KernelElementKey` 等 |
| `web/src/chemistry/stage2Data.ts` | 阶段 2 追加数据：来源 `usgs-phreeqc-3`、试剂 `nh4cl`（氯化铵）与 `bacl2`（氯化钡）、模型边界 `v1-equilibrium-0.7.0`；导出 `stage2Registry`（= 阶段 1 注册表 + 上述追加项）与边界/输入常量 |
| `web/src/chemistry/rules.ts` | 规则表：9 条 `reactionRules`、10 个单一溶质 `nonReactingSingles`、12 对 `inertPairs`、9 个 `explicitOutsideCombinations`；查找函数 `findRuleFor`、`findNoReaction`、`findExplicitOutside` |
| `web/src/chemistry/kernelInput.ts` | 把「规则 + 归一化加入量 + 水量」翻译为确定性的 PHREEQC 输入（`buildKernelInput`）；分析组分映射与输入范围校验在此 |
| `web/src/chemistry/calculate.ts` | `calculate(request, kernel)` 主入口：参数校验 → 规则/无反应/范围分类 → 组装输入 → 调内核 → 抽取数量 → 元素/电荷守恒审计 → 契约校验；`KernelCalculationError`、`ConservationAuditError` |
| `web/src/chemistry/index.ts` | 阶段 2 公开导出（`export *` 上述模块） |
| `web/tests/helpers/phreeqc-kernel.mjs` | Node 侧 `ChemistryKernel` 适配器：加载 `web/public/third_party/phreeqc/` 的 WASM 与 `phreeqc.dat`，每实例最多运行 10 次后重建 |
| `web/tests/chemistry.test.mjs` | 阶段 2 单元/回归测试（9 项） |
| `web/scripts/verify-chemistry.mjs` | 独立核验脚本（118 项检查）：真实内核端到端、独立守恒复算、基准对照、状态标注、失败路径、可复现性 |
| `web/src/benchModel.ts` | **v0.8.0**：实验台记录 → `CalculationRequest` 的纯映射、观察区指标读取与请求键 |
| `web/src/useBenchCalculation.ts` | **v0.8.0**：React Hook，管理 Worker、请求序号、过期响应过滤与 `idle/pending/ready/error` |
| `web/src/chemistry/chemistryWorker.ts`、`workerMessages.ts` | **v0.8.0**：浏览器 module Worker，用同源资产加载 PHREEQC 并调用 `calculate()`；请求/响应契约 |
| `web/src/CalculationPanel.tsx`、`calculation.css` | **v0.8.0**：定量计算面板，按状态门控展示结果、依据与守恒 |
| `web/tests/storage.test.mjs` | **v0.8.0**：4 项存档/兼容测试 |
| `web/scripts/verify-stage3.mjs` | **v0.8.0**：381 项阶段 3 E2E（真实浏览器 Worker、各状态、存档、失败与移动端） |

命令（在 `web/` 下）：

```powershell
npm.cmd run test:chemistry        # 9 项测试
npm.cmd run verify:chemistry      # 118 项独立核验；可加 -- --json <输出文件>
npm.cmd test                      # 全仓测试（v0.8.0 为 62 项，含本阶段 9 项）
npm.cmd run build                 # 生成产物；随后：
npm.cmd run verify:stage3         # 381 项浏览器 E2E（v0.8.0）
```

**截至 v0.7.0 交付时**，本阶段是独立领域服务，没有接入界面；当时 `App.tsx` 未导入 `src/chemistry`，`vite build` 产物无计算 chunk，数据面板只展示阶段 1 登记与记账。这些是历史事实，**v0.8.0 已改变**：主实验台与 Worker 已接入，数据面板同步到 `stage2Registry`；见 §13。

## 2. 调用契约

```ts
import { calculate, stage2Registry } from './src/chemistry/index.ts'

const result = await calculate(
  {
    experimentId: 'my-run',
    createdAt: '2026-12-18T00:00:00.000Z',
    additions: [
      { reagentId: 'hcl', amount: { value: 0.1, unit: 'mol' } },
      { reagentId: 'naoh', amount: { value: 0.05, unit: 'mol' } }
    ],
    // 可选：waterMass（默认 1 kg，范围 0.01–5 kg）、temperature（必须 298.15 K）、pressure（必须 1 bar）
  },
  kernel // 实现 { run(input): Promise<KernelRun> }；Node 侧用 tests/helpers/phreeqc-kernel.mjs
)
```

- `additions` 是**向一定质量的水中加入指定物质的量（mol）的已登记试剂**；同一试剂多次加入先合并。单位必须是 `mol`；非正、非有限、未登记试剂、`h2o` 作溶质均返回 `invalid-input`。
- `calculate()` 返回值直接通过 `validateCalculationResult(result)`（阶段 1 域契约），`verify:chemistry` 对每条规则都断言 0 问题。
- `calculator` 不缓存，也不保留跨调用状态；相同输入 + 相同内核版本 → 逐字段相同（除诊断里的 `runMs` 计时文本）。

## 3. 模型边界与默认条件（`v1-equilibrium-0.7.0` @ `1.0.0`）

全部来自 `stage2Data.ts` 的 `equilibriumBoundary` 与 `kernelInput.ts` 的输入校验：

- **温度 / 压力**：只支持 **25 °C（298.15 K）、1 bar**；不等于该条件返回 `outside-model`，不做温度/压力外推或插值。
- **水与溶质**：水量 0.01–5 kg（默认 1 kg）；溶质种类 ≤ 2 种；总试剂质量摩尔浓度 ≤ 0.5 mol/kg 水。
- **离子强度**：非沉淀规则按分析组分的离子强度须 ≤ 0.5 mol/kg 水；沉淀规则每种反应物质量摩尔浓度 ≤ 0.1 mol/kg 水（沉淀消耗离子，反应后强度低于投料估算）。
- **内核**：PHREEQC 3（IPhreeqc 3.8.6-17100）WASM 预构建（npm `phreeqc@0.1.0-alpha.1`）+ `phreeqc.dat`；SOLUTION 以 `units mol/kgw`、`temp 25`、`pH 7 charge`、`-pressure 0.986923 atm`（= 1 bar）求解；溶液用 Davies 活度系数，水活度由模型计算。
- **平衡模型**：只求平衡终态；没有动力学、速率、时间进程；不模拟蒸发、开放体系气体交换、溶解热或混合体积变化；不按体积摩尔浓度换算。
- **固相**：`precipitation-bacl2-h2so4` 用 `EQUILIBRIUM_PHASES` 的 `Barite`，`precipitation-cacl2-na2co3` 用 `Calcite`；初始 0 mol，只允许从过饱和溶液析出，不模拟预存固相溶解。
- **气相**：产气规则用 1.000 L 定容顶空（初始 CO₂(g)=0 mol）描述封闭容器；只有 CO₂(g)，不含 NH₃(g) 等其它气相；其余固相/气体或开放体系不在范围。
- **数据库覆盖**：`phreeqc.dat` 不含 Ag⁺/AgCl(s)、Cu(OH)₂(s) 与乙酸盐物种；元素表也不含 Fe。因此含银、铜沉淀、乙酸、Fe 的体系都返回 `outside-model`。
- **审计元素**：只审计除 H、O 以外的骨架元素（Na、Cl、K、Ca、Ba、S、C、N 等，按规则实际出现）；H、O 由试剂化学式、水的自偶电离与平衡方程保证，不单列账目。

## 4. 规则表

9 条规则的 `id` 稳定，`family` 属于边界的 4 个族：`acid-base`、`carbonate-gas`、`precipitation`、`salt-hydrolysis`。下表为标准输入（25 °C、1 bar、1 kg 水）下的结果摘要，数值摘自 `verify:chemistry` 的 118 项运行（完整精度见 `docs/evidence/stage2-verify-chemistry-2026-12-18.json`）。

| 规则 id | 反应 | 标准加入量（mol） | 状态 | 主要结果（mol，pH 除外） |
| --- | --- | --- | --- | --- |
| `neutralization-hcl-naoh` | HCl + NaOH | HCl 0.10；NaOH 0.05 | verified/high | pH 1.392614；剩余强酸 0.05；n(H⁺) 0.049038 |
| `neutralization-hcl-koh` | HCl + KOH | HCl 0.05；KOH 0.05 | verified/high | pH 6.989175；剩余强酸/强碱均为 0；n(H⁺)≈n(OH⁻)≈1.2×10⁻⁷ |
| `neutralization-nh4cl-naoh` | NH₄Cl + NaOH | NH₄Cl 0.10；NaOH 0.05 | verified/high | pH 9.381719；n(NH₄⁺) 0.050032；n(NH₃) 0.049968；消耗 NH₄⁺ 0.049968 |
| `gas-hcl-na2co3` | Na₂CO₃ + 2HCl | Na₂CO₃ 0.10；HCl 0.20 | verified/high | pH 3.822277；CO₂(g) 0.055556；CO₂(aq) 0.044176；HCO₃⁻ 0.000179 |
| `gas-hcl-nahco3` | NaHCO₃ + HCl | NaHCO₃ 0.10；HCl 0.10 | verified/high | pH 3.832342；CO₂(g) 0.055186；CO₂(aq) 0.044559；HCO₃⁻ 0.000173 |
| `precipitation-bacl2-h2so4` | BaCl₂ + H₂SO₄ | BaCl₂ 0.10；H₂SO₄ 0.10 | verified/high | pH 0.810297；BaSO₄(s) 0.099892；Ba²⁺ 0.000108；SO₄²⁻ 0.000016；HSO₄⁻ 0.000092 |
| `hydrolysis-nh4cl` | NH₄⁺ 水解 | NH₄Cl 0.010 | verified/high | pH 5.666040；NH₄⁺ 0.009998；NH₃ 2.364×10⁻⁶；H⁺ 2.362×10⁻⁶；水解分数 2.364×10⁻⁴ |
| `precipitation-cacl2-na2co3` | CaCl₂ + Na₂CO₃ | CaCl₂ 0.10；Na₂CO₃ 0.10 | **estimated/medium** | pH 9.968778；CaCO₃(s) 0.099734；Ca²⁺ 0.000266；CO₃²⁻ 0.000128；HCO₃⁻ 0.000122 |
| `hydrolysis-na2co3` | CO₃²⁻ 水解 | Na₂CO₃ 0.10 | **estimated/medium** | pH 11.374632；CO₃²⁻ 0.096465；HCO₃⁻ 0.003273；OH⁻ 0.003535；已质子化分数 0.032727 |

**no-reaction（不调用内核、不给数值）**

- 单一溶质 10 个：`hcl`、`naoh`、`koh`、`h2so4`、`cuso4`、`nacl`、`kcl`、`cacl2`、`agno3`、`bacl2`（各自单独溶于水时，在模型范围内不给出可观察反应；不代表该溶质在任何条件下都不反应）。
- 惰性混合 12 对：`nacl+kcl`、`nacl+hcl`、`nacl+naoh`、`nacl+koh`、`kcl+hcl`、`kcl+naoh`、`kcl+koh`、`nacl+bacl2`、`kcl+bacl2`、`hcl+bacl2`、`naoh+bacl2`、`koh+bacl2`（同离子、可溶强电解质或强碱与可溶性钡盐；在登记条件下不生成沉淀或气体，也没有已登记的其它反应）。

**explicit outside-model（9 个组合，不给数值、不断言“不反应”）**：AgNO₃ 与 NaCl/KCl/HCl、CuSO₄ 与 NaOH/KOH、乙酸与 NaOH/KOH、H₂SO₄ 与 NaOH/KOH 等 —— 原因分别是 `phreeqc.dat` 无 Ag⁺/AgCl(s)、无 Cu(OH)₂(s)、无乙酸盐物种，以及 H₂SO₄ 二级电离/Na₂SO₄ 平衡尚未登记规则。未登记的任意其它组合同样返回 `outside-model`，不回退为“不反应”。

## 5. 四类结果状态与证据语义

结果以阶段 1 契约 `CalculationResult`（`web/src/domain/contracts.ts`）返回，`status` 取值：

| status | 何时 | 数值/证据 | confidence | model 边界 | 备注 |
| --- | --- | --- | --- | --- | --- |
| `verified` | 规则 `status='verified'` 且守恒审计通过、契约通过 | 各量 `evidence='computed'`；pH 带 `tolerance` 0.10（`PH_TOLERANCE`）；summary 以“已核验”开头 | `high` | `v1-equilibrium-0.7.0`@1.0.0，engine `phreeqc-wasm`，engineVersion `3.8.6-17100`，dataVersion `0.7.0` | 表示“在模型边界内、规则/数据有审核覆盖且守恒与契约通过”，**不等于实验测量或教师审核** |
| `estimated` | 规则 `status='estimated'`，守恒/契约通过 | 各量 `evidence='estimated'`；不确定度为 `not-quantified`（附注“估算，非定量不确定度”）；assumptions / limitations 非空；summary 含“估算” | `medium` | 同上 | 对应 `precipitation-cacl2-na2co3`、`hydrolysis-na2co3` |
| `no-reaction` | 10 个单一溶质 / 12 对惰性混合 | `quantities=[]`、`conservation=null`；不调用内核（diagnostics 含 `kernel: not invoked`） | `null` | `v1-qualitative-bench`@1.0.0，engine `rule-registry`，engineVersion `null` | 不是定量预测，断言仅为“在登记条件下无已登记反应” |
| `outside-model` | 组合未登记、存在显式排除、或条件/范围超出边界（温度≠298.15 K、压力≠1 bar、水量越界、浓度/离子强度超限等） | `quantities` 只有占位 `quantitative-result`，value `null`、evidence `unavailable`；不调用内核；limitations 说明原因 | `null` | `v1-equilibrium-0.7.0`，engineVersion `null` | 摘要以“超出模型范围（outside-model）：”开头并明示“不能据此断言‘不反应’” |
| `invalid-input` | 请求结构不合法：未登记试剂、单位不是 mol、零/负/非有限投料、`h2o` 作溶质等 | 同上，占位且为 null；不调用内核；summary/limitations 指明具体原因 | `null` | 同上 | 例如“未登记试剂”“单位为 mol” |

所有结果都带：`conditions`（temperature 298.15 K、pressure 1 bar、waterMass、totals）、`model`（boundaryId/boundaryVersion/engine/engineVersion/dataVersion）、`assumptions`、`limitations`、`citations`、`diagnostics`（含内核版本/组件数等）。pH 定义为 −log₁₀ a(H⁺)；`CO₂(aq)` 等价于 `phreeqc.dat` 的 `CO2` 物种（H₂CO₃*，含溶解 CO₂ 与 H₂CO₃）；`BaSO₄(s)`/`CaCO₃(s)` 分别对应数据库物相 `Barite`/`Calcite`。

## 6. 守恒审计与独立复算

`calculate()` 在返回 `verified`/`estimated` 之前必须通过 `conservation` 审计（`conservation.passes === true`），否则抛 `ConservationAuditError`，不输出数值：

- **元素账**（除 H、O 外的骨架元素）：`before` = 加入试剂的化学式计量 × 投料量；`after` = 水相元素总量（内核 `totals` 列 × 实际水质量）+ 生成的固相（按化学计量组成）+ 气相 CO₂（以 C 计）。绝对容差 **1e-7 mol**（`CONSERVATION_TOLERANCE_MOL`；兼顾内核约 10⁻⁹ mol 的求解/打印舍入）。
- **电荷账**：`before` 为各登记试剂净电荷（均为 0）；`after` 取内核电荷平衡残差 `charge(eq) × 实际水质量`（以 mol 电荷计）；`|after| ≤ 1e-7 mol` 电荷。`verify:chemistry` 的独立检查确认 `|before| ≤ 1e-12`、`|after| ≤ 1e-7`。
- **质量/电荷守恒的关系**：元素账 + 电荷账分别审计，均通过才可 `verified`/`estimated`；`no-reaction` / `outside-model` / `invalid-input` 不给出守恒账（`conservation: null`）。

**独立核验不复用域层守恒函数**：`verify-chemistry.mjs` 另按每条规则的化学式手算加料前元素总量、逐元素与 `result.conservation` 比对，并按报告的各物种量独立加和做物料闭合检查。其中碳酸根体系未单列的络合物（如 NaHCO₃、NaCO₃⁻、CaHCO₃⁺、CaCO₃(aq)）使“游离物种之和”比总碳少 1.6×10⁻⁵–2.6×10⁻⁴ mol；脚本对碳加和允许 ≤ 0.5% 的残差并在输出中注明，N、Ba、Ca、S 等闭合仍 ≤ 3×10⁻⁷ mol 或更小。**这是模型的诚实边界**：结果只报告自由离子与指定固相/气相，不把络合物说成逐物种全闭。

## 7. 与阶段 0 基准的对照

阶段 0 的三组基准记录在 `registry.benchmarks`（`benchmarks.ts`），实测值来自浏览器内证实测并经 `stage0-kernel-passed` 标记。规则层可复现其中两组：

| 基准 | 规则 | pH 对照 | 物质的量对照 | 结论 |
| --- | --- | --- | --- | --- |
| A 弱酸盐水解（0.010 mol NH₄Cl / 1 kg 水） | `hydrolysis-nh4cl` | 规则 5.666040；参考模型 5.625957（\|Δ\|=0.0401 ≤ 0.10）；阶段 0 实测 5.666039682804664（\|Δ\|=2.8×10⁻⁸） | NH₄⁺ 0.009998、NH₃ 2.364×10⁻⁶、H⁺ 2.362×10⁻⁶；对参考模型相对差 0.000025% / 0.105% / 0.165%，对实测差 < 1×10⁻⁵% | 通过（≤0.10 pH；≤5%） |
| C NaHCO₃ 酸化（0.100 mol NaHCO₃ + 0.100 mol HCl，顶空 1.000 L） | `gas-hcl-nahco3` | 规则 3.832342；参考模型 3.854783（\|Δ\|=0.0224 ≤ 0.10）；实测 3.8323423715990566（\|Δ\|=3.9×10⁻¹¹） | CO₂(g) 0.055186（对参考 1.31%、对实测 4.9×10⁻⁹%）；CO₂(aq) 0.044559（对参考 1.83%、对实测 1.6×10⁻⁴%） | 通过（≤0.10 pH；≤5%） |
| 第二阶段路线：Na₂CO₃ 0.100 mol + HCl 0.200 mol（总无机碳 0.1 mol、Na⁺ 0.2、Cl⁻ 0.2） | `gas-hcl-na2co3` | 与 NaHCO₃ 规则终态 pH 差 0.0101 | CO₂(g) 0.055556，与 NaHCO₃ 路线相对差 0.67% | 同族终态落在基准 C 容差内（背景 NaCl 浓度不同，仅作族内一致性） |
| B 重晶石沉淀（0.005 mol Ba²⁺ + 0.005 mol SO₄²⁻，含 NaCl 介质） | **不在规则层复现** | — | — | 介质含 Na₂SO₄，未登记为试剂；`na2so4` 不是注册试剂，任何规则也不以其为反应物。基准 B 仅在阶段 0 内核层验证（pH 6.9667、Barite 0.00498095 mol）；`precipitation-bacl2-h2so4` 的 Barite 常数与 B 同源 |

此外 `verify:chemistry` 核对了：基准 A/C 的量值同时与 `docs/evidence/feasibility-browser-evidence.json` 的 `targets`、`molalities.CO2` 一致（≤1e-12）；基准记录仍全部是 `stage0-kernel-passed`；三条记录的 `validation.status` 未被改动。

**口径提醒**：参考模型是阶段 0 的独立理想近似，不是内核反推；实测值是浏览器内 25 °C 的模型输出，不是湿实验数据。基准 A/C 之外的 `verified` 规则（强酸强碱中和、NH₄Cl+NaOH、BaCl₂+H₂SO₄）没有同浓度直接基准，其“verified”表示数据/规则/内核在边界内自洽并通过守恒与契约，不声称与理想近似一致或与实验测量一致。

## 8. 估算（estimated）与 `verified` 的边界

两条估算规则的理由（详见 `rules.ts` 中各自的 `limitations` 与边界 `limitations`）：

1. **`precipitation-cacl2-na2co3`（CaCO₃ 沉淀）**：`phreeqc.dat` 的 `Calcite` 常数对应的 Ksp 约 3.3×10⁻⁹ 量级，与 OpenStax 登记的表值 8.7×10⁻⁹ 不一致；真实体系还涉及方解石/文石/球霰石多晶型、过饱和与动力学。因此只给 `estimated` 沉淀量与 pH（CaCO₃(s) ≈ 0.0997 mol），不标 `verified`。
2. **`hydrolysis-na2co3`（Na₂CO₃ 水解）**：在 0.1 mol/kg 投料下离子强度约 0.3 mol/kg，没有直接基准；`phreeqc.dat` 的 NaCO₃⁻/NaHCO₃ 络合与 Davies 活度模型在此浓度下不确定，且络合物未单独报告。因此只给 `estimated`（pH ≈ 11.37、已质子化分数 ≈ 3.27%）。

其余 7 条 `verified` 规则在边界内使用同一内核与审核过的常数/规则；其中 `neutralization-hcl-naoh` 的标准输入处于较高离子强度（I≈0.15），与理想近似可有超过 0.1 pH 的偏差 —— 这是模型输出，不宣称实验精度。`no-reaction`/`outside-model` 永远不给出数值，也不得被界面或文档改写成“已确认不反应/已确认生成某产物”。

## 9. 内核生命周期与失败路径

- **生命周期**：阶段 2 实测同一个 PHREEQC WASM 实例每运行一次都加载数据库并占用内存，连续约 20 次后在 `loadDatabaseString` 以 Aborted(OOM) 失败（第 21 次）。因此 Node 适配器 `tests/helpers/phreeqc-kernel.mjs` 每 `MAX_RUNS_PER_INSTANCE = 10` 次运行后丢弃旧实例并重建（保留一半余量）；`verify:chemistry` 用同一内核对象连续 12 次运行断言仍成功，测试与验证脚本的全部调用共用适配器。**v0.8.0 的浏览器 Worker 已按同样策略实现**：`chemistryWorker.ts` 每实例运行满 10 次后释放并从同源资产重建，响应 `diagnostics` 保留 `worker runsOnInstance`；参见 §13。
- **失败路径**：内核返回 `ok=false`、抛出异常、或结果行缺失时，`calculate()` 抛 `KernelCalculationError`（不返回部分结果、不降级为估算或 `outside-model`）；守恒审计未通过抛 `ConservationAuditError`；`verified`/`estimated` 结果若未通过 `validateCalculationResult` 属于实现缺陷（测试与 `verify:chemistry` 都断言 0 问题）。错误信息包含原因与规则 id，便于复现与排查。
- **输入/构建**：`buildKernelInput` 对不在映射表中的分析组分抛 `UnsupportedAnalyteError`；输入范围校验在规则匹配之后、调用内核之前，因此超限输入不消耗内核运行次数。

## 10. 验证记录（2026-12-18，v0.7.0 最终运行）

环境：Windows 11、Node.js v26.7.0、npm 11.19.0、Vite 8.4.4。以下均在最终代码上执行：

| 命令 | 结果 | 证据 |
| --- | --- | --- |
| `npm run test:chemistry` | **9 pass / 0 fail** | `docs/evidence/stage2-chemistry-tests-2026-12-18.txt` |
| `npm test` | **58 pass / 0 fail**（含本轮新增 9 项） | `docs/evidence/stage2-full-test-2026-12-18.txt` |
| `npm run verify:chemistry` | **118 / 118 通过**；9 条规则真实内核端到端、独立守恒复算、基准 A/C 对照、状态标注、5 类失败路径、可复现性 | `docs/evidence/stage2-verify-chemistry-2026-12-18.txt` / `.json` |
| `npm run verify:data` | **123 / 123 通过**（阶段 1 数据层回归；基表未改） | `docs/evidence/stage2-verify-data-2026-12-18.log` |
| `npx tsc -b` | exit 0 | `docs/evidence/stage2-typecheck-2026-12-18.log` |
| `npm run build` | exit 0；Vite 1.31 s；main JS 226.93 kB、main CSS 52.79 kB（与 v0.6.0 相同，无新计算 chunk） | `docs/evidence/stage2-build-2026-12-18.log` |
| `npm run lint` | **0 error / 102 warning**（56 files；warning 为存量 hooks/other 等规则） | `docs/evidence/stage2-lint-2026-12-18.log` |
| `npm run format:check` | 通过（全部 src/tests/scripts/config） | `docs/evidence/stage2-format-check-2026-12-18.log` |

`verify:chemistry` 118 项的分组（按检查项 id 前缀）：1. 注册表/规则表/边界 13 项；2. 9 条规则每条 9 项（状态、模型上下文、条件与 totals、量值/单位/依据/不确定度、契约、元素账独立复算、电荷账、物种闭合、回归锚点，共 9×9=81 项）加 1 项“9 条规则全部覆盖” = 82 项；3. 基准 A/C 与证据交叉 11 项；4. 估算/无反应/超出边界/无效输入 7 项；5. 内核失败路径 2 项；6. 可复现性与生命周期 3 项；合计 118 项。回归锚点固定在 1e-6 相对/绝对容差内复现；`verify:chemistry` 也断言两次相同输入的结果除计时行外逐字段一致、调换加料顺序不改变规范化 totals 与结果。

## 11. 未解决问题与明确不做

1. **界面接入（已在 v0.8.0 完成，原文为 v0.7.0 状态）**：阶段 2 交付时是独立领域服务，主实验台不显示数值，`supportedGuides` 为空。v0.8.0 阶段 3 已接入浏览器 Worker、观察区与保存流程，并把 `supportedGuides` 限定为 `acid-base`、`gas`、`precipitation`；`copper` 为 `outside-model`，`dilution` 为 `no-reaction`，引导步骤完成不是模型核验。接入细节、门控与仍开放项见 §13。
2. **模型/数据限制仍开放**：只覆盖 9 条规则与 4 类状态；AgCl、Cu(OH)₂、乙酸、Fe、Na₂SO₄ 介质、H₂SO₄+NaOH 等均 `outside-model`；只支持 25 °C / 1 bar；只做平衡终态，不含速率、时间、温度依赖、开放气体交换、多晶型或真实实验标定。
3. **两条估算规则**依赖的数据库常数/活度模型不确定（见 §8），仍标 `estimated/medium`；后续是否扩充或替换数据库必须单独立项并重新验证基准，不能静默改主值。
4. **内核与来源风险（用户已于 2026-12-18 在对话中接受在风险存续下继续阶段 2）**：浏览器 WASM 仍是 npm 预编译 `phreeqc@0.1.0-alpha.1`（非官方源码重建的浏览器模块）；`phreeqc.dat` 第三方汇编权未逐项清权；教师/专业人员复核与真实实验标定未做。阶段 0 的官方源码重建只覆盖 Node CLI WASM，未替换浏览器资产。这些问题没有被阶段 2 关闭，接入界面前仍应关闭或继续显式接受。
5. **`verify:chemistry` 的碳加和容差**（0.5%）与基准 B 不在规则层复现是模型/覆盖的诚实边界，不应在后续文档或界面里被读成“逐物种全闭”或“三组基准全部由规则层复现”。
6. **浏览器端到端（v0.8.0 已补做，原文为 v0.7.0 状态）**：v0.7.0 无新增 UI，只在 Node 中用真实 WASM 跑 `verify:chemistry`。v0.8.0 新增并运行 `verify:stage3`（381 项，真实浏览器 Worker），同时重跑 `verify:data-ui`（142 项）与 `verify:feasibility`（88 项）；浏览器覆盖仍限本机 Chrome 无头，未测 Firefox/Safari 或真实移动设备，未做完整可访问性/性能审计。见 §13。

## 12. 建议的下一项工作

**阶段 3「二维实验台与教学流程」已在 v0.8.0 交付**（用户本轮明确指派后完成接入、测试与文档）。按 [开发计划](开发计划.md)，下一项是 **阶段 4「复核与发布准备」**：课内/课外案例端到端验收、教师或专业人员复核、许可/可访问性/浏览器兼容/加载性能检查与公开部署审查。当前暂停在 v0.8.0 本地验收点，未开始阶段 4。接入细节与未关闭风险见 §13。

## 13. 阶段 3 接入更新（v0.8.0，2026-12-19）

本节覆盖 §1–§12 中“未接入界面/未做浏览器集成”的历史表述；阶段 2 的规则、常数、状态语义与守恒公式未改动。

- **请求映射（`benchModel.ts`）**：只读取 `entries` 中 `kind` 为 `pour`/`drop` 的加入记录，以 0.01 mL、0.001 mol/L 的定点整数计数计算 `n = Σ(c × V)`（`AMOUNT_UNITS_PER_MOL = 100_000_000`，避免浮点累加误差），合并同种试剂；`h2o` 或 `molPerL === null` 的记录不加入溶质。**所有加入液体的体积都按 `1.00 mL ≈ 1.00 g 水` 折算为 `waterMass`**（`WATER_UNITS_PER_KG = 100_000`）；这份近似明确写入 `BENCH_ASSUMPTIONS`，不是 PHREEQC 输出，忽略溶质质量、密度与混合体积变化。温度 `K = targetC + 273.15`，压力取 `experiment.pressureBar`。没有任何溶质时返回 `null`，界面为 `idle`（等待加入溶质），不调用内核。`benchRequestKey` 仅用于 memo；搅拌、笔记、测量请求不改变请求键。`readMetric()` 只从当前结果取读数，`no-reaction`/`outside-model`/`invalid-input` 或缺某项输出时返回 `—` 与原因，不补 0；pH 只在结果带定量容差时附加，估算不加缺省容差；`物质的量浓度` 明确为 `not-in-output`。
- **Worker 与生命周期**：`useBenchCalculation(experiment)` 在挂载时创建同源 module Worker（`new Worker(new URL('./chemistry/chemistryWorker.ts', import.meta.url), { type: 'module' })`），`postMessage({ type: 'calculate', id, request })`；响应类型为 `result` 或 `error`。`chemistryWorker.ts` 加载 `public/third_party/phreeqc/` 的 PHREEQC WASM 与数据库后调用领域层 `calculate()`；每个内核实例运行满 `MAX_RUNS_PER_INSTANCE = 10` 次即释放并重建。Worker 脚本加载失败、`error`、`messageerror`、发送异常均转为显式错误态；失败后同一页面不自动重建 Worker（需刷新），后续请求直接报既有错误而非一直等待。过期响应按 `id`、`seq` 与请求键丢弃；组件卸载时移除监听并 `terminate()`。
- **状态门控**：`BenchCalculation` 为 `idle`（无请求）/`pending`/`ready`（含结果）/`error`（含消息）。渲染阶段以 `useMemo` 按当前请求键过滤：输入一变，即使 effect 尚未发送新请求，旧 `ready` 或旧 `error` 也不会被当作新状态，先显示 `pending`。`CalculationPanel.tsx` 只有 `ready` 且 `status` 为 `verified`/`estimated` 才显示定量表、守恒账与科学说明；等待中、失败、`no-reaction`、`outside-model`、`invalid-input` 均不显示数值、旧读数或守恒行；无反应/超边界只说明原因，不把缺定量结果改写成确认不反应。估算保持独立徽标、`estimated/medium`、假设与限制、`not-quantified` 不确定度；`verified` 徽标旁明确“模型核验，不是实验测量”。模型/边界/数据版本、条件、假设（含实验台水量假设与温度）、限制、未决不确定性、各项依据、引用、诊断与安全提示随结果展示。守恒审计直接使用 `calculate()` 的 `conservation`（元素/净电荷、容差 1e-7 mol），不重复实现公式。
- **界面与数据同步**：`catalog.ts` 与 `DataCenter.tsx` 改用 `stage2Registry`（15 种试剂、11 个常数、24 个物种、12 条来源、19 项引导、4 条边界）；守恒审计页增加当前实验台的实时状态与账目，计数单列，不混入静态登记审计。`v1-equilibrium-0.7.0` 的 `supportedGuides` 设为 `acid-base`、`gas`、`precipitation`；`copper` 因 `phreeqc.dat` 缺 Cu(OH)₂(s) 返回 `outside-model`，`dilution` 返回 `no-reaction`，六组定性现象仍仅作示意、不能用动画推断速率或数值。加热控件只设置目标温度，不模拟传热；非 25 °C 时计算为 `outside-model`、不显示旧值，回到 25 °C 后恢复。
- **存档**：`storage.ts` 的命名 `Snapshot` 可带可选 `calculation`，保存时仅当 `phase === 'ready'` 写入保存时的结果、模型/边界/数据版本，**不写观察区读数或守恒摘要作为恢复依据**；无结果或 `idle` 时不写该字段。自动草稿仍只保存 `Experiment`；命名存档或草稿恢复后总是用当前模型按恢复状态重算，界面不直接信任存档结果。旧存档缺字段可读；计算快照被篡改/不合法时不进入界面，并在重算后使用当前结果；损坏存档不被静默覆盖。`verify-stage3` 与 `storage.test.mjs` 覆盖这些路径。
- **v0.8.0 验证（2026-12-19）**：`npm test` **62/62**（新增 storage 4 项）；`verify:chemistry` **118/118**（9 条规则与基准/失败路径未变，独立复算）；`verify:data` **123/123**；`verify:data-ui` **142 项通过**（15 试剂/11 常数/12 来源/4 边界/实时账目/桌面与 390×844 移动端）；`verify:feasibility` **88 项通过**；`verify:stage3` **381 项通过**；`npm run build` 通过（Vite 8.4.4，约 0.7 s；main JS 263.10 kB、main CSS 57.73 kB、chemistryWorker JS 166.88 kB）；`npm run lint` 0 error / 103 warning（新增 1 条 `src/useBenchCalculation.ts:83` 的 `react(set-state-in-effect)`）；`npm run format:check` 通过。证据：`docs/evidence/stage3-verification.json`（`counts.checks = 381`，含 `record.estimated`）、`stage3-verify-2026-12-19.log`、`stage3-*.png`（`stage3-verified-desktop.png`、`stage3-estimated-desktop.png`、`stage3-pending.png`、`stage3-worker-error.png`、`stage3-mobile-verified.png` 等）；历史阶段 2 证据保留在 `docs/evidence/stage2-*`。
- **阶段 3 E2E 覆盖摘要**：初始 `idle`；单溶质 HCl 为 `no-reaction`；HCl+NaOH 为 `verified`（25 °C/1 bar、pH 7.00 ±0.1、5 个量、守恒、模型/条件/依据/假设/限制/引用/诊断/安全）；CaCl₂+Na₂CO₃ 为 `estimated`（独立徽标、估算 CaCO₃ 量、`not-quantified`、不虚构 pH 容差）；三溶质与 50 °C 为 `outside-model` 且丢弃旧读数；物质的量浓度缺输出不为 0；撤销/重做/搅拌不改变结果；草稿、命名保存、旧存档与被篡改快照恢复重算；数据中心实时账目；Worker 延迟 2500 ms 时 `pending` 门控与旧响应丢弃；Worker 脚本失败显式 `error`；390×844 移动端无横向溢出；无外部请求、console 错误或失败请求。估算场景（0.1 mol/L CaCl₂ 10 mL + 0.1 mol/L Na₂CO₃ 10 mL，预置水 100 mL → 模型水量 0.12 kg）观测到估算 pH 9.93 与 CaCO₃(s) ≈ 9.81e-4 mol，均标明为模型估算值而非标定结果。
- **仍未解决的阶段 3 问题**：两条估算规则（CaCO₃ 沉淀与 Na₂CO₃ 水解）仍为 `estimated/medium`，理由见 §8；阶段 0 三项风险未关闭（浏览器仍用 npm 预编译 WASM、`phreeqc.dat` 第三方汇编权未逐项清权、教师/专业复核与真实实验标定未做）；来源缺口与 BaSO₄/Ka₂ 冲突主值未变；模型仅 25 °C/1 bar、平衡终态、9 条规则、3 类定量引导，实验台 1.00 mL≈1.00 g 水的水量假设会改变定量值，H/O 不单列账；未测 Firefox/Safari/真实移动设备，未做完整可访问性/性能审计；Worker 失败同页不自动重试；lint 仍有 103 条 warning。**本轮未执行阶段 4，也未新增规则、常数、模型边界或温度外推。**

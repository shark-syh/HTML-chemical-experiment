/**
 * 阶段 2「反应规则与可复现计算」公共入口。
 *
 * 调用方只需要：
 *   1. 构造 `CalculationRequest`（加入了哪些已登记试剂、各多少摩尔、多少水、温度/压力）；
 *   2. 注入一个 `ChemistryKernel`（浏览器或 Node 侧的 PHREEQC WASM 适配器，测试可注入替身）；
 *   3. 读取返回的 `CalculationResult`：状态、定量结果、守恒审计、模型边界与引用。
 *
 * 本入口不依赖界面、DOM 或动画；结果状态与模型边界规则见 `docs/CALCULATION_MODEL.md`。
 */
export * from './types.ts'
export * from './stage2Data.ts'
export * from './rules.ts'
export * from './kernelInput.ts'
export * from './calculate.ts'

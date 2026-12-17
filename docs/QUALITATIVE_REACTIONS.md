# 杯中现象的定性规则 · v0.3.0

`web/src/phenomena.ts` 从原始操作顺序重建一次实验的定性结果。试剂库中的 13 个名称、化学式和瓶盖仅用作界面选项。下面六组水溶液组合及铜离子溶液颜色有演示规则。其他组合仍可记录操作，没有观测结果不代表不发生反应。

| 试剂组合 | 净离子式 | 画面与依据 |
| --- | --- | --- |
| AgNO₃ + NaCl | Ag⁺ + Cl⁻ → AgCl(s) | 白色沉淀。见 [OpenStax 的沉淀反应示例](https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions) 和 [Chemguide 卤离子检验](https://www.chemguide.co.uk/inorganic/group7/testing.html)。 |
| CuSO₄ + NaOH | Cu²⁺ + 2OH⁻ → Cu(OH)₂(s) | 蓝色沉淀。见 [Chemguide 阳离子检验](https://www.chemguide.co.uk/14to16/analysis/cations.html)。水合铜离子的蓝色见 [OpenStax 置换反应图注](https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions)。 |
| CaCl₂ + Na₂CO₃ | Ca²⁺ + CO₃²⁻ → CaCO₃(s) | 由 [OpenStax 的溶解性规则](https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions) 推得离子式。乳白色外观参考 [Chemguide 石灰水检验二氧化碳](https://www.chemguide.co.uk/14to16/analysis/gases.html) 中同种固体的现象。石灰水试验使用的反应物与本例不同。 |
| HCl + Na₂CO₃ | 2H⁺ + CO₃²⁻ → CO₂(g) + H₂O(l) | 总反应的气泡见 [Chemguide 酸与碳酸盐](https://www.chemguide.co.uk/14to16/acids/carbonates.html)。逐步向碳酸钠加酸的两个阶段见 [滴定曲线](https://www.chemguide.co.uk/physical/acidbaseeqia/phcurves.html)。 |
| HCl + NaHCO₃ | H⁺ + HCO₃⁻ → CO₂(g) + H₂O(l) | 二氧化碳气泡。参考 [Chemguide 酸与碳酸氢盐](https://www.chemguide.co.uk/14to16/acids/carbonates.html) 和 [OpenStax 酸碱反应](https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions)。水溶液模型使用 HCO₃⁻(aq)。 |
| HCl + NaOH | H⁺ + OH⁻ → H₂O(l) | 记录中和，未加指示剂时不画变色。见 [OpenStax 酸碱反应](https://chem.libretexts.org/Bookshelves/General_Chemistry/Chemistry_2e_(OpenStax)/04%3A_Stoichiometry_of_Chemical_Reactions/4.03%3A_Classifying_Chemical_Reactions)。 |

以上来源于 2026-12-17 查阅。LibreTexts 转载的 OpenStax《Chemistry 2e》4.2 节标注 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。Chemguide 的作者为 Jim Clark，本项目按保留版权处理，仅引用事实和页面链接。中文文案、SVG 和算法由项目独立编写，未搬用教材插图或数据表。上述来源支持反应类型与定性现象，未给本应用的动画参数或显示门槛提供实验标定。

## 运算与显示约定

- 条件为 25 °C、1 bar。每次非蒸馏水加液的输入浓度都须在 0.08 至 0.12 mol/L 内。历史中一旦出现其他设定温度或原液超限，即使后来调回或平均值合规，也不再推断当前结果。撤销可恢复之前的状态。
- 每次输入按 `n (mol) = c (mol/L) × V (mL) / 1000` 换算。一般配对按各反应物的累计摩尔量除以其系数后取最小值。蒸馏水计入总体积，忽略混合体积变化。最多匹配两种非水试剂。引入第三种时取消确定性绘制，以免保留可能已溶解的沉淀。取消绘制也不表示已经溶解。
- 向碳酸钠加盐酸，先按 H⁺ + CO₃²⁻ → HCO₃⁻ 处理，再由 H⁺ + HCO₃⁻ → CO₂(g) + H₂O(l) 得到产气计量上限。反向加料假设每一小份碳酸根先接触已有的酸，按可用酸的二分之一与碳酸根取小值，假定生成的气体立即逸出。后者为项目的理想化混合假设，实际现象会受局部浓度、加料与逸气条件影响。面板显示产生过的气体，追加不产生新气体的试剂不会再次冒泡。
- 沉淀或气体的计量上限累计达到 0.05 mmol 才播放动画。铜离子按扣除理想沉淀消耗后的余量除以累计体积，达到 0.005 mol/L 时用蓝色示意。低于门槛仍会记录每次滴加。浅青色用于辨认液位。门槛和色值均为本项目为演示设置的参数，不能用于推断肉眼可见性、溶解度或浓度。
- 动画只表示液位、沉降、搅拌后悬起和气泡上浮。重播不追加实验记录，刷新或打开存档只恢复静态状态。未计算平衡、pH、温升、气体溶解、真实产量或动力学。实验操作仅供虚拟学习，未完成现实配伍与风险审核。

## 可复核案例

在 `web/` 中执行 `npm.cmd test`。测试会按物种独立核对净离子式两侧的原子和总电荷，交替改变限量试剂，并检查碳酸盐的碳和酸当量收支。计量比较的绝对容差为 10⁻¹² mol。界面验收步骤见 [README](../README.md)。

接入正式化学内核前，保留旧版操作输入。科学计算结果须另行标注数据版本、适用条件和验证状态，不能将本模块的计量上限作为实测值。

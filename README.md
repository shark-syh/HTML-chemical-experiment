# 高中化学虚拟实验室

这是为 DeepSeek Harness 后续开发准备的项目工作区，目前处于开发计划阶段，尚未生成应用代码。用户指定后续使用 DeepSeek Harness 与 DeepSeek V4.1 Flash 1214。源代码远端为 `https://github.com/shark-syh/HTML-chemical-experiment.git`。

## 从这里开始

1. 打开本文件夹 `C:\Users\hw\Desktop\化学` 作为 Harness 项目目录。
2. Harness 项目指令加载器默认识别项目内的 `AGENTS.md` 与 `CLAUDE.md`。根目录的 `AGENTS.md` 保存开发规则，`CLAUDE.md` 直接引用同一份内容，避免规则分叉。
3. 阅读 [`开发计划.md`](开发计划.md) 和 [`开发状态.md`](开发状态.md)。
4. 把 [`DeepSeek_Harness_首轮任务.md`](DeepSeek_Harness_首轮任务.md) 中的提示发给 Harness，先做化学内核可行性验证。阶段完成后，Harness 按 `AGENTS.md` 的授权规则自动提交、标记版本并推送，然后等待你的本地验收。

## 产品摘要

首版计划为简体中文、免登录的独立网页。自主学习者可以按实验步骤练习，也可以在二维实验台中从可核验的试剂库进行自由探索。化学计算运行在浏览器中。结果区分已核验计算和估算，并附上模型条件与依据。

## 文件索引

- [`AGENTS.md`](AGENTS.md) 对后续编码模型的项目规则。
- [`开发计划.md`](开发计划.md) 产品范围、架构、里程碑和验收要求。
- [`开发状态.md`](开发状态.md) 当前开发位置及下一步。
- [`DeepSeek_Harness_首轮任务.md`](DeepSeek_Harness_首轮任务.md) 可复制到 DeepSeek Harness 的第一个任务提示。
- [`VERSION`](VERSION) 当前项目版本。
- [`CHANGELOG.md`](CHANGELOG.md) 阶段版本和验收修订记录。

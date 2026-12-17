# 高中化学虚拟实验室

中文版二维实验台，可在浏览器里自由选择试剂，或跟着实验库的步骤练习。免登录，实验记录只在本机保存。

当前 v0.2.0 交付阶段 3 的界面和操作流程。蓝色只标识液位，累计加入量按各次加液相加。温度为设定值。化学内核尚未接入，暂无反应现象、方程式或测量读数。

## 本地验收

Windows 已安装 Node.js 时，可在项目目录双击 `启动实验台.cmd`。首次运行会安装锁定的依赖。浏览器打开 [本地实验台](http://127.0.0.1:5173/)，保留启动窗口即可持续使用。若已启动，直接打开链接。

也可在项目根目录使用 PowerShell。开发与验收环境为 Node.js 26.7 和 npm 11.19。

```powershell
Set-Location web
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

1. 首次打开预置 100 mL 蒸馏水，重置可从空烧杯开始。试试搜索 `NaCl`，调整加入体积、逐滴加入，然后撤销和重做。
2. 打开「实验库」，选择「溶液的稀释」。点击「填入参数」后执行当前操作，观察步骤和记录。
3. 添加笔记并「保存实验」。刷新后检查草稿，再从「我的实验」恢复命名存档。请始终用同一浏览器和同一地址，切换域名或端口会使用不同的本地存储。

在 `web/` 中运行 `npm.cmd test`、`npm.cmd run lint` 和 `npm.cmd run build`。运行时依赖与字体的许可见 [第三方声明](web/public/THIRD_PARTY_NOTICES.txt)。

## 后续开发

在 DeepSeek Harness 中打开项目根目录，使用 DeepSeek V4.1 Flash 1214。先读 [项目指令](AGENTS.md)、[开发计划](开发计划.md) 和 [开发状态](开发状态.md)。界面验收通过并收到继续指令后，按 [首轮任务](DeepSeek_Harness_首轮任务.md) 开始阶段 0。保留已有界面和本地存档。

[版本号](VERSION) · [变更记录](CHANGELOG.md) · [GitHub 仓库](https://github.com/shark-syh/HTML-chemical-experiment)

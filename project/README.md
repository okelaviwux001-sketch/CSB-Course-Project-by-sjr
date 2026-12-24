# 逻辑工坊课程改进版 · 复现说明

[课程报告首页](../README.md) · [测试与复现记录](../reports/05-validation.md) · [项目来源](../reports/06-sources.md)

此目录包含可以独立构建的应用。测试环境为 macOS、Node.js 22.12 和 Chromium。建议保留锁文件，使用 npm 安装。

## 运行与测试

在本目录下执行以下命令。

```sh
npm ci
npm run build
npm test
npx playwright install chromium
```

首次安装需要下载依赖和浏览器。先运行单元测试，它会从程序定义的参考电路生成扩展题测试用的演示数据。要运行与本报告相同的生产版浏览器测试，在一个终端执行下面的命令。

```sh
node scripts/coursework/serve-release.mjs dist 5199
```

保留服务窗口。在第二个终端进入本目录，macOS 或 Linux 使用以下命令。

```sh
LOGIC_WORKSHOP_TEST_URL=http://127.0.0.1:5199 npm run test:e2e
```

Windows PowerShell 可使用下面两行。

```powershell
$env:LOGIC_WORKSHOP_TEST_URL = "http://127.0.0.1:5199"
npm run test:e2e
```

日常调试可直接运行 `npm run dev`。生产服务和开发服务默认端口不同，浏览器按来源分别保存进度。停止服务请在对应窗口按 Control+C。

## 三分钟演示路线

1. 打开[手写识别演示](http://127.0.0.1:5199/logic-workshop/?chapter=8&demo=1)，训练十轮并评估，查看一个错例，然后手写一个数字。独立演示刷新后重置。
2. 用独立的浏览器配置打开[游戏主页](http://127.0.0.1:5199/logic-workshop/)。若已有个人进度，先导出备份。选择“导入存档”，载入 `npm test` 生成的 `work/coursework-part7/BFC演示-v7.json`。该文件由测试程序创建，导入会替换当前电路工作区。
3. 打开四位奇偶校验题，比较串联与平衡两种方案。缩窄窗口，检查工具栏能否换行，再打开“显示信号”隐藏一列，验证判题结果仍然一致。
4. 打开[正式第八章](http://127.0.0.1:5199/logic-workshop/?chapter=8)，从单个神经元逐关体验。原电路的 v7 文件不携带神经网络进度。

## 目录

- `src/` 包含工坊界面、模拟器、多方案比较、扩展关卡和第八章。手写数据及其许可位于 [src/neural/data](src/neural/data/README.md)。
- `tests/` 包含可随报告复现的单元测试与浏览器测试。只在完整开发工程中使用的个人存档相关用例已剔除。
- `docs/coursework/` 保留分阶段的技术说明。早期文档中的关卡数量、入口与“下一步”反映各阶段当时的状态，最终结果以报告首页为准。另两份 JSON 为原工程的公开测试样例。
- `scripts/` 包含本机启动服务。依赖与来源见 [THIRD_PARTY.md](THIRD_PARTY.md)。

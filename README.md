# 逻辑工坊 · 从数字电路到手写识别

《计算机科学基础》课程大作业，基于 [Logic Workshop](https://github.com/chyyuu/logic-workshop/) 改进。保留原有 56 个主线关卡，增加三道选做电路题和七关神经网络教学内容。整个项目可在本机运行。

**推荐先看两个实验。** 同样用三个异或门，换一种连法能把逻辑深度从 3 降到 2。再把手写数字网络的隐藏层从 16 个神经元增加到 32 个，参数增加了 1200 个，在这次独立测试中多认对 7 张图。两个例子都让玩家在功能跑通后，继续追问实现的代价。

![第八章训练、独立评估和自由手写](images/recognition.png)

## 四项工作

| 报告 | 玩家能做什么 | 主要实现 |
|---|---|---|
| [01 工作区与测试表](reports/01-layout.md) | 缩窄窗口、选择显示的信号、固定用例与结果列 | [React 界面](project/src/App.tsx) · [布局](project/src/styles.css) |
| [02 保存与比较方案](reports/02-comparison.md) | 在同一关保留多个设计，比较门数、逻辑深度与模型延迟 | [方案管理](project/src/solutions.ts) · [比较流程](project/src/comparison.ts) |
| [03 三道电路扩展题](reports/03-exercises.md) | 练习奇偶校验、十进制循环计数及无符号比较 | [关卡定义](project/src/extensionLevels.ts) · [目录注册](project/src/lessonRegistry.ts) |
| [04 神经网络七关](reports/04-neural.md) | 从手调阈值到自动训练，再识别自己的笔迹 | [第八章](project/src/neural/ChapterEight.tsx) · [训练算法](project/src/neural/recognition.ts) |

## 快速复现

使用 Node.js 22.12 或兼容版本。在本目录运行以下命令。

```sh
cd project
npm ci
npm run dev -- --port 5173 --strictPort
```

启动后，按需要打开[工坊主页](http://127.0.0.1:5173/logic-workshop/)、[第八章正式关卡](http://127.0.0.1:5173/logic-workshop/?chapter=8)或[手写识别独立演示](http://127.0.0.1:5173/logic-workshop/?chapter=8&demo=1)。这些链接需要本机服务运行。结束时按 Control+C。

**演示手写识别**时，点“训练 10 轮”，再点“评估测试集”。用鼠标或手指写一个数字，点“识别手写”。独立演示预置 64 → 16 → 10 的结构，模型从初始权重开始学习。它不会读取或覆盖玩家的正式进度，刷新即重置。

**复现电路比较**时，按[源码说明](project/README.md)运行测试，生成程序构造的 B/F/C 演示文件。在独立浏览器配置中导入该文件，打开四位奇偶校验，比较串联和平衡两种方案。正式存档请先导出备份。

## 证据与边界

- [验收与复现记录](reports/05-validation.md)区分完整开发工程和随报告提供的源码，说明测试覆盖范围及局限。
- [实验数据 CSV](evidence/accuracy.csv)列出三组网络的结果。[图片索引](images/README.md)区分历史对照图和本次运行截图。
- [项目源码](project/)中包含 TypeScript、React、CSS、数据与测试。原工程的对话日志、个人存档、本机路径、答辩草稿、构建缓存和自动部署配置均未纳入。
- 项目基线为 [chyyuu/logic-workshop 的 18a0fc2](https://github.com/chyyuu/logic-workshop/commit/18a0fc21965a0b958cf13068d171411b7bf4b281)。原游戏、第三方组件及课程改动的范围见[来源说明](reports/06-sources.md)。

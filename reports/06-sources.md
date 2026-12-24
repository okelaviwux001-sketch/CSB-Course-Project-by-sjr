[返回项目首页](../README.md)

# 来源与工作范围

## 原工程与改动

项目从 [Logic Workshop](https://github.com/chyyuu/logic-workshop/) 的 [18a0fc2](https://github.com/chyyuu/logic-workshop/commit/18a0fc21965a0b958cf13068d171411b7bf4b281) 开始。电路编辑器、仿真基础、原有 56 关、汇编工作台及其基础测试来自原工程。改进工作涉及工具栏、测试表、方案与效率比较、B/F/C 扩展关卡，以及新建的神经网络教学模块。项目依赖及来源保留在[第三方组件说明](../project/THIRD_PARTY.md)中。

课程选题、范围调整和阶段反馈由学生提出。代码实现、自动化测试、截图和文档整理使用了 OpenAI Codex 辅助。截图来自本项目的本地浏览器测试。手写识别截图中展示的 0 由浏览器测试绘制，用于验证从笔迹到预测的完整流程。

## 数据

E. Alpaydin 与 C. Kaynak，1998，[Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49)，UCI Machine Learning Repository。[数据主页](https://archive.ics.uci.edu/dataset/80/optical+recognition+of+handwritten+digits)提供训练、测试划分和采集说明。许可为 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。

[两份源文件](../project/src/neural/data/README.md)保持原始字节。读取时分离标签，对灰度值归一化。8-3 至 8-6 的小尺寸黑白图案由关卡程序生成，和 8-7 使用的 UCI 手写样本分开。

## 材料范围

随报告提供生产源码、可复现测试、必要的原工程示例、说明、截图和实验记录。报告包不含玩家个人存档、开发对话、私人批注、演讲文件、本机运行环境、构建缓存、Git 历史和自动发布流程。数据集的许可仅适用于数据集本身。原工程及第三方组件的权利归各自权利人。

[返回项目首页](../README.md)

# 02　同关保存与效率比较

## 为什么同样的门数会有不同的深度

计算四个输入的奇偶性时，玩家可以从左到右依次异或，也可以让前两个输入和后两个输入分别异或，再合并两路结果。

| 设计 | 表达式 | 异或门数 | 最长路径经过的门数 | 教学模型延迟 |
|---|---|---:|---:|---:|
| 串联 | `((A ⊕ B) ⊕ C) ⊕ D` | 3 | 3 | 6 |
| 平衡 | `(A ⊕ B) ⊕ (C ⊕ D)` | 3 | 2 | 4 |

这两种设计都通过 16 组输入。平衡结构中的前两个门可以同时工作，因此最长路径短了一层。模型把一次异或记为两个延迟单位。这里比较的是固定规模电路的结构和教学模型延迟。不能由这个例子推断渐近时间复杂度、芯片实测时间或耗电量。

![两种奇偶校验实现的比较结果](../images/parity-compare.png)

## 保存和判题如何配合

1. 在同一关中保存当前设计。另存为新方案后，可以改线并保留原先的电路。每关最多保存 8 份。草稿与已保存的快照分开管理，切换前会处理尚未保存的修改。
2. 展开“比较已保存方案”，选择 2 至 8 个设计。比较只读取已保存的快照。后台在相同的公开测试集上逐项判题，未通过者会解释错误并退出指标比较。
3. 对通过的设计展开组件，统计逻辑门、存储资源和关键路径。以列表中第一个有效方案为参照，逐列显示差异。不用综合分数掩盖不同指标之间的取舍。
4. 组合逻辑不显示完成周期。普通时序题显示固定测试序列的周期数。第 44 关单列正常停机程序的完成周期。原第七章汇编题没有这一入口。

![错误设计被排除](../images/compare.png)

## 实现位置

| 模块 | 文件 |
|---|---|
| 保存、复制、重命名、切换与旧存档迁移 | [solutions.ts](../project/src/solutions.ts)、[storage.ts](../project/src/storage.ts) |
| 结构与时序分析 | [efficiency.ts](../project/src/efficiency.ts)、[efficiencyCycles.ts](../project/src/efficiencyCycles.ts) |
| 方案选择、判题、后台执行与取消 | [ComparisonPanel.tsx](../project/src/ComparisonPanel.tsx)、[comparison.ts](../project/src/comparison.ts)、[simulation.worker.ts](../project/src/simulation.worker.ts) |
| 复查 | [比较测试](../project/tests/comparison.spec.ts)、[时序示例](../images/cycles.png)、[分析模型](../project/docs/coursework/第四部分效率分析说明.md) |

适用范围为前六章 44 关及三道扩展题。比较结果会在相关设计改变后失效，避免把旧结果误当成新电路的成绩。

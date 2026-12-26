# SerialSlice

**粘贴串口日志，点一下故障标记就能回到原始行，再把故障前后的曲线贴进 GitHub Issue。**

[**在线体验**](https://liualex6677.github.io/serialslice/) · [下载离线单文件版](https://github.com/liualex6677/serialslice/releases/latest/download/SerialSlice.html) · [English](README.md)

[![点击 PWM 曲线上的超时标记，定位原始日志行，再预览所选区间的故障报告。](docs/demo.gif)](https://liualex6677.github.io/serialslice/)

## 小车为什么突然停了？

打开[演示页面](https://liualex6677.github.io/serialslice/)，点击 **Timeout** 就能定位到[模拟日志的第 142 行](examples/rover.log#L141-L143)。这一行没有任何传感器读数，但仅仅 1 毫秒后，左右轮的控制指令就双双归零。

```text
[006950 ms] left_pwm=120 right_pwm=96
[006999 ms] HEARTBEAT TIMEOUT
[007000 ms] left_pwm=0 right_pwm=0
```

[完整模拟日志](examples/rover.log)取材于 [ESP32-C3 施肥小车](https://github.com/liualex6677/esp32-c3-fertilizer-rover)的控制逻辑。心跳中断超过 500 毫秒后，控制器将左右轮的 PWM 指令从 120 和 96 降至 0。曲线表示控制指令，实际轮速需要另行测量。

## 把故障片段发给协作者

1. **导入日志。** 在页面上直接粘贴文本或拖入文件，无需连接硬件、登录或安装软件。离线时，双击下载好的 `SerialSlice.html` 即可使用。
2. **核对原文。** 点击曲线上的点、事件或原始行，查看对应位置。点击图例可隐藏无关信号。事件靠关键词识别，判断原因前请核对原始日志。
3. **导出报告。** 点击 **Select range**，拖动框选故障前后的区间。点击 **Export report** 预览并保存 PNG，或复制 Markdown 摘要，贴进 GitHub Issue。

图表获得焦点后，按 ← 或 → 逐行查看，按住 **Shift** 配合方向键扩展选区，按 **Esc** 清除选区。

**隐私提示。** 日志解析和报告生成都在浏览器本地完成。报告省略原始日志文本，但会包含信号名、数值、事件类型和行号，分享前请检查预览。

## 支持的输入

| 格式 | 示例 |
| --- | --- |
| 带标签的数值 | `[1250 ms] temp=24.8 rpm=960` |
| Arduino 串口监视器 | `12:34:56.789 -> x:0.2 y:-0.4` |
| 带表头的 CSV | 第一行写 `time_ms,volts,amps`，下一行写 `250,3.28,0.12` |
| 纯数字 | `42` 或 `12 34 56` |

横轴默认显示相对时间，单位为秒。样本缺少时间戳或时间发生倒退时，横轴改用样本序号。没有时间戳的事件沿用前一个样本的位置。

- **输入限制**　使用 UTF-8 编码，最大 8 MiB、10 万行。最多解析 32 个信号，超过 8192 个字符的行会跳过。
- **导出限制**　PNG 绘制前 8 个可见信号。Markdown 列出前 24 个事件，当前定位行在选区内时还会单独标出。

## 构建与测试

使用较新的 Node.js 版本，在仓库根目录执行以下命令，无需安装额外依赖。

```sh
node build.mjs
node --test
```

直接打开生成的 `index.html` 即可。修改应用时，请编辑 `src/` 中的源文件并重新构建。

如果解析结果有误，欢迎[提交 Issue](https://github.com/liualex6677/serialslice/issues)，附上几行能复现问题的模拟数据，并说明希望看到的信号或事件。

[MIT 许可证](LICENSE)

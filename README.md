# SerialSlice

**Plot serial logs, jump from a timeout to its source line, and export a chart for your bug report.**

[**Try the live demo**](https://liualex6677.github.io/serialslice/) · [Download the offline HTML](https://github.com/liualex6677/serialslice/releases/latest/download/SerialSlice.html) · [简体中文](README.zh-CN.md)

[![SerialSlice links a timeout on the PWM chart to its source line, then previews the selected interval as a report.](docs/demo.gif)](https://liualex6677.github.io/serialslice/)

## Why did the rover stop?

Open the [demo](https://liualex6677.github.io/serialslice/) and click **Timeout**. The chart takes you to line 142 of the [simulated log](examples/rover.log#L141-L143). That line contains no sensor reading, yet one millisecond later both motor commands drop to zero.

```text
[006950 ms] left_pwm=120 right_pwm=96
[006999 ms] HEARTBEAT TIMEOUT
[007000 ms] left_pwm=0 right_pwm=0
```

The [full simulation](examples/rover.log) follows the control rules of an [ESP32-C3 rover](https://github.com/liualex6677/esp32-c3-fertilizer-rover). After more than 500 ms without a heartbeat, the controller commands the rover to stop. The curves show commanded PWM. Actual wheel speed would require a separate measurement.

## Share a bug report

1. **Paste or drop** a saved log into the browser. No board, account or installation required. To work offline, open the downloaded `SerialSlice.html` directly.
2. **Inspect** a point, event or source line. Click signal names in the legend to hide unrelated channels. Event matching uses keywords, so verify the original line before drawing conclusions.
3. Choose **Select range** and drag across the fault. Open **Export report** to preview a PNG or copy a Markdown summary for a GitHub issue.

With the chart focused, use ← and → to step through the log, hold **Shift** to extend the selection, and press **Esc** to clear it.

**Privacy.** SerialSlice parses the log and renders reports in your browser. Exports omit raw lines but include signal names, values, event labels and line numbers. Review the preview before sharing.

## Input formats

| Format | Example |
| --- | --- |
| Labeled values | `[1250 ms] temp=24.8 rpm=960` |
| Arduino serial monitor | `12:34:56.789 -> x:0.2 y:-0.4` |
| CSV with a header | `time_ms,volts,amps` followed by `250,3.28,0.12` |
| Numeric samples | `42` or `12 34 56` |

The time axis shows elapsed seconds. Missing or backward sample timestamps switch the axis to sample numbers. An untimed event stays with the preceding sample.

- **Input** · UTF-8, up to 8 MiB and 100,000 lines. The parser reads up to 32 signals and skips lines longer than 8,192 characters.
- **Reports** · PNG plots the first eight visible signals. Markdown lists up to 24 events and shows the focused line separately when it falls inside the selection.

## Build and test

With a recent Node.js release, run these commands in the repository root. No package install is needed.

```sh
node build.mjs
node --test
```

Open the generated `index.html` directly. To change the app, edit `src/` and rebuild.

If a log parses incorrectly, [open an issue](https://github.com/liualex6677/serialslice/issues) with a short synthetic example and the signals or markers you expected.

[MIT license](LICENSE)

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/parse.js');
require('../src/report.js');
const { parse } = globalThis.SliceParser;
const { markdown } = globalThis.SliceReport;

test('a slice keeps original times and line numbers but excludes hidden signals and out-of-range values', () => {
  const log = parse([
    '[000000 ms] pwm=9999',
    '[000250 ms] pwm=120 other=7722',
    '[000525 ms] HEARTBEAT TIMEOUT',
    '[000550 ms] pwm=0',
    '[000575 ms] RESTART',
  ].join('\n'));
  const report = markdown({ ...log, rows: log.rows.slice(1, 4), keys: ['pwm'], focusLine: 3, demo: true });
  assert.match(report, /Lines 2–4/);
  assert.match(report, /Simulated ESP32-C3/);
  assert.match(report, /0\.25 s → 0\.55 s · 2 samples/);
  assert.ok(report.includes('**Focus** · L3 · 0.525 s · Timeout'));
  assert.ok(report.includes('- L3 · 0.525 s · Timeout'));
  assert.ok(report.includes('| `pwm` | 120 | 0 | 0 | 120 | 2 |'));
  assert.doesNotMatch(report, /9999|other|7722|Restart|HEARTBEAT/);
});

test('sparse channels count real values independently, including zeros and negative numbers', () => {
  const log = parse('温度=4 rpm=72\n温度=-9\nWarning\n温度=0 rpm=72\n温度=3');
  const report = markdown({ ...log, focusLine: 99 });
  assert.match(report, /Sample 1 → Sample 4 · 4 samples/);
  assert.ok(report.includes('- L3 · Sample 2 · Warning'));
  assert.ok(report.includes('| `温度` | 4 | 3 | -9 | 4 | 4 |'));
  assert.ok(report.includes('| `rpm` | 72 | 72 | 72 | 72 | 2 |'));
  assert.doesNotMatch(report, /Focus|Simulated/);
});

test('an empty range and a single text event do not invent numeric data', () => {
  const empty = markdown({ rows: [], keys: [] });
  assert.match(empty, /No lines/);
  assert.doesNotMatch(empty, /NaN|undefined|Infinity|Sample|Signal/);
  const event = markdown({ ...parse('timeout'), keys: ['volts'] });
  assert.match(event, /Line 1\n/);
  assert.ok(event.includes('- L1 · Sample 1 · Timeout'));
  assert.ok(event.includes('| `volts` | — | — | — | — | 0 |'));
});

test('the event list discloses truncation and retains the focused event separately', () => {
  const log = parse('Warning\n'.repeat(26) + 'Timeout');
  const report = markdown({ ...log, focusLine: 27 });
  assert.equal(report.match(/^- L\d+/gm).length, 24);
  assert.match(report, /3 more events/);
  assert.ok(report.includes('**Focus** · L27 · Sample 1 · Timeout'));
});

test('file metadata, raw text and arbitrary event messages never enter Markdown', () => {
  const report = markdown({
    get filename() { assert.fail('read private filename'); },
    rows: [{
      line: 10, x: 2, values: { volts: 3.3 }, event: 'INTERNAL_DEVICE_ID',
      get raw() { assert.fail('read raw log text'); }
    }],
    keys: ['volts'], focusLine: 10
  });
  assert.ok(report.includes('**Focus** · L10 · Sample 2'));
  assert.doesNotMatch(report, /INTERNAL_DEVICE_ID/);
});

test('signal names cannot escape a table cell or start a Markdown link outside inline code', () => {
  const key = 'rpm`|\n![img](https://example.org)\u202e';
  const report = markdown({ rows: [{ line: 1, x: 1, values: { [key]: 42 } }], keys: [key] });
  const row = report.split('\n').find(line => line.includes('rpm'));
  assert.equal(row.split('|').length, 8);
  assert.equal(row.split('`').length, 3);
  assert.ok(row.split('`')[1].includes('![img](https://example.org)'));
  assert.doesNotMatch(report, /\u202e/);
});

// PNG privacy check for a real browser (Node has no HTMLCanvasElement):
// Import "private-board.log" with these lines, then hide the "device" signal.
//   pwm=120 device=7722
//   HEARTBEAT TIMEOUT PRIVATE_BOARD
//   pwm=0 device=7722
// Focus line 2. Inspect the saved PNG for "Timeout", L2 and the 120 → 0
// transition. The filename, PRIVATE_BOARD, device and 7722 must be absent.

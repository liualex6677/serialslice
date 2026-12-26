'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../src/parse.js');
const { parse } = globalThis.SliceParser;
const xs = parsed => parsed.rows.map(row => row.x);

test('a rover timeout remains linked to the exact line between PWM readings', () => {
  const original = [
    '[000000 ms] left_pwm=120 right_pwm=96',
    '[000250 ms] left_pwm=120 right_pwm=96',
    '[000525 ms] HEARTBEAT TIMEOUT',
    '[000550 ms] left_pwm=0 right_pwm=0',
  ];
  const data = parse(original.join('\r\n') + '\r\n');
  assert.deepEqual(data.keys, ['left_pwm', 'right_pwm']);
  assert.equal(data.timed, true);
  assert.equal(data.events, 1);
  assert.equal(data.samples, 3);
  assert.equal(data.skipped, 0);
  assert.deepEqual(data.rows[2], {
    line: 3, raw: original[2], x: 0.525, values: {}, event: 'Timeout',
  });
  assert.deepEqual(data.rows[3].values, { left_pwm: 0, right_pwm: 0 });
  assert.deepEqual(xs(data), [0, 0.25, 0.525, 0.55]);
});

test('untimed text stays at the preceding sample, including empty and skipped lines', () => {
  const data = parse('  \r\nfoo\r\n  x=5\r\n\r\nWDT\r\nx=3\r\ngarbage');
  assert.equal(data.timed, false);
  assert.equal(data.skipped, 2);
  assert.equal(data.rows[2].raw, '  x=5');
  assert.equal(data.rows[4].event, 'Timeout');
  assert.deepEqual(xs(data), [1, 1, 1, 1, 1, 2, 2]);
});

test('only safe event labels survive and channel names do not trigger events', () => {
  const data = parse([
    'Connected to controller',
    'Warning sensor=3',
    'FAULT serial-id=unknown',
    'LINK_LOST',
    'HEARTBEAT_TIMEOUT left_pwm=0',
    '重启',
    'STOP',
    'error=0 timeout=0 reset_count=2',
  ].join('\n'));
  assert.deepEqual(data.rows.map(row => row.event),
    ['Connected', 'Warning', 'Error', 'Disconnect', 'Timeout', 'Restart', 'Stop', null]);
  assert.equal(data.events, 7);
  assert.deepEqual(data.rows[4].values, { left_pwm: 0 });
  assert.equal(data.samples, 3);
});

test('Arduino monitor timestamps, scientific notation, signed decimals and units', () => {
  const data = parse('[12:34:01.250] X: -1.2e+3, Y=.9V\n12:34:01.375 -> X=+7 Y:3.0mV\n12:34:02.250 -> 温度:23°C');
  assert.deepEqual(xs(data), [0, 0.125, 1]);
  assert.deepEqual(data.keys, ['X', 'Y', '温度']);
  assert.deepEqual(data.rows.map(r => r.values), [{ X: -1200, Y: 0.9 }, { X: 7, Y: 3 }, { 温度: 23 }]);
});

test('time channels are normalized, excluded from the legend and not counted as samples', () => {
  const data = parse('t_ms=1000 rpm:20\nt_us:1225000 rpm:30\ntime_s=1.5 rpm=40\n1750ms rpm=50');
  assert.equal(data.timed, true);
  assert.deepEqual(xs(data), [0, 0.225, 0.5, 0.75]);
  assert.deepEqual(data.keys, ['rpm']);
  assert.equal(parse('t_ms=3000').samples, 0);
});

test('missing times, resets and identical timestamps fall back to sequence numbers', () => {
  for (const input of [
    't_ms=0 v=5\nt_ms=30 v=6\nv=7',
    '[1000 ms] v=5\n[2000 ms] v=6\n[0 ms] REBOOT v=7',
    't=0 v=5\nt=0 v=6\nt=0 v=7',
  ]) {
    const data = parse(input);
    assert.equal(data.timed, false);
    assert.deepEqual(xs(data), [1, 2, 3]);
  }
});

test('CSV supports a BOM, quoted notes, missing values and text-only events', () => {
  const data = parse('\uFEFF"time (ms)",x,y,message\n250,10,,"OK"\n350,,,"warning, plug loose"\n450,-3.5,1.2e-2,\n');
  assert.deepEqual(data.keys, ['x', 'y']);
  assert.deepEqual(xs(data), [0, 0, 0.1, 0.2]);
  assert.deepEqual(data.rows[1].values, { x: 10 });
  assert.deepEqual(data.rows[3].values, { x: -3.5, y: 0.012 });
  assert.equal(data.rows[2].event, 'Warning');
  assert.equal(data.skipped, 0);
  assert.equal(data.samples, 2);
  assert.equal(data.events, 1);
});

test('CSV respects clock columns, semicolons and tab separators', () => {
  for (const separator of [',', ';', '\t']) {
    const data = parse('time,a,b\n12:30:00,0,7\n12:30:01.25,10,6'.replaceAll(',', separator));
    assert.deepEqual(xs(data), [0, 0, 1.25]);
    assert.deepEqual(data.keys, ['a', 'b']);
  }
});

test('numeric-only streams get stable labels, no phantom first-column timestamp', () => {
  assert.deepEqual(parse('1\n2\n3').keys, ['value']);
  const data = parse('20,30\n21 31\n22\t32');
  assert.deepEqual(data.keys, ['ch1', 'ch2']);
  assert.equal(data.timed, false);
  assert.deepEqual(data.rows[1].values, { ch1: 21, ch2: 31 });
});

test('malformed, non-finite and inherited property names cannot become series', () => {
  const data = parse('constructor=3 __proto__=5 prototype=7 toString=9\nx=1e999 y=Infinity z=-NaN\nx=1.2.3\nok=1');
  assert.deepEqual(data.keys, ['ok']);
  assert.equal(data.skipped, 3);
  assert.equal(data.samples, 1);
  assert.deepEqual(data.rows[0].values, {});
  assert.deepEqual(parse(''), { rows: [], keys: [], timed: false, skipped: 0, samples: 0, events: 0 });
  assert.throws(() => parse(null), TypeError);
});

test('channel and per-line work limits do not disturb source line numbering', () => {
  const data = parse('a'.repeat(8500) + '\n' + Array.from({ length: 80 }, (_, i) => 'val' + i + '=0').join(' '));
  assert.equal(data.skipped, 1);
  assert.equal(data.rows[1].line, 2);
  assert.equal(data.keys.length, 32);
  assert.equal(Object.keys(data.rows[1].values).length, 32);
});

test('long traces keep timestamps and event positions stable', () => {
  const data = parse(Array.from({ length: 10000 }, (_, i) =>
    '[' + (2000 + i * 10) + ' ms] v=' + i + (i === 7402 ? ' TIMEOUT' : '')).join('\n'));
  assert.equal(data.samples, 10000);
  assert.equal(data.events, 1);
  assert.equal(data.rows[7402].event, 'Timeout');
  assert.equal(data.rows[7402].x, 74.02);
  assert.equal(data.rows.at(-1).x, 99.99);
});

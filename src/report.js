// Self-contained export. Neither renderer reads raw log text or file metadata.
(() => {
  'use strict';
  const home = 'github.com/liualex6677/serialslice';
  const labels = new Set(['Timeout', 'Restart', 'Error', 'Warning', 'Disconnect', 'Connected', 'Stop']);
  const palette = ['#43e3c4', '#ae93ff', '#f7c466', '#68bcff', '#fd8fc5', '#c1ed72', '#df996c', '#80e8ff'];
  const white = '#f3f7fb', muted = '#a0b2c7', accent = '#43e3c4', marker = '#ff906e';
  const finite = Number.isFinite;
  function number(n) {
    if (!finite(n)) return '—';
    const rounded = Number(n.toPrecision(7));
    return String(finite(rounded) ? rounded : n);
  }
  const clean = key => String(key).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').trim() || 'Unnamed';
  const position = (x, timed) => timed ? number(x) + ' s' : 'Sample ' + number(x);
  const lines = rows => !rows.length ? 'No lines' : rows.length === 1
    ? 'Line ' + rows[0].line : 'Lines ' + rows[0].line + '–' + rows[rows.length - 1].line;

  function summarize({ rows, keys, colors = [], focusLine }, limit) {
    const series = keys.slice(0, limit).map((key, i) => ({
      key, name: clean(key), color: colors[i] || palette[i % palette.length],
      count: 0, min: Infinity, max: -Infinity
    }));
    const events = [];
    let selected, samples = 0;
    for (const row of rows) {
      if (row.line === focusLine) selected = row;
      if (labels.has(row.event)) events.push(row);
      let sampled = false;
      for (const s of series) {
        const value = row.values?.[s.key];
        if (!finite(value)) continue;
        if (!s.count) s.first = value;
        s.last = value;
        s.min = Math.min(s.min, value);
        s.max = Math.max(s.max, value);
        s.count++;
        sampled = true;
      }
      if (sampled) samples++;
    }
    return { series, events, samples, selected };
  }

  // Inline code protects channel names from link, image and mention syntax in issues.
  function markdown(input) {
    const { rows, timed, demo } = input;
    const { series, events, samples, selected } = summarize(input, 32);
    const pos = row => position(row.x, timed);
    const body = ['### SerialSlice · ' + lines(rows), ''];
    if (demo) body.push('Simulated ESP32-C3 rover PWM commands.', '');
    if (rows.length) body.push(pos(rows[0]) + ' → ' + pos(rows[rows.length - 1]) +
      ' · ' + samples + ' samples · ' + events.length + ' events', '');
    if (selected) body.push('**Focus** · L' + selected.line + ' · ' + pos(selected) +
      (labels.has(selected.event) ? ' · ' + selected.event : ''), '');
    if (series.length) {
      body.push('| Signal | First | Last | Min | Max | Count |', '|:--|--:|--:|--:|--:|--:|');
      for (const s of series) {
        const name = s.name.replaceAll('`', '′').replaceAll('|', '│');
        body.push('| `' + name + '` | ' + [s.first, s.last, s.min, s.max, s.count].map(number).join(' | ') + ' |');
      }
      body.push('');
    }
    if (events.length) {
      body.push('**Events**', '');
      for (const row of events.slice(0, 24)) body.push('- L' + row.line + ' · ' + pos(row) + ' · ' + row.event);
      if (events.length > 24) body.push('- ' + (events.length - 24) + ' more events');
      body.push('');
    }
    body.push('[SerialSlice](https://' + home + ')');
    return body.join('\n');
  }

  function render(input) {
    const { rows, keys, timed, demo } = input;
    const { series, events, selected, samples } = summarize(input, 8);
    const focus = selected || events.find(row => row.event === 'Timeout') || events[0];
    const event = labels.has(focus?.event);
    const canvas = document.createElement('canvas');
    canvas.width = 1600;
    canvas.height = 866 + 45 * Math.max(series.length, 2);
    const ctx = canvas.getContext('2d');
    const left = 134, right = 1518, top = 270, bottom = 627;
    function text(label, x, y, size, color, bold = false, align = 'left', width = 1600, mono = false) {
      ctx.font = (bold ? '600 ' : '400 ') + size + 'px ' + (mono
        ? 'Consolas, "SFMono-Regular", monospace' : 'system-ui, sans-serif');
      ctx.textAlign = align;
      ctx.fillStyle = color;
      ctx.fillText(label, x, y, width);
    }
    function line(x1, y1, x2, y2, color, weight = 1) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineWidth = weight;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
    function box(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    const mono = (label, x, y, size, color, align = 'left', w) =>
      text(label, x, y, size, color, false, align, w, true);
    box(0, 0, canvas.width, canvas.height, '#0d1520');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.roundRect(63, 34, 54, 54, 15);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.beginPath();
    [[70, 63], [79, 63], [85, 46], [95, 76], [101, 57], [104, 63], [110, 63]]
      .forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.strokeStyle = '#091315';
    ctx.lineWidth = 4.5;
    ctx.stroke();
    text('SerialSlice', 134, 72, 34, white, true);
    mono('TRACE REPORT', 382, 70, 21, muted);
    mono(demo ? 'SIMULATED  /  ESP32-C3 PWM COMMANDS' : 'LOG EXCERPT', 1536, 70, 22,
      demo ? '#fac773' : muted, 'right');
    line(64, 101, 1536, 101, '#26394a', 2);
    const title = event ? focus.event : focus ? 'Focus' : 'Trace';
    text(title + (focus ? '  /  L' + focus.line : ''), 62, 175, 48, white, true, 'left', 470);
    if (focus) mono(position(focus.x, timed), 66, 211, 23, event ? marker : accent);
    const meta = [
      ['SOURCE', lines(rows)], ['SAMPLES', samples.toLocaleString('en-US')],
      ['EVENTS', events.length.toLocaleString('en-US')], ['SIGNALS', series.length + (keys.length > 8 ? ' of ' + keys.length : '')]
    ];
    meta.forEach(([name, value], i) => {
      const x = [882, 1110, 1320, 1536][i];
      mono(name, x, 149, 18, muted, 'right');
      text(value, x, 191, 29, white, true, 'right', i ? 192 : 345);
    });

    // Normalize first so even opposite-signed near-maximum floating point values fit.
    const data = series.filter(s => s.count);
    const min = data.length ? Math.min(...data.map(s => s.min)) : 0;
    const max = data.length ? Math.max(...data.map(s => s.max)) : 1;
    const scale = Math.max(Math.abs(min), Math.abs(max)) || 1;
    const span = max / scale - min / scale;
    const start = rows[0]?.x ?? 0, end = rows[rows.length - 1]?.x ?? start;
    const px = x => left + (right - left) * (start === end ? 0.5 : (x - start) / (end - start));
    const py = v => bottom - (bottom - top) * (span ? (v / scale - min / scale) / span : 0.5);
    box(left, top - 12, right - left, bottom - top + 24, '#0a111b');
    const ticks = !timed ? Math.min(6, end - start) : end === start ? 0 : 6;
    for (let i = 0; i <= ticks; i++) {
      const x = ticks ? start + (end - start) * (i / ticks) : start;
      const tick = timed ? x : Math.round(x);
      line(px(tick), top - 12, px(tick), bottom + 12, '#1c2c3b');
      if (rows.length) mono(timed ? number(tick) + ' s' : '#' + tick, px(tick), 677, 19, muted,
        ticks && !i ? 'left' : ticks && i === ticks ? 'right' : 'center', 188);
    }
    for (let i = 0; i <= 4; i++) {
      const y = bottom - i / 4 * (bottom - top);
      line(left, y, right, y, '#223140');
      if (data.length && (span || i === 2)) {
        mono(number((min / scale + i / 4 * span) * scale), left - 16, y + 7, 19, muted, 'right', 104);
      }
    }
    if (!samples) text('No numeric samples in this range', 830, 462, 27, muted, false, 'center');

    // Pixel buckets keep short spikes visible without building enormous paths.
    for (const s of data) {
      let bucket = -1, first, last, low, high;
      ctx.beginPath();
      function flush() {
        if (bucket < 0) return;
        ctx.lineTo(bucket, first);
        if (high !== low) {
          ctx.lineTo(bucket, low);
          ctx.lineTo(bucket, high);
          ctx.lineTo(bucket, last);
        }
      }
      for (const row of rows) {
        const v = row.values?.[s.key];
        if (!finite(v)) continue;
        const x = Math.round(px(row.x)), y = py(v);
        if (x !== bucket) {
          flush();
          bucket = x;
          first = low = high = y;
        }
        last = y;
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
      flush();
      ctx.lineWidth = 4.5;
      ctx.strokeStyle = s.color;
      ctx.stroke();
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(bucket, last, 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // In untimed logs a text event can share a sample's position. Prefer
    // the event label there, keeping a non-event focus in the heading.
    const positions = [];
    let shown = 0;
    function annotate(row) {
      const x = px(row.x);
      const center = Math.max(left + 104, Math.min(right - 104, x));
      if (positions.some(p => Math.abs(center - p) < 224)) return;
      positions.push(center);
      const isEvent = labels.has(row.event);
      if (isEvent) shown++;
      const color = !isEvent ? accent : row === focus ? marker : '#e8a384';
      ctx.setLineDash([7, 7]);
      line(x, top - 12, x, bottom + 12, color, row === focus ? 3 : 2);
      ctx.setLineDash([]);
      line(x - 4, top - 12, x + 4, top - 12, color, 7);
      mono((isEvent ? row.event : 'Focus') + ' · L' + row.line, center, 243, 20, color, 'center', 207);
    }
    if (event) annotate(focus);
    const timeout = events.find(row => row.event === 'Timeout');
    if (timeout && timeout !== focus) annotate(timeout);
    for (const row of events) if (row !== focus) annotate(row);
    if (focus && !event) annotate(focus);

    const columns = [66, 696, 906, 1116, 1326, 1536];
    ['SIGNAL', 'FIRST', 'LAST', 'MIN', 'MAX', 'COUNT'].forEach((name, i) =>
      mono(name, columns[i], 741, 19, muted, i ? 'right' : 'left'));
    line(64, 758, 1536, 758, '#2c3b4b');
    let clipped = false;
    series.forEach((s, i) => {
      const y = 795 + 45 * i;
      line(67, y - 8, 94, y - 8, s.color, 5);
      const chars = Array.from(s.name);
      ctx.font = '23px Consolas, "SFMono-Regular", monospace';
      while (chars.length && ctx.measureText(chars.join('')).width > 374) chars.pop();
      const label = chars.join('');
      if (label !== s.name) clipped = true;
      mono(label + (label === s.name ? '' : '…'), 113, y, 23, white, 'left', 400);
      [s.first, s.last, s.min, s.max, s.count].forEach((n, j) =>
        mono(number(n), columns[j + 1], y, 23, white, 'right', 181));
    });
    const notes = [timed ? 'Elapsed seconds' : 'Sample index', shown + ' of ' + events.length + ' events labeled'];
    if (clipped) notes.push('Names shortened');
    line(64, canvas.height - 82, 1536, canvas.height - 82, '#26394a');
    text(notes.join('  ·  '), 66, canvas.height - 33, 21, muted, false, 'left', 939);
    mono(home, 1536, canvas.height - 33, 21, muted, 'right');
    return canvas;
  }

  globalThis.SliceReport = { render, markdown };
})();

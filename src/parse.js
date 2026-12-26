// One physical line = one addressable row. Never run or interpolate log contents.
(() => {
  'use strict';

  const MAX_CHANNELS = 32;
  const MAX_LINE = 8192;
  const NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const FIELD = /(?:^|[^\p{L}\p{N}_.-])([\p{L}_][\p{L}\p{N}_.-]{0,47})\s*[:=]\s*([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)([a-zµμ°%]*)(?=$|[\s,;|}\])])/giu;
  const CLOCK = /^([01]?\d|2[0-3]):([0-5]\d):([0-5]\d(?:\.\d{1,9})?)/;
  const EVENTS = [
    ['Timeout', /\b(?:time[\s-]?out|timed\s+out|watchdog|wdt)\b|超时/i],
    ['Disconnect', /\b(?:disconnect(?:ed)?|(?:link|connection|signal)\s+lost|offline)\b|断开|断连|掉线/i],
    ['Restart', /\b(?:reboot(?:ing|ed)?|restart(?:ing|ed)?|reset|rst|boot(?:ing|ed)?)\b|重启|复位/i],
    ['Error', /\b(?:err(?:or)?|fault|fail(?:ed|ure)?|panic|fatal|exception|crash(?:ed)?)\b|故障|错误|异常/i],
    ['Warning', /\bwarn(?:ing)?\b|警告|告警/i],
    ['Stop', /\b(?:stop(?:ped|ping)?|e-stop|halt(?:ed)?)\b|急停|停止/i],
    ['Connected', /\b(?:re)?connected\b|已连接/i],
  ];

  function eventOf(text) {
    // "timeout=0" is telemetry. "HEARTBEAT_TIMEOUT" is an event.
    const message = text.replace(FIELD, ' ').replaceAll('_', ' ');
    return EVENTS.find(([, pattern]) => pattern.test(message))?.[0] || null;
  }

  function clock(match) {
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }

  function seconds(value, unit) {
    switch (unit.toLowerCase()) {
      case 'ms': return value / 1000;
      case 'us': case 'µs': case 'μs': return value / 1e6;
      default: return value;
    }
  }

  function timeUnit(name) {
    const key = name.toLowerCase().replace(/[\s_()[\].-]/g, '');
    const match = /^(?:t|time|timestamp|elapsed)(ms|[uµμ]s|s|sec)?$/.exec(key);
    if (match) return match[1] || 's';
    if (key === 'millis' || key === 'ms') return 'ms';
    if (key === 'micros' || key === 'us') return 'us';
    return null;
  }

  function prefix(text) {
    // Typical Arduino monitor output: "12:00:05.430 -> ax:0.8".
    const bracket = text.startsWith('[');
    const start = bracket ? text.slice(1).trimStart() : text;
    const hms = CLOCK.exec(start);
    if (hms) {
      const rest = start.slice(hms[0].length);
      if (bracket ? /^\s*\]/.test(rest) : /^(?:\s|$|->)/.test(rest)) {
        return [clock(hms), rest.replace(/^\s*\]?\s*(?:->)?/, '').trimStart()];
      }
    }
    const stamp = /^\[\s*(\d{1,18}(?:\.\d+)?)\s*(ms|[uµμ]s|s)?\s*\]\s*/i.exec(text)
      || /^(\d{1,18}(?:\.\d+)?)\s*(ms|[uµμ]s|s)\s+/i.exec(text);
    if (stamp) return [seconds(Number(stamp[1]), stamp[2] || 'ms'), text.slice(stamp[0].length)];
    return [null, text];
  }

  // Single-line CSV only. Preserve missing fields and reject unclosed quotes.
  function fields(text, delimiter) {
    if (!text.includes('"')) return text.split(delimiter).map(s => s.trim());
    let quoted = false, field = '';
    const parts = [];
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && text[i] === delimiter) {
        parts.push(field.trim());
        field = '';
      } else field += text[i];
    }
    if (quoted) return [];
    parts.push(field.trim());
    return parts;
  }

  function validKey(key) {
    return /^[\p{L}_][\p{L}\p{N}_ .%°/()[\]²-]{0,47}$/u.test(key)
      && key !== 'prototype' && !Object.hasOwn(Object.prototype, key);
  }

  function parse(text) {
    if (typeof text !== 'string') throw new TypeError('Expected a string of log data');
    const lines = text.split(/\r\n?|\n/);
    if (lines.at(-1) === '') lines.pop();
    const keys = new Set(), rows = [];
    let header = null, delimiter = null;
    let skipped = 0, samples = 0, events = 0;
    let first = null, last = null, reliable = true;

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i];
      const row = { line: i + 1, raw, x: null, values: {}, event: null };
      rows.push(row);
      if (!raw.trim()) continue;
      if (raw.length > MAX_LINE) { skipped++; continue; }
      // In tab-separated data a clock is a column, not a serial prefix.
      const content = delimiter === '\t' ? raw : raw.trim();
      let [stamp, body] = header && content.includes(delimiter) ? [null, content] : prefix(content);
      let hasData = false;
      function add(name, value, unit = '') {
        if (!Number.isFinite(value) || !validKey(name)) return;
        const time = timeUnit(name);
        if (time) {
          if (stamp === null) stamp = seconds(value, unit || time);
          return;
        }
        if (keys.size >= MAX_CHANNELS && !keys.has(name)) return;
        keys.add(name);
        row.values[name] = value;
        hasData = true;
      }

      const sep = delimiter || [',', '\t', ';'].find(d => body.includes(d));
      const cells = sep && body.includes(sep) ? fields(body, sep) : [];
      if (!header && cells.length >= 2 && cells.length <= MAX_CHANNELS + 2
          && cells.every(validKey) && new Set(cells).size === cells.length
          && (lines[i + 1]?.length || 0) <= MAX_LINE
          && fields(lines[i + 1] || '', sep).some(v => NUMBER.test(v))) {
        header = cells;
        delimiter = sep;
        continue;
      }
      if (header && cells.length && (cells.some(cell => NUMBER.test(cell)) || body.search(FIELD) < 0)) {
        if (cells.length > header.length) { skipped++; continue; }
        const notes = [];
        for (let j = 0; j < cells.length; j++) {
          const key = header[j], cell = cells[j];
          if (NUMBER.test(cell)) add(key, Number(cell));
          else if (timeUnit(key) && CLOCK.test(cell)) stamp = clock(CLOCK.exec(cell));
          else if (cell) notes.push(cell);
        }
        row.event = eventOf(notes.join(' '));
      } else {
        row.event = eventOf(body);
        for (const match of body.matchAll(FIELD)) add(match[1], Number(match[2]), match[3]);
        if (!hasData && body) {
          const parts = cells.length ? cells : body.split(/\s+/);
          if (parts.every(v => NUMBER.test(v))) {
            parts.slice(0, MAX_CHANNELS).forEach((v, j) => {
              add(parts.length === 1 ? 'value' : 'ch' + (j + 1), Number(v));
            });
          }
        }
      }
      if (!hasData && !row.event) { skipped++; continue; }
      if (hasData) samples++;
      if (row.event) events++;
      if (stamp === null) {
        if (hasData) reliable = false;
      } else {
        if (first === null) first = stamp;
        if (last !== null && stamp < last) reliable = false;
        last = stamp;
        row.x = stamp;
      }
    }

    // Don't invent time across a board reset. Text-only lines stay beside the
    // preceding sample when they don't have a timestamp of their own.
    const timed = reliable && first !== null && last > first && Number.isFinite(last - first);
    let sample = 0, x = 0;
    for (const row of rows) {
      if (timed) {
        if (row.x !== null) x = Number((row.x - first).toFixed(9));
        row.x = x;
      } else {
        if (Object.keys(row.values).length) sample++;
        row.x = Math.max(1, sample);
      }
    }
    return { rows, keys: [...keys], timed, skipped, samples, events };
  }

  globalThis.SliceParser = { parse };
})();

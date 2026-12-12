'use strict';

const ANSI_RE = /\x1b\[[0-9;]*[A-Za-z]|\x1b\][^\x07]*(?:\x07|\x1b\\)/g;

function stripAnsi(value) {
  return String(value).replace(ANSI_RE, '');
}

function codePointWidth(code) {
  if (code === 0) return 0;
  if (code < 32) return 0;
  if (code >= 0x7f && code < 0xa0) return 0;
  if (code >= 0x300 && code <= 0x36f) return 0;
  if (code >= 0x483 && code <= 0x489) return 0;
  if (code >= 0x591 && code <= 0x5bd) return 0;
  if (code >= 0x610 && code <= 0x61a) return 0;
  if (code >= 0x64b && code <= 0x65f) return 0;
  if (code >= 0x670 && code <= 0x670) return 0;
  if (code >= 0x6d6 && code <= 0x6dc) return 0;
  if (code >= 0x200b && code <= 0x200f) return 0;
  if (code >= 0x202a && code <= 0x202e) return 0;
  if (code >= 0x2060 && code <= 0x2064) return 0;
  if (code >= 0x20d0 && code <= 0x20ff) return 0;
  if (code >= 0xfe00 && code <= 0xfe0f) return 0;
  if (code >= 0xfe20 && code <= 0xfe2f) return 0;
  if (code >= 0x1ab0 && code <= 0x1aff) return 0;
  if (code >= 0x1dc0 && code <= 0x1dff) return 0;
  if (code >= 0xfe00 && code <= 0xfe0f) return 0;
  if (code === 0x200d) return 0;
  if (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xa960 && code <= 0xa97f) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe10 && code <= 0xfe19) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    (code >= 0x1f300 && code <= 0x1f64f) ||
    (code >= 0x1f900 && code <= 0x1f9ff) ||
    (code >= 0x1fa70 && code <= 0x1faff) ||
    (code >= 0x1f680 && code <= 0x1f6ff) ||
    (code >= 0x2600 && code <= 0x27bf)
  ) {
    return 2;
  }
  return 1;
}

function width(value) {
  let total = 0;
  for (const char of stripAnsi(value)) total += codePointWidth(char.codePointAt(0));
  return total;
}

function truncate(value, max, tail = '…') {
  const text = String(value);
  if (max <= 0) return '';
  if (width(text) <= max) return text;
  const budget = Math.max(0, max - width(tail));
  let out = '';
  let used = 0;
  for (const char of text) {
    const w = codePointWidth(char.codePointAt(0));
    if (used + w > budget) break;
    out += char;
    used += w;
  }
  return out + tail;
}

function pad(value, size, align = 'left') {
  const text = String(value);
  const gap = Math.max(0, size - width(text));
  if (align === 'right') return ' '.repeat(gap) + text;
  if (align === 'center') {
    const left = Math.floor(gap / 2);
    return ' '.repeat(left) + text + ' '.repeat(gap - left);
  }
  return text + ' '.repeat(gap);
}

function wrap(text, max) {
  const limit = Math.max(1, max);
  const source = String(text).replace(/\r/g, '');
  const lines = [];
  for (const paragraph of source.split('\n')) {
    if (!paragraph.trim()) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      if (!word) continue;
      if (!line) {
        if (width(word) <= limit) {
          line = word;
          continue;
        }
        let rest = word;
        while (width(rest) > limit) {
          let cut = '';
          let used = 0;
          for (const char of rest) {
            const w = codePointWidth(char.codePointAt(0));
            if (used + w > limit) break;
            cut += char;
            used += w;
          }
          lines.push(cut);
          rest = rest.slice(cut.length);
        }
        line = rest;
        continue;
      }
      if (width(line) + 1 + width(word) <= limit) {
        line += ' ' + word;
        continue;
      }
      lines.push(line);
      line = word;
      if (width(line) > limit) {
        let rest = line;
        line = '';
        while (width(rest) > limit) {
          let cut = '';
          let used = 0;
          for (const char of rest) {
            const w = codePointWidth(char.codePointAt(0));
            if (used + w > limit) break;
            cut += char;
            used += w;
          }
          lines.push(cut);
          rest = rest.slice(cut.length);
        }
        line = rest;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function cutAnsi(value, max) {
  const text = String(value);
  if (width(text) <= max) return text;
  let out = '';
  let used = 0;
  const pattern = /\x1b\[[0-9;]*[A-Za-z]|\x1b\][^\x07]*(?:\x07|\x1b\\)|[\s\S]/gu;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    const token = match[0];
    if (token.startsWith('\x1b')) {
      out += token;
      continue;
    }
    const w = codePointWidth(token.codePointAt(0));
    if (used + w > max) {
      out += '\x1b[0m';
      break;
    }
    out += token;
    used += w;
  }
  return out;
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm || singular + 's'}`;
}

function number(value, digits = 2) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '–';
  return Number(value).toFixed(digits);
}

function signed(value, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '–';
  const text = Math.abs(n).toFixed(digits);
  if (n > 0) return `+${text}`;
  if (n < 0) return `-${text}`;
  return text;
}

function slugToName(slug) {
  return String(slug)
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

module.exports = {
  stripAnsi,
  width,
  truncate,
  cutAnsi,
  pad,
  wrap,
  plural,
  number,
  signed,
  slugToName,
  codePointWidth,
};

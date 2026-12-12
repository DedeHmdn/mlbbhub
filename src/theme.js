'use strict';

const enabled = process.env.NO_COLOR === undefined && process.env.TERM !== 'dumb';

const COLORS = {
  bg: '#0b0e14',
  panel: '#10141c',
  panelAlt: '#151a24',
  border: '#232936',
  borderSoft: '#1a202c',
  text: '#e6e9ef',
  muted: '#98a2b3',
  faint: '#5b6475',
  gold: '#c8aa6e',
  goldBright: '#f0d9a0',
  goldDim: '#8a7448',
  red: '#e5484d',
  green: '#46c28e',
  blue: '#5a9bff',
  purple: '#a78bfa',
  cyan: '#4dd4c6',
  orange: '#f2a65a',
};

const cache = new Map();

function rgb(hex) {
  const key = hex.replace('#', '');
  return [parseInt(key.slice(0, 2), 16), parseInt(key.slice(2, 4), 16), parseInt(key.slice(4, 6), 16)];
}

function fgCode(hex) {
  const key = `f${hex}`;
  if (!cache.has(key)) {
    const [r, g, b] = rgb(hex);
    cache.set(key, `38;2;${r};${g};${b}`);
  }
  return cache.get(key);
}

function bgCode(hex) {
  const key = `b${hex}`;
  if (!cache.has(key)) {
    const [r, g, b] = rgb(hex);
    cache.set(key, `48;2;${r};${g};${b}`);
  }
  return cache.get(key);
}

function paint(text, options = {}) {
  const value = String(text);
  if (!enabled) return value;
  const codes = [];
  if (options.bold) codes.push('1');
  if (options.dim) codes.push('2');
  if (options.italic) codes.push('3');
  if (options.underline) codes.push('4');
  if (options.fg) codes.push(fgCode(COLORS[options.fg] || options.fg));
  if (options.bg) codes.push(bgCode(COLORS[options.bg] || options.bg));
  if (!codes.length) return value;
  return `\x1b[${codes.join(';')}m${value}\x1b[0m`;
}

function fg(name, text) {
  return paint(text, { fg: name });
}

function bold(text) {
  return paint(text, { bold: true });
}

const t = {
  enabled,
  COLORS,
  paint,
  fg,
  bold,
  text: (value) => paint(value, { fg: 'text' }),
  muted: (value) => paint(value, { fg: 'muted' }),
  faint: (value) => paint(value, { fg: 'faint' }),
  gold: (value) => paint(value, { fg: 'gold' }),
  goldBright: (value) => paint(value, { fg: 'goldBright', bold: true }),
  red: (value) => paint(value, { fg: 'red' }),
  green: (value) => paint(value, { fg: 'green' }),
  blue: (value) => paint(value, { fg: 'blue' }),
  purple: (value) => paint(value, { fg: 'purple' }),
  cyan: (value) => paint(value, { fg: 'cyan' }),
  orange: (value) => paint(value, { fg: 'orange' }),
  heading: (value) => paint(value, { fg: 'goldBright', bold: true }),
  label: (value) => paint(value, { fg: 'muted' }),
  selected: (value, base = 'text') => paint(value, { fg: 'goldBright', bg: 'panelAlt', bold: true }),
  divider: (value) => paint(value, { fg: 'border' }),
  badge: (label, color) => paint(` ${label} `, { fg: 'bg', bg: color, bold: true }),
};

module.exports = t;

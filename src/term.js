'use strict';

const readline = require('node:readline');

class Terminal {
  constructor(options = {}) {
    this.stdin = options.stdin || process.stdin;
    this.stdout = options.stdout || process.stdout;
    this.started = false;
    this.onKey = null;
    this.onResize = null;
    this._keyHandler = null;
    this._resizeHandler = null;
    this._exitHandler = null;
    this._lastFrame = [];
  }

  get cols() {
    return Math.max(40, this.stdout.columns || 100);
  }

  get rows() {
    return Math.max(12, this.stdout.rows || 30);
  }

  start() {
    if (this.started) return;
    if (!this.stdin.isTTY || !this.stdout.isTTY) {
      throw new Error('Butuh terminal interaktif (TTY).');
    }
    this.started = true;
    readline.emitKeypressEvents(this.stdin);
    if (typeof this.stdin.setRawMode === 'function') this.stdin.setRawMode(true);
    this.stdin.resume();
    this.stdin.setEncoding('utf8');
    this.stdout.write('\x1b[?1049h\x1b[?25l\x1b[2J\x1b[H');
    this.stdout.write('\x1b]0;MLBBHub\x07');

    this._keyHandler = (str, key) => {
      if (!this.onKey) return;
      const event = normalizeKey(str, key);
      if (event) this.onKey(event);
    };
    this._resizeHandler = () => {
      this.repaint();
      if (this.onResize) this.onResize();
    };
    this._exitHandler = () => this.stop();
    this.stdin.on('keypress', this._keyHandler);
    this.stdout.on('resize', this._resizeHandler);
    process.on('exit', this._exitHandler);
    process.on('SIGTERM', this._exitHandler);
  }

  stop() {
    if (!this.started) return;
    this.started = false;
    try {
      this.stdin.removeListener('keypress', this._keyHandler);
      this.stdout.removeListener('resize', this._resizeHandler);
      process.removeListener('exit', this._exitHandler);
      process.removeListener('SIGTERM', this._exitHandler);
      if (typeof this.stdin.setRawMode === 'function') this.stdin.setRawMode(false);
      this.stdin.pause();
      this.stdout.write('\x1b[0m\x1b[?25h\x1b[?1049l');
    } catch {
    }
  }

  repaint() {
    if (!this.started) return;
    this.draw(this._lastFrame);
  }

  draw(lines) {
    if (!this.started) return;
    const rows = this.rows;
    const cols = this.cols;
    this._lastFrame = lines;
    let out = '\x1b[H';
    for (let index = 0; index < rows; index += 1) {
      const raw = lines[index] === undefined ? '' : String(lines[index]);
      const line = raw.includes('\n') ? raw.replace(/\n/g, ' ') : raw;
      out += line + (index < rows - 1 ? '\x1b[K\r\n' : '\x1b[K');
    }
    const last = lines[rows - 1] === undefined ? '' : String(lines[rows - 1]);
    if (last.length < cols) out += '';
    this.stdout.write(out);
  }

  clear() {
    this.stdout.write('\x1b[2J\x1b[H');
  }
}

function normalizeKey(str, key = {}) {
  const name = key.name || '';
  if (key.ctrl && name === 'c') return { name: 'ctrl-c' };
  if (key.ctrl && name === 'l') return { name: 'ctrl-l' };
  if (key.ctrl && name === 'u') return { name: 'ctrl-u' };
  if (key.ctrl && name === 'w') return { name: 'ctrl-w' };
  const map = {
    up: 'up',
    down: 'down',
    left: 'left',
    right: 'right',
    return: 'enter',
    enter: 'enter',
    escape: 'escape',
    tab: 'tab',
    backspace: 'backspace',
    delete: 'delete',
    home: 'home',
    end: 'end',
    pageup: 'pageup',
    pagedown: 'pagedown',
    space: 'space',
  };
  if (map[name]) return { name: map[name], sequence: key.sequence || '' };
  if (str && str.length && !key.meta) {
    if (/^[\x20-\x7e]+$/.test(str)) return { name: 'char', char: str, sequence: str };
  }
  if (key.meta && str) return { name: 'meta', char: str };
  return { name: name || 'unknown' };
}

module.exports = { Terminal };

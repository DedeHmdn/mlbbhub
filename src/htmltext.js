'use strict';

const ORIGIN = 'https://mlbbhub.com';

const SKIP_TAGS = new Set(['script', 'style', 'svg', 'noscript', 'template', 'iframe', 'nav', 'footer', 'aside', 'form']);
const BLOCK_TAGS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'blockquote', 'pre', 'dt', 'dd']);

function decodeEntities(value) {
  return String(value)
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&hellip;/gi, '…')
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&rsquo;/gi, '’')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&times;/gi, '×')
    .replace(/&middot;/gi, '·')
    .replace(/&rarr;/gi, '→')
    .replace(/&larr;/gi, '←');
}

function absolute(url) {
  if (!url) return null;
  const value = decodeEntities(String(url)).trim();
  if (!value) return null;
  if (/^(https?:)?\/\//i.test(value)) return value.startsWith('//') ? `https:${value}` : value;
  if (value.startsWith('/')) return ORIGIN + value;
  return null;
}

function originalImage(url) {
  if (!url) return null;
  let current = url;
  for (let depth = 0; depth < 3; depth += 1) {
    try {
      const parsed = new URL(current);
      const isProxy =
        parsed.hostname === 'wsrv.nl' ||
        parsed.hostname.endsWith('.wsrv.nl') ||
        parsed.pathname === '/_next/image';
      if (!isProxy) return current;
      const inner = parsed.searchParams.get('url');
      if (!inner) return current;
      current = decodeEntities(decodeURIComponent(inner));
    } catch {
      return current;
    }
  }
  return current;
}

function extractMain(html) {
  const match = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html);
  if (match) return match[1];
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html);
  return body ? body[1] : html;
}

function parseAttributes(raw) {
  const attrs = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let match;
  while ((match = pattern.exec(raw)) !== null) {
    attrs[match[1].toLowerCase()] = match[3] ?? match[4] ?? match[5] ?? '';
  }
  return attrs;
}

function normalize(value) {
  return decodeEntities(value)
    .replace(/\r/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/ +([,.;:!?%\]\)])/g, '$1')
    .replace(/([\[(\(]) +/g, '$1')
    .trim();
}
function blocksFromHtml(html, options = {}) {
  const blocks = [];
  const media = [];
  let buffer = '';
  let blockType = null;
  let skipDepth = 0;
  let cell = null;
  let row = null;
  let preformatted = false;

  const flush = (type, extra = {}) => {
    const value = normalize(buffer);
    buffer = '';
    if (!value) return;
    if (type === 'cell') return;
    blocks.push({ type, text: value, ...extra });
  };

  const pattern = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let match;
  let last = 0;

  while ((match = pattern.exec(html)) !== null) {
    const chunk = html.slice(last, match.index);
    if (chunk) {
      if (!skipDepth) {
        if (cell !== null) cell += chunk;
        else buffer += preformatted ? chunk : chunk.replace(/\s+/g, ' ');
      }
    }
    last = pattern.lastIndex;

    const full = match[0];
    if (full.startsWith('<!--')) continue;
    const tag = match[1].toLowerCase();
    const closing = /^<\//.test(full);
    const attrs = parseAttributes(match[2] || '');
    const inlineSpace = () => {
      if (preformatted || !buffer) return;
      if (/\s$/.test(buffer)) return;
      buffer += ' ';
    };

    if (closing) {
      if (SKIP_TAGS.has(tag)) {
        skipDepth = Math.max(0, skipDepth - 1);
        continue;
      }
      if (skipDepth) continue;
      if (tag === 'td' || tag === 'th') {
        if (cell !== null) {
          row.cells.push(normalize(cell));
          cell = null;
        }
        continue;
      }
      if (tag === 'tr') {
        if (row && row.cells.some((value) => value)) blocks.push(row);
        row = null;
        continue;
      }
      if (BLOCK_TAGS.has(tag) && blockType === tag) {
        flush(preformatted && tag === 'pre' ? 'pre' : tag);
        blockType = null;
        preformatted = false;
        continue;
      }
      if (tag === 'br') buffer += '\n';
      else inlineSpace();
      continue;
    }

    if (SKIP_TAGS.has(tag)) {
      skipDepth += 1;
      continue;
    }
    if (skipDepth) continue;

    if (tag === 'img') {
      const src = originalImage(absolute(attrs.src || (attrs.srcset || '').split(',')[0].trim().split(' ')[0]));
      if (src && !src.includes('/sponsors/') && !media.includes(src)) {
        media.push(src);
      }
      continue;
    }
    if (tag === 'source') {
      const src = originalImage(absolute(attrs.src || (attrs.srcset || '').split(',')[0].trim().split(' ')[0]));
      if (src && !media.includes(src)) media.push(src);
      continue;
    }
    if (tag === 'br') {
      buffer += '\n';
      continue;
    }
    if (tag === 'table') {
      flush('p');
      continue;
    }
    if (tag === 'tr') {
      flush('p');
      row = { type: 'row', cells: [] };
      continue;
    }
    if (tag === 'td' || tag === 'th') {
      if (!row) row = { type: 'row', cells: [] };
      cell = '';
      continue;
    }
    if (BLOCK_TAGS.has(tag)) {
      flush('p');
      if (tag === 'pre') preformatted = true;
      blockType = tag;
      continue;
    }
    inlineSpace();
  }

  const tail = html.slice(last);
  if (tail && !skipDepth) buffer += tail;
  flush(blockType || 'p');

  const cleaned = [];
  for (const block of blocks) {
    if (block.type === 'row') {
      const cells = block.cells.map((value) => value.replace(/\n+/g, ' ').trim());
      if (cells.some(Boolean)) cleaned.push({ type: 'row', cells });
      continue;
    }
    if (!block.text) continue;
    const lastBlock = cleaned[cleaned.length - 1];
    if (lastBlock && lastBlock.type === block.type && lastBlock.text === block.text) continue;
    cleaned.push(block);
  }

  if (options.limit) return { blocks: cleaned.slice(0, options.limit), media };
  return { blocks: cleaned, media };
}

function textFromHtml(html) {
  return normalize(
    String(html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function linksFromHtml(html) {
  const links = [];
  const pattern = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    const href = attrs.href || '';
    if (!href.startsWith('/')) continue;
    const text = textFromHtml(match[2]);
    if (!text) continue;
    links.push({ href, text, title: attrs.title || '', aria: attrs['aria-label'] || '' });
  }
  return links;
}

function imagesFromHtml(html) {
  const images = [];
  const pattern = /<img\b([^>]*)>/gi;
  let match;
  while ((match = pattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[1]);
    const src = originalImage(absolute(attrs.src || (attrs.srcset || '').split(',')[0].trim().split(' ')[0]));
    if (src && !src.includes('/sponsors/') && !images.includes(src)) {
      images.push({ src, alt: attrs.alt || '' });
    }
  }
  return images;
}

module.exports = {
  blocksFromHtml,
  extractMain,
  textFromHtml,
  linksFromHtml,
  imagesFromHtml,
  decodeEntities,
  absolute,
  normalize,
};

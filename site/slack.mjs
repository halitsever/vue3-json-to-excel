import { readTable, widthOf } from './tables.mjs';

export const BLOCK_LIMIT = 12000;

const FENCE = /^\s*(`{3,}|~{3,})\s*([^`]*)$/;
const RULE = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const SEPARATOR = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;

const escapeText = (text) => text.replace(/&(?!(?:amp|lt|gt);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/**
 * One line of Markdown in Slack's own syntax. A bot message (`app`) writes links as <url|text> and has to escape & < >,
 * a typed message takes [text](url). Finished parts wait in `kept`, so that no later rule touches them.
 */
export function inline(source, app = false, plain = false) {
  const kept = [];
  const keep = (text) => `\uE000${kept.push(text) - 1}\uE001`;
  const safe = app && !plain ? escapeText : (text) => text;
  const mark = (sign) => (plain ? '' : keep(sign));
  const link = (label, url) => {
    const text = inline(label, false, true);
    if (plain) return keep(text || url);
    if (app) return keep(`<${escapeText(url)}${text && text !== url ? '|' + escapeText(text).replace(/\|/g, '¦') : ''}>`);
    return keep(text && text !== url ? `[${text}](${url})` : url);
  };
  let text = source
    .replace(/(`+)(.+?)\1(?!`)/g, (_, tick, code) => keep(plain ? code.trim() : '`' + safe(code.trim()) + '`'))
    .replace(/\\([\\`*_{}[\]()#+\-.!|~<>&])/g, (_, c) => keep(safe(c)))
    .replace(/!?\[((?:[^[\]]|\[[^\]]*\])*)\]\(\s*<?([^\s()<>]+(?:\([^\s()]*\)[^\s()<>]*)*)>?(?:\s+["'(][^)]*)?\)/g, (_, label, url) => link(label, url))
    .replace(/<((?:https?|mailto):[^\s>]+)>/g, (_, url) => link('', url))
    .replace(/https?:\/\/[^\s<>\uE000]+/g, (url) => keep(safe(url)))
    .replace(/<br\s*\/?>/gi, '\n');
  const wrap = (sign) => (_, before, body) => before + mark(sign) + body + mark(sign);
  text = text
    .replace(/()\*\*\*(?=\S)(.+?)(?<=\S)\*\*\*/g, (_, before, body) => mark('*') + mark('_') + body + mark('_') + mark('*'))
    .replace(/()\*\*(?=\S)(.+?)(?<=\S)\*\*(?!\*)/g, wrap('*'))
    .replace(/(^|[^\p{L}\p{N}_])__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}_])/gu, wrap('*'))
    .replace(/()\*(?=[^\s*])([^*]*?[^\s*]|[^\s*])\*/g, wrap('_'))
    .replace(/(^|[^\p{L}\p{N}_])_(?=\S)(.+?)(?<=\S)_(?![\p{L}\p{N}_])/gu, wrap('_'))
    .replace(/()~~(?=\S)(.+?)(?<=\S)~~/g, wrap('~'));
  text = safe(text);
  while (/\uE000\d+\uE001/.test(text)) text = text.replace(/\uE000(\d+)\uE001/g, (_, i) => kept[i]);
  return text;
}

/** Slack messages have no table syntax. A code block keeps the columns under each other. */
export function tableText(lines) {
  const { rows, aligns } = readTable(lines.join('\n'));
  const count = rows[0].length;
  const cells = rows.map((row) => Array.from({ length: count }, (_, i) => inline(row[i] ?? '', false, true).replace(/\s*\n\s*/g, ' ')));
  const widths = Array.from({ length: count }, (_, i) => Math.max(1, ...cells.map((row) => widthOf(row[i]))));
  const line = (row) =>
    row
      .map((text, i) => {
        const space = widths[i] - widthOf(text);
        const left = aligns[i] === 'right' ? space : aligns[i] === 'center' ? space >> 1 : 0;
        return ' '.repeat(left) + text + ' '.repeat(space - left);
      })
      .join('  ')
      .trimEnd();
  return [line(cells[0]), widths.map((w) => '-'.repeat(w)).join('  '), ...cells.slice(1).map(line)];
}

/** Markdown to the text of a Slack message. `app` is for bots and webhooks, otherwise for a message typed by a person. */
export function toSlack(markdown, app = false) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const code = (body) => out.push('```', ...body.map((line) => (app ? escapeText(line) : line)), '```');
  for (let i = 0; i < lines.length; i++) {
    const fence = lines[i].match(FENCE);
    if (fence) {
      const end = new RegExp(`^\\s*${fence[1][0]}{${fence[1].length},}\\s*$`);
      const body = [];
      while (++i < lines.length && !end.test(lines[i])) body.push(lines[i]);
      code(body);
      continue;
    }
    if (lines[i].includes('|') && SEPARATOR.test(lines[i + 1] ?? '') && lines[i + 1].includes('-')) {
      const table = [lines[i], lines[++i]];
      while (lines[i + 1]?.includes('|')) table.push(lines[++i]);
      if (readTable(table.join('\n')).aligns.length) {
        code(tableText(table));
        continue;
      }
      i -= table.length - 1;
    }
    if (RULE.test(lines[i])) {
      out.push('──────────');
      continue;
    }
    const [, quote, rest] = lines[i].match(/^((?:\s{0,3}>\s?)*)(.*)$/s);
    const heading = rest.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/);
    const item = rest.match(/^(\s*)([-*+]|\d+[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/);
    let text;
    if (heading) {
      const words = inline(heading[1], false, true);
      text = words && `*${app ? escapeText(words) : words}*`;
    } else if (item) {
      const [, indent, sign, box, body] = item;
      const bullet = box ? (box === ' ' ? '☐' : '☑') : /\d/.test(sign) ? sign : app ? '•' : '-';
      text = `${indent}${bullet} ${inline(body, app)}`;
    } else text = inline(rest, app);
    out.push(...text.split('\n').map((line) => (quote ? '>' + line : line)));
  }
  return out.join('\n').trim();
}

/** The payload for a markdown block. Slack reads real Markdown there, tables included. */
export const toBlock = (markdown) => JSON.stringify({ blocks: [{ type: 'markdown', text: markdown.trim() }] }, null, 2);

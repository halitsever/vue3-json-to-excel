import assert from 'node:assert/strict';
import test from 'node:test';
import { inline, toBlock, toSlack } from '../site/slack.mjs';

test('changes the inline marks', () => {
  const cases = [
    ['**bold** and *italic* and _too_ and ~~gone~~', '*bold* and _italic_ and _too_ and ~gone~'],
    ['__bold__ ***both***', '*bold* *_both_*'],
    ['**this is _very_ important**', '*this is _very_ important*'],
    ['**a *b* c**', '*a _b_ c*'],
    ['2 * 3 * 4 and snake_case_name and __init__.py', '2 * 3 * 4 and snake_case_name and *init*.py'],
    ['`**code**` stays', '`**code**` stays'],
    ['\\*not italic\\*', '*not italic*'],
    ['[docs](https://a.dev/x_y_z)', '[docs](https://a.dev/x_y_z)'],
    ['https://a.dev/some_long_path_here', 'https://a.dev/some_long_path_here'],
    ['![Logo](https://a.dev/l.png "t")', '[Logo](https://a.dev/l.png)'],
    ['[wiki](https://a.dev/B_(c))', '[wiki](https://a.dev/B_(c))'],
  ];
  for (const [from, to] of cases) assert.equal(inline(from), to);
});

test('writes links and escapes for bots', () => {
  assert.equal(inline('[R&D <plan>](https://a.dev/?a=1&b=2)', true), '<https://a.dev/?a=1&amp;b=2|R&amp;D &lt;plan&gt;>');
  assert.equal(inline('a < b && **c > d** `x<y>`', true), 'a &lt; b &amp;&amp; *c &gt; d* `x&lt;y&gt;`');
  assert.equal(inline('<https://a.dev>', true), '<https://a.dev>');
  assert.equal(inline('[**bold** link](https://a.dev)', true), '<https://a.dev|bold link>');
});

test('changes whole blocks', () => {
  const md = '# Plan for **May**\n\n* one\n  + two\n1. three\n- [x] done\n- [ ] open\n\n> quoted **text**\n\n---\n```js\nconst a = "**";\n```';
  assert.equal(toSlack(md), '*Plan for May*\n\n- one\n  - two\n1. three\n☑ done\n☐ open\n\n>quoted *text*\n\n──────────\n```\nconst a = "**";\n```');
  assert.match(toSlack(md, true), /\n• one\n {2}• two\n/);
});

test('puts tables in a code block', () => {
  const md = 'Before\n\n| Plan | Price |\n| :-- | --: |\n| **Free** | 0 |\n| Team \\| Pro | $12 |\n\nAfter';
  assert.equal(toSlack(md), 'Before\n\n```\nPlan        Price\n----------  -----\nFree            0\nTeam | Pro    $12\n```\n\nAfter');
  assert.equal(toSlack('a | b\nplain'), 'a | b\nplain');
});

test('the block keeps the Markdown as it is', () => {
  assert.deepEqual(JSON.parse(toBlock('| a |\n| - |\n')), { blocks: [{ type: 'markdown', text: '| a |\n| - |' }] });
});

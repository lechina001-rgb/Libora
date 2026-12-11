const test = require('node:test');
const assert = require('node:assert/strict');
const { decodeBookText, splitBookText } = require('../src/bookContent');
const { extractChapters } = require('../src/chapterParser');

test('splits a full text file into numbered pages and preserves chapter headings', () => {
  const pages = splitBookText(`Chương 1\n${'a'.repeat(6000)}\nChương 2\nNội dung chương hai.`);

  assert.deepEqual(pages.map((text, index) => ({ page: index + 1, text })), [
    { page: 1, text: 'Chương 1' },
    { page: 2, text: 'a'.repeat(6000) },
    { page: 3, text: 'Chương 2\nNội dung chương hai.' },
  ]);
  assert.deepEqual(extractChapters(pages.map((text, index) => ({ page: index + 1, text })))
    .map(({ title, text }) => ({ title, text })), [
    { title: 'Chương 1', text: 'a'.repeat(6000) },
    { title: 'Chương 2', text: 'Nội dung chương hai.' },
  ]);
});

test('counts Unicode code points when splitting long paragraphs', () => {
  const text = '😀'.repeat(12001);
  const pages = splitBookText(text);

  assert.equal(pages.length, 2);
  assert.equal(pages.join('').length, text.length);
  assert.equal(Array.from(pages[0]).length, 6000);
});

test('decodes UTF-8, strips a BOM, and rejects malformed input', () => {
  assert.equal(decodeBookText(Buffer.from('\uFEFFChương 1\r\nNội dung', 'utf8')), 'Chương 1\nNội dung');
  assert.throws(() => decodeBookText(Buffer.from([0xc3, 0x28])), TypeError);
});

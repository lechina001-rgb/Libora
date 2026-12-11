const test = require('node:test');
const assert = require('node:assert/strict');
const { MAX_HIGHLIGHT_LENGTH, isValidHighlightSelection } = require('../src/readerHighlightUtils');

test('validates offsets against the same normalized text shown in the reader', () => {
  assert.equal(isValidHighlightSelection('Dòng một\n\nDòng hai', 9, 17, 'Dòng hai'), true);
});

test('rejects stale text, invalid ranges, and selections over the limit', () => {
  assert.equal(isValidHighlightSelection('Nội dung', 0, 4, 'Khác'), false);
  assert.equal(isValidHighlightSelection('Nội dung', -1, 4, 'Nội'), false);
  assert.equal(isValidHighlightSelection('Nội dung', 4, 4, ''), false);
  assert.equal(isValidHighlightSelection('x'.repeat(MAX_HIGHLIGHT_LENGTH + 1), 0, MAX_HIGHLIGHT_LENGTH + 1, 'x'.repeat(MAX_HIGHLIGHT_LENGTH + 1)), false);
});

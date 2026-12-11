const MAX_HIGHLIGHT_LENGTH = 5000;

function normalizeReaderText(text) {
  return String(text || '').split(/\n+/).filter(Boolean).join('\n');
}

function isValidHighlightSelection(text, start, end, quote) {
  if (
    !Number.isInteger(start)
    || !Number.isInteger(end)
    || start < 0
    || end <= start
    || typeof quote !== 'string'
    || !quote.trim()
    || quote.length > MAX_HIGHLIGHT_LENGTH
  ) return false;

  const normalized = normalizeReaderText(text);
  return end <= normalized.length && normalized.slice(start, end) === quote;
}

module.exports = { MAX_HIGHLIGHT_LENGTH, isValidHighlightSelection };

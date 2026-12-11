const PAGE_SIZE = 6000;

function splitBookText(text, size = PAGE_SIZE) {
  if (typeof text !== 'string') throw new TypeError('Nội dung sách phải là văn bản');
  if (!Number.isInteger(size) || size < 1) throw new RangeError('Kích thước trang không hợp lệ');

  const pages = [];
  let current = '';
  let currentLength = 0;

  for (const rawParagraph of text.split(/\n+/)) {
    let paragraph = Array.from(rawParagraph.trim());
    if (!paragraph.length) continue;

    while (paragraph.length > size * 2) {
      let cut = paragraph.slice(0, size).lastIndexOf(' ');
      if (cut <= 0) cut = size;
      if (current) {
        pages.push(current);
        current = '';
        currentLength = 0;
      }
      pages.push(paragraph.slice(0, cut).join(''));
      paragraph = Array.from(paragraph.slice(cut).join('').trim());
    }

    const paragraphText = paragraph.join('');
    if (current && currentLength + paragraph.length > size) {
      pages.push(current);
      current = paragraphText;
      currentLength = paragraph.length;
    } else {
      current = current ? `${current}\n${paragraphText}` : paragraphText;
      currentLength += paragraph.length + (currentLength ? 1 : 0);
    }
  }

  if (current) pages.push(current);
  return pages;
}

function decodeBookText(buffer) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

module.exports = { PAGE_SIZE, splitBookText, decodeBookText };

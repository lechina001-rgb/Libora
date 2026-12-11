const test = require('node:test');
const assert = require('node:assert/strict');
const { extractChapters, parseChapterHeading, stripChapterMarkers } = require('../src/chapterParser');

test('recognizes clear Vietnamese chapter headings and preserves section text', () => {
  const chapters = extractChapters([
    { page: 2, text: 'CHƯƠNG II: Đêm xuống\nĐoạn thứ hai.' },
    { page: 1, text: 'Mở đầu không thuộc chương.\nChương I\nĐoạn mở đầu.' },
  ]);

  assert.deepEqual(chapters.map(({ number, title, start_page, end_page }) => ({
    number, title, start_page, end_page,
  })), [
    { number: 1, title: 'Chương I', start_page: 1, end_page: 1 },
    { number: 2, title: 'CHƯƠNG II: Đêm xuống', start_page: 2, end_page: 2 },
  ]);
  assert.equal(chapters[0].text, 'Đoạn mở đầu.');
  assert.equal(chapters[1].text, 'Đoạn thứ hai.');
});

test('uses CHUONGMOI tags to end chapters and retains following chapter headings', () => {
  const chapters = extractChapters([
    {
      page: 1,
      text: 'CHƯƠNG I\nNội dung chương một.\n<CHUONGMOI> 1\nCHƯƠNG III\nNội dung chương ba.\n<CHUONGMOI> 2\nCHƯƠNG V\nNội dung chương năm.\n<CHUONGMOI> 3',
    },
  ]);

  assert.deepEqual(chapters.map(({ number, title, start_page, text }) => ({
    number, title, start_page, text,
  })), [
    { number: 1, title: 'CHƯƠNG I', start_page: 1, text: 'Nội dung chương một.' },
    { number: 2, title: 'CHƯƠNG III', start_page: 1, text: 'Nội dung chương ba.' },
    { number: 3, title: 'CHƯƠNG V', start_page: 1, text: 'Nội dung chương năm.' },
  ]);
});

test('uses marker numbers for titles when no heading exists and omits empty segments', () => {
  const chapters = extractChapters([
    { page: 2, text: 'Nội dung chương.\n<CHUONGMOI> 2' },
  ]);

  assert.equal(parseChapterHeading('<CHUONGMOI> 2'), null);
  assert.equal(parseChapterHeading('Trong đoạn có <CHUONGMOI> 2'), null);
  assert.deepEqual(chapters.map(({ number, title, text, end_page }) => ({
    number, title, text, end_page,
  })), [
    { number: 1, title: 'Chương 2', text: 'Nội dung chương.', end_page: 2 },
  ]);
});

test('removes structural chapter markers from page text', () => {
  assert.equal(stripChapterMarkers('Trước\n<CHUONGMOI> 2\nSau'), 'Trước\nSau');
});

test('keeps content after the final chapter marker as a following chapter', () => {
  const chapters = extractChapters([
    { page: 1, text: 'CHƯƠNG I\nNội dung một.\n<CHUONGMOI> 1' },
    { page: 2, text: 'CHƯƠNG II\nNội dung hai.' },
  ]);

  assert.deepEqual(chapters.map(({ number, title, start_page, end_page, text }) => ({
    number, title, start_page, end_page, text,
  })), [
    { number: 1, title: 'CHƯƠNG I', start_page: 1, end_page: 1, text: 'Nội dung một.' },
    { number: 2, title: 'CHƯƠNG II', start_page: 2, end_page: 2, text: 'Nội dung hai.' },
  ]);
});

test('does not treat narrative phrases as chapter headings', () => {
  assert.equal(parseChapterHeading('Hồi 1986, tôi trở về quê'), null);
  assert.equal(parseChapterHeading('Phần 3 mang tên một câu chuyện'), null);
  assert.equal(parseChapterHeading('Chương trình bắt đầu'), null);
  assert.deepEqual(extractChapters([{ page: 1, text: 'Văn bản liên tục, không có chương.' }]), []);
});

test('ignores a consecutive chapter-heading table of contents', () => {
  const chapters = extractChapters([
    { page: 1, text: 'Hồi 1\nHồi 2\nHồi 3\nHồi 4' },
    { page: 2, text: 'Nội dung truyện bắt đầu ở đây.' },
  ]);
  assert.deepEqual(chapters, []);
});

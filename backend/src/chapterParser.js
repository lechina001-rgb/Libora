function parseChapterMarker(value) {
  const match = value.trim().match(/^<\s*CHUONGMOI\s*>\s*(\d+)\s*$/iu);
  return match ? Number(match[1]) : null;
}

function parseTraditionalChapterHeading(value) {
  const title = value.trim().replace(/\s+/g, ' ');
  if (!title || title.length > 160) return null;

  const match = title.match(/^(?:chương|chapter|hồi|phần)\s+(?:\d{1,3}|[ivxlcdm]+)(.*)$/iu);
  if (!match) return null;

  const suffix = match[1];
  if (!suffix.trim() || /^[.:!?\-–—]\s*\S/u.test(suffix) || /^\s+\p{Lu}/u.test(suffix))
    return title;

  return null;
}

function parseChapterHeading(value) {
  return parseTraditionalChapterHeading(value);
}

function stripChapterMarkers(text) {
  return String(text || '')
    .split(/\r?\n/)
    .filter((line) => parseChapterMarker(line) === null)
    .join('\n');
}

function extractChapters(pages) {
  const lines = pages
    .slice()
    .sort((a, b) => a.page - b.page)
    .flatMap((page) => String(page.text || '')
      .split(/\r?\n/)
      .map((text) => ({ text: text.trim(), page: page.page }))
      .filter((line) => line.text));

  const explicitMarkers = lines.flatMap((line, index) => {
    const number = parseChapterMarker(line.text);
    return number === null ? [] : [{ index, number }];
  });

  if (explicitMarkers.length) {
    const segments = [];
    let segmentStart = 0;
    let nextChapterNumber = explicitMarkers[0].number;
    for (const marker of explicitMarkers) {
      segments.push({ lines: lines.slice(segmentStart, marker.index), number: marker.number });
      segmentStart = marker.index + 1;
      nextChapterNumber = marker.number + 1;
    }
    if (segmentStart < lines.length)
      segments.push({ lines: lines.slice(segmentStart), number: nextChapterNumber });

    return segments.flatMap(({ lines: segment, number }) => {
      let title = `Chương ${number}`;
      let body = segment;
      const heading = body[0] && parseTraditionalChapterHeading(body[0].text);
      if (heading) {
        title = heading;
        body = body.slice(1);
      }
      if (!body.length) return [];
      const bodyPages = [...new Set(body.map((line) => line.page))];

      return [{
        title,
        start_page: segment[0].page,
        end_page: bodyPages.at(-1),
        page_count: bodyPages.length,
        text: body.map((line) => line.text).join('\n'),
        lines: body,
      }];
    }).map((chapter, index) => ({ ...chapter, number: index + 1 }));
  }

  const markers = [];
  lines.forEach((line, index) => {
    const title = parseTraditionalChapterHeading(line.text);
    if (title) markers.push({ index, title, page: line.page });
  });

  const tableOfContentsMarkers = new Set();
  for (let index = 0; index < markers.length;) {
    let end = index + 1;
    while (
      end < markers.length &&
      markers[end].index === markers[end - 1].index + 1 &&
      markers[end].page === markers[index].page
    ) end += 1;
    if (end - index > 1) {
      for (let markerIndex = index; markerIndex < end; markerIndex += 1)
        tableOfContentsMarkers.add(markers[markerIndex]);
    }
    index = end;
  }

  const chapters = markers.filter((marker) => !tableOfContentsMarkers.has(marker));
  return chapters.flatMap((marker, index) => {
    const nextMarker = chapters[index + 1];
    const body = lines.slice(marker.index + 1, nextMarker?.index ?? lines.length);
    if (!body.length) return [];
    const bodyPages = [...new Set(body.map((line) => line.page))];

    return [{
      title: marker.title,
      start_page: marker.page,
      end_page: bodyPages.at(-1) ?? marker.page,
      page_count: bodyPages.length,
      text: body.map((line) => line.text).join('\n'),
      lines: body,
    }];
  }).map((chapter, index) => ({ ...chapter, number: index + 1 }));
}

module.exports = { extractChapters, parseChapterHeading, stripChapterMarkers };

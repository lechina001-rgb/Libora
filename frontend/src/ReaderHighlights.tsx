import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, jsonBody } from './api';
import { useAuth } from './auth';
import type { ReaderHighlight } from './types';

type LocationType = 'page' | 'chapter';

interface ReaderHighlightsProps {
  bookId: string;
  locationType: LocationType;
  locationNumber: number;
  text: string;
  loginPath: string;
  className: string;
  fontSize: number;
  paragraphPages?: number[];
  onCurrentPageChange?: (page: number) => void;
}

interface TextSelection {
  start: number;
  end: number;
  left: number;
  top: number;
}

const MAX_HIGHLIGHT_LENGTH = 5000;

function splitReaderText(text: string) {
  return text.split(/\n+/).filter(Boolean);
}

function mergeRanges(highlights: ReaderHighlight[], start: number, end: number) {
  const ranges = highlights
    .map((highlight) => ({
      start: Math.max(highlight.start_offset, start) - start,
      end: Math.min(highlight.end_offset, end) - start,
    }))
    .filter((range) => range.start < range.end)
    .sort((a, b) => a.start - b.start);

  return ranges.reduce<Array<{ start: number; end: number }>>((result, range) => {
    const previous = result[result.length - 1];
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end);
    } else {
      result.push({ ...range });
    }
    return result;
  }, []);
}

export default function ReaderHighlights({
  bookId,
  locationType,
  locationNumber,
  text,
  loginPath,
  className,
  fontSize,
  paragraphPages,
  onCurrentPageChange,
}: ReaderHighlightsProps) {
  const { user } = useAuth();
  const rootRef = useRef<HTMLElement | null>(null);
  const paragraphs = useMemo(() => splitReaderText(text), [text]);
  const plainText = useMemo(() => paragraphs.join('\n'), [paragraphs]);
  const paragraphStarts = useMemo(() => {
    let offset = 0;
    return paragraphs.map((paragraph) => {
      const start = offset;
      offset += paragraph.length + 1;
      return start;
    });
  }, [paragraphs]);
  const [highlights, setHighlights] = useState<ReaderHighlight[]>([]);
  const [highlightsLoading, setHighlightsLoading] = useState(Boolean(user));
  const [selection, setSelection] = useState<TextSelection | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setHighlights([]);
      setHighlightsLoading(false);
      return undefined;
    }

    let active = true;
    setHighlights([]);
    setHighlightsLoading(true);
    setSelection(null);
    setError('');
    api<ReaderHighlight[]>(
      `/me/highlights/${bookId}/${locationType}/${locationNumber}`,
    )
      .then((rows) => {
        if (active) setHighlights(rows);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Không thể tải dấu đánh dấu.');
      })
      .finally(() => {
        if (active) setHighlightsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [bookId, locationNumber, locationType, user?.id]);

  const getTextOffset = useCallback((node: Node, offset: number) => {
    const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    const paragraph = element?.closest('p[data-paragraph-index]');
    if (!paragraph || !rootRef.current?.contains(paragraph)) return null;

    const index = Number(paragraph.getAttribute('data-paragraph-index'));
    const paragraphStart = paragraphStarts[index];
    if (paragraphStart === undefined) return null;

    const range = document.createRange();
    range.selectNodeContents(paragraph);
    range.setEnd(node, offset);
    return paragraphStart + range.toString().length;
  }, [paragraphStarts]);

  const updateSelection = useCallback(() => {
    const root = rootRef.current;
    const current = window.getSelection();
    if (!root || !current || current.isCollapsed || !current.rangeCount) {
      setSelection(null);
      return;
    }

    const range = current.getRangeAt(0);
    if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) {
      setSelection(null);
      return;
    }
    const start = getTextOffset(range.startContainer, range.startOffset);
    const end = getTextOffset(range.endContainer, range.endOffset);
    if (start === null || end === null || end <= start) {
      setSelection(null);
      return;
    }

    const rect = range.getBoundingClientRect();
    const left = Math.min(Math.max(rect.left + rect.width / 2, 90), window.innerWidth - 90);
    setSelection({ start, end, left, top: Math.max(rect.top - 48, 8) });
    setError('');
  }, [getTextOffset]);

  useEffect(() => {
    const handleSelectionChange = () => window.requestAnimationFrame(updateSelection);
    document.addEventListener('selectionchange', handleSelectionChange);
    return () => document.removeEventListener('selectionchange', handleSelectionChange);
  }, [updateSelection]);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !paragraphPages || !onCurrentPageChange) return undefined;

    let frame = 0;
    let lastPage = 0;
    const updateCurrentPage = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const targetY = Math.min(180, window.innerHeight * 0.35);
        const visibleParagraphs = Array.from(root.querySelectorAll<HTMLElement>('p[data-source-page]'))
          .filter((paragraph) => {
            const rect = paragraph.getBoundingClientRect();
            return rect.bottom > 0 && rect.top < window.innerHeight;
          });
        const nearest = visibleParagraphs.reduce<HTMLElement | null>((best, paragraph) => {
          if (!best) return paragraph;
          const currentDistance = Math.abs(paragraph.getBoundingClientRect().top - targetY);
          const bestDistance = Math.abs(best.getBoundingClientRect().top - targetY);
          return currentDistance < bestDistance ? paragraph : best;
        }, null);
        const pageNumber = Number(nearest?.dataset.sourcePage);
        if (pageNumber > 0 && pageNumber !== lastPage) {
          lastPage = pageNumber;
          onCurrentPageChange(pageNumber);
        }
      });
    };

    updateCurrentPage();
    window.addEventListener('scroll', updateCurrentPage, { passive: true });
    window.addEventListener('resize', updateCurrentPage);
    return () => {
      window.removeEventListener('scroll', updateCurrentPage);
      window.removeEventListener('resize', updateCurrentPage);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [onCurrentPageChange, paragraphPages]);

  const matchingHighlight = selection
    ? highlights.find((item) => item.start_offset === selection.start && item.end_offset === selection.end)
    : undefined;
  const selectedLength = selection ? selection.end - selection.start : 0;

  async function toggleHighlight() {
    if (!selection || !user) return;
    if (selectedLength > MAX_HIGHLIGHT_LENGTH) {
      setError(`Mỗi dấu đánh dấu tối đa ${MAX_HIGHLIGHT_LENGTH.toLocaleString('vi-VN')} ký tự.`);
      return;
    }

    setSaving(true);
    setError('');
    try {
      if (matchingHighlight) {
        await api(`/me/highlights/${matchingHighlight._id}`, { method: 'DELETE' });
        setHighlights((items) => items.filter((item) => item._id !== matchingHighlight._id));
      } else {
        const created = await api<ReaderHighlight>('/me/highlights', {
          method: 'POST',
          body: jsonBody({
            book_id: bookId,
            location_type: locationType,
            location_number: locationNumber,
            start_offset: selection.start,
            end_offset: selection.end,
            quote: plainText.slice(selection.start, selection.end),
          }),
        });
        setHighlights((items) => [...items, created].sort((a, b) => a.start_offset - b.start_offset));
      }
      setSelection(null);
      window.getSelection()?.removeAllRanges();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Không thể lưu dấu đánh dấu.');
    } finally {
      setSaving(false);
    }
  }

  function renderParagraph(paragraph: string, index: number) {
    const start = paragraphStarts[index];
    const end = start + paragraph.length;
    const ranges = mergeRanges(highlights, start, end);
    const parts = [];
    let cursor = 0;

    for (const range of ranges) {
      if (range.start > cursor) {
        parts.push(<span key={`text-${cursor}`}>{paragraph.slice(cursor, range.start)}</span>);
      }
      parts.push(
        <mark className="reader-highlight" key={`highlight-${range.start}`}>
          {paragraph.slice(range.start, range.end)}
        </mark>,
      );
      cursor = range.end;
    }
    if (cursor < paragraph.length) {
      parts.push(<span key={`text-${cursor}`}>{paragraph.slice(cursor)}</span>);
    }
    return <p data-paragraph-index={index} data-source-page={paragraphPages?.[index]} key={index}>{parts}</p>;
  }

  return (
    <>
      <article
        className={className}
        ref={rootRef}
        style={{ fontSize: `${fontSize}px` }}
        onMouseUp={() => window.requestAnimationFrame(updateSelection)}
        onTouchEnd={() => window.requestAnimationFrame(updateSelection)}
        onKeyUp={() => window.requestAnimationFrame(updateSelection)}
      >
        {paragraphs.map(renderParagraph)}
      </article>
      {selection && (
        <div
          className="reader-highlight-toolbar"
          style={{ left: selection.left, top: selection.top }}
          role="toolbar"
          aria-label="Đánh dấu đoạn văn"
        >
          {user ? (
            <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={toggleHighlight} disabled={saving || highlightsLoading || selectedLength > MAX_HIGHLIGHT_LENGTH}>
              {matchingHighlight ? <Trash2 size={14} /> : <Bookmark size={14} />}
              {highlightsLoading ? 'Đang tải…' : saving ? 'Đang lưu…' : matchingHighlight ? 'Bỏ đánh dấu' : 'Đánh dấu'}
            </button>
          ) : (
            <Link to="/login" state={{ from: loginPath }} onMouseDown={(event) => event.preventDefault()}>
              <Bookmark size={14} /> Đăng nhập để lưu
            </Link>
          )}
          {selectedLength > MAX_HIGHLIGHT_LENGTH && (
            <span className="reader-highlight-limit">Tối đa {MAX_HIGHLIGHT_LENGTH.toLocaleString('vi-VN')} ký tự</span>
          )}
        </div>
      )}
      {error && <p className="reader-highlight-error" role="alert">{error}</p>}
    </>
  );
}

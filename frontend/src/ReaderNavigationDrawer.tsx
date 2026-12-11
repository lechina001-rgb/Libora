import { useEffect, useRef, useState } from 'react';
import { List, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { BookChapter } from './types';

interface ReaderNavigationDrawerProps {
  bookId: string;
  bookTitle: string;
  pageCount: number;
  currentPage: number;
  chapters: BookChapter[];
  triggerClassName?: string;
  currentChapterNumber?: number;
  chapterMode?: boolean;
  chaptersError?: string;
  chaptersLoading?: boolean;
}

export default function ReaderNavigationDrawer({
  bookId,
  bookTitle,
  pageCount,
  currentPage,
  chapters,
  triggerClassName = 'reader-nav-trigger',
  currentChapterNumber,
  chapterMode = false,
  chaptersError = '',
  chaptersLoading = false,
}: ReaderNavigationDrawerProps) {
  const [open, setOpen] = useState(false);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const currentPageRef = useRef<HTMLAnchorElement>(null);
  const currentChapterRef = useRef<HTMLAnchorElement>(null);
  const activeChapter = chapters.find((chapter) => chapter.number === currentChapterNumber)
    || chapters.find((chapter) => currentPage >= chapter.start_page && currentPage <= chapter.end_page);
  const progressValue = activeChapter ? activeChapter.number : currentPage;
  const progressTotal = activeChapter ? chapters.length : pageCount;
  const progressPercent = progressTotal
    ? Math.min((progressValue / progressTotal) * 100, 100)
    : 0;

  useEffect(() => {
    if (!open) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (chapters.length > 0) currentChapterRef.current?.scrollIntoView({ block: 'nearest' });
    else currentPageRef.current?.scrollIntoView({ block: 'nearest' });
  }, [chapters.length, currentChapterNumber, currentPage, open]);

  function close() {
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        className={triggerClassName}
        aria-label="Mở mục lục sách"
        aria-expanded={open}
        aria-controls={open ? 'reader-navigation-drawer' : undefined}
        onClick={() => setOpen(true)}
      >
        <List size={16} />
        <span>Mục lục</span>
      </button>
      {open && (
        <div className="reader-nav-layer">
          <button type="button" className="reader-nav-backdrop" onClick={close} aria-label="Đóng mục lục" />
          <aside
            id="reader-navigation-drawer"
            className="reader-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={`Mục lục ${bookTitle}`}
          >
            <header className="reader-nav-header">
              <div>
                <span className="eyebrow">MỤC LỤC & TIẾN ĐỘ</span>
                <h2>{bookTitle}</h2>
                <p>{activeChapter ? `Đang đọc: ${activeChapter.title}` : `Đang đọc trang ${currentPage} / ${pageCount}`}</p>
                {activeChapter && (
                  <small>
                    Chương {activeChapter.number} · trang {currentPage} / {pageCount}
                    {chapterMode ? ` · chương trải từ ${activeChapter.start_page}–${activeChapter.end_page}` : ''}
                  </small>
                )}
              </div>
              <button ref={closeButtonRef} type="button" className="reader-nav-close" onClick={close} aria-label="Đóng mục lục">
                <X size={18} />
              </button>
            </header>
            <div className="reader-nav-progress" aria-label={`Tiến độ ${progressValue} trên ${progressTotal}`}>
              <span style={{ width: `${progressPercent}%` }} />
            </div>
            <div className="reader-nav-progress-label">
              <span>{activeChapter ? `Chương ${progressValue} / ${progressTotal}` : `Trang ${currentPage} / ${pageCount}`}</span>
              <span>{Math.round(progressPercent)}%</span>
            </div>

            <div className="reader-nav-content">
              {chaptersError && <p className="reader-nav-error" role="alert">{chaptersError}</p>}
              {chaptersLoading && chapters.length === 0 ? (
                <p className="reader-nav-no-chapters">Đang tải mục lục…</p>
              ) : chapters.length > 0 ? (
                <nav className="reader-nav-chapters" aria-label="Danh sách chương">
                  {chapters.map((chapter) => (
                    <Link
                      key={chapter.number}
                      to={`/books/${bookId}/chapters/${chapter.number}`}
                      className={`reader-nav-chapter${activeChapter?.number === chapter.number ? ' is-current' : ''}`}
                      ref={activeChapter?.number === chapter.number ? currentChapterRef : undefined}
                      aria-current={activeChapter?.number === chapter.number ? 'page' : undefined}
                      onClick={close}
                    >
                      <span className="reader-nav-chapter-number">{String(chapter.number).padStart(2, '0')}</span>
                      <span className="reader-nav-chapter-copy">
                        <strong>{chapter.title}</strong>
                        <small>Trang {chapter.start_page}–{chapter.end_page} · {chapter.page_count} trang</small>
                      </span>
                      {activeChapter?.number === chapter.number && <span className="reader-nav-current-label">Đang đọc</span>}
                    </Link>
                  ))}
                </nav>
              ) : (
                <>
                  {!chaptersError && (
                    <p className="reader-nav-no-chapters">Sách chưa nhận diện được chương. Chọn trang muốn đọc:</p>
                  )}
                  <nav className="reader-nav-chapters" aria-label="Danh sách trang">
                    {Array.from({ length: pageCount }, (_, index) => index + 1).map((page) => {
                      const pageIsCurrent = page === currentPage;
                      return (
                        <Link
                          key={page}
                          to={`/read/${bookId}?page=${page}`}
                          className={`reader-nav-chapter${pageIsCurrent ? ' is-current' : ''}`}
                          ref={pageIsCurrent ? currentPageRef : undefined}
                          aria-current={pageIsCurrent ? 'page' : undefined}
                          aria-label={pageIsCurrent ? `Trang ${page}, đang đọc` : `Đến trang ${page}`}
                          onClick={close}
                        >
                          <span className="reader-nav-chapter-number">{String(page).padStart(2, '0')}</span>
                          <span className="reader-nav-chapter-copy">
                            <strong>Trang {page}</strong>
                            <small>1 trang đọc</small>
                          </span>
                          {pageIsCurrent && <span className="reader-nav-current-label">Đang đọc</span>}
                        </Link>
                      );
                    })}
                  </nav>
                </>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Heart,
  LockKeyhole,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  Star,
  Trash2,
  Type,
} from 'lucide-react';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { api, jsonBody } from './api';
import { useAuth } from './auth';
import ReaderHighlights from './ReaderHighlights';
import ReaderNavigationDrawer from './ReaderNavigationDrawer';
import {
  BookCover,
  BookGrid,
  EmptyState,
  ErrorMessage,
  Loading,
  Pill,
  SectionTitle,
} from './components';
import type {
  AuthUser,
  Book,
  BookChapter,
  BookChapterContent,
  BookPage,
  Genre,
  PageResult,
  Progress,
  Review,
} from './types';

type BookResponse = PageResult<Book>;
type ReviewResponse = PageResult<Review> & { mine: Review | null };

function useGenres() {
  const [genres, setGenres] = useState<Genre[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    api<Genre[]>('/books/meta/genres')
      .then(setGenres)
      .catch((reason: unknown) => setError(messageOf(reason)));
  }, []);
  return { genres, error };
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
}

function redirectAfterAuth(user: AuthUser, requestedPath: string) {
  const safePath = requestedPath.startsWith('/') && !requestedPath.startsWith('//')
    ? requestedPath
    : '/';
  if (user.role === 'admin') return safePath.startsWith('/admin') ? safePath : '/admin';
  return safePath.startsWith('/admin') ? '/' : safePath;
}

export function HomePage() {
  const { user } = useAuth();
  const [genres, setGenres] = useState<Genre[]>([]);
  const [topBooks, setTopBooks] = useState<Book[]>([]);
  const [newBooks, setNewBooks] = useState<Book[]>([]);
  const [recommendations, setRecommendations] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [recommendationError, setRecommendationError] = useState('');
  const heroBooks = useMemo(() => {
    const seen = new Set<string>();
    return [...topBooks, ...newBooks].filter((book) => {
      if (seen.has(book._id) || !book.cover_url?.trim()) return false;
      seen.add(book._id);
      return true;
    }).slice(0, 3);
  }, [topBooks, newBooks]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api<Genre[]>('/books/meta/genres'),
      api<BookResponse>('/books?sort=rating&limit=8'),
      api<BookResponse>('/books?sort=newest&limit=8'),
    ])
      .then(([genreRows, top, newest]) => {
        if (!active) return;
        setGenres(genreRows);
        setTopBooks(top.items);
        setNewBooks(newest.items);
        setError('');
      })
      .catch((reason: unknown) => {
        if (active) setError(messageOf(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setRecommendations([]);
      setRecommendationError('');
      return;
    }
    let active = true;
    api<{ items: Book[] }>('/me/recommendations')
      .then((result) => {
        if (active) {
          setRecommendations(result.items);
          setRecommendationError('');
        }
      })
      .catch((reason: unknown) => {
        if (active) setRecommendationError(messageOf(reason));
      });
    return () => {
      active = false;
    };
  }, [user?.id]);

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow hero-eyebrow"><Sparkles size={14} /> Đọc · Nghe · Khám phá</span>
          <h1>Khám phá<br />thế giới sách<br /><em>Libora</em></h1>
          <p>Đi tìm câu chuyện chạm đến trái tim bạn — nơi mỗi trang sách mở ra một thế giới mới và mỗi phút đọc, phút nghe đều trở thành kỷ niệm đáng nhớ.</p>
          <div className="hero-actions">
            <Link className="button button-outline" to="/#explore">Khám phá ngay <ArrowRight size={16} /></Link>
            {!user && <Link className="hero-register-link" to="/register">Bắt đầu miễn phí</Link>}
          </div>
        </div>
        <div className="hero-art">
          <div className="hero-ambient" />
          <div className="hero-books">
            {heroBooks.map((book, index) => (
              <Link
                className={`hero-book-card hero-book-card-${index}`}
                key={book._id}
                to={`/books/${book._id}`}
                aria-label={`Xem sách ${book.title}`}
              >
                <BookCover book={book} className="hero-book-cover" />
              </Link>
            ))}
            {loading && heroBooks.length === 0 && [0, 1, 2].map((item) => (
              <div className={`hero-book-skeleton hero-book-card-${item}`} key={item} />
            ))}
          </div>
          <span className="hero-sparkle sparkle-a">✳</span>
          <span className="hero-sparkle sparkle-b">✳</span>
          <span className="hero-quote">“Đọc là cách<br />đi xa nhất.”</span>
        </div>
      </section>

      <div className="home-content page-container">
        {error && <ErrorMessage message={error} />}
        <section className="genre-section" id="explore">
          <div className="genre-heading" id="categories">
            <div><span className="eyebrow">CHỌN MỘT LỐI RẼ</span><h2>Hôm nay bạn muốn đọc gì?</h2></div>
            <Link to="/explore" className="text-link">Tất cả thể loại <ArrowRight size={16} /></Link>
          </div>
          {loading ? <Loading label="Đang tải thể loại..." /> : (
            <div className="genre-list">
              {genres.slice(0, 7).map((genre, index) => (
                <Link
                  className={`genre-chip genre-chip-${index % 5}`}
                  to={`/explore?genre=${encodeURIComponent(genre.name)}`}
                  key={genre.name}
                >
                  <span>{genre.name}</span>
                </Link>
              ))}
              {!genres.length && !error && <p className="muted">Chưa có thể loại nào.</p>}
            </div>
          )}
        </section>

        {user && (
          <section className="content-section" id="recommend">
            <SectionTitle eyebrow="GỢI Ý RIÊNG CHO BẠN" title="Dành cho bạn" detail="Những trang sách có thể hợp với gu đọc của bạn." />
            {recommendationError ? <ErrorMessage message={recommendationError} /> :
              recommendations.length ? <BookGrid books={recommendations.slice(0, 8)} /> :
                <EmptyState title="Đang tìm sách hợp gu bạn" description="Hãy thêm sách yêu thích hoặc bắt đầu đọc để nhận gợi ý cá nhân." />}
          </section>
        )}

        <section className="content-section" id="noi-bat">
          {!user && <span id="recommend" className="anchor-target" />}
          <SectionTitle eyebrow="ĐƯỢC ĐỘC GIẢ YÊU THÍCH" title="Sách đánh giá cao" detail="Những cuốn sách đang được cộng đồng Libora yêu mến." to="/explore?sort=rating" />
          {loading ? <Loading /> : topBooks.length ? <BookGrid books={topBooks} /> :
            <EmptyState title="Chưa có sách để hiển thị" description="Thư viện sẽ sớm được cập nhật." />}
        </section>

        <section className="content-section">
          <SectionTitle eyebrow="VỪA CÓ MẶT TRONG THƯ VIỆN" title="Sách mới" detail="Có thể đây là câu chuyện tiếp theo của bạn." to="/explore?sort=newest" />
          {loading ? <Loading /> : newBooks.length ? <BookGrid books={newBooks} /> :
            <EmptyState title="Chưa có sách mới" description="Hãy quay lại sau nhé." />}
        </section>

        <section className="why-libora" aria-labelledby="why-libora-title">
          <div className="why-heading">
            <span className="eyebrow">LIBORA DÀNH CHO BẠN</span>
            <h2 id="why-libora-title">Tại sao chọn Libora?</h2>
          </div>
          <div className="why-grid">
            <article className="why-card">
              <span className="why-icon" aria-hidden="true"><BookOpen size={22} /></span>
              <div>
                <h3>Khám phá sách dễ dàng</h3>
                <p>Tìm theo tên sách hoặc tác giả, lọc theo thể loại và xem những tựa sách nổi bật.</p>
              </div>
            </article>
            <article className="why-card">
              <span className="why-icon" aria-hidden="true"><Sparkles size={22} /></span>
              <div>
                <h3>Gợi ý từ Libora</h3>
                <p>Khám phá thêm những tựa sách được hệ thống đề xuất để mở rộng danh sách đọc.</p>
              </div>
            </article>
          </div>
        </section>
      </div>
    </div>
  );
}

export function ExplorePage() {
  const { genres } = useGenres();
  const [searchParams, setSearchParams] = useSearchParams();
  const [result, setResult] = useState<BookResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchText, setSearchText] = useState('');
  const search = searchParams.toString();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const query = params.get('q') || '';
  const genre = params.get('genre') || '';
  const form = params.get('form') || '';
  const sort = params.get('sort') || 'newest';
  const page = Math.max(Number(params.get('page')) || 1, 1);

  useEffect(() => setSearchText(query), [query]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api<BookResponse>(search ? `/books?${search}` : '/books')
      .then((data) => {
        if (!active) return;
        setResult(data);
        setError('');
      })
      .catch((reason: unknown) => {
        if (active) setError(messageOf(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [search]);

  function updateParam(key: string, value: string) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setSearchParams(next, { replace: true });
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(searchParams);
    next.set('page', String(nextPage));
    setSearchParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateParam('q', searchText.trim());
  }

  return (
    <div className="page-container explore-page">
      <div className="page-heading explore-heading">
        <div>
          <span className="eyebrow">THƯ VIỆN LIBORA</span>
          <h1>Khám phá sách</h1>
          <p>Tìm câu chuyện phù hợp với tâm trạng của bạn.</p>
        </div>
        <div className="explore-heading-art"><BookOpen size={34} /><span>Đọc chậm,<br />cảm nhận sâu.</span></div>
      </div>

      <form className="explore-toolbar" onSubmit={submitSearch} role="search">
        <div className="filter-group">
          <label className="filter-control search-filter-control">
            <span>Tìm sách hoặc tác giả</span>
            <input
              type="search"
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              placeholder="Nhập tên sách hoặc tác giả..."
              aria-label="Tìm sách hoặc tác giả"
            />
          </label>
          <label className="filter-control">
            <span>Thể loại</span>
            <select value={genre} onChange={(event) => updateParam('genre', event.target.value)}>
              <option value="">Tất cả thể loại</option>
              {genres.map((item) => <option value={item.name} key={item.name}>{item.name}</option>)}
            </select>
          </label>
          <label className="filter-control">
            <span>Hình thức</span>
            <select value={form} onChange={(event) => updateParam('form', event.target.value)}>
              <option value="">Tất cả hình thức</option>
              <option value="Truyện ngắn">Truyện ngắn</option>
              <option value="Truyện dài">Truyện dài</option>
            </select>
          </label>
          <label className="filter-control">
            <span>Sắp xếp</span>
            <select value={sort} onChange={(event) => updateParam('sort', event.target.value)}>
              <option value="newest">Mới nhất</option>
              <option value="rating">Đánh giá cao</option>
              <option value="title">Tên A–Z</option>
            </select>
          </label>
        </div>
        <div className="explore-filter-actions">
          <button type="submit" className="button button-dark">Tìm sách <Search size={16} /></button>
          <div className="result-count">
            <Settings2 size={16} />
            {loading ? 'Đang tìm...' : `${(result?.total || 0).toLocaleString('vi-VN')} kết quả`}
          </div>
        </div>
      </form>

      {query && (
        <div className="search-summary">
          <span>Kết quả cho <strong>“{query}”</strong></span>
          <button className="text-link" onClick={() => updateParam('q', '')}>Xóa tìm kiếm</button>
        </div>
      )}

      {error && <ErrorMessage message={error} />}
      {loading ? <Loading label="Đang tìm sách..." /> :
        result?.items.length ? (
          <>
            <BookGrid books={result.items} />
            {result.pages > 1 && (
              <div className="pagination">
                <button className="icon-button" disabled={page <= 1} onClick={() => goToPage(page - 1)} aria-label="Trang trước">
                  <ChevronLeft size={19} />
                </button>
                <span>Trang <strong>{result.page}</strong> / {result.pages}</span>
                <button className="icon-button" disabled={page >= result.pages} onClick={() => goToPage(page + 1)} aria-label="Trang sau">
                  <ChevronRight size={19} />
                </button>
              </div>
            )}
          </>
        ) : !error ? (
          <EmptyState
            title="Chưa tìm thấy cuốn nào"
            description="Thử đổi từ khóa hoặc bộ lọc để khám phá thêm nhé."
            action={<Link className="button button-outline" to="/explore">Xem toàn bộ thư viện</Link>}
          />
        ) : null}
    </div>
  );
}

export function BookDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [book, setBook] = useState<Book | null>(null);
  const [chapters, setChapters] = useState<BookChapter[]>([]);
  const [chaptersLoading, setChaptersLoading] = useState(true);
  const [chaptersError, setChaptersError] = useState('');
  const [similar, setSimilar] = useState<Book[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [favorite, setFavorite] = useState(false);
  const [myReview, setMyReview] = useState<Review | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const reviewCommentRef = useRef<HTMLTextAreaElement>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api<Book>(`/books/${id}`),
      api<Book[]>(`/books/${id}/similar`),
      api<ReviewResponse>(`/reviews/book/${id}`),
    ])
      .then(([bookResult, similarResult, reviewResult]) => {
        if (!active) return;
        setBook(bookResult);
        setSimilar(similarResult);
        setReviews(reviewResult.items);
        setMyReview(reviewResult.mine);
        if (reviewResult.mine) {
          setRating(reviewResult.mine.rating);
          setComment(reviewResult.mine.comment || '');
        } else {
          setRating(0);
          setComment('');
        }
        setError('');
      })
      .catch((reason: unknown) => {
        if (active) setError(messageOf(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user?.id]);

  useEffect(() => {
    const textarea = reviewCommentRef.current;
    if (!textarea) return;
    textarea.style.height = 'auto';
    textarea.style.height = `${Math.min(textarea.scrollHeight, 160)}px`;
  }, [comment]);

  useEffect(() => {
    let active = true;
    setChapters([]);
    setChaptersLoading(true);
    setChaptersError('');
    api<BookChapter[]>(`/books/${id}/chapters`)
      .then((result) => {
        if (active) setChapters(result);
      })
      .catch((reason: unknown) => {
        if (active) setChaptersError(messageOf(reason));
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  useEffect(() => {
    if (!user) {
      setProgress(null);
      setFavorite(false);
      return;
    }
    let active = true;
    Promise.all([
      api<Progress>(`/me/progress/${id}`),
      api<string[]>('/me/favorites/ids'),
    ])
      .then(([savedProgress, ids]) => {
        if (!active) return;
        setProgress(savedProgress);
        setFavorite(ids.includes(id));
      })
      .catch((reason: unknown) => {
        if (active) setActionError(messageOf(reason));
      });
    return () => {
      active = false;
    };
  }, [id, user?.id]);

  async function toggleFavorite() {
    if (!user) {
      navigate('/login', { state: { from: `/books/${id}` } });
      return;
    }
    setActionError('');
    try {
      if (favorite) await api(`/me/favorites/${id}`, { method: 'DELETE' });
      else await api(`/me/favorites/${id}`, { method: 'POST' });
      setFavorite((value) => !value);
    } catch (reason) {
      setActionError(messageOf(reason));
    }
  }

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: `/books/${id}` } });
      return;
    }
    if (rating < 1 || rating > 5) {
      setReviewError('Chọn số sao để đánh giá.');
      return;
    }
    setSavingReview(true);
    setReviewError('');
    try {
      await api(`/reviews/book/${id}`, {
        method: 'POST',
        body: jsonBody({ rating, comment }),
      });
      const [updated, reviewResult] = await Promise.all([
        api<Book>(`/books/${id}`),
        api<ReviewResponse>(`/reviews/book/${id}`),
      ]);
      setBook(updated);
      setReviews(reviewResult.items);
      setMyReview(reviewResult.mine);
      setReviewError('');
    } catch (reason) {
      setReviewError(messageOf(reason));
    } finally {
      setSavingReview(false);
    }
  }

  if (loading) return <div className="page-container"><Loading label="Đang mở sách..." /></div>;
  if (error || !book) return <div className="page-container"><ErrorMessage message={error || 'Không tìm thấy sách.'} /><Link className="text-link" to="/explore">Quay lại khám phá <ArrowRight size={16} /></Link></div>;

  const startPage = progress?.last_page && progress.last_page > 1 ? progress.last_page : 1;
  return (
    <>
    <div className="page-container detail-page">
      <Link to="/explore" className="back-link"><ArrowLeft size={16} /> Quay lại thư viện</Link>
      <section className="book-detail">
        <div className="detail-cover-wrap">
          <BookCover book={book} className="detail-cover" />
          {book.reading_enabled === false && <span className="unavailable-label">Chưa có nội dung đọc</span>}
        </div>
        <div className="detail-copy">
          <span className="eyebrow">GÓC ĐỌC CỦA BẠN</span>
          <h1>{book.title}</h1>
          <p className="detail-author">Tác giả <Link to={`/explore?author=${encodeURIComponent(book.author)}`}>{book.author}</Link></p>
          <div className="detail-rating"><span>★</span> <strong>{Number(book.rating_avg || 0).toFixed(1)}</strong><span>({book.rating_count || 0} đánh giá)</span></div>
          <div className="detail-pills">
            {book.form && <Pill>{book.form}</Pill>}
            {(book.genres || []).map((genre) => <Link key={genre} to={`/explore?genre=${encodeURIComponent(genre)}`}><Pill>{genre}</Pill></Link>)}
          </div>
          <div className="book-facts">
            {book.page_count != null && <span><BookOpen size={16} /> {book.page_count.toLocaleString('vi-VN')} trang</span>}
            {book.length != null && <span>{book.length.toLocaleString('vi-VN')} ký tự</span>}
          </div>
          <div className="detail-actions">
            {book.reading_enabled !== false ? (
              <Link className="button button-dark button-large" to={`/read/${book._id}${startPage > 1 ? `?page=${startPage}` : ''}`}>
                <BookOpen size={18} /> {startPage > 1 ? `Đọc tiếp trang ${startPage}` : 'Bắt đầu đọc'}
              </Link>
            ) : <button className="button button-dark button-large" disabled>Nội dung chưa sẵn sàng</button>}
            <button
              className={`button button-icon-label${favorite ? ' favorite-active' : ''}`}
              onClick={toggleFavorite}
              aria-pressed={favorite}
            >
              <Heart size={18} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Đã yêu thích' : 'Yêu thích'}
            </button>
            {book.reading_enabled !== false && (book.page_count || 0) > 0 && (
              <ReaderNavigationDrawer
                bookId={id}
                bookTitle={book.title}
                pageCount={book.page_count || 0}
                currentPage={startPage}
                chapters={chapters}
                chaptersError={chaptersError}
                chaptersLoading={chaptersLoading}
                triggerClassName="button button-icon-label detail-toc-trigger"
              />
            )}
          </div>
          {actionError && <p className="form-error">{actionError}</p>}
          <div className="detail-description">
            <h2>Mô tả</h2>
            <p>{book.description || 'Chưa có mô tả cho cuốn sách này.'}</p>
          </div>
        </div>
      </section>

      {similar.length > 0 && (
        <section className="content-section detail-related">
          <SectionTitle eyebrow="CÓ THỂ BẠN CŨNG THÍCH" title="Sách tương tự" />
          <BookGrid books={similar.slice(0, 4)} />
        </section>
      )}
    </div>

    <section className="reviews-section">
        <div className="review-section-heading">
          <div><span className="eyebrow">GÓC CHIA SẺ</span><h2>Đánh giá & bình luận</h2></div>
          <span className="review-total">{book.rating_count || 0} đánh giá</span>
        </div>
        <div className="review-layout">
          <div className="review-list">
            {reviews.length ? reviews.map((review) => (
              <article className="review-card" key={review._id}>
                <div className="review-avatar">{(review.user?.name || 'B').slice(0, 1).toUpperCase()}</div>
                <div className="review-body">
                  <div className="review-author-line">
                    <strong>{review.user?.name || 'Bạn đọc Libora'}</strong>
                    <span>{new Date(review.createdAt).toLocaleDateString('vi-VN')}</span>
                  </div>
                  <div className="review-stars">{Array.from({ length: 5 }, (_, i) => <Star key={i} size={13} fill={i < review.rating ? 'currentColor' : 'none'} />)}</div>
                  {review.comment && <p>{review.comment}</p>}
                </div>
              </article>
            )) : <p className="muted review-empty">Chưa có đánh giá. Hãy là người đầu tiên chia sẻ nhé!</p>}
          </div>
          <div className="review-form-card">
            <h3>{myReview ? 'Cập nhật đánh giá' : 'Bạn nghĩ gì về cuốn sách này?'}</h3>
            {user ? (
              <form onSubmit={saveReview}>
                <fieldset className="review-rating-control">
                  <legend>Chọn số sao để đánh giá</legend>
                  <div className="review-rating-picker" role="group" aria-label="Chọn số sao">
                    {[1, 2, 3, 4, 5].map((value) => (
                      <button
                        key={value}
                        type="button"
                        className={value <= rating ? 'is-selected' : ''}
                        aria-label={`${value} sao`}
                        aria-pressed={rating === value}
                        onClick={() => {
                          setRating(value);
                          setReviewError('');
                        }}
                      >
                        <Star size={23} fill={value <= rating ? 'currentColor' : 'none'} />
                      </button>
                    ))}
                  </div>
                  <p className="review-rating-status">{rating ? `${rating} sao` : 'Chưa đánh giá'}</p>
                </fieldset>
                <div className="review-compose">
                  <textarea
                    ref={reviewCommentRef}
                    className="form-control"
                    rows={1}
                    maxLength={2000}
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                    aria-label="Viết cảm nhận của bạn"
                    placeholder="Hãy chia sẻ cảm nhận chân thực của bạn nhé!"
                  />
                  <button
                    type="submit"
                    className="button button-dark review-submit"
                    disabled={savingReview || rating < 1}
                    aria-label={savingReview ? 'Đang gửi đánh giá' : 'Gửi đánh giá'}
                    title={savingReview ? 'Đang gửi...' : 'Gửi đánh giá'}
                  >
                    <Send size={17} />
                  </button>
                </div>
                {reviewError && <p className="form-error">{reviewError}</p>}
              </form>
            ) : (
              <><p className="muted">Đăng nhập để chấm điểm và chia sẻ cảm nhận.</p><Link className="button button-dark button-full" to="/login" state={{ from: `/books/${id}` }}>Đăng nhập để đánh giá</Link></>
            )}
          </div>
        </div>
    </section>
    </>
  );
}

export function ChapterReaderPage() {
  const { id = '', chapter: chapterParam = '' } = useParams();
  const { user } = useAuth();
  const chapterNumber = Number(chapterParam);
  const [book, setBook] = useState<Book | null>(null);
  const [chapters, setChapters] = useState<BookChapter[]>([]);
  const [chapter, setChapter] = useState<BookChapterContent | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [fontSize, setFontSize] = useState(19);
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLocked(false);
    setError('');

    Promise.all([
      api<Book>(`/books/${id}`),
      api<BookChapter[]>(`/books/${id}/chapters`),
      api<BookChapterContent>(`/books/${id}/chapters/${chapterNumber}`),
    ])
      .then(([bookResult, chapterList, chapterResult]) => {
        if (!active) return;
        setBook(bookResult);
        setChapters(chapterList);
        setChapter(chapterResult);
        setCurrentPage(chapterResult.start_page);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        const status = (reason as { status?: number }).status;
        const needsLogin = (reason as { need_login?: boolean }).need_login;
        if (status === 401 && needsLogin) setLocked(true);
        else setError(messageOf(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, chapterNumber, user?.id]);

  useEffect(() => {
    if (
      !user
      || !chapter
      || currentPage < chapter.start_page
      || currentPage > chapter.end_page
    ) return undefined;

    let active = true;
    const timer = window.setTimeout(() => {
      api<Progress>(`/me/progress/${id}`, {
        method: 'PUT',
        body: jsonBody({ last_page: currentPage }),
      }).catch((reason: unknown) => {
        if (active) setProgressError(messageOf(reason));
      });
    }, 350);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [chapter, currentPage, id, user?.id]);

  if (loading) return <div className="reader-loading"><Loading label="Đang mở chương..." /></div>;
  if (locked) {
    return (
      <div className="reader-wall page-container narrow-container">
        <span className="reader-wall-icon"><LockKeyhole size={23} /></span>
        <span className="eyebrow">CHƯƠNG NÀY CẦN ĐĂNG NHẬP</span>
        <h1>Đọc trọn vẹn<br /><em>câu chuyện.</em></h1>
        <p>Bạn có thể đọc thử ba trang đầu. Đăng nhập để tiếp tục đọc chương này.</p>
        <Link className="button button-dark button-large" to="/login" state={{ from: `/books/${id}/chapters/${chapterNumber}` }}>Đăng nhập để đọc tiếp <ArrowRight size={16} /></Link>
        <Link className="text-link" to={`/books/${id}`}>Quay lại mục lục</Link>
      </div>
    );
  }
  if (error || !book || !chapter) {
    return (
      <div className="page-container">
        <ErrorMessage message={error || 'Không tìm thấy chương.'} />
        <Link className="text-link" to={`/books/${id}`}>Quay lại mục lục <ArrowRight size={16} /></Link>
      </div>
    );
  }

  const chapterIndex = chapters.findIndex((item) => item.number === chapter.number);
  const previousChapter = chapters[chapterIndex - 1];
  const nextChapter = chapters[chapterIndex + 1];

  return (
    <div className="reader-page chapter-reader-page">
      <div className="reader-toolbar">
        <Link className="reader-back" to={`/books/${id}`}><ArrowLeft size={17} /><span>Chi tiết sách</span></Link>
        <div className="reader-book-title"><strong>{book.title}</strong><span>{book.author}</span></div>
        <div className="reader-tools">
          <label className="font-size-control" title="Cỡ chữ">
            <Type size={17} />
            <input type="range" min="16" max="28" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} aria-label="Cỡ chữ" />
          </label>
          {user ? <span className="saved-indicator"><Check size={14} /> Đã lưu</span> : <Link className="reader-login" to="/login" state={{ from: `/books/${id}/chapters/${chapter.number}` }}>Đăng nhập</Link>}
          <ReaderNavigationDrawer
            bookId={id}
            bookTitle={book.title}
            pageCount={book.page_count || 0}
            currentPage={currentPage}
            chapters={chapters}
            currentChapterNumber={chapter.number}
            chapterMode
          />
        </div>
      </div>
      <div className="reader-progress-track"><span style={{ width: `${Math.min((chapter.number / chapters.length) * 100, 100)}%` }} /></div>
      <main className="chapter-reader-content">
        <div className="chapter-reader-heading">
          <span className="eyebrow">CHƯƠNG {String(chapter.number).padStart(2, '0')} · {chapter.page_count} TRANG</span>
          <h1>{chapter.title}</h1>
          <p>{book.title} <span>·</span> {book.author}</p>
        </div>
        {chapter.is_preview && (
          <div className="trial-notice"><Sparkles size={15} /> Bạn đang đọc thử — đăng nhập để tiếp tục chương này.</div>
        )}
        <ReaderHighlights
          bookId={id}
          locationType="chapter"
          locationNumber={chapter.number}
          text={chapter.text}
          loginPath={`/books/${id}/chapters/${chapter.number}`}
          className="chapter-reader-text reader-text"
          fontSize={fontSize}
          paragraphPages={chapter.line_pages}
          onCurrentPageChange={setCurrentPage}
        />
        {progressError && <p className="form-error reader-progress-error">Không lưu được tiến độ đọc: {progressError}</p>}
        {chapter.is_preview && <Link className="button button-dark button-full" to="/login" state={{ from: `/books/${id}/chapters/${chapter.number}` }}>Đăng nhập để đọc tiếp</Link>}
        <nav className="chapter-reader-nav" aria-label="Điều hướng chương">
          {previousChapter ? (
            <Link className="button button-outline" to={`/books/${id}/chapters/${previousChapter.number}`}><ChevronLeft size={17} /> Chương trước</Link>
          ) : <span />}
          <Link className="chapter-reader-toc" to={`/books/${id}`}>Mục lục</Link>
          {nextChapter ? (
            <Link className="button button-dark" to={`/books/${id}/chapters/${nextChapter.number}`}>Chương tiếp <ChevronRight size={17} /></Link>
          ) : <span />}
        </nav>
      </main>
    </div>
  );
}

export function ReaderPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const requestedPage = Math.max(Number(params.get('page')) || 1, 1);
  const hasExplicitPage = params.has('page');
  const [book, setBook] = useState<Book | null>(null);
  const [chapters, setChapters] = useState<BookChapter[]>([]);
  const [chaptersError, setChaptersError] = useState('');
  const [chaptersLoading, setChaptersLoading] = useState(true);
  const [content, setContent] = useState<BookPage | null>(null);
  const [page, setPage] = useState(requestedPage);
  const [fontSize, setFontSize] = useState(19);
  const [jumpValue, setJumpValue] = useState(String(requestedPage));
  const [loading, setLoading] = useState(true);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState('');
  const [progressError, setProgressError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLocked(false);
    setError('');
    setProgressError('');

    async function loadPage() {
      try {
        const [bookResult, target] = await Promise.all([
          api<Book>(`/books/${id}`),
          user && !hasExplicitPage
            ? api<Progress>(`/me/progress/${id}`).then((saved) => saved.last_page)
            : Promise.resolve(requestedPage),
        ]);
        if (!active) return;
        setBook(bookResult);
        const result = await api<BookPage>(`/books/${id}/pages/${target}`);
        if (!active) return;
        setContent(result);
        setPage(result.page);
        setJumpValue(String(result.page));
        if (user) {
          api('/me/progress/' + id, {
            method: 'PUT',
            body: jsonBody({ last_page: result.page }),
          }).catch((reason: unknown) => {
            if (active) setProgressError(messageOf(reason));
          });
        }
      } catch (reason) {
        if (!active) return;
        const status = (reason as { status?: number }).status;
        const needsLogin = (reason as { need_login?: boolean }).need_login;
        if (status === 401 && needsLogin) setLocked(true);
        else setError(messageOf(reason));
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadPage();
    return () => {
      active = false;
    };
  }, [id, location.search, user?.id]);

  useEffect(() => {
    let active = true;
    setChapters([]);
    setChaptersError('');
    setChaptersLoading(true);
    api<BookChapter[]>(`/books/${id}/chapters`)
      .then((rows) => {
        if (active) setChapters(rows);
      })
      .catch((reason: unknown) => {
        if (active) setChaptersError(messageOf(reason));
      })
      .finally(() => {
        if (active) setChaptersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id]);

  function changePage(nextPage: number) {
    if (!content) return;
    const bounded = Math.min(Math.max(nextPage, 1), content.total);
    navigate(`/read/${id}?page=${bounded}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function jumpToPage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    changePage(Number(jumpValue) || 1);
  }

  if (loading) return <div className="reader-loading"><Loading label="Đang mở trang sách..." /></div>;
  if (error) return <div className="page-container"><ErrorMessage message={error} /><Link className="text-link" to={`/books/${id}`}>Quay lại chi tiết sách <ArrowRight size={16} /></Link></div>;
  if (locked) {
    return (
      <div className="reader-wall page-container narrow-container">
        <span className="reader-wall-icon"><LockKeyhole size={23} /></span>
        <span className="eyebrow">ĐỌC THỬ ĐÃ KẾT THÚC</span>
        <h1>Thêm một trang<br /><em>mỗi ngày.</em></h1>
        <p>Bạn đã đọc hết 3 trang dùng thử. Đăng nhập để tiếp tục đọc và lưu lại hành trình của mình.</p>
        <Link className="button button-dark button-large" to="/login" state={{ from: `/read/${id}?page=${requestedPage}` }}>Đăng nhập để đọc tiếp <ArrowRight size={16} /></Link>
        <Link className="text-link" to={`/books/${id}`}>Quay lại giới thiệu sách</Link>
      </div>
    );
  }
  if (!content) return null;

  return (
    <div className="reader-page">
      <div className="reader-toolbar">
        <Link className="reader-back" to={`/books/${id}`}><ArrowLeft size={17} /><span>Chi tiết sách</span></Link>
        <div className="reader-book-title"><strong>{book?.title}</strong><span>{book?.author}</span></div>
        <div className="reader-tools">
          <label className="font-size-control" title="Cỡ chữ">
            <Type size={17} />
            <input type="range" min="16" max="28" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} aria-label="Cỡ chữ" />
          </label>
          {user ? <span className="saved-indicator"><Check size={14} /> Đã lưu</span> : <Link className="reader-login" to="/login" state={{ from: location.pathname + location.search }}>Đăng nhập</Link>}
          <ReaderNavigationDrawer
            bookId={id}
            bookTitle={book?.title || ''}
            pageCount={content.total}
            currentPage={page}
            chapters={chapters}
            chaptersError={chaptersError}
            chaptersLoading={chaptersLoading}
          />
        </div>
      </div>
      <div className="reader-progress-track"><span style={{ width: `${Math.min((page / content.total) * 100, 100)}%` }} /></div>
      <div className="reader-content-wrap">
        {content.guest_limit && <div className="trial-notice"><Sparkles size={15} /> Bạn đang đọc thử — còn có thể đọc đến trang {content.guest_limit}.</div>}
        <article className="reader-content">
          <div className="reader-chapter-label">TRANG {page} <span>•</span> {book?.title}</div>
          <ReaderHighlights
            bookId={id}
            locationType="page"
            locationNumber={page}
            text={content.text}
            loginPath={location.pathname + location.search}
            className="reader-text"
            fontSize={fontSize}
          />
          {progressError && <p className="form-error">{progressError}</p>}
        </article>
        <div className="reader-page-nav">
          <button className="button button-outline" disabled={page <= 1} onClick={() => changePage(page - 1)}><ChevronLeft size={17} /> Trang trước</button>
          <form className="reader-jump" onSubmit={jumpToPage}>
            <label htmlFor="page-jump">Trang</label>
            <input id="page-jump" type="number" min="1" max={content.total} value={jumpValue} onChange={(event) => setJumpValue(event.target.value)} />
            <span>/ {content.total}</span>
            <button className="button button-dark button-small" type="submit">Đi</button>
          </form>
          <button className="button button-outline" disabled={page >= content.total} onClick={() => changePage(page + 1)}>Trang sau <ChevronRight size={17} /></button>
        </div>
        <p className="reader-end-note">Cứ thong thả — bạn đang ở trang {page} / {content.total}.</p>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { setSession, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(redirectAfterAuth(user, from), { replace: true });
  }, [user?.id, from, navigate]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const result = await api<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: jsonBody({ email, password }),
      });
      setSession(result.token, result.user);
      navigate(redirectAfterAuth(result.user, from), { replace: true });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card">
        <AuthLogo />
        <h2>Đăng nhập vào Libora</h2>
        <p className="auth-description">Tiếp tục hành trình đọc của bạn</p>
        <form onSubmit={submit} className="auth-form">
          <label className="field-label" htmlFor="login-email">Email</label>
          <input id="login-email" className="form-control" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ban@example.com" />
          <label className="field-label" htmlFor="login-password">Mật khẩu</label>
          <div className="password-input-wrap">
            <input id="login-password" className="form-control" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu" />
            <button type="button" className="password-toggle" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark button-full button-large" disabled={submitting}>{submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}</button>
        </form>
        <p className="auth-switch">Chưa có tài khoản? <Link to="/register" state={{ from }}>Tạo tài khoản</Link></p>
      </div>
    </AuthLayout>
  );
}

export function RegisterPage() {
  const { setSession, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';
  const { genres, error: genreError } = useGenres();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) navigate(redirectAfterAuth(user, from), { replace: true });
  }, [user?.id, from, navigate]);

  function toggleGenre(value: string) {
    setFavoriteGenres((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (password !== confirmPassword) {
      setError('Mật khẩu nhập lại chưa khớp.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await api<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: jsonBody({ name, email, password, favorite_genres: favoriteGenres }),
      });
      setSession(result.token, result.user);
      navigate(redirectAfterAuth(result.user, from), { replace: true });
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card register-card">
        <AuthLogo />
        <h2>Tạo tài khoản Libora</h2>
        <p className="auth-description">Chào mừng bạn đến với vũ trụ của những câu chuyện</p>
        <form onSubmit={submit} className="auth-form">
          <label className="field-label" htmlFor="register-name">Tên hiển thị</label>
          <input id="register-name" className="form-control" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="Nguyễn Văn A" />
          <label className="field-label" htmlFor="register-email">Email</label>
          <input id="register-email" className="form-control" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ban@example.com" />
          <label className="field-label" htmlFor="register-password">Mật khẩu</label>
          <div className="password-input-wrap">
            <input id="register-password" className="form-control" type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={6} required value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Ít nhất 6 ký tự" />
            <button type="button" className="password-toggle" aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
          <label className="field-label" htmlFor="register-confirm-password">Nhập lại mật khẩu</label>
          <div className="password-input-wrap">
            <input id="register-confirm-password" className="form-control" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} placeholder="Nhập lại mật khẩu" />
            <button type="button" className="password-toggle" aria-label={showConfirmPassword ? 'Ẩn mật khẩu nhập lại' : 'Hiện mật khẩu nhập lại'} aria-pressed={showConfirmPassword} onClick={() => setShowConfirmPassword((value) => !value)}>
              {showConfirmPassword ? 'Ẩn' : 'Hiện'}
            </button>
          </div>
          <fieldset className="genre-picker">
            <legend>Thể loại bạn yêu thích <span>(có thể chọn nhiều)</span></legend>
            {genreError ? <p className="form-error">{genreError}</p> : (
              <div className="genre-picker-list">
                {genres.map((genre) => (
                  <button
                    className={`select-chip${favoriteGenres.includes(genre.name) ? ' selected' : ''}`}
                    type="button"
                    key={genre.name}
                    onClick={() => toggleGenre(genre.name)}
                  >
                    {favoriteGenres.includes(genre.name) && <Check size={13} />}{genre.name}
                  </button>
                ))}
                {!genres.length && !genreError && <span className="muted">Có thể chọn thể loại sau.</span>}
              </div>
            )}
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button button-dark button-full button-large" disabled={submitting}>{submitting ? 'Đang tạo tài khoản...' : 'Đăng ký'}</button>
        </form>
        <p className="auth-switch">Đã có tài khoản? <Link to="/login" state={{ from }}>Đăng nhập</Link></p>
      </div>
    </AuthLayout>
  );
}

function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <div className="auth-form-side">{children}</div>
    </div>
  );
}

function AuthLogo() {
  return (
    <span className="auth-logo" aria-hidden="true">
      <svg viewBox="0 0 64 64">
        <path d="M32 6 Q34 20 47 23 Q34 26 32 40 Q30 26 17 23 Q30 20 32 6Z" fill="#5eead4" />
        <path d="M32 58 Q22 49 8 52 L8 34 Q22 31 32 40Z" fill="#e9d9a6" />
        <path d="M32 58 Q42 49 56 52 L56 34 Q42 31 32 40Z" fill="#d4b25f" />
      </svg>
    </span>
  );
}

export function LibraryPage() {
  const [tab, setTab] = useState<'reading' | 'favorites'>('reading');
  const [reading, setReading] = useState<Book[]>([]);
  const [favorites, setFavorites] = useState<Book[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [removingBookId, setRemovingBookId] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      api<Book[]>('/me/progress'),
      api<Book[]>('/me/favorites'),
    ])
      .then(([progressItems, favoriteItems]) => {
        if (!active) return;
        setReading(progressItems);
        setFavorites(favoriteItems);
        setError('');
      })
      .catch((reason: unknown) => {
        if (active) setError(messageOf(reason));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function removeReadingBook(book: Book) {
    if (!window.confirm(`Xóa tiến độ đọc “${book.title}” khỏi danh sách Đang đọc? Sách sẽ không bị xóa khỏi Libora.`)) return;
    setRemovingBookId(book._id);
    setError('');
    try {
      await api(`/me/progress/${book._id}`, { method: 'DELETE' });
      setReading((current) => current.filter((item) => item._id !== book._id));
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setRemovingBookId('');
    }
  }

  const books = tab === 'reading' ? reading : favorites;
  return (
    <div className="page-container library-page">
      <div className="page-heading">
        <div><span className="eyebrow">KHÔNG GIAN CỦA BẠN</span><h1>Tủ sách</h1><p>Những cuốn sách đang đồng hành cùng bạn.</p></div>
        <div className="library-heading-mark"><Bookmark size={28} /></div>
      </div>
      <div className="library-tabs" role="tablist">
        <button className={tab === 'reading' ? 'active' : ''} onClick={() => setTab('reading')} role="tab" aria-selected={tab === 'reading'}>
          <BookOpen size={17} /> Đang đọc <span>{reading.length}</span>
        </button>
        <button className={tab === 'favorites' ? 'active' : ''} onClick={() => setTab('favorites')} role="tab" aria-selected={tab === 'favorites'}>
          <Heart size={17} /> Yêu thích <span>{favorites.length}</span>
        </button>
      </div>
      {error && <ErrorMessage message={error} />}
      {loading ? <Loading /> : books.length ? (
        <div className="library-grid">
          {books.map((book) => (
            <article className="library-item" key={book._id}>
              <Link to={`/books/${book._id}`} className="library-cover"><BookCover book={book} /></Link>
              <div className="library-item-copy">
                <Link to={`/books/${book._id}`}><h3>{book.title}</h3></Link>
                <p>{book.author}</p>
                {tab === 'reading' ? (
                  <>
                    <div className="progress-label"><span>{book.finished ? 'Đã hoàn thành' : `Trang ${book.last_page || 1} / ${book.page_count || 1}`}</span><span>{Math.round(((book.last_page || 1) / Math.max(book.page_count || 1, 1)) * 100)}%</span></div>
                    <div className="progress-bar"><span style={{ width: `${Math.min(((book.last_page || 1) / Math.max(book.page_count || 1, 1)) * 100, 100)}%` }} /></div>
                    <div className="library-item-actions">
                      <Link className="text-link" to={`/read/${book._id}?page=${book.last_page || 1}`}>Đọc tiếp <ArrowRight size={15} /></Link>
                      <button
                        type="button"
                        className="library-remove-button"
                        disabled={removingBookId === book._id}
                        aria-label={`Xóa ${book.title} khỏi danh sách đang đọc`}
                        onClick={() => void removeReadingBook(book)}
                      >
                        <Trash2 size={14} /> {removingBookId === book._id ? 'Đang xóa...' : 'Xóa'}
                      </button>
                    </div>
                  </>
                ) : <Link className="text-link" to={`/books/${book._id}`}>Xem chi tiết <ArrowRight size={15} /></Link>}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title={tab === 'reading' ? 'Chưa có cuốn nào đang đọc' : 'Tủ yêu thích còn trống'}
          description={tab === 'reading' ? 'Mở một cuốn sách và bắt đầu hành trình đọc của bạn.' : 'Lưu những cuốn sách bạn muốn đọc sau.'}
          action={<Link className="button button-dark" to="/explore">Khám phá sách <ArrowRight size={16} /></Link>}
        />
      )}
    </div>
  );
}

export function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const { genres } = useGenres();
  const [name, setName] = useState(user?.name || '');
  const [favoriteGenres, setFavoriteGenres] = useState<string[]>(user?.favorite_genres || []);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    setName(user?.name || '');
    setFavoriteGenres(user?.favorite_genres || []);
  }, [user?.id, user?.name]);

  function toggleGenre(genre: string) {
    setFavoriteGenres((current) => current.includes(genre) ? current.filter((item) => item !== genre) : [...current, genre]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await api('/auth/me', { method: 'PATCH', body: jsonBody({ name: name.trim(), favorite_genres: favoriteGenres }) });
      await refreshUser();
      setMessage('Hồ sơ đã được cập nhật.');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (newPassword !== confirmPassword) {
      setPasswordError('Mật khẩu mới nhập lại chưa khớp.');
      return;
    }

    setSavingPassword(true);
    try {
      await api('/auth/password', {
        method: 'PATCH',
        body: jsonBody({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage('Mật khẩu đã được cập nhật.');
    } catch (reason) {
      setPasswordError(messageOf(reason));
    } finally {
      setSavingPassword(false);
    }
  }

  return (
    <div className="page-container profile-page">
      <div className="page-heading">
        <div>
          <span className="eyebrow">HỒ SƠ CỦA BẠN</span>
          <h1>Thông tin cá nhân</h1>
          <p>Quản lý hồ sơ, gu đọc sách và bảo mật tài khoản.</p>
        </div>
      </div>
      <div className="profile-layout">
        <form className="profile-card" onSubmit={submit}>
          <div className="profile-card-heading">
            <div className="profile-avatar">{user?.name.slice(0, 1).toUpperCase()}</div>
            <div>
              <h2>Hồ sơ đọc sách</h2>
              <p>Cập nhật tên hiển thị và thể loại bạn yêu thích.</p>
            </div>
          </div>
          <div className="profile-fields">
            <div className="profile-field">
              <label className="field-label" htmlFor="profile-name">Họ tên</label>
              <input id="profile-name" className="form-control" value={name} maxLength={80} required onChange={(event) => setName(event.target.value)} />
            </div>
            <div className="profile-field">
              <label className="field-label" htmlFor="profile-email">Email</label>
              <input id="profile-email" className="form-control" value={user?.email || ''} readOnly aria-describedby="profile-email-note" />
              <small id="profile-email-note" className="profile-field-note">Email không thể thay đổi.</small>
            </div>
          </div>
          <fieldset className="genre-picker">
            <legend>Thể loại yêu thích</legend>
            <div className="genre-picker-list">
              {genres.map((genre) => (
                <button className={`select-chip${favoriteGenres.includes(genre.name) ? ' selected' : ''}`} type="button" key={genre.name} onClick={() => toggleGenre(genre.name)}>
                  {favoriteGenres.includes(genre.name) && <Check size={13} />}{genre.name}
                </button>
              ))}
            </div>
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          {message && <p className="form-success" role="status">{message}</p>}
          <button className="button button-dark" disabled={saving}>{saving ? 'Đang lưu...' : 'Lưu hồ sơ'} <Check size={16} /></button>
        </form>

        <form className="profile-card profile-password-card" onSubmit={changePassword}>
          <div className="profile-card-heading">
            <div className="profile-security-icon"><LockKeyhole size={21} /></div>
            <div>
              <h2>Đổi mật khẩu</h2>
              <p>Chọn mật khẩu mới để bảo vệ tài khoản.</p>
            </div>
          </div>
          <label className="field-label" htmlFor="profile-current-password">Mật khẩu hiện tại</label>
          <input
            id="profile-current-password"
            className="form-control"
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            required
            onChange={(event) => setCurrentPassword(event.target.value)}
          />
          <label className="field-label" htmlFor="profile-new-password">Mật khẩu mới</label>
          <input
            id="profile-new-password"
            className="form-control"
            type="password"
            autoComplete="new-password"
            minLength={6}
            value={newPassword}
            required
            onChange={(event) => setNewPassword(event.target.value)}
          />
          <label className="field-label" htmlFor="profile-confirm-password">Nhập lại mật khẩu mới</label>
          <input
            id="profile-confirm-password"
            className="form-control"
            type="password"
            autoComplete="new-password"
            minLength={6}
            value={confirmPassword}
            required
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          {passwordError && <p className="form-error" role="alert">{passwordError}</p>}
          {passwordMessage && <p className="form-success" role="status">{passwordMessage}</p>}
          <button className="button button-dark" disabled={savingPassword}>
            {savingPassword ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'} <LockKeyhole size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

interface AdminStats {
  users: number;
  books: number;
  reviews: number;
  readable_books: number;
  missing_cover_books: number;
  other_genre_books: number;
  hidden_reviews: number;
  new_users_7d: number;
  books_by_genre: { name: string; count: number }[];
}

interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'user' | 'admin';
  favorite_genres: string[];
  is_active: boolean;
  createdAt: string;
}

interface AdminBookDraft {
  title: string;
  author: string;
  form: string;
  description: string;
  genres: string[];
  cover_url: string;
  reading_enabled: boolean;
}

const ADMIN_PAGE_COPY = {
  overview: { title: 'Tổng quan', description: 'Các chỉ số và nội dung cần theo dõi trong thư viện.' },
  users: { title: 'Người dùng', description: 'Tìm kiếm tài khoản, xem ngày đăng ký và quản lý trạng thái.' },
  books: { title: 'Quản lý sách', description: 'Tìm sách, thêm bìa và nội dung đọc.' },
  reviews: { title: 'Đánh giá', description: 'Duyệt và ẩn bình luận không phù hợp.' },
} as const;

export function AdminPage({ tab }: { tab: 'overview' | 'users' | 'reviews' | 'books' }) {
  const { user: currentUser } = useAuth();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersPages, setUsersPages] = useState(1);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState('');
  const [savingUserId, setSavingUserId] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [bookSearch, setBookSearch] = useState('');
  const [bookQuery, setBookQuery] = useState('');
  const [bookFilter, setBookFilter] = useState('all');
  const [bookPage, setBookPage] = useState(1);
  const [bookPages, setBookPages] = useState(1);
  const [bookTotal, setBookTotal] = useState(0);
  const [bookLoading, setBookLoading] = useState(false);
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);
  const [isCreatingBook, setIsCreatingBook] = useState(false);
  const [coverPreviewError, setCoverPreviewError] = useState(false);
  const [bookContentFile, setBookContentFile] = useState<File | null>(null);
  const bookEditorRef = useRef<HTMLFormElement>(null);
  const [bookDraft, setBookDraft] = useState<AdminBookDraft>({ title: '', author: '', form: '', description: '', genres: [], cover_url: '', reading_enabled: true });
  const [customGenreOptions, setCustomGenreOptions] = useState<string[]>([]);
  const [customGenreDraft, setCustomGenreDraft] = useState('');
  const [showCustomGenreInput, setShowCustomGenreInput] = useState(false);
  const [customGenreError, setCustomGenreError] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadAdminData(initial = false) {
    if (initial) setLoading(true);
    setError('');
    try {
      const userParams = new URLSearchParams({ page: String(usersPage), limit: '12' });
      if (userFilter) userParams.set('q', userFilter);
      const bookParams = new URLSearchParams({
        page: String(bookPage),
        limit: '20',
        filter: bookFilter,
      });
      if (bookQuery) bookParams.set('q', bookQuery);
      const [nextStats, userResult, reviewResult, bookResult] = await Promise.all([
        api<AdminStats>('/admin/stats'),
        api<PageResult<AdminUser>>(`/admin/users?${userParams.toString()}`),
        api<PageResult<Review>>('/admin/reviews?page=1&limit=12'),
        api<BookResponse>(`/admin/books?${bookParams.toString()}`),
      ]);
      setStats(nextStats);
      setUsers(userResult.items);
      setUsersTotal(userResult.total);
      setUsersPage(userResult.page);
      setUsersPages(userResult.pages);
      setReviews(reviewResult.items);
      setBooks(bookResult.items);
      setBookTotal(bookResult.total);
      setBookPage(bookResult.page);
      setBookPages(bookResult.pages);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      if (initial) setLoading(false);
    }
  }

  async function loadBooks(page: number, query = bookQuery, filter = bookFilter) {
    setBookLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20', filter });
      if (query) params.set('q', query);
      const result = await api<BookResponse>(`/admin/books?${params.toString()}`);
      setBooks(result.items);
      setBookTotal(result.total);
      setBookPage(result.page);
      setBookPages(result.pages);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBookLoading(false);
    }
  }

  async function loadUsers(page: number, query = userFilter) {
    setUsersLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ page: String(page), limit: '12' });
      if (query) params.set('q', query);
      const result = await api<PageResult<AdminUser>>(`/admin/users?${params.toString()}`);
      setUsers(result.items);
      setUsersTotal(result.total);
      setUsersPage(result.page);
      setUsersPages(result.pages);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setUsersLoading(false);
    }
  }

  useEffect(() => {
    void loadAdminData(true);
  }, []);

  function searchUsers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = userSearch.trim();
    setUserFilter(query);
    void loadUsers(1, query);
  }

  async function toggleUser(user: AdminUser) {
    const protectedAccount = user.role === 'admin' || user._id === currentUser?.id;
    if (protectedAccount || (user.is_active && !window.confirm(`Bạn có chắc muốn khóa tài khoản ${user.name} (${user.email})?`))) return;
    setNotice('');
    setError('');
    setSavingUserId(user._id);
    try {
      const updated = await api<AdminUser>(`/admin/users/${user._id}/active`, {
        method: 'PATCH',
        body: jsonBody({ active: !user.is_active }),
      });
      setUsers((current) => current.map((item) => item._id === user._id ? updated : item));
      setNotice(`Đã ${updated.is_active ? 'mở khóa' : 'khóa'} tài khoản ${updated.email}.`);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSavingUserId('');
    }
  }

  async function toggleReview(review: Review) {
    setNotice('');
    setError('');
    try {
      await api(`/reviews/${review._id}/hide`, {
        method: 'PATCH',
        body: jsonBody({ hidden: !review.is_hidden }),
      });
      setReviews((current) => current.map((item) => item._id === review._id ? { ...item, is_hidden: !item.is_hidden } : item));
      setNotice(review.is_hidden ? 'Đánh giá đã được hiển thị.' : 'Đánh giá đã được ẩn.');
    } catch (reason) {
      setError(messageOf(reason));
    }
  }

  async function searchBooks(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = bookSearch.trim();
    setBookQuery(query);
    void loadBooks(1, query);
  }

  function chooseBook(book: Book) {
    setIsCreatingBook(false);
    setBookContentFile(null);
    setCustomGenreDraft('');
    setShowCustomGenreInput(false);
    setCustomGenreError('');
    setSelectedBook(book);
    setCoverPreviewError(false);
    setBookDraft({
      title: book.title,
      author: book.author,
      form: book.form || '',
      description: book.description || '',
      genres: book.genres || [],
      cover_url: book.cover_url || '',
      reading_enabled: book.reading_enabled !== false,
    });
    requestAnimationFrame(() => bookEditorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  function returnToBookList() {
    setSelectedBook(null);
    setIsCreatingBook(false);
    setCoverPreviewError(false);
    setBookContentFile(null);
  }

  function beginCreateBook() {
    setSelectedBook(null);
    setIsCreatingBook(true);
    setCoverPreviewError(false);
    setBookContentFile(null);
    setCustomGenreDraft('');
    setShowCustomGenreInput(false);
    setCustomGenreError('');
    setBookDraft({ title: '', author: '', form: '', description: '', genres: [], cover_url: '', reading_enabled: false });
  }

  function cancelBookEdit() {
    if (isCreatingBook) {
      setIsCreatingBook(false);
      setSelectedBook(null);
      setBookContentFile(null);
      setCustomGenreDraft('');
      setShowCustomGenreInput(false);
      setCustomGenreError('');
      setBookDraft({ title: '', author: '', form: '', description: '', genres: [], cover_url: '', reading_enabled: false });
      return;
    }
    if (selectedBook) chooseBook(selectedBook);
  }

  async function saveBook(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBook && !isCreatingBook) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const wasCreating = isCreatingBook;
      const bookFields = { ...bookDraft };
      let updated: Book;
      if (wasCreating) {
        const formData = new FormData();
        Object.entries(bookFields).forEach(([key, value]) => {
          formData.append(key, typeof value === 'string' ? value : JSON.stringify(value) ?? '');
        });
        if (bookContentFile) formData.append('contentFile', bookContentFile);
        updated = await api<Book>('/admin/books', { method: 'POST', body: formData });
      } else {
        updated = await api<Book>(`/admin/books/${selectedBook?._id}`, {
          method: 'PATCH',
          body: jsonBody(bookFields),
        });
      }
      setSelectedBook(updated);
      setIsCreatingBook(false);
      setBookContentFile(null);
      setCoverPreviewError(false);
      if (wasCreating) {
        setBookSearch('');
        setBookQuery('');
        setBookFilter('all');
        await loadBooks(1, '', 'all');
      } else {
        await loadBooks(bookPage, bookQuery, bookFilter);
      }
      setNotice(wasCreating
        ? `Sách mới đã được thêm${updated.page_count ? ` cùng ${updated.page_count} trang nội dung` : ''}.`
        : 'Thông tin sách đã được cập nhật.');
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSaving(false);
    }
  }

  async function deleteBook() {
    if (!selectedBook) return;
    const confirmed = window.confirm(
      `Xóa sách "${selectedBook.title}"?\n\nThao tác này sẽ xóa nội dung và dữ liệu liên quan như tiến độ đọc, đánh dấu, yêu thích, đánh giá. Không thể hoàn tác.`
    );
    if (!confirmed) return;

    const deletedBook = selectedBook;
    const nextPage = books.length === 1 && bookPage > 1 ? bookPage - 1 : bookPage;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api(`/admin/books/${deletedBook._id}`, { method: 'DELETE' });
      setSelectedBook(null);
      setIsCreatingBook(false);
      setBookContentFile(null);
      setBookDraft({ title: '', author: '', form: '', description: '', genres: [], cover_url: '', reading_enabled: false });
      setNotice(`Đã xóa sách "${deletedBook.title}".`);
      void loadBooks(nextPage, bookQuery, bookFilter);
      void api<AdminStats>('/admin/stats')
        .then(setStats)
        .catch((reason: unknown) => setError(messageOf(reason)));
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setSaving(false);
    }
  }

  function toggleBookGenre(genre: string) {
    setBookDraft((current) => ({
      ...current,
      genres: current.genres.includes(genre)
        ? current.genres.filter((item) => item !== genre)
        : [...current.genres, genre],
    }));
  }

  function addCustomBookGenre() {
    const genre = customGenreDraft.trim();
    if (!genre) return;
    const allGenres = [
      ...(stats?.books_by_genre.map((item) => item.name) || []),
      ...customGenreOptions,
      ...bookDraft.genres,
    ];
    if (allGenres.some((item) => item.toLocaleLowerCase('vi-VN') === genre.toLocaleLowerCase('vi-VN'))) {
      setCustomGenreError('Thể loại này đã có trong danh sách.');
      return;
    }

    setCustomGenreOptions((current) => [...current, genre]);
    setBookDraft((current) => ({ ...current, genres: [...current.genres, genre] }));
    setCustomGenreDraft('');
    setShowCustomGenreInput(false);
    setCustomGenreError('');
  }

  const maxGenreCount = Math.max(1, ...(stats?.books_by_genre.map((item) => item.count) || []));
  const selectedGenres = bookDraft.genres;
  const bookGenreOptions = Array.from(new Set([
    ...(stats?.books_by_genre.map((item) => item.name) || []),
    ...customGenreOptions,
    ...selectedGenres,
  ]));

  return (
    <div className="admin-section-panel">
      <div className={`admin-content-heading${tab === 'books' ? ' admin-book-heading' : ''}`}>
        <div>
          <h1>{ADMIN_PAGE_COPY[tab].title}</h1>
          <p>{ADMIN_PAGE_COPY[tab].description}</p>
        </div>
        <div className="admin-heading-actions">
          {tab === 'books' && (
            <button type="button" className="button button-outline button-small admin-book-add" onClick={beginCreateBook}>
              <Plus size={15} /> Thêm sách
            </button>
          )}
          <button type="button" className="button button-outline button-small admin-refresh" onClick={() => void loadAdminData()}>
            <RefreshCw size={15} /> Làm mới dữ liệu
          </button>
        </div>
      </div>
      {error && <ErrorMessage message={error} />}
      {notice && <p className="form-success admin-notice">{notice}</p>}
      {loading ? <Loading label="Đang tải dữ liệu quản trị..." /> : (
        <>
          {tab === 'overview' && (
            <section className="admin-overview">
              <div className="stats-grid">
                {[
                  ['Tài khoản', stats?.users ?? 0, 'Tất cả tài khoản'],
                  ['Đầu sách', stats?.books ?? 0, 'Trong thư viện'],
                  ['Sách thiếu bìa', stats?.missing_cover_books ?? 0, 'Cần bổ sung ảnh'],
                  ['Thể loại Khác', stats?.other_genre_books ?? 0, 'Cần phân loại'],
                ].map(([label, value, caption]) => (
                  <article className="stat-card" key={label}>
                    <span>{label}</span><strong>{Number(value).toLocaleString('vi-VN')}</strong><small>{caption}</small>
                  </article>
                ))}
              </div>
              <section className="admin-table-card admin-genre-card">
                <div className="admin-table-heading">
                  <div><h2>Sách theo thể loại</h2><p>Số đầu sách trong từng thể loại.</p></div>
                </div>
                {stats?.books_by_genre.length ? (
                  <div className="genre-column-chart" role="list" aria-label="Số sách theo thể loại">
                    {stats.books_by_genre.map((item) => {
                      const height = Math.max(4, (item.count / maxGenreCount) * 100);
                      return (
                        <div className="genre-column" key={item.name} role="listitem" title={`${item.name}: ${item.count} sách`}>
                          <strong>{item.count.toLocaleString('vi-VN')}</strong>
                          <div className="genre-column-track"><span style={{ height: `${height}%` }} /></div>
                          <span className="genre-column-label">{item.name}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : <p className="muted table-empty">Chưa có dữ liệu thể loại.</p>}
              </section>
            </section>
          )}

          {tab === 'users' && (
            <section className="admin-users-panel">
              <form className="admin-user-search" onSubmit={searchUsers} role="search">
                <Search size={16} />
                <input
                  type="search"
                  aria-label="Tìm người dùng"
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Tìm theo tên hoặc email..."
                />
                <button type="submit" className="button button-dark button-small">Tìm</button>
              </form>
              <div className="admin-user-summary">
                <span>{usersTotal.toLocaleString('vi-VN')} tài khoản</span>
                {usersLoading && <span>Đang tải...</span>}
              </div>
              <section className="admin-table-card">
                <div className="table-scroll">
                  <table className="admin-table">
                    <thead><tr><th>Tên</th><th>Email</th><th>Vai trò</th><th>Ngày đăng ký</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
                    <tbody>{users.map((item) => {
                      const protectedAccount = item.role === 'admin' || item._id === currentUser?.id;
                      return (
                        <tr key={item._id}>
                          <td><strong>{item.name}</strong></td>
                          <td>{item.email}</td>
                          <td>
                            <span className={`table-tag role-badge ${item.role === 'admin' ? 'role-admin' : 'role-user'}`}>
                              {item.role === 'admin' ? 'Quản trị viên' : 'Người dùng'}
                            </span>
                          </td>
                          <td>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</td>
                          <td><span className={`status-dot${item.is_active ? ' status-active' : ''}`}>{item.is_active ? 'Hoạt động' : 'Đã khóa'}</span></td>
                          <td>
                            <button
                              type="button"
                              className="table-action"
                              disabled={protectedAccount || savingUserId === item._id}
                              title={protectedAccount ? 'Không thể khóa tài khoản quản trị' : undefined}
                              onClick={() => void toggleUser(item)}
                            >
                              {savingUserId === item._id ? 'Đang lưu...' : item.is_active ? 'Khóa' : 'Mở khóa'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}</tbody>
                  </table>
                  {!users.length && !usersLoading && <p className="muted table-empty">Không tìm thấy người dùng.</p>}
                </div>
              </section>
              <div className="admin-user-pagination">
                <span>Trang {usersPage} / {Math.max(usersPages, 1)}</span>
                <div>
                  <button type="button" disabled={usersPage <= 1 || usersLoading} aria-label="Trang trước" onClick={() => void loadUsers(usersPage - 1)}>
                    <ChevronLeft size={16} />
                  </button>
                  <button type="button" disabled={usersPage >= usersPages || usersLoading} aria-label="Trang sau" onClick={() => void loadUsers(usersPage + 1)}>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </section>
          )}

          {tab === 'reviews' && (
            <section className="admin-table-card">
              <div className="table-scroll">
                <table className="admin-table">
                  <thead><tr><th>Độc giả</th><th>Sách</th><th>Điểm</th><th>Bình luận</th><th>Trạng thái</th><th></th></tr></thead>
                  <tbody>{reviews.map((item) => (
                    <tr key={item._id} className={item.is_hidden ? 'row-hidden' : ''}>
                      <td>{typeof item.user_id === 'object' ? item.user_id?.name : item.user?.name || 'Bạn đọc'}</td>
                      <td>{typeof item.book_id === 'object' ? item.book_id?.title : '—'}</td>
                      <td><span className="rating"><span>★</span> {item.rating}</span></td>
                      <td className="review-snippet">{item.comment || '—'}</td>
                      <td><span className={`table-tag${item.is_hidden ? ' tag-muted' : ''}`}>{item.is_hidden ? 'Đã ẩn' : 'Hiển thị'}</span></td>
                      <td><button className="table-action" onClick={() => void toggleReview(item)}>{item.is_hidden ? 'Hiện lại' : 'Ẩn'}</button></td>
                    </tr>
                  ))}</tbody>
                </table>
                {!reviews.length && <p className="muted table-empty">Chưa có đánh giá.</p>}
              </div>
            </section>
          )}

          {tab === 'books' && (
            <section className="admin-books">
              <div className="admin-table-card admin-book-list-panel">
                <div className="admin-table-heading">
                  <div>
                    <h2>Danh sách sách ({bookTotal.toLocaleString('vi-VN')})</h2>
                    <p>Trang {bookPage} / {Math.max(bookPages, 1)}</p>
                  </div>
                </div>
                <form className="admin-book-search" onSubmit={searchBooks}>
                  <Search size={17} />
                  <input value={bookSearch} onChange={(event) => setBookSearch(event.target.value)} placeholder="Tìm tên sách, tác giả..." />
                  <button className="button button-dark button-small" disabled={bookLoading}>Tìm</button>
                </form>
                <div className="admin-book-filter-row">
                  <label htmlFor="book-filter">Lọc sách</label>
                  <select
                    id="book-filter"
                    value={bookFilter}
                    disabled={bookLoading}
                    onChange={(event) => {
                      const filter = event.target.value;
                      setBookFilter(filter);
                      void loadBooks(1, bookQuery, filter);
                    }}
                  >
                    <option value="all">Tất cả</option>
                    <option value="missing-cover">Chưa có bìa</option>
                    <option value="missing-content">Chưa có nội dung</option>
                    <option value="other-genre">Thể loại Khác</option>
                  </select>
                  {bookLoading && <span>Đang tải...</span>}
                </div>
                <div className="admin-book-list" aria-busy={bookLoading}>
                  {books.map((book) => {
                    const issues = [
                      !book.cover_url && { label: 'Chưa có bìa', className: 'book-issue-cover' },
                      !(Number(book.page_count) > 0) && { label: 'Chưa có nội dung', className: 'book-issue-content' },
                      book.reading_enabled === false && { label: 'Ẩn khỏi đọc', className: 'book-issue-hidden' },
                    ].filter((issue): issue is { label: string; className: string } => Boolean(issue));
                    return (
                      <button
                        type="button"
                        className={`admin-book-row${selectedBook?._id === book._id ? ' selected' : ''}`}
                        key={book._id}
                        onClick={() => chooseBook(book)}
                      >
                        <BookCover book={book} compact />
                        <span className="admin-book-row-copy"><strong>{book.title}</strong><small>{book.author}</small></span>
                        <span className="admin-book-issues">
                          {issues.map((issue) => <span className={`book-issue ${issue.className}`} key={issue.className}>{issue.label}</span>)}
                        </span>
                      </button>
                    );
                  })}
                  {!books.length && !bookLoading && <p className="muted table-empty">Không tìm thấy sách.</p>}
                </div>
                <div className="admin-book-pagination">
                  <span>Trang {bookPage} / {Math.max(bookPages, 1)}</span>
                  <div>
                    <button type="button" disabled={bookPage <= 1 || bookLoading} aria-label="Trang sách trước" onClick={() => void loadBooks(bookPage - 1)}>
                      <ChevronLeft size={16} />
                    </button>
                    <button type="button" disabled={bookPage >= bookPages || bookLoading} aria-label="Trang sách sau" onClick={() => void loadBooks(bookPage + 1)}>
                      <ChevronRight size={16} />
                    </button>
                  </div>
                </div>
              </div>
              {selectedBook || isCreatingBook ? (
                <form ref={bookEditorRef} className="book-edit-card" key={isCreatingBook ? 'new-book' : selectedBook?._id} onSubmit={saveBook}>
                  <button type="button" className="book-edit-back" onClick={returnToBookList}><ArrowLeft size={14} /> Danh sách sách</button>
                  <label className="field-label" htmlFor="edit-title">Tên sách</label>
                  <input id="edit-title" className="form-control" value={bookDraft.title} onChange={(event) => setBookDraft({ ...bookDraft, title: event.target.value })} required />
                  <div className="admin-cover-editor">
                    <div className="admin-cover-preview">
                      {bookDraft.cover_url.trim() && !coverPreviewError ? (
                        <div className="book-cover">
                          <img
                            src={bookDraft.cover_url.trim()}
                            alt={`Bìa sách ${bookDraft.title || selectedBook?.title || ''}`}
                            onError={() => setCoverPreviewError(true)}
                          />
                        </div>
                      ) : (
                        <BookCover book={{ title: bookDraft.title || selectedBook?.title || '', author: bookDraft.author || selectedBook?.author || '', cover_url: null }} />
                      )}
                      {coverPreviewError && <p className="admin-cover-error">Không tải được ảnh</p>}
                    </div>
                    <div className="admin-cover-url">
                      <label className="field-label" htmlFor="edit-cover-url">URL ảnh bìa</label>
                      <input
                        id="edit-cover-url"
                        className="form-control"
                        type="text"
                        value={bookDraft.cover_url}
                        onChange={(event) => {
                          setCoverPreviewError(false);
                          setBookDraft({ ...bookDraft, cover_url: event.target.value });
                        }}
                        placeholder="https://..."
                      />
                      <p>Dán liên kết ảnh trực tiếp. Để trống nếu muốn dùng bìa Libora.</p>
                      <button type="button" className="admin-cover-clear" disabled={!bookDraft.cover_url} onClick={() => {
                        setCoverPreviewError(false);
                        setBookDraft({ ...bookDraft, cover_url: '' });
                      }}>Xóa bìa</button>
                    </div>
                  </div>
                  <label className="field-label" htmlFor="edit-author">Tác giả</label>
                  <input id="edit-author" className="form-control" value={bookDraft.author} onChange={(event) => setBookDraft({ ...bookDraft, author: event.target.value })} required />
                  <label className="field-label" htmlFor="edit-description">Mô tả</label>
                  <textarea id="edit-description" className="form-control" rows={5} value={bookDraft.description} onChange={(event) => setBookDraft({ ...bookDraft, description: event.target.value })} />
                  <fieldset className="genre-picker admin-book-genre-picker">
                    <legend>Thể loại <span>(có thể chọn nhiều)</span></legend>
                    <div className="genre-picker-list">
                      {bookGenreOptions.map((genre) => (
                        <button
                          className={`select-chip${selectedGenres.includes(genre) ? ' selected' : ''}`}
                          type="button"
                          key={genre}
                          aria-pressed={selectedGenres.includes(genre)}
                          onClick={() => toggleBookGenre(genre)}
                        >
                          {selectedGenres.includes(genre) && <Check size={13} />}{genre}
                        </button>
                      ))}
                    </div>
                    {showCustomGenreInput ? (
                      <div className="admin-custom-genre-entry">
                        <input
                          className="form-control"
                          value={customGenreDraft}
                          maxLength={80}
                          aria-label="Tên thể loại mới"
                          placeholder="Nhập tên thể loại"
                          onChange={(event) => {
                            setCustomGenreDraft(event.target.value);
                            setCustomGenreError('');
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              addCustomBookGenre();
                            }
                          }}
                        />
                        <button type="button" className="button button-dark button-small" disabled={!customGenreDraft.trim()} onClick={addCustomBookGenre}>
                          Thêm
                        </button>
                      </div>
                    ) : (
                      <button type="button" className="button button-outline button-small admin-add-genre" onClick={() => setShowCustomGenreInput(true)}>
                        <Plus size={14} /> Thêm thể loại khác
                      </button>
                    )}
                    {customGenreError && <p className="form-error">{customGenreError}</p>}
                  </fieldset>
                  <label className="field-label" htmlFor="edit-form">Hình thức</label>
                  <input id="edit-form" className="form-control" value={bookDraft.form} onChange={(event) => setBookDraft({ ...bookDraft, form: event.target.value })} />
                  {isCreatingBook && (
                    <div className="book-content-upload">
                      <label className="field-label" htmlFor="book-content-file">Nội dung sách <span className="muted">(không bắt buộc)</span></label>
                      <input
                        id="book-content-file"
                        className="form-control"
                        type="file"
                        accept=".txt,text/plain"
                        onChange={(event) => {
                          const file = event.target.files?.[0] || null;
                          setBookContentFile(file);
                          setBookDraft((draft) => ({ ...draft, reading_enabled: Boolean(file) }));
                        }}
                      />
                      <p>
                        Tải lên một file TXT UTF-8 chứa toàn bộ sách (tối đa 10 MB). Mỗi chương nên có tiêu đề
                        như “Chương 1”, “Chương 2”; Libora tự chia trang và nhận diện chương.
                        {bookContentFile ? ` Đã chọn: ${bookContentFile.name}` : ' Nếu bỏ trống, sách chỉ được tạo thông tin và chưa có nội dung đọc.'}
                      </p>
                    </div>
                  )}
                  <label className="checkbox-field"><input type="checkbox" checked={bookDraft.reading_enabled} onChange={(event) => setBookDraft({ ...bookDraft, reading_enabled: event.target.checked })} /> Cho phép đọc trên Libora</label>
                  <div className="edit-actions">
                    {!isCreatingBook && (
                      <button type="button" className="button button-outline button-small admin-book-delete" disabled={saving} onClick={deleteBook}>
                        <Trash2 size={14} /> Xóa sách
                      </button>
                    )}
                    <button type="button" className="button button-outline button-small" disabled={saving} onClick={cancelBookEdit}>Hủy</button>
                    <button className="button button-dark button-small" disabled={saving}>{saving ? 'Đang lưu...' : isCreatingBook ? 'Thêm sách' : 'Lưu thay đổi'} <Check size={16} /></button>
                  </div>
                </form>
              ) : (
                <div className="book-edit-card book-edit-empty">
                  <BookOpen size={26} />
                  <h2>Chọn một cuốn sách</h2>
                  <p>Chọn sách trong danh sách để chỉnh sửa thông tin và thêm ảnh bìa.</p>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="page-container not-found-page">
      <span className="not-found-number">404</span>
      <span className="eyebrow">LẠC MẤT MỘT TRANG</span>
      <h1>Không tìm thấy<br /><em>cuốn sách này.</em></h1>
      <p>Đường dẫn bạn tìm có thể đã đổi. Mình cùng quay về thư viện nhé.</p>
      <Link className="button button-dark" to="/">Về trang chủ <ArrowRight size={16} /></Link>
    </div>
  );
}

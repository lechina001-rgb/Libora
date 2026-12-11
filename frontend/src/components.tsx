import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Heart,
  Library,
  LogOut,
  Menu,
  Moon,
  Search,
  Sparkles,
  Sun,
  UserRound,
  X,
} from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './auth';
import type { Book } from './types';

export function Header() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() =>
    localStorage.getItem('libora_theme') === 'light' ? 'light' : 'dark',
  );
  const userMenuRef = useRef<HTMLDivElement>(null);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/explore?q=${encodeURIComponent(value)}` : '/explore');
    setMenuOpen(false);
  }

  function signOut() {
    logout();
    navigate('/login');
    setMenuOpen(false);
    setUserMenuOpen(false);
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('libora_theme', theme);
  }, [theme]);

  useEffect(() => {
    setMenuOpen(false);
    setUserMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!userMenuOpen) return undefined;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!userMenuRef.current?.contains(event.target as Node)) setUserMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [userMenuOpen]);

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="Libora — trang chủ">
          <span className="brand-mark" aria-hidden="true">
            <img className="brand-logo" src="/favicon.svg" alt="" />
          </span>
          <span>Libora</span>
        </Link>

        <button
          className="icon-button mobile-menu-button"
          aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={21} /> : <Menu size={21} />}
        </button>

        <nav className={`main-nav${menuOpen ? ' open' : ''}`}>
          <Link className="nav-link" to="/#explore">Khám phá</Link>
          <Link className="nav-link" to="/#categories">Thể loại</Link>
          <Link className="nav-link" to="/#recommend">Gợi ý</Link>
          <Link className={`nav-link${location.pathname === '/explore' ? ' active' : ''}`} to="/explore">Thư viện</Link>
        </nav>

        <form className="header-search" onSubmit={submitSearch}>
          <input
            aria-label="Tìm sách hoặc tác giả"
            placeholder="Tìm sách, tác giả..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="submit" className="header-search-submit" aria-label="Tìm kiếm">
            <Search size={17} />
          </button>
        </form>

        <div className="header-actions">
          <button
            type="button"
            className="theme-toggle"
            aria-label={`Chuyển sang chế độ ${theme === 'dark' ? 'sáng' : 'tối'}`}
            aria-pressed={theme === 'light'}
            onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {user ? (
            <div className="account-menu" ref={userMenuRef}>
              <button
                type="button"
                className="account-trigger"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen((open) => !open)}
              >
                <span className="user-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                <span className="account-name">{user.name}</span>
                <ChevronDown className="account-chevron" size={16} aria-hidden="true" />
              </button>
              {userMenuOpen && (
                <div className="account-dropdown" role="menu" aria-label="Menu tài khoản">
                  <div className="account-summary">
                    <strong>{user.name}</strong><span>{user.email}</span>
                  </div>
                  <Link role="menuitem" to="/profile" onClick={() => setUserMenuOpen(false)}><UserRound size={15} /> Hồ sơ cá nhân</Link>
                  <Link role="menuitem" to="/library" onClick={() => setUserMenuOpen(false)}><Library size={15} /> Tủ sách của tôi</Link>
                  <button role="menuitem" type="button" onClick={signOut}><LogOut size={15} /> Đăng xuất</button>
                </div>
              )}
            </div>
          ) : (
            <div className="guest-actions">
              <Link className="login-link" to="/login">Đăng nhập</Link>
              <Link className="button button-dark button-small nav-login" to="/register">Đăng ký</Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-about">
          <Link className="brand footer-brand" to="/">
            <span className="brand-mark"><img className="brand-logo" src="/favicon.svg" alt="" /></span>
            <span>Libora</span>
          </Link>
          <p>Nền tảng khám phá sách và gợi ý đọc thông minh.</p>
        </div>
        <nav className="footer-column" aria-label="Khám phá">
          <h2>Khám phá</h2>
          <Link to="/#noi-bat">Danh sách sách</Link>
          <Link to="/#recommend">Gợi ý cho bạn</Link>
        </nav>
        <nav className="footer-column" aria-label="Hỗ trợ khám phá">
          <h2>Hỗ trợ khám phá</h2>
          <Link to="/#explore">Tìm kiếm sách</Link>
          <Link to="/#categories">Thể loại</Link>
        </nav>
        <nav className="footer-column" aria-label="Tài khoản">
          <h2>Tài khoản</h2>
          <Link to="/login">Đăng nhập</Link>
          <Link to="/register">Đăng ký</Link>
        </nav>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Libora</span>
        <span>Nơi những câu chuyện sống dậy</span>
      </div>
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <Header />
      <main className="page-main">{children}</main>
      <Footer />
    </div>
  );
}

export function RequireAuth({ children, admin = false }: { children: ReactNode; admin?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Đang kiểm tra phiên đăng nhập..." />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (admin && user.role !== 'admin') {
    return (
      <div className="page-container narrow-container">
        <EmptyState title="Bạn không có quyền truy cập" description="Trang này chỉ dành cho quản trị viên." />
      </div>
    );
  }
  return <>{children}</>;
}

export function BookCover({ book, className = '', compact = false }: { book: Pick<Book, 'title' | 'author' | 'cover_url'>; className?: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [book.cover_url, book.title]);
  const hue = [...book.title].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360;
  const style = { '--cover-hue': hue } as CSSProperties;
  if (book.cover_url && !failed) {
    return (
      <div className={`book-cover ${className}`}>
        <img src={book.cover_url} alt={`Bìa sách ${book.title}`} onError={() => setFailed(true)} />
      </div>
    );
  }
  if (compact) {
    const initial = [...book.title.trim()][0]?.toLocaleUpperCase('vi-VN') || '?';
    return (
      <div className={`book-cover cover-placeholder cover-compact ${className}`} style={style} aria-label={`Bìa sách ${book.title}`}>
        <span className="cover-initial">{initial}</span>
      </div>
    );
  }
  return (
    <div className={`book-cover cover-placeholder ${className}`} style={style}>
      <div className="cover-frame">
        <span className="cover-eyebrow">LIBORA LIBRARY</span>
        <span className="cover-title">{book.title}</span>
        <span className="cover-rule" />
        <span className="cover-author">{book.author}</span>
        <span className="cover-flower">✳</span>
      </div>
    </div>
  );
}

export function BookCard({ book }: { book: Book }) {
  return (
    <article className="book-card">
      <Link className="book-card-link" to={`/books/${book._id}`}>
        <div className="book-card-cover">
          <BookCover book={book} />
          <span className="cover-action"><ArrowRight size={17} /></span>
        </div>
        <div className="book-card-meta">
          <div className="book-card-title-row">
            <h3>{book.title}</h3>
          </div>
          <p className="book-author">{book.author}</p>
          <div className="book-card-bottom">
            <span className="rating"><span>★</span> {Number(book.rating_avg || 0).toFixed(1)}</span>
            <span className="book-count">{book.rating_count || 0} đánh giá</span>
          </div>
        </div>
      </Link>
    </article>
  );
}

export function BookGrid({ books }: { books: Book[] }) {
  return <div className="book-grid">{books.map((book) => <BookCard key={book._id} book={book} />)}</div>;
}

export function SectionTitle({
  eyebrow,
  title,
  detail,
  to,
}: {
  eyebrow?: string;
  title: string;
  detail?: string;
  to?: string;
}) {
  return (
    <div className="section-title">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {detail && <p>{detail}</p>}
      </div>
      {to && <Link className="text-link" to={to}>Xem tất cả <ArrowRight size={16} /></Link>}
    </div>
  );
}

export function Loading({ label = 'Đang tải...' }: { label?: string }) {
  return (
    <div className="loading-state" role="status">
      <span className="loader" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-message" role="alert">
      <p>{message}</p>
      {onRetry && <button className="button button-outline button-small" onClick={onRetry}>Thử lại</button>}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Sparkles size={21} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  );
}

export function Pill({ children }: { children: ReactNode }) {
  return <span className="pill">{children}</span>;
}

export function LoginPrompt({ message }: { message: string }) {
  return (
    <div className="login-prompt">
      <span className="login-prompt-icon"><UserRound size={20} /></span>
      <div><strong>{message}</strong><p>Đăng nhập để đồng bộ trải nghiệm đọc của bạn.</p></div>
      <Link className="button button-dark button-small" to="/login">Đăng nhập</Link>
    </div>
  );
}

export function FavoriteIcon({ active = false }: { active?: boolean }) {
  return <Heart size={18} fill={active ? 'currentColor' : 'none'} />;
}

export function LibraryIcon() {
  return <Library size={18} />;
}

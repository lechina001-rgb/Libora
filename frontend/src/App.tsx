import { useEffect, type ReactNode } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import AdminLayout from './AdminLayout';
import { useAuth, AuthProvider } from './auth';
import { Loading, RequireAuth, Shell } from './components';
import {
  ChapterReaderPage,
  BookDetailPage,
  ExplorePage,
  HomePage,
  LibraryPage,
  LoginPage,
  NotFoundPage,
  ProfilePage,
  ReaderPage,
  RegisterPage,
} from './pages';

function UserArea({ children, protectedPage = false }: { children: ReactNode; protectedPage?: boolean }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading label="Đang tải Libora..." />;
  if (user?.role === 'admin') return <Navigate to="/admin" replace />;
  if (protectedPage && !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search + location.hash }} />;
  }
  return <Shell>{children}</Shell>;
}

function AdminArea() {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (loading) {
    return <div className="admin-loading"><Loading label="Đang xác minh quyền quản trị..." /></div>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  if (user.role !== 'admin') {
    return (
      <div className="admin-access-denied">
        <span className="eyebrow">403 · KHU VỰC RIÊNG</span>
        <h1>Bạn không có quyền<br /><em>quản trị.</em></h1>
        <p>Khu vực này chỉ dành cho quản trị viên Libora.</p>
        <Link className="button button-dark" to="/">Về trang người đọc</Link>
      </div>
    );
  }

  return (
    <AdminLayout
      onLogout={() => {
        logout();
        navigate('/login', { replace: true, state: { from: '/admin' } });
      }}
    />
  );
}

function ScrollToPosition() {
  const location = useLocation();
  useEffect(() => {
    if (location.hash) {
      const frame = requestAnimationFrame(() => {
        document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      });
      return () => cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0 });
    return undefined;
  }, [location.pathname, location.hash]);
  return null;
}

function RoutedApp() {
  return (
    <>
      <ScrollToPosition />
      <Routes>
        <Route path="/" element={<UserArea><HomePage /></UserArea>} />
        <Route path="/explore" element={<UserArea><ExplorePage /></UserArea>} />
        <Route path="/books/:id/chapters/:chapter" element={<UserArea><ChapterReaderPage /></UserArea>} />
        <Route path="/books/:id" element={<UserArea><BookDetailPage /></UserArea>} />
        <Route path="/read/:id" element={<UserArea><ReaderPage /></UserArea>} />
        <Route path="/login" element={<UserArea><LoginPage /></UserArea>} />
        <Route path="/register" element={<UserArea><RegisterPage /></UserArea>} />
        <Route path="/library" element={<UserArea protectedPage><RequireAuth><LibraryPage /></RequireAuth></UserArea>} />
        <Route path="/profile" element={<UserArea protectedPage><RequireAuth><ProfilePage /></RequireAuth></UserArea>} />
        <Route path="/admin/*" element={<AdminArea />} />
        <Route path="*" element={<UserArea><NotFoundPage /></UserArea>} />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RoutedApp />
      </AuthProvider>
    </BrowserRouter>
  );
}

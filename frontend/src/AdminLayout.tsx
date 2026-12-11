import {
  BookOpen,
  LayoutDashboard,
  LogOut,
  MessageSquareText,
  Users,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AdminPage } from './pages';

const sections = [
  { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
  { id: 'users', label: 'Người dùng', icon: Users },
  { id: 'books', label: 'Quản lý sách', icon: BookOpen },
  { id: 'reviews', label: 'Đánh giá', icon: MessageSquareText },
] as const;

type AdminSection = (typeof sections)[number]['id'];

export default function AdminLayout({ onLogout }: { onLogout: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const sectionName = location.pathname.replace(/^\/admin\/?/, '').split('/')[0] || 'overview';
  const activeSection = sections.find((item) => item.id === sectionName) || sections[0];
  const section: AdminSection = activeSection.id;

  function selectSection(next: AdminSection) {
    navigate(next === 'overview' ? '/admin' : `/admin/${next}`);
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <Link className="admin-brand" to="/" aria-label="Libora — trang chủ">
          <span className="brand-mark">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <path d="M32 6 Q34 20 47 23 Q34 26 32 40 Q30 26 17 23 Q30 20 32 6Z" fill="#5eead4" />
              <path d="M32 58 Q22 49 8 52 L8 34 Q22 31 32 40Z" fill="#e9d9a6" />
              <path d="M32 58 Q42 49 56 52 L56 34 Q42 31 32 40Z" fill="#d4b25f" />
            </svg>
          </span>
          <span>Libora <small>ADMIN</small></span>
        </Link>
        <div className="admin-topbar-right">
          <button type="button" className="admin-logout" onClick={onLogout}>
            <LogOut size={16} /><span>Đăng xuất</span>
          </button>
        </div>
      </header>

      <div className="admin-layout">
        <aside className="admin-sidebar">
          <div className="admin-sidebar-label">QUẢN LÝ</div>
          <nav aria-label="Điều hướng quản trị">
            {sections.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                className={`admin-nav-item${section === id ? ' active' : ''}`}
                aria-current={section === id ? 'page' : undefined}
                onClick={() => selectSection(id)}
              >
                <Icon size={17} />
                <span>{label}</span>
                {section === id && <span className="admin-nav-indicator" />}
              </button>
            ))}
          </nav>
        </aside>

        <main className="admin-main">
          <AdminPage tab={section} />
        </main>
      </div>
    </div>
  );
}

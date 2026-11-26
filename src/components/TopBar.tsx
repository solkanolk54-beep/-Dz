import { LogIn, LogOut } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export type ActiveTab = 'dashboard' | 'logger' | 'accountability' | 'complaint';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
}

export function TopBar({ activeTab, onSelectTab }: TopBarProps) {
  const { user, loading, signInWithGoogle, logout } = useAuth();

  const navItems: { id: ActiveTab; label: string }[] = [
    { id: 'dashboard', label: 'خريطة الرصد' },
    { id: 'logger', label: 'توثيق مخالفة' },
    { id: 'accountability', label: 'المساءلة والتصعيد' },
    { id: 'complaint', label: 'الملف القانوني' },
  ];

  return (
    <header className="no-print sticky top-0 z-[1020] border-b border-slate-800 bg-[#0f172a]/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6 sm:py-3.5">
        <button
          type="button"
          onClick={() => onSelectTab('dashboard')}
          className="text-xl font-extrabold tracking-tight text-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-400"
        >
          وثّق DZ
        </button>

        <nav
          aria-label="التنقل الرئيسي"
          className="hidden md:flex items-center gap-6"
        >
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`py-1 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                activeTab === item.id
                  ? 'border-amber-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center shrink-0">
          {loading ? (
            <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
              جاري التحقق...
            </span>
          ) : user ? (
            <button
              type="button"
              onClick={() => void logout()}
              aria-label={`تسجيل الخروج (${user.email ?? 'المستخدم'})`}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-[#1e293b] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap shrink-0"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span className="max-w-[110px] truncate">
                {user.displayName || user.email}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>دخول المواطن</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile/Tablet Navigation Row */}
      <nav
        aria-label="تنقل الجوال"
        className="grid md:hidden grid-cols-4 border-t border-slate-800/80 px-1"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectTab(item.id)}
            className={`px-1 py-2 text-center text-[11px] font-semibold transition-colors truncate border-b-2 ${
              activeTab === item.id
                ? 'border-amber-400 text-slate-50'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            {item.label}
          </button>
        ))}
      </nav>
    </header>
  );
}

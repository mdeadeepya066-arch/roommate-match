import React from 'react';
import { Home, MessageSquare, User, Crown, Mic } from 'lucide-react';

export type ActiveTab = 'discover' | 'messages' | 'profile' | 'plans';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onFocusVoiceSearch: () => void;
  unreadCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  onFocusVoiceSearch,
  unreadCount,
}) => {
  const navItems: Array<{ id: ActiveTab; label: string; badge?: number }> = [
    { id: 'discover', label: 'Discover' },
    { id: 'messages', label: 'Messages', badge: unreadCount },
    { id: 'profile', label: 'Profile' },
    { id: 'plans', label: 'Plans' },
  ];

  return (
    <>
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark (single text element) */}
          <button
            type="button"
            onClick={() => onSelectTab('discover')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 cursor-pointer"
          >
            Roommate <span className="text-violet-700">Match</span>
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-8 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-700 ${
                    isActive
                      ? 'text-violet-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="ml-1.5 text-xs font-mono tabular-nums text-blue-900">
                      ({item.badge})
                    </span>
                  )}
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-0.5 bg-violet-700 rounded-full"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onFocusVoiceSearch}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
            >
              <Mic className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Voice Search</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4 h-14"
      >
        <button
          type="button"
          onClick={() => onSelectTab('discover')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeTab === 'discover' ? 'text-violet-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span>Discover</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('messages')}
          className={`relative flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeTab === 'messages' ? 'text-violet-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <MessageSquare className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span>Messages</span>
          {unreadCount > 0 && (
            <span className="text-[10px] font-mono tabular-nums text-blue-900 font-bold">
              ({unreadCount})
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('profile')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeTab === 'profile' ? 'text-violet-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <User className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span>Profile</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('plans')}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[11px] font-medium transition-colors cursor-pointer ${
            activeTab === 'plans' ? 'text-violet-700 font-semibold' : 'text-slate-500'
          }`}
        >
          <Crown className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span>Plans</span>
        </button>
      </nav>
    </>
  );
};

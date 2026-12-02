import React, { useState } from 'react';
import { Moon, Sun, Menu, X, LogOut, ShieldCheck, User as UserIcon } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { UserProfileData } from '../types/order';

export type ActiveRoute = 'home' | 'track' | 'admin';

interface NavbarProps {
  activeRoute: ActiveRoute;
  onNavigate: (route: ActiveRoute, sectionId?: string) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  user: User | null;
  userProfile: UserProfileData | null;
  isAdmin: boolean;
  onLoginClick: () => void;
  onOpenProfileClick: () => void;
  onLogoutClick: () => void;
}

function SpiralCoilMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="4"
        y="3"
        width="20"
        height="22"
        rx="3"
        className="fill-[#2563EB] stroke-[#111827] dark:stroke-[#F8FAFC]"
        strokeWidth="1.75"
      />
      <rect
        x="8"
        y="6"
        width="12"
        height="16"
        rx="1.5"
        className="fill-[#FAF9F6] dark:fill-[#0B0F19]"
      />
      <path
        d="M2 7.5C2 6.4 3.4 6 5.5 6.8M2 11.5C2 10.4 3.4 10 5.5 10.8M2 15.5C2 14.4 3.4 14 5.5 14.8M2 19.5C2 18.4 3.4 18 5.5 18.8"
        className="stroke-[#111827] dark:stroke-[#BEF264]"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M11 11H17M11 14.5H17M11 18H14.5"
        className="stroke-[#111827] dark:stroke-[#F8FAFC]"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export const Navbar: React.FC<NavbarProps> = ({
  activeRoute,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  user,
  userProfile,
  isAdmin,
  onLoginClick,
  onOpenProfileClick,
  onLogoutClick,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (route: ActiveRoute, sectionId?: string) => {
    setMobileOpen(false);
    onNavigate(route, sectionId);
  };

  const avatarEmoji = userProfile?.avatarEmoji || '😎';
  const avatarPhoto = userProfile?.photoDataUrl || '';

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 dark:bg-[#0B0F19]/95 backdrop-blur-sm border-b-[1.5px] border-[#111827] dark:border-[#2A344B]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand Wordmark + Spiral Icon + Acid Lime ₹39 Sticker */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <button
            type="button"
            onClick={() => handleLink('home')}
            className="flex items-center gap-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded"
          >
            <SpiralCoilMark />
            <span className="font-display text-xl font-extrabold tracking-tight text-[#111827] dark:text-[#F8FAFC] whitespace-nowrap">
              myprint.lol 😂
            </span>
          </button>
          <span className="hidden xl:inline-flex items-center px-2.5 py-0.5 rounded-md bg-[#BEF264] text-[#111827] border border-[#111827] text-xs font-bold font-mono-num whitespace-nowrap shrink-0">
            ₹39 Pan-India Delivery
          </span>
        </div>

        {/* Center: Clean single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-5 text-sm font-semibold text-[#374151] dark:text-[#CBD5E1]"
        >
          <button
            type="button"
            onClick={() => handleLink('home', 'inverter-tool')}
            className="hover:text-[#2563EB] dark:hover:text-[#BEF264] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            1. Free PDF Converter
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'page-counter')}
            className="hover:text-[#2563EB] dark:hover:text-[#BEF264] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            2. Count &amp; Order
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'print-packs')}
            className="hover:text-[#2563EB] dark:hover:text-[#BEF264] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            3. Print Packs
          </button>
          <button
            type="button"
            onClick={() => handleLink('track')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoute === 'track'
                ? 'text-[#2563EB] dark:text-[#BEF264] underline underline-offset-4 decoration-2'
                : 'hover:text-[#2563EB] dark:hover:text-[#BEF264]'
            }`}
          >
            Track Order
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleLink('admin')}
              className={`inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeRoute === 'admin'
                  ? 'text-[#2563EB] dark:text-[#BEF264] underline underline-offset-4 decoration-2'
                  : 'hover:text-[#2563EB] dark:hover:text-[#BEF264]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Admin
            </button>
          )}
        </nav>

        {/* Right: Dark Mode Toggle + Optional Login OR My Profile + Logout */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleDarkMode}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to 1 AM Study Dark Mode'}
            title={darkMode ? 'Light Mode' : '1 AM Study Mode'}
            className="tactile-btn h-10 w-10 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#BEF264] cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                data-testid="my-profile-btn"
                onClick={onOpenProfileClick}
                className="tactile-btn h-10 px-3 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="w-6 h-6 rounded-md bg-[#BEF264] border border-[#111827] flex items-center justify-center text-sm overflow-hidden shrink-0">
                  {avatarPhoto ? (
                    <img
                      src={avatarPhoto}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{avatarEmoji}</span>
                  )}
                </span>
                <span>My Profile</span>
              </button>
              <button
                type="button"
                onClick={onLogoutClick}
                className="h-10 px-3 inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#111827] dark:border-[#334155] bg-[#FAF9F6] dark:bg-[#0B0F19] text-[#111827] dark:text-[#CBD5E1] text-xs font-bold hover:bg-red-50 dark:hover:bg-red-950/40 hover:text-red-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Logout</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onLoginClick}
              className="hidden sm:inline-flex tactile-btn h-10 px-3.5 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] text-sm font-bold items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <UserIcon className="w-4 h-4 text-[#2563EB] dark:text-[#BEF264]" />
              Login (Optional)
            </button>
          )}

          {/* Mobile Hamburger */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="lg:hidden tactile-btn h-10 w-10 inline-flex items-center justify-center rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Navigation */}
      {mobileOpen && (
        <div className="lg:hidden border-t-[1.5px] border-[#111827] dark:border-[#2A344B] bg-[#FAF9F6] dark:bg-[#0B0F19] px-4 py-4 space-y-2">
          <div className="xl:hidden pb-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#BEF264] text-[#111827] border border-[#111827] text-xs font-bold font-mono-num">
              ₹39 Pan-India Delivery
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleLink('home', 'inverter-tool')}
            className="block w-full text-left py-2.5 px-3 rounded-lg font-semibold text-base text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#131A2A]"
          >
            1. Free PDF Converter
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'page-counter')}
            className="block w-full text-left py-2.5 px-3 rounded-lg font-semibold text-base text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#131A2A]"
          >
            2. Count &amp; Order
          </button>
          <button
            type="button"
            onClick={() => handleLink('home', 'print-packs')}
            className="block w-full text-left py-2.5 px-3 rounded-lg font-semibold text-base text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#131A2A]"
          >
            3. Print Packs
          </button>
          <button
            type="button"
            onClick={() => handleLink('track')}
            className="block w-full text-left py-2.5 px-3 rounded-lg font-semibold text-base text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#131A2A]"
          >
            Track Order
          </button>
          <button
            type="button"
            onClick={() => handleLink('admin')}
            className="block w-full text-left py-2.5 px-3 rounded-lg font-semibold text-base text-[#111827] dark:text-[#F8FAFC] hover:bg-white dark:hover:bg-[#131A2A]"
          >
            Operator / Admin Panel
          </button>
          <div className="pt-2 border-t border-[#111827]/15 dark:border-[#2A344B]">
            {user ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenProfileClick();
                  }}
                  className="tactile-btn px-3.5 py-2 rounded-lg bg-white dark:bg-[#131A2A] text-[#111827] dark:text-[#F8FAFC] text-sm font-bold inline-flex items-center gap-2"
                >
                  <span className="w-6 h-6 rounded-md bg-[#BEF264] border border-[#111827] flex items-center justify-center text-sm overflow-hidden shrink-0">
                    {avatarPhoto ? (
                      <img src={avatarPhoto} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <span>{avatarEmoji}</span>
                    )}
                  </span>
                  My Profile
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogoutClick();
                  }}
                  className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-sm font-bold inline-flex items-center gap-1.5"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onLoginClick();
                }}
                className="w-full tactile-btn py-2.5 px-4 rounded-lg bg-[#2563EB] text-white font-bold text-sm"
              >
                Login with Google (Optional)
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};

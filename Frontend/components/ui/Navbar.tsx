'use client';

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Menu, X, User, LogOut, Home, LayoutDashboard } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuth, dashboardPathForRole } from "@/context/AuthContext";
import { useSidebar } from "@/context/SidebarContext";
import { authAPI } from "@/lib/api";
import { useIsStandalonePwa } from "@/lib/pwa/useIsStandalonePwa";

/** Routes where the shared navbar is hidden (standalone / intermediate auth pages). */
const NAVBAR_EXCLUDED_PATHS = [
  '/login',
  '/super',
  '/simulate',
  '/member/register',
  '/member/forgot-password',
  '/member/verify-email',
  '/member/reset-password',
  '/member/onboard',
  '/pwa',
  '/~offline',
];

function profileHrefForRole(role: string): string {
  switch (role) {
    case 'member': return '/member/profile';
    case 'trainer': return '/trainer/profile';
    case 'manager': return '/manager/profile';
    case 'admin': return '/admin/profile';
    default: return '/member/profile';
  }
}

function ProfileAvatar({ initials, userId, hasAvatar, cacheBust }: { initials: string; userId: string | undefined; hasAvatar: boolean; cacheBust: number }) {
  const [imgFailed, setImgFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setImgFailed(false);
    setRetryTick(0);
    setRetryCount(0);
  }, [userId, hasAvatar, cacheBust]);
  if (!hasAvatar || imgFailed) {
    return (
      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center text-white font-bold text-sm shrink-0">
        {initials}
      </div>
    );
  }
  const url = authAPI.profileAvatarUrl(userId, cacheBust + retryTick);
  return (
    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-blue-800 flex items-center justify-center text-white font-bold text-sm shrink-0 overflow-hidden">
      <img
        src={url}
        alt=""
        className="w-full h-full object-cover"
        onError={() => {
          // Avoid getting stuck on transient 401/404 races right after login/upload.
          if (retryCount < 3) {
            const nextRetry = retryCount + 1;
            setRetryCount(nextRetry);
            setTimeout(() => setRetryTick((t) => t + 1), nextRetry * 400);
            return;
          }
          setImgFailed(true);
        }}
        key={`nav-avatar-${userId ?? ''}-${cacheBust}-${retryTick}`}
      />
    </div>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { user, logout, isAuthenticated, isLoading: authLoading, avatarMediaVersion } = useAuth();
  const { mobileSidebarOpen, toggleMobileSidebar } = useSidebar();
  const isStandalone = useIsStandalonePwa();
  const [isOpen, setIsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [mounted, setMounted] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const excluded = NAVBAR_EXCLUDED_PATHS.some(p => pathname === p || pathname.startsWith(p + '/'));
  const isSimulateRoute = pathname === '/simulate' || pathname.startsWith('/simulate/');
  const isHome = pathname === '/';
  const isSidebarRoute =
    isAuthenticated &&
    (pathname.startsWith('/member/') || pathname.startsWith('/trainer/') || pathname.startsWith('/manager/') || pathname.startsWith('/admin/'));
  const menuExpanded = isSidebarRoute ? mobileSidebarOpen : isOpen;
  const showNavLinks = isHome; // Home, Facilities, Pricing, About only on homepage
  const role = user?.role ?? 'member';
  const initials = user?.fullName?.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) || 'U';

  useEffect(() => {
    setMounted(true);
    const handleScroll = () => setScrolled(window.scrollY > 20);
    handleScroll();
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [menuOpen]);

  // Simulator page should be full-bleed: no shared navbar and no secondary headers.
  if (isSimulateRoute) return null;

  // Keep navbar visible for authenticated users even on routes that are normally
  // excluded (helps PWA/standalone desktop where users expect the top nav).
  if (excluded && (!isAuthenticated || !user)) return null;

  const navLinks = [
    { name: "Home", href: "/#home" },
    { name: "Features", href: "/#features" },
    { name: "How it works", href: "/#how-it-works" },
    { name: "Pricing", href: "/#pricing" },
  ];

  return (
    <nav
      className={cn(
        "fixed top-0 w-full z-50 transition-all duration-500 border-b",
        !mounted ? "bg-transparent border-transparent" : scrolled
          ? "bg-[#0a1226]/80 backdrop-blur-2xl border-white/10 shadow-2xl shadow-blue-950/40"
          : "bg-[#0a1226]/55 backdrop-blur-2xl border-white/10"
      )}
    >
      <div className="max-w-7xl mx-auto px-6 h-24 flex items-center justify-between">
        {isStandalone === true ? (
          <div className="flex items-center group relative shrink-0 select-none opacity-90">
              <Image src="/logo.png" alt="Gym Management System" width={64} height={64} className="h-11 md:h-14 w-auto object-contain" priority />
              <span className="ml-3 hidden lg:block leading-tight">
                <span className="block text-sm font-bold tracking-wide text-white">Gym Management System</span>
                <span className="block text-xs text-zinc-400">Fitness optimization platform</span>
              </span>
          </div>
        ) : (
          <Link href="/" className="flex items-center group relative shrink-0" aria-label="Gym Management System, home">
              <Image src="/logo.png" alt="Gym Management System" width={64} height={64} className="h-11 md:h-14 w-auto object-contain" priority />
              <span className="ml-3 hidden lg:block leading-tight">
                <span className="block text-sm font-bold tracking-wide text-white">Gym Management System</span>
                <span className="block text-xs text-zinc-400">Fitness optimization platform</span>
              </span>
          </Link>
        )}

        {/* Desktop center: home links only on home */}
        <div className="hidden md:flex items-center gap-10">
          {showNavLinks && navLinks.map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="relative text-sm font-semibold uppercase tracking-wide text-zinc-400 hover:text-white transition-colors py-2 group overflow-hidden"
            >
              <span className="relative z-10">{link.name}</span>
              <span className="absolute bottom-0 left-0 w-0 h-0.5 bg-gradient-to-r from-blue-600 to-blue-800 group-hover:w-full transition-all duration-300 ease-out" />
            </Link>
          ))}
        </div>

        {/* Desktop right: auth or profile dropdown only */}
        <div className="hidden md:flex items-center gap-4">
          {!mounted || authLoading ? (
            <div className="w-10 h-10" />
          ) : isAuthenticated && user ? (
            <div className="relative flex items-center gap-4" ref={menuRef}>
              {/* Inside the app the sidebar already links to the dashboard; the shortcut is for the public pages. */}
              {!isSidebarRoute && (
                <Link href={dashboardPathForRole(role)} className="text-sm font-bold text-zinc-300 hover:text-white transition-colors">
                  {role === 'member' ? 'My Card' : 'Dashboard'}
                </Link>
              )}
              <button
                type="button"
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex items-center rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                aria-expanded={menuOpen}
                aria-haspopup="true"
                aria-label="Account menu"
              >
                <ProfileAvatar initials={initials} userId={user?.id} hasAvatar={!!user?.avatarKey} cacheBust={avatarMediaVersion} />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-full mt-2 w-48 py-1 rounded-xl bg-zinc-800 border border-zinc-700 shadow-xl z-50">
                  <Link
                    href="/"
                    className="flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700/50 hover:text-white transition-colors"
                    onClick={() => setMenuOpen(false)}
                  >
                    <Home size={16} />
                    Home
                  </Link>
                  <Link
                    href={dashboardPathForRole(role)}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700/50 hover:text-white transition-colors"
                    onClick={() => setMenuOpen(false)}
                  >
                    <LayoutDashboard size={16} />
                    Dashboard
                  </Link>
                  <Link
                    href={profileHrefForRole(role)}
                    className="flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700/50 hover:text-white transition-colors"
                    onClick={() => setMenuOpen(false)}
                  >
                    <User size={16} />
                    Profile
                  </Link>
                  <button
                    type="button"
                    className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-zinc-300 hover:bg-zinc-700/50 hover:text-blue-400 transition-colors"
                    onClick={() => { setMenuOpen(false); logout(); }}
                  >
                    <LogOut size={16} />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link href="/login?role=member" className="text-sm font-bold text-zinc-300 hover:text-white transition-colors">
                Member Login
              </Link>
              <Link
                href="/login?role=admin"
                className="px-6 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-bold rounded-xl transition-colors"
              >
                Admin Login
              </Link>
            </>
          )}
        </div>

        {/* Mobile menu button */}
        <button
          className="md:hidden p-2 text-zinc-400 hover:text-white transition-all duration-300 active:scale-95"
          onClick={() => {
            if (isSidebarRoute) {
              toggleMobileSidebar();
              setIsOpen(false);
              return;
            }
            setIsOpen(!isOpen);
          }}
          aria-expanded={menuExpanded}
          aria-label={menuExpanded ? "Close menu" : "Open menu"}
        >
          <div className="relative w-7 h-7 flex items-center justify-center">
            <Menu size={28} className={cn("absolute transition-all duration-300", menuExpanded ? "opacity-0 scale-50" : "opacity-100 scale-100")} />
            <X size={28} className={cn("absolute transition-all duration-300", menuExpanded ? "opacity-100 scale-100" : "opacity-0 scale-50")} />
          </div>
        </button>
      </div>

      {/* Mobile dropdown */}
      {!isSidebarRoute && (
      <div
        className={cn(
          "md:hidden relative w-full px-6 flex flex-col items-center gap-5 transition-all duration-500 ease-out overflow-hidden border-t",
          isOpen ? "max-h-[28rem] py-6 border-white/10 opacity-100" : "max-h-0 py-0 border-transparent opacity-0"
        )}
      >
        {showNavLinks && navLinks.map((link, i) => (
          <Link
            key={link.name}
            href={link.href}
            className={cn(
              "relative text-sm font-semibold uppercase tracking-[0.2em] hover:text-white py-1 transition-all duration-500 ease-out text-zinc-400",
              isOpen ? "translate-y-0 opacity-100" : "text-transparent -translate-y-4 opacity-0"
            )}
            style={{ transitionDelay: isOpen ? `${i * 75}ms` : '0ms' }}
            onClick={() => setIsOpen(false)}
          >
            {link.name}
          </Link>
        ))}

        {isAuthenticated && user && (
          <>
            <Link href="/" className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm font-medium" onClick={() => setIsOpen(false)}>
              <Home size={18} />
              Home
            </Link>
            <Link href={dashboardPathForRole(role)} className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm font-medium" onClick={() => setIsOpen(false)}>
              <LayoutDashboard size={18} />
              Dashboard
            </Link>
            <Link href={profileHrefForRole(role)} className="flex items-center gap-2 text-zinc-400 hover:text-white text-sm font-medium" onClick={() => setIsOpen(false)}>
              <User size={18} />
              Profile
            </Link>
            <button
              type="button"
              className="flex items-center gap-2 text-zinc-400 hover:text-blue-400 text-sm font-medium"
              onClick={() => { setIsOpen(false); logout(); }}
            >
              <LogOut size={18} />
              Sign out
            </button>
          </>
        )}

        {!authLoading && !isAuthenticated && (
          <div className="flex flex-col items-center gap-4 w-full">
            <Link href="/login?role=member" className="text-sm font-bold text-zinc-300 hover:text-white" onClick={() => setIsOpen(false)}>
              Member Login
            </Link>
            <Link
              href="/login?role=admin"
              className="px-6 py-2 bg-blue-700 text-white font-bold rounded-xl text-sm"
              onClick={() => setIsOpen(false)}
            >
              Admin Login
            </Link>
          </div>
        )}
      </div>
      )}
    </nav>
  );
}

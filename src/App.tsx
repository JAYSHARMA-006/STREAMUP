import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { PlatformProvider, usePlatform } from './context/PlatformContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPages';
import { ExplorePage } from './pages/ExplorePage';
import { CategoriesPage } from './pages/CategoriesPage';
import { WatchLivePage } from './pages/WatchLivePage';
import { CreatorChannelPage } from './pages/CreatorChannelPage';
import { CreatorDashboardPage } from './pages/CreatorDashboardPage';
import { GoLiveStudioPage } from './pages/GoLiveStudioPage';
import { WalletAndTransactionsPage } from './pages/WalletAndTransactionsPage';
import { FanClubPage, SponsorshipsPage } from './pages/CommunityPages';
import { NotificationsPage, ProfilePage, SettingsPage } from './pages/AccountPages';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { CeoDashboardPage } from './pages/CeoDashboardPage';
import { PolicyPage } from './pages/PolicyPages';

function AppShell() {
  const { loading, data, toasts, dismissToast } = usePlatform();
  const [locationStr, setLocationStr] = useState(
    () => `${window.location.pathname}${window.location.search}`,
  );

  useEffect(() => {
    const onPop = () => setLocationStr(`${window.location.pathname}${window.location.search}`);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    setLocationStr(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const [pathname, searchStr] = locationStr.split('?');
  const searchParams = new URLSearchParams(searchStr || '');
  const isCeoRoute = pathname === '/ceo/dashboard' || pathname === '/ceo';

  const renderPage = () => {
    if (pathname === '/' || pathname === '') return <LandingPage navigate={navigate} />;
    if (pathname === '/signup') return <AuthPage mode="signup" navigate={navigate} />;
    if (pathname === '/login') return <AuthPage mode="login" navigate={navigate} />;
    if (pathname === '/explore') {
      return <ExplorePage initialCategory={searchParams.get('category') || 'All'} navigate={navigate} />;
    }
    if (pathname === '/categories') return <CategoriesPage navigate={navigate} />;
    if (pathname.startsWith('/watch/')) {
      const streamId = pathname.replace('/watch/', '').split('/')[0];
      return <WatchLivePage streamId={streamId} navigate={navigate} />;
    }
    if (pathname.startsWith('/channel/')) {
      const username = pathname.replace('/channel/', '').split('/')[0];
      return <CreatorChannelPage username={username} navigate={navigate} />;
    }
    if (pathname === '/dashboard') return <CreatorDashboardPage navigate={navigate} />;
    if (pathname === '/studio') return <GoLiveStudioPage navigate={navigate} />;
    if (pathname === '/wallet') return <WalletAndTransactionsPage mode="wallet" navigate={navigate} />;
    if (pathname === '/transactions') return <WalletAndTransactionsPage mode="transactions" navigate={navigate} />;
    if (pathname === '/fan-club') return <FanClubPage navigate={navigate} />;
    if (pathname === '/sponsorships') return <SponsorshipsPage navigate={navigate} />;
    if (pathname === '/notifications') return <NotificationsPage navigate={navigate} />;
    if (pathname === '/profile') return <ProfilePage navigate={navigate} />;
    if (pathname === '/settings') return <SettingsPage navigate={navigate} />;
    if (pathname === '/admin') return <AdminDashboardPage />;
    if (isCeoRoute) return <CeoDashboardPage navigate={navigate} />;
    if (pathname === '/privacy') return <PolicyPage type="privacy" />;
    if (pathname === '/terms') return <PolicyPage type="terms" />;
    if (pathname === '/guidelines') return <PolicyPage type="guidelines" />;
    return <LandingPage navigate={navigate} />;
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#08080A] text-[#FAFAFA]">
      {!isCeoRoute && <Navbar currentPath={pathname} navigate={navigate} />}

      {!isCeoRoute && data?.settings.maintenanceMode && (
        <div className="border-b border-amber-500/35 bg-amber-950/35 px-4 py-2 text-center text-xs text-amber-200 flex items-center justify-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
          <span>Scheduled maintenance mode is active. Starting new live broadcasts is temporarily paused.</span>
        </div>
      )}

      <main className="flex-1">
        {loading ? (
          <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8 py-16 space-y-6">
            <div className="h-10 w-64 rounded-lg bg-white/5 animate-pulse" />
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-60 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
          </div>
        ) : (
          renderPage()
        )}
      </main>

      {!isCeoRoute && <Footer navigate={navigate} />}

      {/* Toast Notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs font-medium shadow-lg ${
                t.type === 'error'
                  ? 'border-red-500/40 bg-[#1B1012] text-red-200'
                  : t.type === 'success'
                    ? 'border-[#FF5A1F]/50 bg-[#141112] text-white'
                    : 'border-white/15 bg-[#121218] text-neutral-100'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                aria-label="Dismiss notification"
                className="text-neutral-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <PlatformProvider>
      <AppShell />
    </PlatformProvider>
  );
}

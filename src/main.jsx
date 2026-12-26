import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route } from 'react-router-dom';
import { Suspense, lazy } from 'react';
import App from './App.jsx';
import PageLoad from './components/PageLoad.jsx';
import PageTransition from './components/PageTransition.jsx';
import Spinner from './components/Spinner.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import KeyedBySlug from './components/KeyedBySlug.jsx';
import { AuthProvider } from './context/AuthProvider.jsx'; // 1. Imported the AuthProvider
import { ToastProvider } from './context/ToastProvider.jsx';
import { FavoritesProvider } from './context/FavoritesProvider.jsx';
import { RemindersProvider } from './context/RemindersProvider.jsx';
import { AnnouncementsProvider } from './context/AnnouncementsProvider.jsx';
import { SiteConfigProvider } from './context/SiteConfigProvider.jsx';
import SiteBanner from './components/SiteBanner.jsx';
import Snowfall from './components/Snowfall.jsx';
import './index.css';

const MoviePage  = lazy(() => import('./pages/MoviePage.jsx'));
const TVPage     = lazy(() => import('./pages/TVPage.jsx'));
const MoviesPage  = lazy(() => import('./pages/MoviesPage.jsx'));
const TVShowsPage = lazy(() => import('./pages/TVShowsPage.jsx'));
const SearchPage = lazy(() => import('./pages/SearchPage.jsx'));
const PersonPage = lazy(() => import('./pages/PersonPage.jsx'));
const ErrorPage  = lazy(() => import('./pages/404-ErrorPage.jsx'));
const Login  = lazy(() => import('./pages/Login.jsx'));
const Account = lazy(() => import('./pages/Account.jsx'));
const AdminPage = lazy(() => import('./pages/AdminPage.jsx'));
const SharedPlaylistPage = lazy(() => import('./pages/SharedPlaylistPage.jsx'));

// Fetch the main pages' code once the first page has settled, so opening them is instant (F33)
window.addEventListener('load', () => setTimeout(() => {
  [
    () => import('./pages/MoviesPage.jsx'), () => import('./pages/TVShowsPage.jsx'), () => import('./pages/SearchPage.jsx'),
    () => import('./pages/MoviePage.jsx'), () => import('./pages/TVPage.jsx'),
  ].forEach((load) => load().catch(() => {}));
}, 3000));

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <SiteConfigProvider>
      <AuthProvider> {/* 2. Wrapped the app inside the Auth Context */}
        <FavoritesProvider>
        <RemindersProvider>
        <AnnouncementsProvider>
        <ToastProvider>
          <Snowfall />
          <SiteBanner />
          <PageLoad>
            {/* Without a fallback, navigating to any lazy route renders nothing
                until its chunk lands. */}
            <Suspense fallback={<div className="route-fallback"><Spinner /></div>}>
              <PageTransition>
                <Route path='/'           element={<App />} />
                <Route path='/movies'      element={<MoviesPage />} />
                <Route path='/tv-shows'    element={<TVShowsPage />} />
                <Route path='/movie/:slug' element={<KeyedBySlug><MoviePage /></KeyedBySlug>} />
                <Route path='/tv/:slug'    element={<KeyedBySlug><TVPage /></KeyedBySlug>} />
                <Route path='/person/:slug' element={<KeyedBySlug><PersonPage /></KeyedBySlug>} />
                <Route path='/search'      element={<SearchPage />} />
                <Route path='/login'      element={<Login />} />
                <Route path='/account'    element={<Account />} />
                <Route path='/admin'      element={<AdminPage />} />
                <Route path='/playlist/:shareId' element={<SharedPlaylistPage />} />
                <Route path='/404-Error'   element={<ErrorPage />} />
                <Route path='*'            element={<ErrorPage />} />
              </PageTransition>
            </Suspense>
          </PageLoad>
        </ToastProvider>
        </AnnouncementsProvider>
        </RemindersProvider>
        </FavoritesProvider>
      </AuthProvider>
      </SiteConfigProvider>
    </BrowserRouter>
  </ErrorBoundary>
);

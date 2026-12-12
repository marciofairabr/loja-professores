import { Route, Routes, useLocation } from 'react-router-dom';
import { ConsentBanner } from './components/ConsentBanner';
import { DemoBanner } from './components/DemoBanner';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Produto3anoPortugues } from './components/Produto3anoPortugues';
import { TrackingPageViews } from './components/TrackingPageViews';
import { CartPage } from './pages/CartPage';
import { CatalogPage } from './pages/CatalogPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { MembersPage } from './pages/MembersPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ProductPage } from './pages/ProductPage';
import { TermsPage } from './pages/TermsPage';
import { ThankYouPage } from './pages/ThankYouPage';
import { AdminLayout } from './pages/admin/AdminLayout';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminMembersPage } from './pages/admin/AdminMembersPage';
import { AdminProductsPage } from './pages/admin/AdminProductsPage';
import { AdminTrackingPage } from './pages/admin/AdminTrackingPage';
import { AdminPaymentProvidersPage } from './pages/admin/AdminPaymentProvidersPage';
import { AdminEmailSettingsPage } from './pages/admin/AdminEmailSettingsPage';
import { ProductFormPage } from './pages/admin/ProductFormPage';

export function AppRoutes() {
  const location = useLocation();
  const isAdmin = location.pathname.startsWith('/admin');

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#conteudo"
        className="sr-only rounded-full bg-ink px-5 py-3 text-sm font-semibold text-paper focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50"
      >
        Pular para o conteúdo
      </a>
      {isAdmin ? null : <Header />}
      {isAdmin ? null : <DemoBanner />}
      <div id="conteudo" className="flex-1">
        <TrackingPageViews />
        <Routes>
          <Route path="/" element={<CatalogPage />} />
          <Route path="/produto/:slug" element={<ProductPage />} />
          <Route path="/carrinho" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/obrigado/:orderId?" element={<ThankYouPage />} />
          <Route path="/membros" element={<MembersPage />} />
          <Route path="/privacidade" element={<PrivacyPage />} />
          <Route path="/termos-de-uso" element={<TermsPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminProductsPage />} />
            <Route path="produtos/novo" element={<ProductFormPage />} />
            <Route path="produtos/:id" element={<ProductFormPage />} />
            <Route path="rastreamento" element={<AdminTrackingPage />} />
            <Route path="provedores" element={<AdminPaymentProvidersPage />} />
            <Route path="email" element={<AdminEmailSettingsPage />} />
            <Route path="membros" element={<AdminMembersPage />} />
          </Route>
          <Route path="/hero" element={<Hero />} />
          <Route path="/portugues-3ano-leitura-escrita" element={<Produto3anoPortugues />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
      {isAdmin ? null : <Footer />}
      {isAdmin ? null : <ConsentBanner />}
    </div>
  );
}


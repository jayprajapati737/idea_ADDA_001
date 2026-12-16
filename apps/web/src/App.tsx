import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { LoadingState } from './components/States';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { AccountPage, NotificationsPage } from './pages/account/AccountPages';
import { AdminConsolePage } from './pages/admin/AdminConsolePage';
import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import {
  BuyerDashboardPage,
  MyPurchasesPage,
  PaymentHistoryPage,
  PurchasedIdeaDetailPage,
  SavedIdeasPage,
  MyReviewsPage,
} from './pages/buyer/BuyerPages';
import { BuyerShell } from './pages/buyer/BuyerShell';
import { CheckoutPage } from './pages/buyer/CheckoutPage';
import { PremiumDiscoveryPage } from './pages/buyer/PremiumDiscoveryPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/public/AuthPages';
import { CategoriesPage, ExplorePage } from './pages/public/ExplorePage';
import { HomePage } from './pages/public/HomePage';
import { IdeaDetailPage } from './pages/public/IdeaDetailPage';
import { StaticInfoPage } from './pages/public/LegalPages';
import { PublicProfilePage } from './pages/public/PublicProfilePage';
import { SellerDashboardPage } from './pages/seller/SellerDashboardPage';
import { SellerFinancePage, SellerSalesPage } from './pages/seller/SellerFinancePage';
import { SellerIdeasPage } from './pages/seller/SellerIdeasPage';
import { SellerIdeaWizardPage } from './pages/seller/SellerIdeaWizardPage';
import { SellerShell } from './pages/seller/SellerShell';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Layout>
            <Routes>
              {/* Public Marketplace */}
              <Route path="/" element={<HomePage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/categories" element={<CategoriesPage />} />
              <Route path="/categories/:slug" element={<ExplorePage />} />
              <Route path="/ideas/:slug" element={<IdeaDetailPage />} />
              <Route path="/u/:username" element={<PublicProfilePage />} />

              {/* Auth */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              {/* Legal & Info */}
              <Route
                path="/about"
                element={
                  <StaticInfoPage
                    title="About Sell Your Idea"
                    subtitle="A digital marketplace built exclusively for buying and selling original ideas."
                    sections={[
                      {
                        heading: 'Ideas as Digital Assets',
                        body: 'Sell Your Idea is not a freelancing or service-hiring site. Creators package original concepts once with structured blueprints, materials, and licensing terms, and buyers unlock them with automatic delivery.',
                      },
                      {
                        heading: 'Fair & Transparent Economics',
                        body: 'Sellers keep 95% of every sale, with a flat 5% platform commission deducted from seller proceeds. Buyers pay only the listed idea price (plus an optional ₹20 fee for Premium Discovery matching).',
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/contact"
                element={
                  <StaticInfoPage
                    title="Contact & Support"
                    subtitle="Reach our marketplace trust, compliance, and support team."
                    sections={[
                      {
                        heading: 'Support Channels',
                        body: 'For purchase delivery inquiries, licensing disputes, or payout compliance assistance, email support@sellyouridea.local or submit an issue directly from your Purchased Idea page.',
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/terms"
                element={
                  <StaticInfoPage
                    title="Terms and Conditions"
                    subtitle="Platform rules governing idea listings, licensing snapshots, and marketplace conduct."
                    sections={[
                      {
                        heading: 'Ownership & Licensing',
                        body: 'Sellers warrant they hold full legal rights to license or transfer submitted idea materials. Every completed order permanently preserves the exact agreement version accepted at checkout.',
                      },
                      {
                        heading: 'Exclusive Transfers',
                        body: 'Listings marked with Exclusive Rights Transfer lock automatically upon the first verified sale to prevent conflicting subsequent sales.',
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/privacy-policy"
                element={
                  <StaticInfoPage
                    title="Privacy Policy"
                    subtitle="How we safeguard account data, encrypted payout details, and private idea files."
                    sections={[
                      {
                        heading: 'Private Storage & Access Control',
                        body: 'Uploaded idea materials are stored privately and never exposed through public URLs. Short-lived signed URLs are issued strictly after server-side entitlement verification.',
                      },
                    ]}
                  />
                }
              />
              <Route
                path="/refund-policy"
                element={
                  <StaticInfoPage
                    title="Refund Policy"
                    subtitle="Fair dispute resolution for digital automatic-delivery purchases."
                    sections={[
                      {
                        heading: 'Digital Delivery & Disputes',
                        body: 'Because idea materials are delivered automatically upon payment verification, refunds are reviewed when files are corrupted, materially misdescribed, or affected by duplicate gateway charges.',
                      },
                    ]}
                  />
                }
              />

              {/* Seller Area */}
              <Route
                path="/seller"
                element={
                  <ProtectedRoute>
                    <SellerShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<SellerDashboardPage />} />
                <Route path="create" element={<SellerIdeaWizardPage />} />
                <Route path="edit/:id" element={<SellerIdeaWizardPage />} />
                <Route path="ideas" element={<SellerIdeasPage />} />
                <Route path="sales" element={<SellerSalesPage />} />
                <Route path="earnings" element={<SellerFinancePage />} />
                <Route path="withdrawals" element={<SellerFinancePage />} />
              </Route>

              {/* Buyer Area */}
              <Route
                path="/buyer"
                element={
                  <ProtectedRoute>
                    <BuyerShell />
                  </ProtectedRoute>
                }
              >
                <Route index element={<BuyerDashboardPage />} />
                <Route path="purchases" element={<MyPurchasesPage />} />
                <Route path="purchases/:entitlementId" element={<PurchasedIdeaDetailPage />} />
                <Route path="premium-discovery" element={<PremiumDiscoveryPage />} />
                <Route path="saved" element={<SavedIdeasPage />} />
                <Route path="reviews" element={<MyReviewsPage />} />
                <Route path="payments" element={<PaymentHistoryPage />} />
              </Route>

              <Route
                path="/checkout/:ideaId"
                element={
                  <ProtectedRoute>
                    <CheckoutPage />
                  </ProtectedRoute>
                }
              />

              {/* Account */}
              <Route
                path="/account"
                element={
                  <ProtectedRoute>
                    <AccountPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/account/notifications"
                element={
                  <ProtectedRoute>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />

              {/* Restricted Owner / Admin Panel */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route path="/admin" element={<AdminConsolePage />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}
export default App;

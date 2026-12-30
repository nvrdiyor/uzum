import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppLayout } from '@/components/layout/AppLayout';
import { Toaster } from '@/components/ui';
import { Snowfall } from '@/components/effects/Snowfall';
import { useSession, useNeedsOnboarding } from '@/store/session';
import { useUi } from '@/store/ui';
import { useLangStore } from '@/i18n';
import { lazyPage } from '@/lib/lazyPage';
import { RouteError } from '@/components/RouteError';
import { LogoMark } from '@/components/brand/Logo';
import '@/i18n/common';

// Ochiq sahifalar — darhol yuklanadi (birinchi ochilishda kutish bo'lmasin;
// lazy bo'lsa dastlabki render 'suspend' bo'lib React #426 xatosini berardi)
import Landing from '@/pages/Landing';
import Login from '@/pages/Login';
import AuthCallback from '@/pages/AuthCallback';
import NotFound from '@/pages/NotFound';
import AdminLogin from '@/pages/AdminLogin';
// Jamoaga taklif havolasi — kirmagan va kompaniyasiz foydalanuvchi ham ochadi (Protected'dan tashqarida)
import Invite from '@/pages/Invite';

// Ichki sahifalar — kodni bo'lib yuklash
/**
 * "Sotuv va qoldiq" endi Qoldiqlar bo'limining "Sotuv bilan" ko'rinishi.
 * Eski havolalar (xatcho'p, bot xabari) davr va do'kon filtri bilan o'sha yerga.
 */
function SalesStockRedirect() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set('view', 'sales');
  return <Navigate to={`/stocks?${params.toString()}`} replace />;
}

const Onboarding = lazyPage(() => import('@/pages/Onboarding'), '/onboarding');
const Dashboard = lazyPage(() => import('@/pages/Dashboard'), '/dashboard');
const YearReview = lazyPage(() => import('@/pages/YearReview'), '/dashboard/year');
const Sales = lazyPage(() => import('@/pages/Sales'), '/sales');
const Funnel = lazyPage(() => import('@/pages/Funnel'), '/funnel');
const Promos = lazyPage(() => import('@/pages/Promos'), '/promos');
const Payout = lazyPage(() => import('@/pages/Payout'), '/payout');
const SkuHealth = lazyPage(() => import('@/pages/SkuHealth'), '/sku-health');
const Cards = lazyPage(() => import('@/pages/Cards'), '/cards');
const CardDetail = lazyPage(() => import('@/pages/CardDetail'));
const Reports = lazyPage(() => import('@/pages/Reports'), '/reports');
const Planner = lazyPage(() => import('@/pages/Planner'), '/planner');
const Products = lazyPage(() => import('@/pages/Products'), '/products');
const ProductDetail = lazyPage(() => import('@/pages/ProductDetail'));
const Abc = lazyPage(() => import('@/pages/Abc'), '/abc');
const CostPrice = lazyPage(() => import('@/pages/CostPrice'), '/cost-price');
const Batches = lazyPage(() => import('@/pages/Batches'), '/batches');
const BatchDetail = lazyPage(() => import('@/pages/BatchDetail'));
const BatchProfit = lazyPage(() => import('@/pages/BatchProfit'), '/batch-profit');
const Mxik = lazyPage(() => import('@/pages/Mxik'), '/mxik');
const Illiquid = lazyPage(() => import('@/pages/Illiquid'), '/illiquid');
// Qoldiqlar: "Qoldiq | Sotuv bilan" — ikki ko'rinish bitta bo'limda (pages/StocksHub.tsx)
const Stocks = lazyPage(() => import('@/pages/StocksHub'), '/stocks');
const WarehousePage = lazyPage(() => import('@/pages/Warehouse'), '/warehouse');
const Shipments = lazyPage(() => import('@/pages/Shipments'), '/shipments');
const SupplyPlans = lazyPage(() => import('@/pages/SupplyPlans'), '/shipments/auto');
const Losses = lazyPage(() => import('@/pages/Losses'), '/losses');
const Returns = lazyPage(() => import('@/pages/Returns'), '/returns');
const Storage = lazyPage(() => import('@/pages/Storage'), '/storage');
const Vgh = lazyPage(() => import('@/pages/Vgh'), '/vgh');
const Categories = lazyPage(() => import('@/pages/Categories'), '/categories');
const Radar = lazyPage(() => import('@/pages/Radar'), '/radar');
const PriceMap = lazyPage(() => import('@/pages/PriceMap'), '/price-map');
const Finance = lazyPage(() => import('@/pages/Finance'), '/finance');
const UnitEconomics = lazyPage(() => import('@/pages/UnitEconomics'), '/unit-economics');
const ProductProfit = lazyPage(() => import('@/pages/ProductProfit'), '/product-profit');
const Expenses = lazyPage(() => import('@/pages/Expenses'), '/expenses');
// Yo'l NAV dagi `to` bilan bir xil — menyu ustiga kelinganda sahifa oldindan yuklansin
const Debts = lazyPage(() => import('@/pages/Debts'), '/debts');
const DebtDetail = lazyPage(() => import('@/pages/DebtDetail'));
const Calculator = lazyPage(() => import('@/pages/Calculator'), '/calculator');
const ImportCalculator = lazyPage(() => import('@/pages/ImportCalculator'), '/import-calculator');
const Reviews = lazyPage(() => import('@/pages/Reviews'), '/reviews');
const Referral = lazyPage(() => import('@/pages/Referral'), '/referral');
const Pricing = lazyPage(() => import('@/pages/Pricing'), '/pricing');
const Settings = lazyPage(() => import('@/pages/Settings'), '/settings');
const SavdoAI = lazyPage(() => import('@/pages/SavdoAI'), '/ai');
const Reminders = lazyPage(() => import('@/pages/Reminders'), '/reminders');
const Team = lazyPage(() => import('@/pages/Team'), '/team');
const Admin = lazyPage(() => import('@/pages/Admin'), '/admin');
const AdminCompany = lazyPage(() => import('@/pages/AdminCompany'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 60_000,
    },
  },
});

/** To'liq ekranli yuklanish ko'rsatkichi (lazy sahifalar yuklanayotganda) */
function FullPageLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <div className="flex flex-col items-center gap-3">
        <span className="relative flex h-12 w-12 items-center justify-center">
          {/* Halqa belgining binafsha rangida: belgi endi sumka shaklida, yumaloq kvadrat emas */}
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-[#7B22D8]/30" />
          <LogoMark size={48} className="relative" />
        </span>
        <p className="text-sm text-muted">Yuklanmoqda...</p>
      </div>
    </div>
  );
}

function Protected() {
  const { me, ready } = useSession();
  const needsOnboarding = useNeedsOnboarding();
  const location = useLocation();

  if (!ready) return <FullPageLoader />;

  // So'rov qismi ham saqlanadi: `/sales?order=123` kabi havolalar yo'qolmasin
  if (!me) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (needsOnboarding && location.pathname !== '/onboarding') return <Navigate to="/onboarding" replace />;

  return <Outlet />;
}

/**
 * Eski to'lov havolasi. Ilgari API bildirishnomalari va Click'dan qaytish
 * manzili `/settings/billing` ga olib borardi, bunday sahifa esa yo'q edi —
 * to'lovdan keyin 404 chiqardi (2026-10-24). Endi ular /pricing ga boradi;
 * bu yo'naltirish allaqachon yuborilgan xabarlardagi havolalar uchun qoldi.
 * So'rov qismi ham saqlanadi — to'lov tizimi qo'shgan parametrlar yo'qolmasin.
 */
function LegacyBillingRedirect() {
  const { search } = useLocation();
  return <Navigate to={`/pricing${search}`} replace />;
}

function Bootstrap() {
  const load = useSession((s) => s.load);
  const setTheme = useUi((s) => s.setTheme);
  const theme = useUi((s) => s.theme);
  const lang = useLangStore((s) => s.lang);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setTheme(theme);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return null;
}

/** Marshrut o'zgarganda xato holatini tozalaydigan o'ram */
function RoutedErrorBoundary({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  return <RouteError resetKey={location.pathname}>{children}</RouteError>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {/*
        v7_startTransition ATAYLAB YOQILMAGAN.

        U bilan marshrut almashuvi React "transition" iga aylanadi va ba'zan
        umuman yakunlanmaydi: manzil o'zgaradi, ekran esa eskiligicha qoladi —
        lazy sahifa fayli hatto so'ralmaydi ham. (Oddiy yangilanishlar, masalan
        mavzu almashtirish, bu paytda ishlayveradi — shu bilan aniqlandi.)

        Oddiy yangilanishda Suspense chegarasi skeletni ko'rsatadi va sahifa
        doim ochiladi.
      */}
      <BrowserRouter future={{ v7_relativeSplatPath: true }}>
        <Bootstrap />
        {/* Sahifa yuklanmasa oq ekran emas, tushunarli xabar chiqadi */}
        <RoutedErrorBoundary>
          <Suspense fallback={<FullPageLoader />}>
          <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/admin-login" element={<AdminLogin />} />
          <Route path="/invite/:token" element={<Invite />} />

          <Route element={<Protected />}>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route element={<AppLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/dashboard/year" element={<YearReview />} />
              <Route path="/sales" element={<Sales />} />
              <Route path="/funnel" element={<Funnel />} />
              <Route path="/sales-stock" element={<SalesStockRedirect />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/planner" element={<Planner />} />
              <Route path="/products" element={<Products />} />
              <Route path="/products/:id" element={<ProductDetail />} />
              <Route path="/promos" element={<Promos />} />
            <Route path="/payout" element={<Payout />} />
            <Route path="/sku-health" element={<SkuHealth />} />
              <Route path="/cards" element={<Cards />} />
              <Route path="/cards/:id" element={<CardDetail />} />
            <Route path="/abc" element={<Abc />} />
              <Route path="/cost-price" element={<CostPrice />} />
              <Route path="/batches" element={<Batches />} />
              <Route path="/batches/:id" element={<BatchDetail />} />
              <Route path="/batch-profit" element={<BatchProfit />} />
              <Route path="/mxik" element={<Mxik />} />
              <Route path="/illiquid" element={<Illiquid />} />
              <Route path="/stocks" element={<Stocks />} />
              <Route path="/warehouse" element={<WarehousePage />} />
              <Route path="/shipments" element={<Shipments />} />
              <Route path="/shipments/auto" element={<SupplyPlans />} />
              <Route path="/losses" element={<Losses />} />
              <Route path="/returns" element={<Returns />} />
              <Route path="/storage" element={<Storage />} />
              <Route path="/vgh" element={<Vgh />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/radar" element={<Radar />} />
              <Route path="/price-map" element={<PriceMap />} />
              <Route path="/finance" element={<Finance />} />
              <Route path="/unit-economics" element={<UnitEconomics />} />
              <Route path="/product-profit" element={<ProductProfit />} />
              <Route path="/expenses" element={<Expenses />} />
              <Route path="/debts" element={<Debts />} />
              <Route path="/debts/:id" element={<DebtDetail />} />
              <Route path="/calculator" element={<Calculator />} />
              <Route path="/import-calculator" element={<ImportCalculator />} />
              <Route path="/reviews" element={<Reviews />} />
              <Route path="/referral" element={<Referral />} />
              <Route path="/pricing" element={<Pricing />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/ai" element={<SavdoAI />} />
              <Route path="/reminders" element={<Reminders />} />
              <Route path="/team" element={<Team />} />
              <Route path="/settings/billing" element={<LegacyBillingRedirect />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/admin/companies/:id" element={<AdminCompany />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFound />} />
          </Routes>
          </Suspense>
        </RoutedErrorBoundary>
        <Snowfall />
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}

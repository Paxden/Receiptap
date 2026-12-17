import { lazy, Suspense, useState } from 'react';
import Icon from './components/Icon.jsx';
import CompanySwitcher from './components/CompanySwitcher.jsx';
import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import SuccessCard from './components/SuccessCard.jsx';
import NeedsCompany from './components/NeedsCompany.jsx';
import { SetupContext, useSetup } from './setup.jsx';
import { useAuth } from './auth.jsx';
const Login = lazy(() => import('./pages/Login.jsx'));
const Register = lazy(() => import('./pages/Register.jsx'));
const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const NewReceipt = lazy(() => import('./pages/NewReceipt.jsx'));
const ReceiptView = lazy(() => import('./pages/ReceiptView.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Customers = lazy(() => import('./pages/Customers.jsx'));
const Plans = lazy(() => import('./pages/Plans.jsx'));
const ForgotPassword = lazy(() => import('./pages/ForgotPassword.jsx'));
const ResetPassword = lazy(() => import('./pages/ResetPassword.jsx'));
const Onboarding = lazy(() => import('./pages/Onboarding.jsx'));
const Guest = lazy(() => import('./pages/Guest.jsx'));
const Sign = lazy(() => import('./pages/Sign.jsx'));
const Pay = lazy(() => import('./pages/Pay.jsx'));
const Landing = lazy(() => import('./pages/Landing.jsx'));
import PoweredBy from './components/PoweredBy.jsx';
import { PageSkeleton } from './components/Skeleton.jsx';

function Shell() {
  const { logout } = useAuth();
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <CompanySwitcher />
          <nav className="nav top-nav" aria-label="Main">
            <NavLink to="/documents" end>
              <Icon name="receipt" /> Documents
            </NavLink>
            <NavLink to="/documents/new">
              <Icon name="plus" /> New document
            </NavLink>
            <NavLink to="/customers">
              <Icon name="users" /> Customers
            </NavLink>
            <NavLink to="/settings">
              <Icon name="settings" /> Settings
            </NavLink>
            <button type="button" className="link-btn" onClick={logout}>
              <Icon name="logout" /> Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="container" id="main">
        <Suspense fallback={<PageSkeleton />}>
          <Outlet />
        </Suspense>
        <PoweredBy className="page-powered" />
      </main>
      {/* phones: a floating bar, with Create raised in the middle */}
      <nav className="bottom-nav" aria-label="Main">
        <NavLink to="/documents" end>
          <Icon name="receipt" size={22} />
          <span>Documents</span>
        </NavLink>
        <NavLink to="/customers">
          <Icon name="users" size={22} />
          <span>Customers</span>
        </NavLink>
        <NavLink to="/documents/new" className="nav-create">
          <span className="create-dot">
            <Icon name="plus" size={26} />
          </span>
          <span>Create</span>
        </NavLink>
        <NavLink to="/settings">
          <Icon name="settings" size={22} />
          <span>Settings</span>
        </NavLink>
        <button type="button" onClick={logout}>
          <Icon name="logout" size={22} />
          <span>Sign out</span>
        </button>
      </nav>
    </>
  );
}


// pages that print a company on documents wait until one exists
function RequireCompany() {
  const { business } = useAuth();
  return business ? <Outlet /> : <NeedsCompany />;
}

// the list restarts from scratch whenever the company changes
function CompanyDocuments() {
  const { business } = useAuth();
  return <Dashboard key={business.id} />;
}

// With no company yet the owner still gets the dashboard: an empty history and a short banner.
function DocumentsHome() {
  const { business } = useAuth();
  const { openSetup } = useSetup();
  if (business) return <CompanyDocuments />;
  return (
    <>
      <div className="page-head">
        <h1>Documents</h1>
      </div>
      <section className="card setup-banner">
        <div>
          <strong>Add your company details to start</strong>
          <p className="muted">Your company name, logo and signature print on every document. It takes a minute.</p>
        </div>
        <button type="button" className="btn" onClick={openSetup}>
          Add company details
        </button>
      </section>
      <div className="card">
        <p className="muted center pad">No documents yet. They will appear here, grouped by month.</p>
      </div>
    </>
  );
}

// saved customers belong to a company, so the list restarts when the company changes
function CompanyCustomers() {
  const { business } = useAuth();
  return <Customers key={business.id} />;
}

// A brand-new account sees a welcome card; the company details can be filled in now or later.
function Gate() {
  const { business } = useAuth();
  const [setup, setSetup] = useState(false);
  const [welcome, setWelcome] = useState(() => {
    try {
      return sessionStorage.getItem('rt_welcome') === '1';
    } catch {
      return false;
    }
  });
  const closeWelcome = () => {
    try {
      sessionStorage.removeItem('rt_welcome');
    } catch {
      /* ignore */
    }
    setWelcome(false);
  };
  if (setup)
    return (
      <Suspense fallback={<main className="container"><PageSkeleton /></main>}>
        <Onboarding
          onDone={() => setSetup(false)}
          onSkip={() => {
            closeWelcome();
            setSetup(false);
          }}
        />
      </Suspense>
    );
  return (
    <SetupContext.Provider value={{ openSetup: () => setSetup(true) }}>
      <Shell />
      {welcome && !business && (
        <SuccessCard
          title="Your account is ready!"
          primaryLabel="Add company details"
          onPrimary={() => {
            closeWelcome();
            setSetup(true);
          }}
          secondaryLabel="Skip for now"
          onSecondary={closeWelcome}
        >
          Add your company name, logo and signature so they print on your documents. You can also do it later.
        </SuccessCard>
      )}
    </SetupContext.Provider>
  );
}

function Protected() {
  const { loading } = useAuth();
  if (loading) return <main className="container"><PageSkeleton label="Loading your account" /></main>;
  if (!localStorage.getItem('token')) return <Navigate to="/login" replace />;
  return <Gate />;
}

function GuestOnly({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <main className="container"><PageSkeleton label="Loading" /></main>;
  return user ? <Navigate to="/documents" replace /> : children;
}

// The front door: visitors see the landing page, signed-in owners go straight to their documents.
function Home() {
  const { user, loading } = useAuth();
  if (loading) return <main className="container"><PageSkeleton label="Loading" /></main>;
  return user ? <Navigate to="/documents" replace /> : <Landing />;
}

export default function App() {
  return (
    <Suspense fallback={<main className="container"><PageSkeleton /></main>}>
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/forgot-password" element={<GuestOnly><ForgotPassword /></GuestOnly>} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/sign/:token" element={<Sign />} />
      <Route path="/pay/:token" element={<Pay />} />
      <Route path="/guest" element={<GuestOnly><Guest /></GuestOnly>} />
      <Route element={<Protected />}>
        <Route path="/documents" element={<DocumentsHome />} />
        <Route element={<RequireCompany />}>
          <Route path="/documents/new" element={<NewReceipt />} />
          <Route path="/receipts/new" element={<Navigate to="/documents/new?type=receipt" replace />} />
          <Route path="/receipts/:id" element={<ReceiptView />} />
          <Route path="/customers" element={<CompanyCustomers />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
        <Route path="/plans" element={<Plans />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

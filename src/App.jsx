import {
  BrowserRouter,
  HashRouter,
  Routes,
  Route,
  Navigate,
} from "react-router-dom";

import { useEffect } from "react";
import { startKeepAlive, stopKeepAlive } from "./utils/keepAlive";
import { AuthProvider } from "./context/AuthContext";
import CustomerLayout from "./layouts/CustomerLayout";
import AdminLayout from "./layouts/AdminLayout";
import AuthLayout from "./layouts/AuthLayout";
import ProtectedRoute from "./components/common/ProtectedRoute";
import Placeholder from "./pages/Placeholder";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import LoginPage from "./pages/auth/LoginPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import SeatGridPreview from "./pages/customer/SeatGridPreview";
import MovieCardPreview from "./pages/customer/MovieCardPreview";
import MovieCatalogPage from "./pages/customer/MovieCatalogPage";
import MovieDetailsPage from "./pages/customer/MovieDetailsPage";
import SeatSelectionPage from "./pages/customer/SeatSelectionPage";
import CheckoutPage from "./pages/customer/CheckoutPage";
import MyTicketsPage from "./pages/customer/MyTicketsPage";
import AdminDashboardPage from "./pages/admin/AdminDashboardPage";
import AdminMoviesPage from "./pages/admin/AdminMoviesPage";
import AdminAuditoriumsPage from "./pages/admin/AdminAuditoriumsPage";
import AdminBookingsPage from "./pages/admin/AdminBookingsPage";
import AdminShowtimesPage from "./pages/admin/AdminShowtimesPage";

// A `file://` standalone build has no server-side history fallback, so it must use
// hash routing; dev/preview/hosting keep clean BrowserRouter URLs.
const isFileProtocol =
  typeof window !== "undefined" && window.location.protocol === "file:";
const Router = isFileProtocol ? HashRouter : BrowserRouter;

export default function App() {
  useEffect(() => {
    startKeepAlive();
    return () => stopKeepAlive();
  }, []);
  return (
    <AuthProvider>
      <Router>
        <Routes>
          {/* Auth Route */}
          <Route element={<AuthLayout />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          </Route>

          {/* Customer Facing Routes */}
          <Route element={<CustomerLayout />}>
            <Route
              path="/"
              element={<MovieCatalogPage />}
            />
            <Route
              path="now-showing"
              element={<MovieCatalogPage lockTab="NOW_SHOWING" />}
            />
            <Route
              path="coming-soon"
              element={<MovieCatalogPage lockTab="COMING_SOON" />}
            />
            <Route path="/movies" element={<MovieCatalogPage />} />
            <Route path="/movies/:id" element={<MovieDetailsPage />} />
            <Route
              path="/showtimes/:id/seats"
              element={<SeatSelectionPage />}
            />
            <Route path="/dev/seat-grid" element={<SeatGridPreview />} />
            <Route path="/dev/movie-cards" element={<MovieCardPreview />} />
            <Route path="/checkout" element={<CheckoutPage />} />
            <Route path="/my-tickets" element={<MyTicketsPage />} />
          </Route>

          {/* Admin Operations Core (Protected) */}
          <Route
            element={<ProtectedRoute allowedRoles={["admin", "scanner"]} />}
          >
            <Route element={<AdminLayout />}>
              <Route
                path="/admin"
                element={<Navigate to="/admin/dashboard" replace />}
              />
              <Route
                path="/admin/dashboard"
                element={<AdminDashboardPage />}
              />
              <Route
                path="/admin/movies"
                element={<AdminMoviesPage />}
              />
              <Route
                path="/admin/auditoriums"
                element={<AdminAuditoriumsPage />}
              />
              <Route
                path="/admin/showtimes"
                element={<AdminShowtimesPage />}
              />
              <Route
                path="/admin/bookings"
                element={<AdminBookingsPage />}
              />
              <Route
                path="/admin/settings"
                element={<AdminSettingsPage />}
              />
            </Route>
          </Route>

          {/* 404 Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Router>
    </AuthProvider>
  );
}

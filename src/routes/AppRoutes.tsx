import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/layout/Layout'
import ProtectedRoute from './ProtectedRoute'
import HomePage from '../pages/HomePage'
import LoginPage from '../pages/LoginPage'

const MealTrackerPage = lazy(() => import('../pages/MealTrackerPage'))
const FoodLibraryPage = lazy(() => import('../pages/FoodLibraryPage'))
const FoodScannerPage = lazy(() => import('../pages/FoodScannerPage'))
const PetWellnessPage = lazy(() => import('../pages/PetWellnessPage'))
const AskMealiePage = lazy(() => import('../pages/AskMealiePage'))
const CareSchedulePage = lazy(() => import('../pages/CareSchedulePage'))
const CareNetworkPage = lazy(() => import('../pages/CareNetworkPage'))
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'))

function LegacyHouseholdRedirect() {
  const location = useLocation()
  return <Navigate to={`/care-network${location.search}`} replace />
}

function PageLoader() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center bg-background">
      <div className="size-10 rounded-full border-4 border-brand-sage/20 border-t-brand-sage animate-spin" />
    </div>
  )
}

export default function AppRoutes() {
  const { isLoggedIn, isPasswordRecovery, loading } = useAuth()

  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* ── Standalone Login / Register Screen (No header and footer) ── */}
        <Route
          path="/login"
          element={
            loading ? (
              <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="size-10 rounded-full border-4 border-brand-sage/20 border-t-brand-sage animate-spin" />
              </div>
            ) : (
              <LoginPage />
            )
          }
        />

        {/* ── Main Application Shell Layout (With Navbar & Footer) ── */}
        <Route element={<Layout />}>
          <Route
            path="/"
            element={
              loading ? (
                <div className="min-h-screen flex items-center justify-center bg-background">
                  <div className="size-10 rounded-full border-4 border-brand-sage/20 border-t-brand-sage animate-spin" />
                </div>
              ) : isPasswordRecovery ? (
                <Navigate to="/login" replace />
              ) : isLoggedIn ? (
                <HomePage />
              ) : (
                <Navigate to="/login" replace />
              )
            }
          />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="/welcome" element={<HomePage />} />

          {/* Protected Application Modules */}
          <Route element={<ProtectedRoute />}>
            <Route path="/meal-tracker" element={<MealTrackerPage />} />
            <Route path="/food-library" element={<FoodLibraryPage />} />
            <Route path="/food-scanner" element={<FoodScannerPage />} />
            <Route path="/pet-wellness" element={<PetWellnessPage />} />
            <Route path="/care-schedule" element={<CareSchedulePage />} />
            <Route path="/care-network" element={<CareNetworkPage />} />
            <Route path="/household" element={<LegacyHouseholdRedirect />} />
            <Route path="/ask-mealie" element={<AskMealiePage />} />
          </Route>

          {/* 404 Page */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}

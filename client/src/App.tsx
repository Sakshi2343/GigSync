import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { PageLoader } from './components/ui/Feedback';
import { GuestRoute, ProtectedRoute } from './components/layout/RouteGuards';
import { PublicLayout } from './layouts/PublicLayout';
import { DashboardLayout } from './layouts/DashboardLayout';
import { homeFor, useAuth } from './context/AuthContext';

// Pages are loaded on demand so the first visit only downloads what it needs.
const Landing = lazy(() => import('./pages/public/Landing'));
const Contact = lazy(() => import('./pages/public/Contact'));
const About = lazy(() => import('./pages/public/InfoPages').then((m) => ({ default: m.About })));
const HowItWorks = lazy(() => import('./pages/public/InfoPages').then((m) => ({ default: m.HowItWorks })));
const Features = lazy(() => import('./pages/public/InfoPages').then((m) => ({ default: m.Features })));
const NotFound = lazy(() => import('./pages/public/InfoPages').then((m) => ({ default: m.NotFound })));
const Login = lazy(() => import('./pages/auth/Login'));
const Register = lazy(() => import('./pages/auth/Register'));

const StudentDashboard = lazy(() => import('./pages/student/Dashboard'));
const StudentProfile = lazy(() => import('./pages/student/Profile'));
const Resume = lazy(() => import('./pages/student/Resume'));
const Schedule = lazy(() => import('./pages/student/Schedule'));
const Jobs = lazy(() => import('./pages/student/Jobs'));
const Recommendations = lazy(() => import('./pages/student/Recommendations'));
const Applications = lazy(() => import('./pages/student/Applications'));
const SavedJobs = lazy(() => import('./pages/student/Saved'));
const Shifts = lazy(() => import('./pages/student/Shifts'));
const Earnings = lazy(() => import('./pages/student/Earnings'));

const EmployerDashboard = lazy(() => import('./pages/employer/Dashboard'));
const CompanyProfile = lazy(() => import('./pages/employer/CompanyProfile'));
const MyJobs = lazy(() => import('./pages/employer/MyJobs'));
const JobForm = lazy(() => import('./pages/employer/JobForm'));
const Applicants = lazy(() => import('./pages/employer/Applicants'));
const Candidates = lazy(() => import('./pages/employer/Candidates'));

const JobDetails = lazy(() => import('./pages/shared/JobDetails'));
const Notifications = lazy(() => import('./pages/shared/Notifications'));
const Settings = lazy(() => import('./pages/shared/Settings'));

const S = ({ children }: { children: ReactNode }) => <Suspense fallback={<PageLoader />}>{children}</Suspense>;

function HomeRedirect() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user?.role)} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<S><Landing /></S>} />
        <Route path="about" element={<S><About /></S>} />
        <Route path="how-it-works" element={<S><HowItWorks /></S>} />
        <Route path="features" element={<S><Features /></S>} />
        <Route path="contact" element={<S><Contact /></S>} />
      </Route>

      <Route path="login" element={<GuestRoute><S><Login /></S></GuestRoute>} />
      <Route path="register" element={<GuestRoute><S><Register /></S></GuestRoute>} />

      <Route element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route path="dashboard" element={<HomeRedirect />} />
        <Route path="jobs/:id" element={<S><JobDetails /></S>} />
        <Route path="notifications" element={<S><Notifications /></S>} />
        <Route path="settings" element={<S><Settings /></S>} />
      </Route>

      <Route path="student" element={<ProtectedRoute role="student"><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<S><StudentDashboard /></S>} />
        <Route path="profile" element={<S><StudentProfile /></S>} />
        <Route path="resume" element={<S><Resume /></S>} />
        <Route path="schedule" element={<S><Schedule /></S>} />
        <Route path="jobs" element={<S><Jobs /></S>} />
        <Route path="recommendations" element={<S><Recommendations /></S>} />
        <Route path="applications" element={<S><Applications /></S>} />
        <Route path="saved" element={<S><SavedJobs /></S>} />
        <Route path="shifts" element={<S><Shifts /></S>} />
        <Route path="earnings" element={<S><Earnings /></S>} />
      </Route>

      <Route path="employer" element={<ProtectedRoute role="employer"><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<S><EmployerDashboard /></S>} />
        <Route path="profile" element={<S><CompanyProfile /></S>} />
        <Route path="jobs" element={<S><MyJobs /></S>} />
        <Route path="jobs/new" element={<S><JobForm /></S>} />
        <Route path="jobs/:id/edit" element={<S><JobForm /></S>} />
        <Route path="jobs/:jobId/applicants" element={<S><Applicants /></S>} />
        <Route path="jobs/:jobId/candidates" element={<S><Candidates /></S>} />
      </Route>

      <Route element={<PublicLayout />}>
        <Route path="*" element={<S><NotFound /></S>} />
      </Route>
    </Routes>
  );
}

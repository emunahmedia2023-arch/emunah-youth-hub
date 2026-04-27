import { Navigate, Route, Routes } from 'react-router-dom';

import ProtectedRoute from '../features/auth/ProtectedRoute';
import AdminLayout from '../features/layout/AdminLayout';

import DashboardPage from '../features/dashboard/DashboardPage';
import YouthMembersPage from '../features/pages/YouthMembersPage';
import BibleStudyPage from '../features/pages/BibleStudyPage';
import AnnouncementsPage from '../features/pages/AnnouncementsPage';
import ProgramsPage from '../features/pages/ProgramsPage';
import LibraryPage from '../features/pages/LibraryPage';
import PrayerRequestsPage from '../features/pages/PrayerRequestsPage';
import FollowUpPage from '../features/pages/FollowUpPage';
import ServingTeamsPage from '../features/pages/ServingTeamsPage';
import DiscipleshipPage from '../features/pages/DiscipleshipPage';
import ReportsPage from '../features/pages/ReportsPage';
import SettingsPage from '../features/pages/SettingsPage';
import PortalActivityPage from '../features/pages/PortalActivityPage';
import SystemCheckPage from '../features/pages/SystemCheckPage';
import TestPlanPage from '../features/pages/TestPlanPage';

import YouthPortalLayout from '../features/portal/YouthPortalLayout';
import YouthPortalHomePage from '../features/portal/YouthPortalHomePage';
import YouthPortalProgramsPage from '../features/portal/YouthPortalProgramsPage';
import YouthPortalPrayerPage from '../features/portal/YouthPortalPrayerPage';
import YouthPortalResourcesPage from '../features/portal/YouthPortalResourcesPage';
import YouthPortalMyJourneyPage from '../features/portal/YouthPortalMyJourneyPage';
import YouthPortalDevotionalsPage from '../features/portal/YouthPortalDevotionalsPage';

import LoginPage from '../features/auth/LoginPage';

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AdminLayout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/youth-members" element={<YouthMembersPage />} />
          <Route path="/bible-study" element={<BibleStudyPage />} />
          <Route path="/announcements" element={<AnnouncementsPage />} />
          <Route path="/programs" element={<ProgramsPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/prayer-requests" element={<PrayerRequestsPage />} />
          <Route path="/follow-up" element={<FollowUpPage />} />
          <Route path="/serving-teams" element={<ServingTeamsPage />} />
          <Route path="/discipleship" element={<DiscipleshipPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/portal-activity" element={<PortalActivityPage />} />
          <Route path="/system-check" element={<SystemCheckPage />} />
          <Route path="/test-plan" element={<TestPlanPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>

        <Route element={<YouthPortalLayout />}>
          <Route path="/portal" element={<YouthPortalHomePage />} />
          <Route path="/portal/programs" element={<YouthPortalProgramsPage />} />
          <Route path="/portal/resources" element={<YouthPortalResourcesPage />} />
          <Route
            path="/portal/devotionals"
            element={<YouthPortalDevotionalsPage />}
          />
          <Route path="/portal/prayer" element={<YouthPortalPrayerPage />} />
          <Route path="/portal/me" element={<YouthPortalMyJourneyPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
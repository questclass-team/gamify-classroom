import { createBrowserRouter, Navigate } from 'react-router'
import { RequireRole, RootRedirect } from './auth/guards'
import { AppShell } from './layout/AppShell'
import { RootLayout } from './layout/RootLayout'
import { ImportAccountsPage } from './pages/admin/ImportAccountsPage'
import { TeacherRolePage } from './pages/admin/TeacherRolePage'
import { ActivityPage } from './pages/course/ActivityPage'
import { GradebookPage } from './pages/course/grades/GradebookPage'
import { MyGradesPage } from './pages/course/grades/MyGradesPage'
import { HarmonogramPage } from './pages/course/HarmonogramPage'
import { PrzegladPage } from './pages/course/PrzegladPage'
import { MyGroupsPage } from './pages/student/MyGroupsPage'
import { KokpitPage } from './pages/kokpit/KokpitPage'
import { MyStatePage } from './pages/student/MyStatePage'
import { RankingPage } from './pages/student/RankingPage'
import { RulesPage } from './pages/student/RulesPage'
import { ShopPage } from './pages/student/ShopPage'
import { StudentGroupRoute } from './pages/student/StudentGroupLayout'
import { GroupAwardsPage } from './pages/teacher/awards/GroupAwardsPage'
import { GroupConfigPage } from './pages/teacher/GroupConfigPage'
import { GroupExportPage } from './pages/teacher/export/GroupExportPage'
import { GroupShopPage } from './pages/teacher/shop/GroupShopPage'
import { GroupLayoutRoute } from './pages/teacher/GroupLayout'
import { GroupsPage } from './pages/teacher/GroupsPage'
import { GroupStudentsPage } from './pages/teacher/GroupStudentsPage'

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { path: '/', element: <RootRedirect /> },
      {
        // The landing (three.js, shaders, GSAP) stays out of the main chunk.
        path: '/login',
        lazy: async () => ({ Component: (await import('./pages/LoginPage')).LoginPage }),
      },
      {
        element: <RequireRole role="admin" />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: '/admin', element: <ImportAccountsPage /> },
              { path: '/admin/role', element: <TeacherRolePage /> },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="teacher" />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: '/teacher', element: <GroupsPage /> },
              { path: '/teacher/kokpit', element: <KokpitPage /> },
              {
                path: '/teacher/groups/:groupId',
                element: <GroupLayoutRoute />,
                children: [
                  { index: true, element: <PrzegladPage /> },
                  { path: 'harmonogram', element: <HarmonogramPage /> },
                  { path: 'studenci', element: <GroupStudentsPage /> },
                  { path: 'aktywnosc/:activityId', element: <ActivityPage /> },
                  { path: 'config', element: <GroupConfigPage /> },
                  { path: 'awards', element: <GroupAwardsPage /> },
                  { path: 'sklep', element: <GroupShopPage /> },
                  { path: 'eksport', element: <GroupExportPage /> },
                  { path: 'oceny', element: <GradebookPage /> },
                ],
              },
            ],
          },
        ],
      },
      {
        element: <RequireRole role="student" />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: '/student', element: <MyGroupsPage /> },
              { path: '/student/kokpit', element: <KokpitPage /> },
              {
                path: '/student/groups/:groupId',
                element: <StudentGroupRoute />,
                children: [
                  { index: true, element: <PrzegladPage /> },
                  { path: 'harmonogram', element: <HarmonogramPage /> },
                  { path: 'stan', element: <MyStatePage /> },
                  { path: 'aktywnosc/:activityId', element: <ActivityPage /> },
                  { path: 'ranking', element: <RankingPage /> },
                  { path: 'sklep', element: <ShopPage /> },
                  { path: 'zasady', element: <RulesPage /> },
                  { path: 'oceny', element: <MyGradesPage /> },
                ],
              },
            ],
          },
        ],
      },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
])

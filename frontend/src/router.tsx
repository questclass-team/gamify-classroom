import { createBrowserRouter, Navigate } from 'react-router'
import { RequireRole, RootRedirect } from './auth/guards'
import { AppShell } from './layout/AppShell'
import { RootLayout } from './layout/RootLayout'
import { ImportAccountsPage } from './pages/admin/ImportAccountsPage'
import { TeacherRolePage } from './pages/admin/TeacherRolePage'
import { MyGroupsPage } from './pages/student/MyGroupsPage'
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

// Course pages and Kokpit are large (editors, quizzes, gradebook, calendar) and only needed
// after opening a group or Kokpit, so they load on demand and stay out of the main chunk.
const przeglad = async () => ({
  Component: (await import('./pages/course/PrzegladPage')).PrzegladPage,
})
const harmonogram = async () => ({
  Component: (await import('./pages/course/HarmonogramPage')).HarmonogramPage,
})
const activity = async () => ({
  Component: (await import('./pages/course/ActivityPage')).ActivityPage,
})
const gradebook = async () => ({
  Component: (await import('./pages/course/grades/GradebookPage')).GradebookPage,
})
const myGrades = async () => ({
  Component: (await import('./pages/course/grades/MyGradesPage')).MyGradesPage,
})
const kokpit = async () => ({ Component: (await import('./pages/kokpit/KokpitPage')).KokpitPage })
// Code splitting: the admin's Kokpit (charts, the message editor) is only needed by admins.
const adminKokpit = async () => ({
  Component: (await import('./pages/admin/AdminCockpitPage')).AdminCockpitPage,
})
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
              { path: '/admin', lazy: adminKokpit },
              { path: '/admin/import', element: <ImportAccountsPage /> },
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
              { path: '/teacher/kokpit', lazy: kokpit },
              {
                path: '/teacher/groups/:groupId',
                element: <GroupLayoutRoute />,
                children: [
                  { index: true, lazy: przeglad },
                  { path: 'harmonogram', lazy: harmonogram },
                  { path: 'studenci', element: <GroupStudentsPage /> },
                  { path: 'aktywnosc/:activityId', lazy: activity },
                  { path: 'config', element: <GroupConfigPage /> },
                  { path: 'awards', element: <GroupAwardsPage /> },
                  { path: 'sklep', element: <GroupShopPage /> },
                  { path: 'eksport', element: <GroupExportPage /> },
                  { path: 'oceny', lazy: gradebook },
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
              { path: '/student/kokpit', lazy: kokpit },
              {
                path: '/student/groups/:groupId',
                element: <StudentGroupRoute />,
                children: [
                  { index: true, lazy: przeglad },
                  { path: 'harmonogram', lazy: harmonogram },
                  { path: 'stan', element: <MyStatePage /> },
                  { path: 'aktywnosc/:activityId', lazy: activity },
                  { path: 'ranking', element: <RankingPage /> },
                  { path: 'sklep', element: <ShopPage /> },
                  { path: 'zasady', element: <RulesPage /> },
                  { path: 'oceny', lazy: myGrades },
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

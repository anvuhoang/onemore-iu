import { RemnantSearchPage } from '@/pages/product/RemnantSearchPage'
import { ImpactPage } from '@/pages/product/ImpactPage'
import { XRayPage } from '@/pages/product/XRayPage'
import { LifeProPage } from '@/pages/product/LifeProPage'
import { PassportPage } from '@/pages/product/PassportPage'
import { createBrowserRouter } from 'react-router-dom'
import { ComparePage } from '@/pages/compare'
import { OffcutPage } from '@/pages/offcut'
import { WorkspacePage } from '@/pages/workspace'
import { AppShell } from './layout/AppShell'
import { NotFound } from './layout/NotFound'

export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <WorkspacePage /> },
      { path: 'so-sanh', element: <ComparePage /> },
      { path: 'vai-du', element: <OffcutPage /> },
      { path: 'tac-dong', element: <ImpactPage /> },
      { path: 'x-ray', element: <XRayPage /> },
      { path: 'life-pro', element: <LifeProPage /> },
      { path: 'tim-vai', element: <RemnantSearchPage /> },
      { path: 'kho-vai', element: <PassportPage /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

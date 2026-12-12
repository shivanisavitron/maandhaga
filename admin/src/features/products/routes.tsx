import { lazy } from 'react'
import type { RouteObject } from 'react-router-dom'

const ProductsPage = lazy(() => import('./pages/ProductsPage'))
const ProductEditPage = lazy(() => import('./pages/ProductEditPage'))

export const routes: RouteObject[] = [
  {
    path: 'products',
    handle: { crumb: 'Products' },
    children: [
      { index: true, element: <ProductsPage /> },
      { path: 'new', element: <ProductEditPage />, handle: { crumb: 'New product' } },
      { path: ':id', element: <ProductEditPage />, handle: { crumb: 'Edit product' } },
    ],
  },
]

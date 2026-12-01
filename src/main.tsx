import React from 'react'
import ReactDOM from 'react-dom/client'
import { createHashRouter, RouterProvider } from 'react-router-dom'
import { appRoutes } from './routes/appRoutes'
import ErrorBoundary from './components/ui/ErrorBoundary'
import './styles/global.css'

/**
 * Boot the VS Code webview API so the dataLoader utility can detect
 * webview context and use GitHub raw URLs instead of relative paths.
 *
 * acquireVsCodeApi() is only available inside a VS Code webview. In
 * browser dev mode it does not exist and this block is a no-op.
 */
declare function acquireVsCodeApi(): unknown;
if (typeof acquireVsCodeApi === 'function') {
  window.vscode = acquireVsCodeApi();
}

export const router = createHashRouter(appRoutes)

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    {/* Last line of defence: a crash anywhere still leaves a usable page with
        an explicit message and a retry instead of a blank webview (P9-01). */}
    <ErrorBoundary label="The dashboard">
      <RouterProvider router={router} />
    </ErrorBoundary>
  </React.StrictMode>,
)

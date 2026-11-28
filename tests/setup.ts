import '@testing-library/jest-dom'

// Node.js 22+ defines `localStorage`/`sessionStorage` on globalThis, but the
// `localStorage` getter resolves to `undefined` unless the process runs with
// --localstorage-file. Vitest only copies jsdom globals that are not already
// present on globalThis, so the Node.js stub shadows jsdom's working Storage
// implementations. Vitest also aliases `window` to globalThis, so the real
// jsdom window (the owner of a functional Storage) is exposed via `global.jsdom`.
const jsdomWindow = (globalThis as unknown as { jsdom?: { window?: Window } })
  .jsdom?.window
const storageHost =
  jsdomWindow ??
  ((typeof window !== 'undefined' ? window : undefined) as Window | undefined)

if (storageHost) {
  for (const key of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, key, {
      value: storageHost[key],
      configurable: true,
      writable: true,
    })
  }
}

// Mock ResizeObserver used by recharts ResponsiveContainer
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

global.ResizeObserver = ResizeObserverMock

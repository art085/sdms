import '@testing-library/jest-dom'

// Silence react-simple-maps fetch errors in JSDOM (no HTTP server in tests)
vi.stubGlobal('fetch', async (url) => {
  if (typeof url === 'string' && url.includes('kz-oblasts')) {
    return new Response(JSON.stringify({ type: 'FeatureCollection', features: [] }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }
  return new Response('{}', { status: 404 })
})

// Recharts uses ResizeObserver internally; provide a no-op stub for jsdom
global.ResizeObserver = class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// Recharts calls getBoundingClientRect to size charts; return a fixed viewport
Element.prototype.getBoundingClientRect = vi.fn(() => ({
  width: 800,
  height: 400,
  top: 0,
  left: 0,
  bottom: 400,
  right: 800,
  x: 0,
  y: 0,
}))

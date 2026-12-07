import { useEffect } from 'react'
import { NavLink, Route, Routes, useLocation } from 'react-router'
import DataQuality from './pages/DataQuality'
import FanProfilePage from './pages/FanProfile'
import Opportunities from './pages/Opportunities'
import OverviewPage from './pages/Overview'

const NAV = [
  { to: '/', label: 'Overview', short: 'Overview' },
  { to: '/opportunities', label: 'Opportunities', short: 'Opportunities' },
  { to: '/fans', label: 'Fan profile', short: 'Fans' },
  { to: '/quality', label: 'Data quality', short: 'Quality' },
]

export default function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 bg-union-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-8 gap-y-1 px-4 pt-3 sm:px-6 sm:pt-0">
          <NavLink to="/" className="flex items-center gap-2.5 sm:py-4">
            <span aria-hidden className="grid h-7 w-7 place-items-center rounded-lg bg-white/10">
              <span className="h-3 w-3 rounded-full bg-union-yellow" />
            </span>
            <span className="font-display text-xl tracking-wide">Fan 360°</span>
            <span className="rounded bg-union-yellow px-1.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-union-navy">demo</span>
          </NavLink>
          <nav className="-mx-4 flex w-[calc(100%+2rem)] gap-1 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:px-0" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap border-b-[3px] px-3 py-3 text-sm font-semibold transition-colors sm:py-5 ${
                    isActive ? 'border-union-yellow text-white' : 'border-transparent text-white/70 hover:text-white'}`}>
                <span className="sm:hidden">{n.short}</span>
                <span className="hidden sm:inline">{n.label}</span>
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/fans" element={<FanProfilePage />} />
          <Route path="/fans/:code" element={<FanProfilePage />} />
          <Route path="/quality" element={<DataQuality />} />
          <Route path="*" element={<OverviewPage />} />
        </Routes>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-5 text-center text-xs text-ink-muted sm:px-6">
          Unofficial demo by Nicolas Engels · Fictitious data · Not affiliated with Royale Union Saint-Gilloise
        </div>
      </footer>
    </div>
  )
}

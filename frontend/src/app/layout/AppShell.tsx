import clsx from 'clsx'
import { NavLink, Outlet } from 'react-router-dom'
import { LayoutCheckRunner } from '@/features/layout-check'
import { DemoBanner } from '@/shared/demo/DemoParts'
import { ServerStatus } from '@/features/server-status'
import { useSession } from '@/shared/store/session'
import s from './AppShell.module.css'

const NAV = [
  { to: '/', label: 'Bàn giác', end: true },
  { to: '/so-sanh', label: 'So sánh' },
  { to: '/vai-du', label: 'Vải dư' },
  { to: '/x-ray', label: 'X-Ray' },
  { to: '/life-pro', label: 'Life Pro' },
  { to: '/tac-dong', label: 'Impact' },
  { to: '/kho-vai', label: 'Kho vải' },
]

export function AppShell() {
  const name = useSession((st) => st.instanceName)
  return (
    <div className={s.shell}>
      <header className={s.header}>
        <NavLink to="/" className={s.brand} aria-label="ONE MORE, về bàn giác">
          <Logo />
          <span className={s.word}>ONE MORE</span>
        </NavLink>
        <nav className={s.nav} aria-label="Chính">
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => clsx(s.link, isActive && s.active)}>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className={s.right}>
          {name && (
            <span className={s.file} title="Bộ rập đang mở">
              {name}
            </span>
          )}
          <ServerStatus />
        </div>
      </header>
      <main className={s.main}>
        <DemoBanner />
        <Outlet />
      </main>
      <LayoutCheckRunner />
    </div>
  )
}

/** A marker sheet with one notch: the extra set. */
function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="7" fill="var(--indigo)" />
      <path d="M7 9h18v14H7z" fill="none" stroke="#fff" strokeWidth="2" />
      <path d="M16 9v5" stroke="var(--chalk)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

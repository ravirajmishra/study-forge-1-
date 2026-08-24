import { useState } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useTheme, useAuth } from '../contexts'
import { supabase } from '../lib/supabase'
import {
  LayoutDashboard, BookOpen, FlaskConical, BarChart3,
  RefreshCw, Settings, Sun, Moon, Menu, X, LogOut,
  Zap, ChevronRight
} from 'lucide-react'

const NAV = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/library', icon: BookOpen, label: 'My Library' },
  { to: '/revisions', icon: RefreshCw, label: 'Revisions' },
  { to: '/analytics', icon: BarChart3, label: 'Analytics' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function Layout() {
  const { theme, toggleTheme } = useTheme()
  const { profile } = useAuth()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    navigate('/')
  }

  return (
    <div className="flex min-h-screen" style={{ background: 'var(--bg-primary)' }}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed top-0 left-0 h-full z-50 flex flex-col transition-transform duration-300 lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{
          width: 240,
          background: 'var(--sidebar-bg)',
          borderRight: '1px solid var(--border)',
        }}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 px-6 py-5" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--accent-blue)' }}>
            <Zap size={16} color="white" fill="white" />
          </div>
          <span style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>
            StudyForge
          </span>
          <button className="ml-auto lg:hidden" onClick={() => setSidebarOpen(false)}>
            <X size={18} style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
          {NAV.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive ? 'nav-active' : ''}`
              }
              style={({ isActive }) => ({
                color: isActive ? 'var(--accent-blue)' : 'var(--text-secondary)',
              })}
            >
              {({ isActive }) => (
                <>
                  <Icon size={17} />
                  <span style={{ fontFamily: 'DM Sans' }}>{label}</span>
                  {isActive && <ChevronRight size={14} className="ml-auto" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Profile + actions */}
        <div className="px-3 pb-4 space-y-1" style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
          {/* Theme toggle */}
          <button
            onClick={toggleTheme}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all"
            style={{ color: 'var(--text-secondary)' }}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
          </button>

          {/* Sign out */}
          <button
            onClick={handleSignOut}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-all"
            style={{ color: 'var(--accent-rose)' }}
          >
            <LogOut size={17} />
            <span>Sign Out</span>
          </button>

          {/* User */}
          <div className="flex items-center gap-3 px-3 py-3 rounded-xl mt-2" style={{ background: 'var(--bg-secondary)' }}>
            <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold" style={{ background: 'var(--accent-blue)' }}>
              {profile?.avatar || 'S'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)', fontFamily: 'DM Sans' }}>
                {profile?.name}
              </p>
              <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                {profile?.examGoal}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col" style={{ marginLeft: 0 }}>
        {/* Top bar (mobile) */}
        <header
          className="sticky top-0 z-30 flex items-center gap-4 px-4 py-3 lg:hidden glass"
          style={{ background: 'var(--nav-bg)', borderBottom: '1px solid var(--border)' }}
        >
          <button onClick={() => setSidebarOpen(true)}>
            <Menu size={20} style={{ color: 'var(--text-primary)' }} />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-md flex items-center justify-center" style={{ background: 'var(--accent-blue)' }}>
              <Zap size={12} color="white" fill="white" />
            </div>
            <span style={{ fontFamily: 'Syne', fontWeight: 700, color: 'var(--text-primary)' }}>StudyForge</span>
          </div>
          <button onClick={toggleTheme} className="ml-auto">
            {theme === 'dark' ? <Sun size={18} style={{ color: 'var(--text-muted)' }} /> : <Moon size={18} style={{ color: 'var(--text-muted)' }} />}
          </button>
        </header>

        {/* Desktop left padding for sidebar */}
        <div className="hidden lg:block" style={{ paddingLeft: 240 }} />

        <main className="flex-1 lg:ml-60 min-h-screen">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

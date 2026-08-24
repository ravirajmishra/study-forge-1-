import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Zap, Eye, EyeOff, ArrowLeft } from 'lucide-react'
import toast from 'react-hot-toast'

const EXAM_GOALS = ['UPSC', 'NEET', 'JEE Mains', 'JEE Advanced', 'GATE', 'CAT', 'Class 10', 'Class 12', 'College', 'General Learning']

export default function Auth() {
  const [params] = useSearchParams()
  const [mode, setMode] = useState(params.get('mode') === 'signup' ? 'signup' : 'signin')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const navigate = useNavigate()

  const [form, setForm] = useState({ name: '', email: '', password: '', examGoal: 'General Learning' })
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }))

  const inputStyle = {
    width: '100%', padding: '10px 14px', borderRadius: 10,
    border: '1px solid var(--border)', background: 'var(--bg-secondary)',
    color: 'var(--text-primary)', fontFamily: 'DM Sans', fontSize: 14,
    outline: 'none', transition: 'border-color 0.2s',
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!form.email || !form.password) return toast.error('Email and password required')
    if (mode === 'signup' && !form.name) return toast.error('Name is required')
    if (form.password.length < 6) return toast.error('Password must be at least 6 characters')

    setLoading(true)
    try {
      if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: { data: { name: form.name, exam_goal: form.examGoal } }
        })
        if (error) throw error
        toast.success('Account created! Redirecting...')
        setTimeout(() => navigate('/dashboard'), 1000)
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: form.email, password: form.password })
        if (error) throw error
        toast.success('Welcome back!')
        navigate('/dashboard')
      }
    } catch (err) {
      toast.error(err.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex" style={{ background: 'var(--bg-primary)' }}>
      {/* Left panel - decorative */}
      <div className="hidden lg:flex flex-col justify-between w-1/2 p-12"
        style={{ background: 'linear-gradient(135deg, #0a1628 0%, #111827 50%, #0d1f3c 100%)', borderRight: '1px solid var(--border)' }}>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'var(--accent-blue)' }}>
            <Zap size={18} color="white" fill="white" />
          </div>
          <span style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.2rem', color: 'white' }}>StudyForge</span>
        </div>

        <div>
          <h2 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '2.5rem', color: 'white', lineHeight: 1.2, marginBottom: 20 }}>
            Master Any Topic.<br />
            <span style={{ color: 'var(--accent-blue)' }}>Retain Forever.</span>
          </h2>
          <div className="space-y-5">
            {[
              { emoji: '📚', text: 'Upload PDFs — NCERT, coaching material, notes' },
              { emoji: '🧠', text: 'AI summaries grounded to your exact source material' },
              { emoji: '🎯', text: '3-tier tests: recall → understand → explain' },
              { emoji: '📊', text: 'Mastery analytics with retention tracking' },
            ].map(item => (
              <div key={item.text} className="flex items-start gap-3">
                <span className="text-xl">{item.emoji}</span>
                <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14, lineHeight: 1.6 }}>{item.text}</p>
              </div>
            ))}
          </div>
        </div>

        <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: 13 }}>
          Free forever. No credit card required.
        </p>
      </div>

      {/* Right panel - form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-md animate-fade-in">
          <button onClick={() => navigate('/')} className="flex items-center gap-2 text-sm mb-8"
            style={{ color: 'var(--text-muted)' }}>
            <ArrowLeft size={15} /> Back to home
          </button>

          {/* Logo (mobile) */}
          <div className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--accent-blue)' }}>
              <Zap size={15} color="white" fill="white" />
            </div>
            <span style={{ fontFamily: 'Syne', fontWeight: 800, color: 'var(--text-primary)' }}>StudyForge</span>
          </div>

          <h1 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.75rem', color: 'var(--text-primary)', marginBottom: 8 }}>
            {mode === 'signup' ? 'Create your account' : 'Welcome back'}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 28 }}>
            {mode === 'signup' ? 'Start your smart study journey today.' : 'Sign in to continue studying.'}
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div>
                <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Full Name</label>
                <input style={inputStyle} placeholder="Your name" value={form.name} onChange={set('name')} />
              </div>
            )}

            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Email</label>
              <input style={inputStyle} type="email" placeholder="you@email.com" value={form.email} onChange={set('email')} />
            </div>

            <div>
              <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Password</label>
              <div style={{ position: 'relative' }}>
                <input style={{ ...inputStyle, paddingRight: 42 }} type={showPass ? 'text' : 'password'} placeholder="Min 6 characters" value={form.password} onChange={set('password')} />
                <button type="button" onClick={() => setShowPass(v => !v)}
                  style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {mode === 'signup' && (
              <div>
                <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Exam Goal</label>
                <select style={inputStyle} value={form.examGoal} onChange={set('examGoal')}>
                  {EXAM_GOALS.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-all"
              style={{ background: loading ? 'var(--text-muted)' : 'var(--accent-blue)', cursor: loading ? 'not-allowed' : 'pointer', marginTop: 8 }}
            >
              {loading ? 'Please wait...' : mode === 'signup' ? 'Create Account' : 'Sign In'}
            </button>
          </form>

          <p className="text-center mt-6 text-sm" style={{ color: 'var(--text-muted)' }}>
            {mode === 'signup' ? 'Already have an account? ' : "Don't have an account? "}
            <button onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
              style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>
              {mode === 'signup' ? 'Sign In' : 'Sign Up Free'}
            </button>
          </p>
        </div>
      </div>
    </div>
  )
}

import { useNavigate } from 'react-router-dom'
import { Zap, Brain, BarChart3, Shield, ChevronRight, BookOpen, Target, Clock } from 'lucide-react'
import { useTheme } from '../contexts'
import { Sun, Moon } from 'lucide-react'

const FEATURES = [
  { icon: Brain, color: '#5990ff', title: 'AI-Powered Summaries', desc: 'Upload any PDF — NCERT, coaching material, textbooks. Get clean topic-by-topic summaries instantly.' },
  { icon: Target, color: '#34d399', title: '3-Tier Testing', desc: 'MCQ recall → Short answer → Feynman explanation. Each tier measures a deeper level of understanding.' },
  { icon: BarChart3, color: '#fbbf24', title: 'Mastery Analytics', desc: 'Visual mastery maps, retention curves, silly mistake tracking, and exam readiness prediction.' },
  { icon: Clock, color: '#a78bfa', title: 'Spaced Repetition', desc: 'Auto-scheduled revisions using SM-2 algorithm. Never forget what you studied.' },
  { icon: Shield, color: '#fb7185', title: 'Zero Hallucination', desc: 'Every summary and question is grounded to your source material with page citations.' },
  { icon: BookOpen, color: '#38bdf8', title: 'Works For All Exams', desc: 'UPSC, NEET, JEE, board exams, or daily learning. Adapts to your goal.' },
]

const EXAMS = ['UPSC', 'NEET', 'JEE', 'GATE', 'CAT', 'Class 10', 'Class 12', 'General Learning']

export default function Landing() {
  const navigate = useNavigate()
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-primary)', color: 'var(--text-primary)' }}>
      {/* Nav */}
      <nav className="sticky top-0 z-50 glass" style={{ borderBottom: '1px solid var(--border)', background: 'var(--nav-bg)' }}>
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--accent-blue)' }}>
              <Zap size={16} color="white" fill="white" />
            </div>
            <span style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.15rem' }}>StudyForge</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={toggleTheme} className="p-2 rounded-lg" style={{ background: 'var(--bg-secondary)' }}>
              {theme === 'dark' ? <Sun size={16} style={{ color: 'var(--text-muted)' }} /> : <Moon size={16} style={{ color: 'var(--text-muted)' }} />}
            </button>
            <button
              onClick={() => navigate('/auth')}
              className="px-4 py-2 rounded-lg text-sm font-medium"
              style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            >
              Sign In
            </button>
            <button
              onClick={() => navigate('/auth?mode=signup')}
              className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ background: 'var(--accent-blue)' }}
            >
              Get Started Free
            </button>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <section className="max-w-6xl mx-auto px-6 py-20 text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-semibold mb-8"
          style={{ background: 'rgba(89,144,255,0.12)', color: 'var(--accent-blue)', border: '1px solid rgba(89,144,255,0.25)' }}>
          <Zap size={12} fill="currentColor" /> Powered by Gemini AI + Ollama
        </div>

        <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: 'clamp(2.5rem, 6vw, 4rem)', lineHeight: 1.1, marginBottom: '1.5rem' }}>
          Study Smarter.<br />
          <span className="gradient-text">Retain Longer.</span>
        </h1>

        <p className="text-lg max-w-2xl mx-auto mb-10" style={{ color: 'var(--text-secondary)', lineHeight: 1.7 }}>
          Upload your PDFs, get AI-powered summaries, take adaptive tests, and track your mastery over every topic — designed for UPSC, NEET, JEE, and beyond.
        </p>

        <div className="flex flex-wrap justify-center gap-3 mb-12">
          <button
            onClick={() => navigate('/auth?mode=signup')}
            className="flex items-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-base transition-all"
            style={{ background: 'var(--accent-blue)', boxShadow: '0 0 24px rgba(89,144,255,0.3)' }}
          >
            Start Studying Free <ChevronRight size={18} />
          </button>
          <button
            onClick={() => navigate('/auth')}
            className="flex items-center gap-2 px-6 py-3 rounded-xl font-semibold text-base"
            style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-primary)' }}
          >
            Sign In
          </button>
        </div>

        {/* Exam tags */}
        <div className="flex flex-wrap justify-center gap-2">
          {EXAMS.map(e => (
            <span key={e} className="px-3 py-1 rounded-full text-xs font-medium"
              style={{ background: 'var(--bg-card)', border: '1px solid var(--border)', color: 'var(--text-secondary)' }}>
              {e}
            </span>
          ))}
        </div>
      </section>

      {/* Stats row */}
      <section className="max-w-6xl mx-auto px-6 mb-20">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { value: '3-Tier', label: 'Test System' },
            { value: 'SM-2', label: 'Spaced Repetition' },
            { value: '0%', label: 'Hallucination' },
            { value: '∞', label: 'Subjects Supported' },
          ].map(s => (
            <div key={s.label} className="card text-center py-6 px-4">
              <div className="text-3xl font-bold mb-1 gradient-text" style={{ fontFamily: 'Syne' }}>{s.value}</div>
              <div className="text-sm" style={{ color: 'var(--text-muted)' }}>{s.label}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section className="max-w-6xl mx-auto px-6 mb-24">
        <h2 className="text-center text-3xl font-bold mb-3" style={{ fontFamily: 'Syne' }}>
          Everything You Need to Ace Your Exam
        </h2>
        <p className="text-center mb-12 text-base" style={{ color: 'var(--text-secondary)' }}>
          Built with the science of learning — not just another flashcard app.
        </p>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
          {FEATURES.map(({ icon: Icon, color, title, desc }) => (
            <div key={title} className="card card-hover p-6">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4"
                style={{ background: color + '20' }}>
                <Icon size={20} style={{ color }} />
              </div>
              <h3 className="font-semibold text-base mb-2" style={{ fontFamily: 'Syne', color: 'var(--text-primary)' }}>{title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="max-w-6xl mx-auto px-6 mb-20">
        <div className="card p-12 text-center" style={{ background: 'linear-gradient(135deg, rgba(89,144,255,0.1), rgba(139,92,246,0.1))', border: '1px solid rgba(89,144,255,0.2)' }}>
          <h2 className="text-3xl font-bold mb-4 gradient-text" style={{ fontFamily: 'Syne' }}>
            Ready to transform how you study?
          </h2>
          <p className="mb-8 text-base" style={{ color: 'var(--text-secondary)' }}>
            Free forever. No credit card needed. Just your study material.
          </p>
          <button
            onClick={() => navigate('/auth?mode=signup')}
            className="px-8 py-3 rounded-xl text-white font-semibold text-base"
            style={{ background: 'var(--accent-blue)' }}
          >
            Create Free Account
          </button>
        </div>
      </section>

      {/* Footer */}
      <footer className="text-center py-8" style={{ borderTop: '1px solid var(--border)', color: 'var(--text-muted)', fontSize: 13 }}>
        StudyForge — Built for serious learners. Powered by Gemini AI & Ollama.
      </footer>
    </div>
  )
}

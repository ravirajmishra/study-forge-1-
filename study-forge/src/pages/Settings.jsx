import { useState, useEffect } from 'react'
import { useAuth, useSettings } from '../contexts'
import { detectOllama } from '../lib/aiService'
import { supabase } from '../lib/supabase'
import { Settings2, Key, Cpu, User, CheckCircle, XCircle, Loader2, Eye, EyeOff, RefreshCw, Zap, Info } from 'lucide-react'
import toast from 'react-hot-toast'

const OLLAMA_MODELS = ['llama3', 'llama3.1', 'mistral', 'phi3', 'gemma2', 'qwen2', 'deepseek-r1', 'llava']
const EXAM_GOALS = ['UPSC', 'NEET', 'JEE Mains', 'JEE Advanced', 'GATE', 'CAT', 'Class 10', 'Class 12', 'College', 'General Learning']

const inputStyle = {
  width: '100%', padding: '10px 14px', borderRadius: 10,
  border: '1px solid var(--border)', background: 'var(--bg-secondary)',
  color: 'var(--text-primary)', fontFamily: 'DM Sans', fontSize: 14, outline: 'none',
}

export default function Settings() {
  const { user, profile } = useAuth()
  const { settings, updateSettings } = useSettings()
  const [ollamaStatus, setOllamaStatus] = useState({ checking: false, available: false, models: [] })
  const [showApiKey, setShowApiKey] = useState(false)
  const [geminiKey, setGeminiKey] = useState(settings.geminiApiKey || '')
  const [testingKey, setTestingKey] = useState(false)
  const [profileForm, setProfileForm] = useState({ name: profile?.name || '', examGoal: profile?.examGoal || 'General Learning' })
  const [savingProfile, setSavingProfile] = useState(false)

  useEffect(() => { checkOllama() }, [])

  const checkOllama = async () => {
    setOllamaStatus(s => ({ ...s, checking: true }))
    const result = await detectOllama()
    setOllamaStatus({ checking: false, ...result })
    if (result.available) updateSettings({ ollamaAvailable: true })
  }

  const saveGeminiKey = () => {
    updateSettings({ geminiApiKey: geminiKey, provider: 'gemini' })
    toast.success('Gemini API key saved!')
  }

  const testGeminiKey = async () => {
    if (!geminiKey) return toast.error('Enter API key first')
    setTestingKey(true)
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'Say OK' }] }], generationConfig: { maxOutputTokens: 5 } }),
      })
      if (res.ok) { toast.success('Gemini API key is valid! ✓'); updateSettings({ geminiApiKey: geminiKey }) }
      else { const err = await res.json(); toast.error(err.error?.message || 'Invalid API key') }
    } catch { toast.error('Could not connect to Gemini') }
    finally { setTestingKey(false) }
  }

  const saveProfile = async () => {
    setSavingProfile(true)
    try {
      await supabase.auth.updateUser({ data: { name: profileForm.name, exam_goal: profileForm.examGoal } })
      toast.success('Profile updated!')
    } catch { toast.error('Update failed') }
    finally { setSavingProfile(false) }
  }

  const Section = ({ title, icon: Icon, children }) => (
    <div className="card p-6 mb-5">
      <div className="flex items-center gap-2.5 mb-5">
        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'var(--accent-blue)' + '18' }}>
          <Icon size={16} style={{ color: 'var(--accent-blue)' }} />
        </div>
        <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>{title}</h2>
      </div>
      {children}
    </div>
  )

  return (
    <div className="p-6 max-w-2xl mx-auto animate-fade-in">
      <div className="mb-8">
        <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.75rem', color: 'var(--text-primary)' }}>Settings</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>Configure your AI provider and preferences</p>
      </div>

      {/* Profile */}
      <Section title="Profile" icon={User}>
        <div className="space-y-4">
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Display Name</label>
            <input style={inputStyle} value={profileForm.name}
              onChange={e => setProfileForm(f => ({ ...f, name: e.target.value }))}
              placeholder="Your name" />
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Exam Goal</label>
            <select style={inputStyle} value={profileForm.examGoal}
              onChange={e => setProfileForm(f => ({ ...f, examGoal: e.target.value }))}>
              {EXAM_GOALS.map(g => <option key={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Email</label>
            <input style={{ ...inputStyle, opacity: 0.6, cursor: 'not-allowed' }} value={user?.email || ''} disabled />
          </div>
          <button onClick={saveProfile} disabled={savingProfile}
            className="px-5 py-2.5 rounded-xl text-white font-semibold text-sm flex items-center gap-2"
            style={{ background: 'var(--accent-blue)' }}>
            {savingProfile ? <><Loader2 size={14} className="animate-spin" /> Saving...</> : 'Save Profile'}
          </button>
        </div>
      </Section>

      {/* AI Provider selector */}
      <Section title="AI Provider" icon={Zap}>
        <div className="grid grid-cols-2 gap-3 mb-5">
          {[
            { id: 'gemini', label: 'Gemini API', sub: 'Google · Free tier', icon: '⚡' },
            { id: 'ollama', label: 'Ollama', sub: 'Local · Offline', icon: '🖥️' },
          ].map(p => (
            <button key={p.id} onClick={() => updateSettings({ provider: p.id })}
              className="p-4 rounded-xl text-left transition-all"
              style={{
                border: `2px solid ${settings.provider === p.id ? 'var(--accent-blue)' : 'var(--border)'}`,
                background: settings.provider === p.id ? 'var(--accent-blue)' + '08' : 'var(--bg-secondary)',
              }}>
              <div className="text-xl mb-2">{p.icon}</div>
              <p style={{ fontWeight: 600, fontSize: 14, color: 'var(--text-primary)' }}>{p.label}</p>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{p.sub}</p>
              {p.id === 'ollama' && (
                <div className="flex items-center gap-1.5 mt-2">
                  {ollamaStatus.checking ? <Loader2 size={10} className="animate-spin" style={{ color: 'var(--text-muted)' }} /> :
                    ollamaStatus.available ? <CheckCircle size={10} style={{ color: 'var(--accent-emerald)' }} /> :
                      <XCircle size={10} style={{ color: 'var(--accent-rose)' }} />}
                  <span style={{ fontSize: 11, color: ollamaStatus.available ? 'var(--accent-emerald)' : 'var(--accent-rose)' }}>
                    {ollamaStatus.checking ? 'Checking...' : ollamaStatus.available ? 'Running' : 'Not detected'}
                  </span>
                </div>
              )}
            </button>
          ))}
        </div>
      </Section>

      {/* Gemini config */}
      <Section title="Gemini API Key" icon={Key}>
        <div className="p-3 rounded-xl mb-4 flex items-start gap-3"
          style={{ background: 'rgba(89,144,255,0.08)', border: '1px solid rgba(89,144,255,0.2)' }}>
          <Info size={14} style={{ color: 'var(--accent-blue)', marginTop: 2, flexShrink: 0 }} />
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
            Get a free API key from{' '}
            <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noopener noreferrer"
              style={{ color: 'var(--accent-blue)', fontWeight: 600 }}>
              aistudio.google.com
            </a>
            . Free tier includes 1,500 requests/day — more than enough for studying.
          </p>
        </div>
        <div className="space-y-3">
          <div style={{ position: 'relative' }}>
            <input
              type={showApiKey ? 'text' : 'password'}
              style={{ ...inputStyle, paddingRight: 44, fontFamily: 'JetBrains Mono, monospace', fontSize: 13 }}
              value={geminiKey}
              onChange={e => setGeminiKey(e.target.value)}
              placeholder="AIzaSy..."
            />
            <button type="button" onClick={() => setShowApiKey(v => !v)}
              style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}>
              {showApiKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>
          <div className="flex gap-2">
            <button onClick={testGeminiKey} disabled={testingKey}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2"
              style={{ border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}>
              {testingKey ? <><Loader2 size={14} className="animate-spin" /> Testing...</> : 'Test Key'}
            </button>
            <button onClick={saveGeminiKey}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ background: 'var(--accent-blue)' }}>
              Save Key
            </button>
          </div>
          {settings.geminiApiKey && (
            <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--accent-emerald)' }}>
              <CheckCircle size={12} /> Key saved
            </div>
          )}
        </div>
      </Section>

      {/* Ollama config */}
      <Section title="Ollama (Local AI)" icon={Cpu}>
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            {ollamaStatus.available
              ? <><CheckCircle size={15} style={{ color: 'var(--accent-emerald)' }} /><span style={{ fontSize: 13, color: 'var(--accent-emerald)', fontWeight: 600 }}>Ollama detected at localhost:11434</span></>
              : <><XCircle size={15} style={{ color: 'var(--accent-rose)' }} /><span style={{ fontSize: 13, color: 'var(--accent-rose)' }}>Ollama not running</span></>
            }
          </div>
          <button onClick={checkOllama}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium"
            style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
            <RefreshCw size={12} className={ollamaStatus.checking ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {ollamaStatus.available && ollamaStatus.models.length > 0 && (
          <div className="mb-4">
            <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Detected Models</label>
            <div className="flex flex-wrap gap-2 mb-4">
              {ollamaStatus.models.map(m => (
                <button key={m} onClick={() => updateSettings({ ollamaModel: m })}
                  className="px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
                  style={{
                    background: settings.ollamaModel === m ? 'var(--accent-blue)' : 'var(--bg-secondary)',
                    color: settings.ollamaModel === m ? 'white' : 'var(--text-secondary)',
                    border: `1px solid ${settings.ollamaModel === m ? 'var(--accent-blue)' : 'var(--border)'}`,
                  }}>
                  {m}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 6 }}>Model</label>
          <select style={inputStyle} value={settings.ollamaModel}
            onChange={e => updateSettings({ ollamaModel: e.target.value })}>
            {OLLAMA_MODELS.map(m => <option key={m}>{m}</option>)}
            {ollamaStatus.models.filter(m => !OLLAMA_MODELS.includes(m)).map(m => <option key={m}>{m}</option>)}
          </select>
        </div>

        {!ollamaStatus.available && (
          <div className="mt-4 p-4 rounded-xl" style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
            <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>How to start Ollama</p>
            <div className="space-y-1.5">
              {[
                'Install from: https://ollama.com',
                'Run: ollama serve',
                'Pull a model: ollama pull llama3',
                'Refresh this page',
              ].map((step, i) => (
                <div key={i} className="flex items-start gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--accent-blue)', fontWeight: 700, minWidth: 16 }}>{i + 1}.</span>
                  <code style={{ fontFamily: 'JetBrains Mono, monospace' }}>{step}</code>
                </div>
              ))}
            </div>
          </div>
        )}
      </Section>

      {/* Current config summary */}
      <div className="card p-5" style={{ border: '1px solid rgba(52,211,153,0.2)', background: 'rgba(52,211,153,0.03)' }}>
        <p className="text-sm font-semibold mb-3" style={{ color: 'var(--accent-emerald)', fontFamily: 'Syne' }}>
          Current Configuration
        </p>
        <div className="space-y-2">
          {[
            { label: 'Active Provider', value: settings.provider === 'gemini' ? 'Gemini API' : 'Ollama (Local)' },
            { label: 'Gemini Key', value: settings.geminiApiKey ? `•••${settings.geminiApiKey.slice(-6)}` : 'Not set' },
            { label: 'Ollama Model', value: settings.ollamaModel || 'Not set' },
            { label: 'Ollama Status', value: ollamaStatus.available ? 'Running' : 'Not detected' },
          ].map(({ label, value }) => (
            <div key={label} className="flex justify-between text-sm">
              <span style={{ color: 'var(--text-muted)' }}>{label}</span>
              <span style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{value}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

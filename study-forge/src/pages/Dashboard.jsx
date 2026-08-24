import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts'
import { getUserStats, getDueRevisions, getDocuments } from '../lib/supabase'
import { BookOpen, Target, Flame, Clock, ChevronRight, AlertTriangle, TrendingUp, Brain, RefreshCw } from 'lucide-react'
import { format } from 'date-fns'

const MasteryBar = ({ score }) => {
  const color = score >= 80 ? 'var(--accent-emerald)' : score >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)'
  return (
    <div className="flex items-center gap-2">
      <div style={{ flex: 1, height: 6, borderRadius: 99, background: 'var(--bg-secondary)' }}>
        <div style={{ width: `${score}%`, height: '100%', borderRadius: 99, background: color, transition: 'width 0.8s ease' }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 600, color, minWidth: 32, textAlign: 'right' }}>{score}%</span>
    </div>
  )
}

const StatCard = ({ icon: Icon, label, value, color, sub }) => (
  <div className="card p-5">
    <div className="flex items-start justify-between mb-3">
      <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: color + '18' }}>
        <Icon size={20} style={{ color }} />
      </div>
    </div>
    <div style={{ fontFamily: 'Syne', fontSize: '1.8rem', fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>{value}</div>
    <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4 }}>{label}</div>
    {sub && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
  </div>
)

export default function Dashboard() {
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [stats, setStats] = useState({ docs: [], results: [], revisions: [] })
  const [dueRevisions, setDueRevisions] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!user) return
    Promise.all([getUserStats(user.id), getDueRevisions(user.id)])
      .then(([s, due]) => { setStats(s); setDueRevisions(due) })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [user])

  const totalTopics = stats.docs.length // rough proxy; ideally count topics
  const avgMastery = stats.results.length
    ? Math.round(stats.results.reduce((s, r) => s + (r.score || 0), 0) / stats.results.length)
    : 0
  const streak = calculateStreak(stats.results)

  // Recent results for weak zone
  const recentByTopic = {}
  stats.results.forEach(r => {
    if (!recentByTopic[r.topic_id] || new Date(r.taken_at) > new Date(recentByTopic[r.topic_id].taken_at)) {
      recentByTopic[r.topic_id] = r
    }
  })
  const weakTopics = Object.values(recentByTopic).filter(r => r.score < 60).slice(0, 4)

  if (loading) return <PageSkeleton />

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="p-6 max-w-6xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="mb-8">
        <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.75rem', color: 'var(--text-primary)' }}>
          {greeting}, {profile?.name?.split(' ')[0] || 'Student'} 👋
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
          {format(new Date(), 'EEEE, MMMM d yyyy')} · {profile?.examGoal} preparation
        </p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <StatCard icon={BookOpen} label="Documents" value={stats.docs.length} color="var(--accent-blue)" sub="uploaded" />
        <StatCard icon={Target} label="Avg Mastery" value={`${avgMastery}%`} color="var(--accent-emerald)" sub="across all topics" />
        <StatCard icon={Flame} label="Day Streak" value={streak} color="var(--accent-amber)" sub="keep it up!" />
        <StatCard icon={Clock} label="Due Revisions" value={dueRevisions.length} color={dueRevisions.length > 0 ? 'var(--accent-rose)' : 'var(--accent-emerald)'} sub="today" />
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Today's Plan */}
        <div className="lg:col-span-2 space-y-6">
          {/* Due Revisions */}
          {dueRevisions.length > 0 && (
            <div className="card p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <RefreshCw size={18} style={{ color: 'var(--accent-amber)' }} />
                  <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                    Due for Revision
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-xs font-bold" style={{ background: 'var(--accent-amber)' + '20', color: 'var(--accent-amber)' }}>
                    {dueRevisions.length}
                  </span>
                </div>
                <button onClick={() => navigate('/revisions')} className="text-xs flex items-center gap-1" style={{ color: 'var(--accent-blue)' }}>
                  View all <ChevronRight size={12} />
                </button>
              </div>
              <div className="space-y-2">
                {dueRevisions.slice(0, 4).map(rev => (
                  <div key={rev.id} className="flex items-center justify-between p-3 rounded-xl cursor-pointer"
                    style={{ background: 'var(--bg-secondary)' }}
                    onClick={() => navigate(`/test/${rev.topic_id}`)}>
                    <div>
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        {rev.topics?.title}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {rev.topics?.documents?.title} · Last: {rev.topics?.mastery_score || 0}% mastery
                      </p>
                    </div>
                    <button className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                      style={{ background: 'var(--accent-amber)' }}>
                      Revise
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Documents */}
          <div className="card p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BookOpen size={18} style={{ color: 'var(--accent-blue)' }} />
                <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1rem', color: 'var(--text-primary)' }}>
                  Recent Material
                </h2>
              </div>
              <button onClick={() => navigate('/library')} className="text-xs flex items-center gap-1" style={{ color: 'var(--accent-blue)' }}>
                Library <ChevronRight size={12} />
              </button>
            </div>
            {stats.docs.length === 0 ? (
              <div className="text-center py-10">
                <BookOpen size={36} style={{ color: 'var(--text-muted)', margin: '0 auto 12px' }} />
                <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>No documents yet</p>
                <p className="text-xs mt-1 mb-4" style={{ color: 'var(--text-muted)' }}>Upload your first PDF to get started</p>
                <button onClick={() => navigate('/library')} className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
                  style={{ background: 'var(--accent-blue)' }}>
                  Upload PDF
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {stats.docs.slice(0, 4).map(doc => (
                  <div key={doc.id} className="flex items-center gap-3 p-3 rounded-xl cursor-pointer card-hover"
                    style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}
                    onClick={() => navigate('/library')}>
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: 'var(--accent-blue)' + '20' }}>
                      <BookOpen size={16} style={{ color: 'var(--accent-blue)' }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{doc.title}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{doc.subject} · {doc.exam_type}</p>
                    </div>
                    <span className="text-xs px-2 py-1 rounded-full shrink-0"
                      style={{ background: statusColor(doc.status) + '20', color: statusColor(doc.status) }}>
                      {doc.status || 'uploaded'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Weak Zone */}
          {weakTopics.length > 0 && (
            <div className="card p-5">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle size={16} style={{ color: 'var(--accent-rose)' }} />
                <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                  Weak Zones
                </h2>
              </div>
              <div className="space-y-3">
                {weakTopics.map(r => (
                  <div key={r.topic_id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span style={{ color: 'var(--text-secondary)', maxWidth: 140, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {r.topics?.title || 'Topic'}
                      </span>
                    </div>
                    <MasteryBar score={r.score || 0} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quick Actions */}
          <div className="card p-5">
            <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: 14 }}>
              Quick Actions
            </h2>
            <div className="space-y-2">
              {[
                { label: 'Upload New Material', icon: BookOpen, color: 'var(--accent-blue)', to: '/library' },
                { label: 'View Analytics', icon: TrendingUp, color: 'var(--accent-violet)', to: '/analytics' },
                { label: 'Revision Queue', icon: Brain, color: 'var(--accent-emerald)', to: '/revisions' },
              ].map(a => (
                <button key={a.to} onClick={() => navigate(a.to)}
                  className="w-full flex items-center gap-3 p-3 rounded-xl text-sm font-medium transition-all card-hover"
                  style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
                  <a.icon size={16} style={{ color: a.color }} />
                  {a.label}
                  <ChevronRight size={14} className="ml-auto" style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function calculateStreak(results) {
  if (!results.length) return 0
  const dates = [...new Set(results.map(r => r.taken_at?.split('T')[0]))].sort().reverse()
  let streak = 0
  let current = new Date()
  for (const d of dates) {
    const diff = Math.floor((current - new Date(d)) / 86400000)
    if (diff <= 1) { streak++; current = new Date(d) }
    else break
  }
  return streak
}

function statusColor(status) {
  if (status === 'mastered') return 'var(--accent-emerald)'
  if (status === 'in_progress') return 'var(--accent-amber)'
  return 'var(--accent-blue)'
}

function PageSkeleton() {
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="shimmer h-8 w-64 rounded-xl mb-2" />
      <div className="shimmer h-4 w-48 rounded-lg mb-8" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[1,2,3,4].map(i => <div key={i} className="shimmer h-28 rounded-2xl" />)}
      </div>
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 shimmer h-72 rounded-2xl" />
        <div className="shimmer h-72 rounded-2xl" />
      </div>
    </div>
  )
}

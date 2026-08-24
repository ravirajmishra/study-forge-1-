import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts'
import { getDueRevisions, getAllRevisions } from '../lib/supabase'
import { RefreshCw, ChevronRight, Calendar, CheckCircle, Clock, AlertCircle, BookOpen } from 'lucide-react'
import { format, parseISO, isToday, isTomorrow, isPast, differenceInDays } from 'date-fns'

const badgeStyle = (due) => {
  if (isPast(parseISO(due)) || isToday(parseISO(due)))
    return { bg: 'var(--accent-rose)', text: 'Due Today' }
  if (isTomorrow(parseISO(due)))
    return { bg: 'var(--accent-amber)', text: 'Tomorrow' }
  const days = differenceInDays(parseISO(due), new Date())
  return { bg: 'var(--accent-blue)', text: `In ${days} days` }
}

const masteryColor = (s) => s >= 80 ? 'var(--accent-emerald)' : s >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)'

export default function RevisionQueue() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [due, setDue] = useState([])
  const [upcoming, setUpcoming] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('due')

  useEffect(() => { if (user) loadRevisions() }, [user])

  const loadRevisions = async () => {
    try {
      const [dueData, allData] = await Promise.all([
        getDueRevisions(user.id),
        getAllRevisions(user.id),
      ])
      setDue(dueData)
      const today = new Date().toISOString().split('T')[0]
      setUpcoming(allData.filter(r => r.next_revision_date > today).sort((a, b) =>
        new Date(a.next_revision_date) - new Date(b.next_revision_date)
      ))
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  const RevCard = ({ rev, showBadge = true }) => {
    const badge = badgeStyle(rev.next_revision_date)
    const mastery = rev.topics?.mastery_score || 0
    return (
      <div className="card p-4 flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
          style={{ background: masteryColor(mastery) + '18' }}>
          <BookOpen size={18} style={{ color: masteryColor(mastery) }} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)', fontFamily: 'DM Sans' }}>
            {rev.topics?.title}
          </p>
          <div className="flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {rev.topics?.documents?.subject}
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>·</span>
            <span className="text-xs font-semibold" style={{ color: masteryColor(mastery) }}>
              {mastery}% mastery
            </span>
            <span style={{ color: 'var(--text-muted)', fontSize: 10 }}>·</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Every {rev.interval_days}d
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {showBadge && (
            <span className="text-xs px-2.5 py-1 rounded-full font-semibold text-white"
              style={{ background: badge.bg }}>
              {badge.text}
            </span>
          )}
          {!showBadge && (
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {format(parseISO(rev.next_revision_date), 'MMM d')}
            </span>
          )}
          <button
            onClick={() => navigate(`/test/${rev.topic_id}`)}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
            style={{ background: 'var(--accent-blue)' }}>
            Revise
          </button>
        </div>
      </div>
    )
  }

  if (loading) return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="shimmer h-8 w-48 rounded-xl mb-6" />
      <div className="space-y-3">
        {[1,2,3,4].map(i => <div key={i} className="shimmer h-20 rounded-2xl" />)}
      </div>
    </div>
  )

  return (
    <div className="p-6 max-w-4xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="mb-8">
        <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.75rem', color: 'var(--text-primary)' }}>
          Revision Queue
        </h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
          Smart spaced repetition — your AI-scheduled revision plan
        </p>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { icon: AlertCircle, label: 'Due Today', value: due.length, color: due.length > 0 ? 'var(--accent-rose)' : 'var(--accent-emerald)' },
          { icon: Calendar, label: 'Upcoming', value: upcoming.length, color: 'var(--accent-blue)' },
          { icon: CheckCircle, label: 'Total Scheduled', value: due.length + upcoming.length, color: 'var(--accent-violet)' },
        ].map(({ icon: Icon, label, value, color }) => (
          <div key={label} className="card p-4 text-center">
            <Icon size={18} style={{ color, margin: '0 auto 8px' }} />
            <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.5rem', color: 'var(--text-primary)' }}>{value}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</div>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl mb-6" style={{ background: 'var(--bg-secondary)', width: 'fit-content' }}>
        {[['due', `Due (${due.length})`], ['upcoming', `Upcoming (${upcoming.length})`]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            className="px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: tab === id ? 'var(--bg-card)' : 'transparent',
              color: tab === id ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: tab === id ? 'var(--shadow)' : 'none',
            }}>
            {label}
          </button>
        ))}
      </div>

      {/* Due list */}
      {tab === 'due' && (
        <div className="space-y-3 animate-fade-in">
          {due.length === 0 ? (
            <div className="card p-14 text-center">
              <CheckCircle size={40} style={{ color: 'var(--accent-emerald)', margin: '0 auto 14px' }} />
              <h3 style={{ fontFamily: 'Syne', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
                All caught up!
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                No revisions due today. Great work keeping up with your schedule.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 px-1 mb-2">
                <AlertCircle size={14} style={{ color: 'var(--accent-rose)' }} />
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
                  {due.length} topic{due.length !== 1 ? 's' : ''} need revision today
                </p>
              </div>
              {due.map(rev => <RevCard key={rev.id} rev={rev} showBadge={true} />)}
            </>
          )}
        </div>
      )}

      {/* Upcoming list */}
      {tab === 'upcoming' && (
        <div className="space-y-3 animate-fade-in">
          {upcoming.length === 0 ? (
            <div className="card p-14 text-center">
              <Calendar size={40} style={{ color: 'var(--text-muted)', margin: '0 auto 14px' }} />
              <h3 style={{ fontFamily: 'Syne', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
                No upcoming revisions
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>
                Take tests on topics to schedule automatic revisions.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 px-1 mb-2">
                <Clock size={14} style={{ color: 'var(--accent-blue)' }} />
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', fontWeight: 500 }}>
                  {upcoming.length} revision{upcoming.length !== 1 ? 's' : ''} scheduled
                </p>
              </div>
              {/* Group by date */}
              {groupByDate(upcoming).map(({ dateLabel, items }) => (
                <div key={dateLabel}>
                  <p className="text-xs font-semibold px-1 mb-2 mt-4" style={{ color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {dateLabel}
                  </p>
                  <div className="space-y-2">
                    {items.map(rev => <RevCard key={rev.id} rev={rev} showBadge={false} />)}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {/* Spaced repetition info */}
      <div className="card p-5 mt-8" style={{ border: '1px solid rgba(89,144,255,0.2)', background: 'rgba(89,144,255,0.04)' }}>
        <div className="flex items-start gap-3">
          <RefreshCw size={16} style={{ color: 'var(--accent-blue)', marginTop: 2, flexShrink: 0 }} />
          <div>
            <p className="text-sm font-semibold" style={{ color: 'var(--accent-blue)', marginBottom: 4 }}>
              How Spaced Repetition Works
            </p>
            <p className="text-sm" style={{ color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              After each test, the next revision is scheduled based on your score.
              Score ≥90%: interval × 1.5 | Score 70–89%: normal interval | Score &lt;50%: revise in 1 day.
              Intervals follow: 1 → 3 → 7 → 14 → 30 days.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function groupByDate(revisions) {
  const groups = {}
  revisions.forEach(rev => {
    const d = rev.next_revision_date
    const label = isTomorrow(parseISO(d)) ? 'Tomorrow' : format(parseISO(d), 'EEEE, MMM d')
    if (!groups[label]) groups[label] = []
    groups[label].push(rev)
  })
  return Object.entries(groups).map(([dateLabel, items]) => ({ dateLabel, items }))
}

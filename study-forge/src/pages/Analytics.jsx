import { useState, useEffect } from 'react'
import { useAuth } from '../contexts'
import { getAllTestResults, getDocuments, getTopics } from '../lib/supabase'
import { predictRetention } from '../lib/aiService'
import {
  AreaChart, Area, BarChart, Bar, RadarChart, Radar, PolarGrid, PolarAngleAxis,
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, PieChart, Pie, Legend
} from 'recharts'
import { TrendingUp, Target, Brain, AlertTriangle, Clock, Zap, Award, BookOpen } from 'lucide-react'
import { format, subDays, parseISO } from 'date-fns'

// ─── Custom Tooltip ───────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="card p-3 text-sm" style={{ minWidth: 140, border: '1px solid var(--border)' }}>
      <p style={{ color: 'var(--text-muted)', marginBottom: 6, fontSize: 11 }}>{label}</p>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <div style={{ width: 8, height: 8, borderRadius: 99, background: p.color || p.fill }} />
          <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{p.name}: {p.value}{typeof p.value === 'number' && p.name?.toLowerCase().includes('score') ? '%' : ''}</span>
        </div>
      ))}
    </div>
  )
}

const COLORS = ['#5990ff', '#34d399', '#fbbf24', '#fb7185', '#a78bfa', '#38bdf8', '#f97316', '#84cc16']

export default function Analytics() {
  const { user } = useAuth()
  const [results, setResults] = useState([])
  const [docs, setDocs] = useState([])
  const [allTopics, setAllTopics] = useState([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')

  useEffect(() => { if (user) loadData() }, [user])

  const loadData = async () => {
    try {
      const [r, d] = await Promise.all([getAllTestResults(user.id), getDocuments(user.id)])
      setResults(r)
      setDocs(d)
      // Load all topics across docs
      const topicsAll = await Promise.all(d.map(doc => getTopics(doc.id)))
      setAllTopics(topicsAll.flat())
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  // ─── Derived data ──────────────────────────────────────────────────────────
  const avgScore = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0
  const sillyMistakesTotal = results.reduce((s, r) => s + (r.silly_mistakes || 0), 0)
  const masteredTopics = allTopics.filter(t => t.mastery_score >= 80).length
  const totalTopics = allTopics.length

  // Score over last 14 days
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = subDays(new Date(), 13 - i)
    const dateStr = format(d, 'yyyy-MM-dd')
    const dayResults = results.filter(r => r.taken_at?.split('T')[0] === dateStr)
    return {
      date: format(d, 'MMM d'),
      score: dayResults.length ? Math.round(dayResults.reduce((s, r) => s + r.score, 0) / dayResults.length) : null,
      tests: dayResults.length,
    }
  })

  // Topic mastery distribution
  const masteryBuckets = [
    { label: 'Mastered (80-100%)', value: allTopics.filter(t => t.mastery_score >= 80).length, color: '#34d399' },
    { label: 'Learning (50-79%)', value: allTopics.filter(t => t.mastery_score >= 50 && t.mastery_score < 80).length, color: '#fbbf24' },
    { label: 'Weak (1-49%)', value: allTopics.filter(t => t.mastery_score > 0 && t.mastery_score < 50).length, color: '#fb7185' },
    { label: 'Not Started', value: allTopics.filter(t => !t.mastery_score || t.mastery_score === 0).length, color: '#4a6080' },
  ].filter(b => b.value > 0)

  // Per-subject average
  const subjectMap = {}
  results.forEach(r => {
    const subj = r.topics?.documents?.subject || 'Unknown'
    if (!subjectMap[subj]) subjectMap[subj] = { scores: [], sillyMistakes: 0 }
    subjectMap[subj].scores.push(r.score)
    subjectMap[subj].sillyMistakes += r.silly_mistakes || 0
  })
  const subjectData = Object.entries(subjectMap).map(([subject, d]) => ({
    subject: subject.length > 12 ? subject.slice(0, 12) + '…' : subject,
    avgScore: Math.round(d.scores.reduce((s, v) => s + v, 0) / d.scores.length),
    sillyMistakes: d.sillyMistakes,
    tests: d.scores.length,
  }))

  // Tier distribution
  const tierMap = { tier1: 0, tier2: 0, tier3: 0 }
  results.forEach(r => { if (r.tier) tierMap[r.tier] = (tierMap[r.tier] || 0) + 1 })
  const tierData = [
    { name: 'Tier 1\nRecall', value: tierMap.tier1, color: '#5990ff' },
    { name: 'Tier 2\nUnderstanding', value: tierMap.tier2, color: '#fbbf24' },
    { name: 'Tier 3\nFeynman', value: tierMap.tier3, color: '#a78bfa' },
  ]

  // Top weak topics (lowest mastery with attempts)
  const weakTopics = allTopics
    .filter(t => t.mastery_score > 0 && t.mastery_score < 70)
    .sort((a, b) => a.mastery_score - b.mastery_score)
    .slice(0, 8)

  // Silly mistakes per topic
  const sillyByTopic = {}
  results.forEach(r => {
    if (r.silly_mistakes > 0) {
      const topicTitle = r.topics?.title || 'Unknown'
      sillyByTopic[topicTitle] = (sillyByTopic[topicTitle] || 0) + r.silly_mistakes
    }
  })
  const sillyData = Object.entries(sillyByTopic)
    .map(([topic, count]) => ({ topic: topic.length > 16 ? topic.slice(0, 16) + '…' : topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)

  // Retention prediction for top topics
  const retentionData = allTopics.slice(0, 6).map(t => {
    const topicResults = results.filter(r => r.topic_id === t.id)
    const pred = predictRetention(topicResults)
    return {
      topic: t.title.length > 14 ? t.title.slice(0, 14) + '…' : t.title,
      mastery: t.mastery_score || 0,
      retentionDays: pred?.predictedRetentionDays || 0,
      trend: pred?.trend || 0,
    }
  }).filter(d => d.mastery > 0)

  const TABS = ['overview', 'mastery', 'mistakes', 'retention']

  if (loading) return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="shimmer h-8 w-48 rounded-xl mb-6" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[1,2,3,4].map(i => <div key={i} className="shimmer h-24 rounded-2xl" />)}
      </div>
      <div className="shimmer h-80 rounded-2xl" />
    </div>
  )

  return (
    <div className="p-6 max-w-6xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="mb-8">
        <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.75rem', color: 'var(--text-primary)' }}>Analytics</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>
          Deep insights into your learning — {results.length} tests taken across {docs.length} documents
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: Target, label: 'Avg Score', value: `${avgScore}%`, color: '#5990ff', sub: `${results.length} tests` },
          { icon: Award, label: 'Mastered Topics', value: `${masteredTopics}/${totalTopics}`, color: '#34d399', sub: totalTopics ? `${Math.round(masteredTopics/totalTopics*100)}% complete` : 'no topics yet' },
          { icon: AlertTriangle, label: 'Silly Mistakes', value: sillyMistakesTotal, color: '#fbbf24', sub: 'total across all tests' },
          { icon: BookOpen, label: 'Documents', value: docs.length, color: '#a78bfa', sub: `${allTopics.length} topics` },
        ].map(({ icon: Icon, label, value, color, sub }) => (
          <div key={label} className="card p-5">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3" style={{ background: color + '18' }}>
              <Icon size={18} style={{ color }} />
            </div>
            <div style={{ fontFamily: 'Syne', fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>{value}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>{label}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 1 }}>{sub}</div>
          </div>
        ))}
      </div>

      {/* Tab navigation */}
      <div className="flex gap-1 p-1 rounded-xl mb-6" style={{ background: 'var(--bg-secondary)', width: 'fit-content' }}>
        {TABS.map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className="px-4 py-2 rounded-lg text-sm font-medium capitalize transition-all"
            style={{
              background: activeTab === tab ? 'var(--bg-card)' : 'transparent',
              color: activeTab === tab ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: activeTab === tab ? 'var(--shadow)' : 'none',
            }}>
            {tab}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW TAB ── */}
      {activeTab === 'overview' && (
        <div className="space-y-6 animate-fade-in">
          {/* Score over time */}
          <div className="card p-6">
            <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Score Trend — Last 14 Days</h3>
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Daily average test scores</p>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={last14}>
                <defs>
                  <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#5990ff" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#5990ff" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="score" name="Score" stroke="#5990ff" strokeWidth={2.5} fill="url(#scoreGrad)" connectNulls dot={{ fill: '#5990ff', r: 4 }} activeDot={{ r: 6 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {/* Subject performance */}
          {subjectData.length > 0 && (
            <div className="card p-6">
              <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Performance by Subject</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Average score per subject</p>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={subjectData} barCategoryGap="35%">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="subject" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="avgScore" name="Avg Score" radius={[6, 6, 0, 0]}>
                    {subjectData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Tier distribution */}
          {results.length > 0 && (
            <div className="grid md:grid-cols-2 gap-6">
              <div className="card p-6">
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Tests by Tier</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Distribution of test difficulty</p>
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={tierData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                      {tierData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend formatter={(v) => <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{v}</span>} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Top stats */}
              <div className="card p-6 flex flex-col justify-between">
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 16, color: 'var(--text-primary)' }}>Quick Insights</h3>
                <div className="space-y-4">
                  {[
                    { label: 'Best subject', value: subjectData.sort((a,b)=>b.avgScore-a.avgScore)[0]?.subject || '—', color: 'var(--accent-emerald)' },
                    { label: 'Needs attention', value: subjectData.sort((a,b)=>a.avgScore-b.avgScore)[0]?.subject || '—', color: 'var(--accent-rose)' },
                    { label: 'Total study sessions', value: results.length, color: 'var(--accent-blue)' },
                    { label: 'Topics mastered', value: `${masteredTopics} of ${totalTopics}`, color: 'var(--accent-violet)' },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'var(--bg-secondary)' }}>
                      <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{label}</span>
                      <span style={{ fontSize: 13, fontWeight: 700, color }}>{value}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── MASTERY TAB ── */}
      {activeTab === 'mastery' && (
        <div className="space-y-6 animate-fade-in">
          {/* Mastery distribution pie */}
          {masteryBuckets.length > 0 && (
            <div className="card p-6">
              <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Mastery Distribution</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>How many topics are in each mastery band</p>
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie data={masteryBuckets} cx="50%" cy="50%" outerRadius={100} dataKey="value" label={({ label, percent }) => `${label} (${(percent*100).toFixed(0)}%)`} labelLine={{ stroke: 'var(--text-muted)' }}>
                    {masteryBuckets.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip content={<CustomTooltip />} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Mastery bar for each topic */}
          {allTopics.filter(t => t.mastery_score > 0).length > 0 && (
            <div className="card p-6">
              <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Topic Mastery Map</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Mastery % for each studied topic</p>
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {allTopics.filter(t => t.mastery_score > 0).sort((a, b) => b.mastery_score - a.mastery_score).map(t => (
                  <div key={t.id}>
                    <div className="flex justify-between text-xs mb-1">
                      <span style={{ color: 'var(--text-secondary)', maxWidth: '70%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
                      <span style={{ color: masteryColor(t.mastery_score), fontWeight: 700 }}>{t.mastery_score}%</span>
                    </div>
                    <div style={{ height: 7, borderRadius: 99, background: 'var(--bg-secondary)', overflow: 'hidden' }}>
                      <div style={{ width: `${t.mastery_score}%`, height: '100%', borderRadius: 99, background: masteryColor(t.mastery_score), transition: 'width 1s ease' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Weak zone spotlight */}
          {weakTopics.length > 0 && (
            <div className="card p-6">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle size={16} style={{ color: 'var(--accent-rose)' }} />
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, color: 'var(--text-primary)' }}>Weak Zone Spotlight</h3>
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={weakTopics.map(t => ({ topic: t.title.length > 12 ? t.title.slice(0,12)+'…' : t.title, mastery: t.mastery_score }))} layout="vertical" barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="topic" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} width={90} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="mastery" name="Mastery" radius={[0, 6, 6, 0]}>
                    {weakTopics.map((_, i) => <Cell key={i} fill="#fb7185" />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ── MISTAKES TAB ── */}
      {activeTab === 'mistakes' && (
        <div className="space-y-6 animate-fade-in">
          <div className="grid md:grid-cols-3 gap-4 mb-2">
            {[
              { label: 'Total Silly Mistakes', value: sillyMistakesTotal, color: 'var(--accent-amber)', icon: AlertTriangle },
              { label: 'Tests With Mistakes', value: results.filter(r => r.silly_mistakes > 0).length, color: 'var(--accent-rose)', icon: Zap },
              { label: 'Clean Tests (0 mistakes)', value: results.filter(r => r.silly_mistakes === 0).length, color: 'var(--accent-emerald)', icon: Award },
            ].map(({ label, value, color, icon: Icon }) => (
              <div key={label} className="card p-5 flex items-center gap-4">
                <div style={{ width: 40, height: 40, borderRadius: 12, background: color + '18', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon size={18} style={{ color }} />
                </div>
                <div>
                  <div style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.5rem', color: 'var(--text-primary)' }}>{value}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</div>
                </div>
              </div>
            ))}
          </div>

          {sillyData.length > 0 ? (
            <div className="card p-6">
              <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Silly Mistakes by Topic</h3>
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Topics where careless errors occur most — review these carefully</p>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={sillyData} barCategoryGap="35%">
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="topic" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="count" name="Silly Mistakes" radius={[6, 6, 0, 0]} fill="#fbbf24">
                    {sillyData.map((_, i) => <Cell key={i} fill={i === 0 ? '#fb7185' : i <= 2 ? '#fbbf24' : '#5990ff'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div className="mt-4 p-4 rounded-xl" style={{ background: 'var(--accent-amber)' + '10', border: '1px solid ' + 'var(--accent-amber)' + '25' }}>
                <p className="text-sm font-semibold" style={{ color: 'var(--accent-amber)' }}>💡 Pro Tip</p>
                <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Silly mistakes usually happen when you rush or skip reading the full question. For your top mistake topics, slow down and re-read before answering.
                </p>
              </div>
            </div>
          ) : (
            <div className="card p-12 text-center">
              <Award size={40} style={{ color: 'var(--accent-emerald)', margin: '0 auto 12px' }} />
              <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>No silly mistakes tracked yet!</p>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>Take tests to start tracking careless errors.</p>
            </div>
          )}
        </div>
      )}

      {/* ── RETENTION TAB ── */}
      {activeTab === 'retention' && (
        <div className="space-y-6 animate-fade-in">
          {retentionData.length > 0 ? (
            <>
              <div className="card p-6">
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Predicted Retention by Topic</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>
                  How many days you're predicted to retain each topic (based on Ebbinghaus forgetting curve)
                </p>
                <ResponsiveContainer width="100%" height={250}>
                  <BarChart data={retentionData} barCategoryGap="35%">
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                    <XAxis dataKey="topic" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} label={{ value: 'Days', angle: -90, position: 'insideLeft', style: { fill: 'var(--text-muted)', fontSize: 11 } }} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar dataKey="retentionDays" name="Retention Days" radius={[6, 6, 0, 0]}>
                      {retentionData.map((d, i) => (
                        <Cell key={i} fill={d.retentionDays >= 14 ? '#34d399' : d.retentionDays >= 7 ? '#fbbf24' : '#fb7185'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {/* Radar: mastery vs retention */}
              <div className="card p-6">
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 4, color: 'var(--text-primary)' }}>Mastery vs Retention Balance</h3>
                <p style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 20 }}>Ideal: high mastery AND high retention</p>
                <ResponsiveContainer width="100%" height={280}>
                  <RadarChart data={retentionData}>
                    <PolarGrid stroke="var(--border)" />
                    <PolarAngleAxis dataKey="topic" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <Radar name="Mastery %" dataKey="mastery" stroke="#5990ff" fill="#5990ff" fillOpacity={0.25} strokeWidth={2} />
                    <Radar name="Retention (days×3)" dataKey="retentionDays" stroke="#34d399" fill="#34d399" fillOpacity={0.2} strokeWidth={2} />
                    <Legend formatter={v => <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{v}</span>} />
                    <Tooltip content={<CustomTooltip />} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Retention tips */}
              <div className="card p-6">
                <h3 style={{ fontFamily: 'Syne', fontWeight: 700, marginBottom: 14, color: 'var(--text-primary)' }}>How to Improve Retention</h3>
                <div className="grid md:grid-cols-2 gap-3">
                  {[
                    { tip: 'Revise within 24 hours of first study', color: '#5990ff' },
                    { tip: 'Use the Feynman technique (Tier 3 tests)', color: '#a78bfa' },
                    { tip: 'Space your revisions: 1, 3, 7, 14, 30 days', color: '#34d399' },
                    { tip: 'Focus on weak topics first, not strong ones', color: '#fbbf24' },
                    { tip: 'Avoid marathon sessions — 45 min max', color: '#fb7185' },
                    { tip: 'Sleep after studying — memory consolidates overnight', color: '#38bdf8' },
                  ].map(({ tip, color }) => (
                    <div key={tip} className="flex items-start gap-3 p-3 rounded-xl" style={{ background: 'var(--bg-secondary)' }}>
                      <div style={{ width: 8, height: 8, borderRadius: 99, background: color, marginTop: 5, shrink: 0 }} />
                      <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{tip}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="card p-12 text-center">
              <Clock size={40} style={{ color: 'var(--text-muted)', margin: '0 auto 12px' }} />
              <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>No retention data yet</p>
              <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>Take tests on multiple topics to see your retention predictions.</p>
            </div>
          )}
        </div>
      )}

      {results.length === 0 && !loading && (
        <div className="card p-16 text-center mt-6">
          <TrendingUp size={44} style={{ color: 'var(--text-muted)', margin: '0 auto 16px' }} />
          <h3 style={{ fontFamily: 'Syne', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>No data yet</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 14 }}>Upload material and take tests to see your analytics here.</p>
        </div>
      )}
    </div>
  )
}

const masteryColor = (s) => s >= 80 ? '#34d399' : s >= 50 ? '#fbbf24' : '#fb7185'

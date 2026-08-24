import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth, useSettings } from '../contexts'
import { getTopicById, getDocuments } from '../lib/supabase'
import { summarizeTopic, practiceChat } from '../lib/aiService'
import { findChunkForTopic } from '../lib/pdfParser'
import { BookOpen, Send, ChevronRight, AlertTriangle, Lightbulb, List, MessageSquare, Loader2, ArrowLeft, FlaskConical } from 'lucide-react'
import toast from 'react-hot-toast'

export default function StudyMode() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()

  const [topic, setTopic] = useState(null)
  const [chunk, setChunk] = useState(null)
  const [summaryData, setSummaryData] = useState(null)
  const [loadingSummary, setLoadingSummary] = useState(false)
  const [activeTab, setActiveTab] = useState('summary') // summary | keypoints | chat
  const [messages, setMessages] = useState([])
  const [inputMsg, setInputMsg] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const chatEndRef = useRef(null)

  useEffect(() => { if (topicId) loadTopic() }, [topicId])
  useEffect(() => { chatEndRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const loadTopic = async () => {
    try {
      const t = await getTopicById(topicId)
      setTopic(t)
      const doc = await getDocuments(user.id).then(docs => docs.find(d => d.id === t.document_id))
      if (doc?.chunks_json) {
        const chunks = JSON.parse(doc.chunks_json)
        const best = findChunkForTopic(chunks, { pageStart: t.page_start, keywords: t.keywords, title: t.title })
        setChunk(best)
      }
    } catch (e) { toast.error('Failed to load topic'); navigate('/library') }
  }

  const generateSummary = async () => {
    if (!chunk) return toast.error('Source content not found')
    if (!settings.geminiApiKey && settings.provider === 'gemini') return toast.error('Add Gemini API key in Settings')
    setLoadingSummary(true)
    try {
      const data = await summarizeTopic(settings, chunk, {
        title: topic.title,
        examType: topic.documents?.exam_type,
        subject: topic.documents?.subject,
      })
      setSummaryData(data)
    } catch (e) { toast.error(e.message || 'Summary generation failed') }
    finally { setLoadingSummary(false) }
  }

  const sendMessage = async () => {
    if (!inputMsg.trim()) return
    if (!chunk) return toast.error('Source content not available')
    const userMsg = { role: 'user', content: inputMsg }
    setMessages(m => [...m, userMsg])
    setInputMsg('')
    setChatLoading(true)
    try {
      const reply = await practiceChat(settings, [...messages, userMsg], chunk, { title: topic?.title })
      setMessages(m => [...m, { role: 'assistant', content: reply }])
    } catch (e) {
      toast.error(e.message || 'Chat failed')
      setMessages(m => [...m, { role: 'assistant', content: 'Sorry, I encountered an error. Please try again.' }])
    } finally { setChatLoading(false) }
  }

  if (!topic) return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="shimmer h-8 w-48 rounded-xl mb-4" />
      <div className="shimmer h-64 rounded-2xl" />
    </div>
  )

  const tabs = [
    { id: 'summary', label: 'Summary', icon: BookOpen },
    { id: 'keypoints', label: 'Key Points', icon: List },
    { id: 'chat', label: 'Ask Tutor', icon: MessageSquare },
  ]

  return (
    <div className="p-6 max-w-4xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="flex items-start gap-4 mb-6">
        <button onClick={() => navigate('/library')} className="mt-1 p-1.5 rounded-lg" style={{ color: 'var(--text-muted)' }}>
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-medium px-2 py-0.5 rounded" style={{ background: 'var(--accent-blue)' + '20', color: 'var(--accent-blue)' }}>
              {topic.documents?.subject}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>·</span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{topic.documents?.exam_type}</span>
            {topic.page_start && <span className="text-xs" style={{ color: 'var(--text-muted)' }}>· Pages {topic.page_start}–{topic.page_end}</span>}
          </div>
          <h1 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.5rem', color: 'var(--text-primary)' }}>{topic.title}</h1>
          <p className="text-sm mt-1" style={{ color: 'var(--text-muted)' }}>{topic.documents?.title}</p>
        </div>
        <button onClick={() => navigate(`/test/${topicId}`)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold"
          style={{ background: 'var(--accent-emerald)', color: 'white', shrink: 0 }}>
          <FlaskConical size={15} /> Take Test
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl mb-6" style={{ background: 'var(--bg-secondary)', width: 'fit-content' }}>
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} onClick={() => setActiveTab(id)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all"
            style={{
              background: activeTab === id ? 'var(--bg-card)' : 'transparent',
              color: activeTab === id ? 'var(--text-primary)' : 'var(--text-muted)',
              boxShadow: activeTab === id ? 'var(--shadow)' : 'none',
            }}>
            <Icon size={14} />{label}
          </button>
        ))}
      </div>

      {/* Summary tab */}
      {activeTab === 'summary' && (
        <div className="animate-fade-in">
          {!summaryData ? (
            <div className="card p-10 text-center">
              <BookOpen size={40} style={{ color: 'var(--accent-blue)', margin: '0 auto 16px' }} />
              <h3 style={{ fontFamily: 'Syne', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>
                Ready to generate your summary?
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 24, maxWidth: 360, margin: '0 auto 24px' }}>
                AI will create a grounded summary using only your source material. Every point will be cited to its page.
              </p>
              <button onClick={generateSummary} disabled={loadingSummary}
                className="px-6 py-2.5 rounded-xl text-white font-semibold text-sm flex items-center gap-2 mx-auto"
                style={{ background: 'var(--accent-blue)' }}>
                {loadingSummary ? <><Loader2 size={15} className="animate-spin" /> Generating...</> : <><Lightbulb size={15} /> Generate Summary</>}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Confidence badge */}
              <div className="flex items-center gap-2">
                {summaryData.confidence !== 'high' && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs"
                    style={{ background: 'var(--accent-amber)' + '15', border: '1px solid var(--accent-amber)' + '30', color: 'var(--accent-amber)' }}>
                    <AlertTriangle size={12} /> Confidence: {summaryData.confidence} — verify with source
                  </div>
                )}
              </div>

              {/* Summary text */}
              <div className="card p-6">
                <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Summary</h3>
                <p style={{ color: 'var(--text-primary)', lineHeight: 1.8, fontSize: 15 }}>{summaryData.summary}</p>
              </div>

              {/* Definitions */}
              {summaryData.definitions?.length > 0 && (
                <div className="card p-6">
                  <h3 className="text-sm font-semibold mb-3" style={{ color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Key Definitions</h3>
                  <div className="space-y-3">
                    {summaryData.definitions.map((d, i) => (
                      <div key={i} className="p-3 rounded-xl" style={{ background: 'var(--bg-secondary)' }}>
                        <span className="font-semibold text-sm" style={{ color: 'var(--accent-blue)' }}>{d.term}: </span>
                        <span className="text-sm" style={{ color: 'var(--text-secondary)' }}>{d.definition}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Warnings */}
              {summaryData.warnings?.length > 0 && (
                <div className="p-4 rounded-xl flex items-start gap-3"
                  style={{ background: 'var(--accent-amber)' + '10', border: '1px solid var(--accent-amber)' + '25' }}>
                  <AlertTriangle size={15} style={{ color: 'var(--accent-amber)', marginTop: 2, shrink: 0 }} />
                  <div>
                    <p className="text-sm font-semibold mb-1" style={{ color: 'var(--accent-amber)' }}>Unclear sections in source:</p>
                    {summaryData.warnings.map((w, i) => <p key={i} className="text-xs" style={{ color: 'var(--text-secondary)' }}>{w}</p>)}
                  </div>
                </div>
              )}

              <div className="flex gap-3">
                <button onClick={generateSummary} className="px-4 py-2 rounded-lg text-xs font-medium"
                  style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                  Regenerate
                </button>
                <button onClick={() => navigate(`/test/${topicId}`)}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold text-white"
                  style={{ background: 'var(--accent-emerald)' }}>
                  I'm ready for the test <ChevronRight size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Key Points tab */}
      {activeTab === 'keypoints' && (
        <div className="animate-fade-in">
          {!summaryData ? (
            <div className="card p-10 text-center">
              <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 16 }}>Generate a summary first to see key points</p>
              <button onClick={() => setActiveTab('summary')} className="px-4 py-2 rounded-lg text-sm font-medium" style={{ background: 'var(--accent-blue)', color: 'white' }}>
                Go to Summary
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {summaryData.keyPoints?.map((kp, i) => (
                <div key={i} className="card p-5 flex items-start gap-4">
                  <div className="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0"
                    style={{ background: importanceColor(kp.importance) + '20', color: importanceColor(kp.importance) }}>
                    {i + 1}
                  </div>
                  <div className="flex-1">
                    <p style={{ color: 'var(--text-primary)', fontSize: 14, lineHeight: 1.7 }}>{kp.point}</p>
                    <p className="text-xs mt-1.5" style={{ color: 'var(--text-muted)' }}>
                      📄 Page {kp.sourcePage} · <span style={{ color: importanceColor(kp.importance) }}>{kp.importance} importance</span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Chat tab */}
      {activeTab === 'chat' && (
        <div className="animate-fade-in">
          <div className="card flex flex-col" style={{ height: 480 }}>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.length === 0 && (
                <div className="text-center py-12">
                  <MessageSquare size={32} style={{ color: 'var(--text-muted)', margin: '0 auto 12px' }} />
                  <p style={{ color: 'var(--text-secondary)', fontSize: 14, fontWeight: 500 }}>Ask anything about this topic</p>
                  <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 4 }}>Answers are grounded to your source material</p>
                  <div className="flex flex-wrap gap-2 justify-center mt-5">
                    {['Explain the main concept', 'What are the key formulas?', 'Give me an example', 'What should I remember?'].map(q => (
                      <button key={q} onClick={() => setInputMsg(q)}
                        className="px-3 py-1.5 rounded-full text-xs"
                        style={{ background: 'var(--bg-secondary)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className="max-w-xs md:max-w-md px-4 py-3 rounded-2xl text-sm leading-relaxed"
                    style={{
                      background: m.role === 'user' ? 'var(--accent-blue)' : 'var(--bg-secondary)',
                      color: m.role === 'user' ? 'white' : 'var(--text-primary)',
                      borderRadius: m.role === 'user' ? '16px 16px 4px 16px' : '4px 16px 16px 16px',
                    }}>
                    {m.content}
                  </div>
                </div>
              ))}
              {chatLoading && (
                <div className="flex justify-start">
                  <div className="px-4 py-3 rounded-2xl flex items-center gap-2" style={{ background: 'var(--bg-secondary)', borderRadius: '4px 16px 16px 16px' }}>
                    <Loader2 size={14} className="animate-spin" style={{ color: 'var(--text-muted)' }} />
                    <span className="text-sm" style={{ color: 'var(--text-muted)' }}>Thinking...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
            <div className="p-4 flex gap-3" style={{ borderTop: '1px solid var(--border)' }}>
              <input value={inputMsg} onChange={e => setInputMsg(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                placeholder="Ask about this topic..."
                style={{ flex: 1, padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontFamily: 'DM Sans', fontSize: 14, outline: 'none' }}
              />
              <button onClick={sendMessage} disabled={chatLoading || !inputMsg.trim()}
                className="px-4 py-2.5 rounded-xl text-white flex items-center gap-1.5 text-sm font-medium"
                style={{ background: 'var(--accent-blue)', opacity: (!inputMsg.trim() || chatLoading) ? 0.5 : 1 }}>
                <Send size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

const importanceColor = (imp) => imp === 'high' ? 'var(--accent-rose)' : imp === 'medium' ? 'var(--accent-amber)' : 'var(--accent-emerald)'

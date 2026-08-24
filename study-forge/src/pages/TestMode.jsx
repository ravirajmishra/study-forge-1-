import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth, useSettings } from '../contexts'
import { getTopicById, getDocuments, getQuestions, saveQuestions, saveTestResult, updateTopic, saveRevision } from '../lib/supabase'
import { generateQuestions, evaluateAnswer, getNextRevisionInterval } from '../lib/aiService'
import { findChunkForTopic } from '../lib/pdfParser'
import { CheckCircle, XCircle, AlertCircle, ChevronRight, Loader2, ArrowLeft, Brain, Target, Zap, RotateCcw } from 'lucide-react'
import toast from 'react-hot-toast'
import { addDays, format } from 'date-fns'

const TIER_CONFIG = {
  tier1: { label: 'Tier 1', subtitle: 'Recall', color: 'var(--accent-blue)', desc: 'MCQ & True/False — quick recognition' },
  tier2: { label: 'Tier 2', subtitle: 'Understanding', color: 'var(--accent-amber)', desc: 'Short answer — explain concepts' },
  tier3: { label: 'Tier 3', subtitle: 'Feynman', color: 'var(--accent-violet)', desc: 'Teach it back — deep mastery' },
}

export default function TestMode() {
  const { topicId } = useParams()
  const { user } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()

  const [topic, setTopic] = useState(null)
  const [chunk, setChunk] = useState(null)
  const [phase, setPhase] = useState('select') // select | loading | testing | result
  const [currentTier, setCurrentTier] = useState('tier1')
  const [questions, setQuestions] = useState([])
  const [qIndex, setQIndex] = useState(0)
  const [answers, setAnswers] = useState([]) // { question, userAnswer, evaluation }
  const [currentAnswer, setCurrentAnswer] = useState('')
  const [selectedOption, setSelectedOption] = useState(null)
  const [evaluating, setEvaluating] = useState(false)
  const [evaluation, setEvaluation] = useState(null)
  const [testScore, setTestScore] = useState(0)

  useEffect(() => { loadTopic() }, [topicId])

  const loadTopic = async () => {
    try {
      const t = await getTopicById(topicId)
      setTopic(t)
      const docs = await getDocuments(user.id)
      const doc = docs.find(d => d.id === t.document_id)
      if (doc?.chunks_json) {
        const chunks = JSON.parse(doc.chunks_json)
        const best = findChunkForTopic(chunks, { pageStart: t.page_start, keywords: t.keywords, title: t.title })
        setChunk(best)
      }
    } catch { toast.error('Failed to load topic') }
  }

  const startTier = async (tier) => {
    if (!settings.geminiApiKey && settings.provider === 'gemini') return toast.error('Add Gemini API key in Settings')
    if (!chunk) return toast.error('Source content not found')
    setCurrentTier(tier)
    setPhase('loading')
    setAnswers([])
    setQIndex(0)
    setEvaluation(null)
    setCurrentAnswer('')
    setSelectedOption(null)
    try {
      // Check existing questions first
      const existing = await getQuestions(topicId, tier)
      let qs = existing
      if (!qs || qs.length === 0) {
        qs = await generateQuestions(settings, chunk, {
          title: topic.title,
          examType: topic.documents?.exam_type,
          subject: topic.documents?.subject,
        }, tier)
        if (qs.length > 0) {
          await saveQuestions(qs.map(q => ({ ...q, topic_id: topicId, tier })))
        }
      }
      if (qs.length === 0) throw new Error('Could not generate questions from source material')
      setQuestions(qs)
      setPhase('testing')
    } catch (e) {
      toast.error(e.message || 'Failed to generate questions')
      setPhase('select')
    }
  }

  const submitAnswer = async () => {
    const q = questions[qIndex]
    const userAns = q.type === 'mcq' || q.type === 'truefalse' ? selectedOption : currentAnswer
    if (!userAns?.trim()) return toast.error('Please provide an answer')

    setEvaluating(true)
    try {
      let eval_
      if (q.type === 'mcq' || q.type === 'truefalse') {
        const correct = userAns === q.correctAnswer || userAns?.toLowerCase() === q.correctAnswer?.toLowerCase()
        eval_ = {
          score: correct ? 100 : 0,
          correct,
          grade: correct ? 'A' : 'F',
          feedback: correct ? 'Correct!' : `Incorrect. The correct answer is: ${q.correctAnswer}`,
          correctExplanation: q.explanation,
          sillyMistake: !correct && userAns !== null,
          sillyMistakeDetail: !correct ? 'Check the key distinction carefully.' : '',
          improvementTip: q.commonMistakes || '',
          retentionStrategy: '',
        }
      } else {
        eval_ = await evaluateAnswer(settings, q, userAns, chunk)
      }

      const answerEntry = { question: q, userAnswer: userAns, evaluation: eval_ }
      const newAnswers = [...answers, answerEntry]
      setAnswers(newAnswers)
      setEvaluation(eval_)

      // Auto-advance for MCQ after short delay
      if (q.type === 'mcq' || q.type === 'truefalse') {
        setTimeout(() => advanceQuestion(newAnswers), 1500)
      }
    } catch (e) {
      toast.error(e.message || 'Evaluation failed')
    } finally {
      setEvaluating(false)
    }
  }

  const advanceQuestion = async (currentAnswers) => {
    const ans = currentAnswers || answers
    if (qIndex < questions.length - 1) {
      setQIndex(i => i + 1)
      setCurrentAnswer('')
      setSelectedOption(null)
      setEvaluation(null)
    } else {
      // Calculate final score
      const totalScore = Math.round(ans.reduce((s, a) => s + (a.evaluation?.score || 0), 0) / ans.length)
      setTestScore(totalScore)
      await saveResult(totalScore, ans)
      setPhase('result')
    }
  }

  const saveResult = async (score, ans) => {
    try {
      const sillyMistakes = ans.filter(a => a.evaluation?.sillyMistake).length
      const resultData = {
        user_id: user.id, topic_id: topicId, tier: currentTier, score,
        silly_mistakes: sillyMistakes,
        answers_json: JSON.stringify(ans.map(a => ({ q: a.question.question, answer: a.userAnswer, score: a.evaluation?.score, feedback: a.evaluation?.feedback }))),
        taken_at: new Date().toISOString(),
      }
      await saveTestResult(resultData)

      // Update topic mastery
      const newMastery = Math.round((topic.mastery_score || 0) * 0.3 + score * 0.7)
      await updateTopic(topicId, { mastery_score: newMastery, status: newMastery >= 80 ? 'mastered' : 'in_progress' })

      // Schedule next revision
      const attemptCount = 1
      const interval = getNextRevisionInterval(score, attemptCount)
      const nextDate = format(addDays(new Date(), interval), 'yyyy-MM-dd')
      await saveRevision({ user_id: user.id, topic_id: topicId, next_revision_date: nextDate, interval_days: interval, attempt_number: attemptCount })
    } catch (e) { console.error('Save result failed:', e) }
  }

  if (!topic) return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="shimmer h-8 w-48 rounded-xl mb-4" />
      <div className="shimmer h-64 rounded-2xl" />
    </div>
  )

  return (
    <div className="p-6 max-w-3xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={() => phase === 'testing' ? setPhase('select') : navigate(`/study/${topicId}`)} className="p-1.5 rounded-lg" style={{ color: 'var(--text-muted)' }}>
          <ArrowLeft size={18} />
        </button>
        <div>
          <h1 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.4rem', color: 'var(--text-primary)' }}>Test: {topic.title}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>{topic.documents?.subject} · {topic.documents?.exam_type}</p>
        </div>
      </div>

      {/* Tier Selection */}
      {phase === 'select' && (
        <div className="space-y-4 animate-fade-in">
          <p style={{ color: 'var(--text-secondary)', fontSize: 14, marginBottom: 20 }}>
            Choose your test tier. Start with Tier 1 and progress as you build confidence.
          </p>
          {Object.entries(TIER_CONFIG).map(([tier, config]) => (
            <div key={tier} className="card card-hover p-6 cursor-pointer flex items-center gap-5"
              onClick={() => startTier(tier)}>
              <div className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
                style={{ background: config.color + '15' }}>
                {tier === 'tier1' ? <Zap size={22} style={{ color: config.color }} /> :
                  tier === 'tier2' ? <Target size={22} style={{ color: config.color }} /> :
                    <Brain size={22} style={{ color: config.color }} />}
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-1">
                  <span style={{ fontFamily: 'Syne', fontWeight: 700, color: 'var(--text-primary)', fontSize: '1rem' }}>{config.label}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full font-semibold"
                    style={{ background: config.color + '15', color: config.color }}>
                    {config.subtitle}
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{config.desc}</p>
              </div>
              <ChevronRight size={18} style={{ color: 'var(--text-muted)' }} />
            </div>
          ))}
        </div>
      )}

      {/* Loading */}
      {phase === 'loading' && (
        <div className="card p-16 text-center animate-fade-in">
          <Loader2 size={36} className="animate-spin mx-auto mb-4" style={{ color: 'var(--accent-blue)' }} />
          <p style={{ color: 'var(--text-primary)', fontWeight: 600 }}>Generating questions...</p>
          <p style={{ color: 'var(--text-muted)', fontSize: 13, marginTop: 6 }}>Grounded to your source material</p>
        </div>
      )}

      {/* Testing phase */}
      {phase === 'testing' && questions.length > 0 && (
        <div className="animate-fade-in">
          {/* Progress */}
          <div className="flex items-center justify-between mb-2">
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Question {qIndex + 1} of {questions.length}</span>
            <span style={{ fontSize: 13, color: TIER_CONFIG[currentTier].color, fontWeight: 600 }}>{TIER_CONFIG[currentTier].label} — {TIER_CONFIG[currentTier].subtitle}</span>
          </div>
          <div style={{ height: 4, borderRadius: 99, background: 'var(--bg-secondary)', marginBottom: 24 }}>
            <div style={{ width: `${((qIndex + 1) / questions.length) * 100}%`, height: '100%', borderRadius: 99, background: TIER_CONFIG[currentTier].color, transition: 'width 0.3s ease' }} />
          </div>

          <div className="card p-6 mb-4">
            {/* Source citation */}
            {questions[qIndex]?.sourcePage && (
              <div className="flex items-center gap-1.5 mb-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                <AlertCircle size={11} /> Source: Page {questions[qIndex].sourcePage}
              </div>
            )}
            <p style={{ color: 'var(--text-primary)', fontSize: '1rem', fontWeight: 500, lineHeight: 1.6, marginBottom: 20 }}>
              {questions[qIndex]?.question}
            </p>

            {/* MCQ Options */}
            {(questions[qIndex]?.type === 'mcq') && (
              <div className="space-y-2">
                {questions[qIndex].options?.map((opt, i) => {
                  const letter = opt.split(')')[0].trim()
                  const isSelected = selectedOption === opt
                  const isCorrect = evaluation && opt === questions[qIndex].correctAnswer
                  const isWrong = evaluation && isSelected && !isCorrect
                  return (
                    <button key={i} onClick={() => !evaluation && setSelectedOption(opt)}
                      className="w-full text-left p-4 rounded-xl text-sm transition-all"
                      style={{
                        border: `1.5px solid ${isCorrect ? 'var(--accent-emerald)' : isWrong ? 'var(--accent-rose)' : isSelected ? 'var(--accent-blue)' : 'var(--border)'}`,
                        background: isCorrect ? 'var(--accent-emerald)' + '12' : isWrong ? 'var(--accent-rose)' + '12' : isSelected ? 'var(--accent-blue)' + '10' : 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                        cursor: evaluation ? 'default' : 'pointer',
                      }}>
                      {opt}
                    </button>
                  )
                })}
              </div>
            )}

            {/* True/False */}
            {questions[qIndex]?.type === 'truefalse' && (
              <div className="flex gap-3">
                {['True', 'False'].map(opt => {
                  const isSelected = selectedOption === opt
                  const isCorrect = evaluation && opt.toLowerCase() === questions[qIndex].correctAnswer?.toLowerCase()
                  const isWrong = evaluation && isSelected && !isCorrect
                  return (
                    <button key={opt} onClick={() => !evaluation && setSelectedOption(opt)}
                      className="flex-1 py-4 rounded-xl text-sm font-semibold transition-all"
                      style={{
                        border: `1.5px solid ${isCorrect ? 'var(--accent-emerald)' : isWrong ? 'var(--accent-rose)' : isSelected ? 'var(--accent-blue)' : 'var(--border)'}`,
                        background: isCorrect ? 'var(--accent-emerald)' + '12' : isWrong ? 'var(--accent-rose)' + '12' : isSelected ? 'var(--accent-blue)' + '10' : 'var(--bg-secondary)',
                        color: 'var(--text-primary)',
                      }}>
                      {opt}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Short/Feynman text answer */}
            {(questions[qIndex]?.type === 'shortanswer' || questions[qIndex]?.type === 'feynman') && (
              <div>
                <p className="text-xs mb-2" style={{ color: 'var(--text-muted)' }}>
                  {questions[qIndex]?.type === 'feynman' ? '💡 Explain this as if teaching someone — use your own words' : 'Write your answer in 2-4 sentences'}
                </p>
                <textarea value={currentAnswer} onChange={e => setCurrentAnswer(e.target.value)}
                  disabled={!!evaluation}
                  rows={questions[qIndex]?.type === 'feynman' ? 6 : 4}
                  placeholder={questions[qIndex]?.type === 'feynman' ? 'Explain the concept in your own words...' : 'Write your answer...'}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1.5px solid var(--border)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontFamily: 'DM Sans', fontSize: 14, resize: 'vertical', outline: 'none' }}
                />
              </div>
            )}
          </div>

          {/* Evaluation result */}
          {evaluation && (
            <div className="card p-5 mb-4 animate-fade-in"
              style={{ border: `1.5px solid ${evaluation.correct || evaluation.score >= 70 ? 'var(--accent-emerald)' : evaluation.score >= 40 ? 'var(--accent-amber)' : 'var(--accent-rose)'}30` }}>
              <div className="flex items-center gap-3 mb-3">
                {evaluation.score >= 70 ? <CheckCircle size={18} style={{ color: 'var(--accent-emerald)' }} /> : evaluation.score >= 40 ? <AlertCircle size={18} style={{ color: 'var(--accent-amber)' }} /> : <XCircle size={18} style={{ color: 'var(--accent-rose)' }} />}
                <span style={{ fontWeight: 700, fontSize: '1rem', color: evaluation.score >= 70 ? 'var(--accent-emerald)' : evaluation.score >= 40 ? 'var(--accent-amber)' : 'var(--accent-rose)' }}>
                  {evaluation.score}/100 · Grade {evaluation.grade}
                </span>
                {evaluation.sillyMistake && (
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'var(--accent-amber)' + '20', color: 'var(--accent-amber)', fontWeight: 600 }}>
                    ⚠️ Silly Mistake
                  </span>
                )}
              </div>
              <p className="text-sm mb-2" style={{ color: 'var(--text-primary)', lineHeight: 1.6 }}>{evaluation.feedback}</p>
              {evaluation.correctExplanation && (
                <div className="p-3 rounded-lg mb-2" style={{ background: 'var(--bg-secondary)' }}>
                  <p className="text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>CORRECT EXPLANATION</p>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>{evaluation.correctExplanation}</p>
                </div>
              )}
              {evaluation.improvementTip && (
                <p className="text-xs" style={{ color: 'var(--accent-blue)' }}>💡 Tip: {evaluation.improvementTip}</p>
              )}
              {evaluation.retentionStrategy && (
                <p className="text-xs mt-1" style={{ color: 'var(--accent-violet)' }}>🧠 Memory: {evaluation.retentionStrategy}</p>
              )}
            </div>
          )}

          {/* Action buttons */}
          {!evaluation && (
            <button onClick={submitAnswer} disabled={evaluating || (!selectedOption && !currentAnswer.trim())}
              className="w-full py-3 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2"
              style={{ background: 'var(--accent-blue)', opacity: evaluating ? 0.7 : 1 }}>
              {evaluating ? <><Loader2 size={15} className="animate-spin" /> Evaluating...</> : 'Submit Answer'}
            </button>
          )}

          {evaluation && (questions[qIndex]?.type === 'shortanswer' || questions[qIndex]?.type === 'feynman') && (
            <button onClick={() => advanceQuestion()}
              className="w-full py-3 rounded-xl text-white font-semibold text-sm"
              style={{ background: 'var(--accent-blue)' }}>
              {qIndex < questions.length - 1 ? 'Next Question →' : 'View Results'}
            </button>
          )}
        </div>
      )}

      {/* Result phase */}
      {phase === 'result' && (
        <div className="animate-fade-in">
          <div className="card p-8 text-center mb-6">
            <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ background: scoreColor(testScore) + '20', border: `3px solid ${scoreColor(testScore)}` }}>
              <span style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.5rem', color: scoreColor(testScore) }}>{testScore}%</span>
            </div>
            <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.4rem', color: 'var(--text-primary)', marginBottom: 8 }}>
              {testScore >= 80 ? '🎉 Excellent!' : testScore >= 60 ? '👍 Good Job!' : testScore >= 40 ? '📚 Keep Studying' : '💪 Need More Practice'}
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              {TIER_CONFIG[currentTier].label} · {questions.length} questions · {answers.filter(a => a.evaluation?.sillyMistake).length} silly mistakes
            </p>
          </div>

          {/* Per-question breakdown */}
          <div className="card p-5 mb-4">
            <h3 style={{ fontFamily: 'Syne', fontWeight: 600, fontSize: '0.95rem', color: 'var(--text-primary)', marginBottom: 14 }}>Question Breakdown</h3>
            <div className="space-y-3">
              {answers.map((a, i) => (
                <div key={i} className="flex items-start gap-3 p-3 rounded-xl" style={{ background: 'var(--bg-secondary)' }}>
                  <div className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-white text-xs font-bold"
                    style={{ background: scoreColor(a.evaluation?.score || 0) }}>
                    {i + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>{a.question.question}</p>
                    <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>{a.evaluation?.feedback?.slice(0, 80)}...</p>
                  </div>
                  <span style={{ color: scoreColor(a.evaluation?.score || 0), fontWeight: 700, fontSize: 13, shrink: 0 }}>{a.evaluation?.score || 0}%</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-3">
            <button onClick={() => { setPhase('select'); setAnswers([]); setEvaluation(null) }}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold"
              style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}>
              <RotateCcw size={14} /> Retry Test
            </button>
            <button onClick={() => navigate('/analytics')}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white"
              style={{ background: 'var(--accent-blue)' }}>
              View Analytics →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const scoreColor = (s) => s >= 80 ? 'var(--accent-emerald)' : s >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)'

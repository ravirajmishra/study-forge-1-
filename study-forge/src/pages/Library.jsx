import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDropzone } from 'react-dropzone'
import { useAuth, useSettings } from '../contexts'
import { saveDocument, getDocuments, saveTopics, getTopics, deleteDocument } from '../lib/supabase'
import { extractPagesFromPDF, chunkPages, chunkPlainText, getPDFMetadata } from '../lib/pdfParser'
import { extractTopics } from '../lib/aiService'
import { Upload, FileText, BookOpen, ChevronRight, Trash2, Plus, X, AlertCircle, Loader2 } from 'lucide-react'
import toast from 'react-hot-toast'

const SUBJECTS = ['Physics', 'Chemistry', 'Biology', 'Mathematics', 'History', 'Geography', 'Polity', 'Economics', 'English', 'Science', 'Social Studies', 'Computer Science', 'Other']
const EXAM_TYPES = ['UPSC', 'NEET', 'JEE', 'GATE', 'CAT', 'Class 10', 'Class 12', 'College', 'General Learning']

export default function Library() {
  const { user } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadStatus, setUploadStatus] = useState('')
  const [showUpload, setShowUpload] = useState(false)
  const [textInput, setTextInput] = useState('')
  const [inputMode, setInputMode] = useState('pdf') // 'pdf' | 'text'
  const [meta, setMeta] = useState({ title: '', subject: 'Physics', examType: 'NEET' })
  const [selectedFile, setSelectedFile] = useState(null)
  const [expandedDoc, setExpandedDoc] = useState(null)
  const [docTopics, setDocTopics] = useState({})

  useEffect(() => {
    if (user) loadDocs()
  }, [user])

  const loadDocs = async () => {
    try {
      const data = await getDocuments(user.id)
      setDocs(data)
    } catch (e) { toast.error('Failed to load library') }
    finally { setLoading(false) }
  }

  const onDrop = useCallback(async (files) => {
    const file = files[0]
    if (!file) return
    setSelectedFile(file)
    try {
      const pdfMeta = await getPDFMetadata(file)
      setMeta(m => ({ ...m, title: pdfMeta.title || file.name.replace('.pdf', '') }))
    } catch {}
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: { 'application/pdf': ['.pdf'] }, maxFiles: 1
  })

  const handleUpload = async () => {
    if (!settings.geminiApiKey && settings.provider === 'gemini') {
      return toast.error('Please add your Gemini API key in Settings first.')
    }
    if (inputMode === 'pdf' && !selectedFile) return toast.error('Please select a PDF first')
    if (inputMode === 'text' && textInput.trim().length < 100) return toast.error('Text too short (min 100 chars)')
    if (!meta.title.trim()) return toast.error('Please enter a title')

    setUploading(true)
    setUploadProgress(0)
    try {
      let chunks = []
      let totalPages = 0

      if (inputMode === 'pdf') {
        setUploadStatus('Extracting text from PDF...')
        const pages = await extractPagesFromPDF(selectedFile, p => setUploadProgress(Math.floor(p * 0.4)))
        totalPages = pages.length
        chunks = chunkPages(pages)
      } else {
        chunks = chunkPlainText(textInput)
        totalPages = chunks.length
      }

      setUploadProgress(45)
      setUploadStatus('Saving document...')

      const doc = await saveDocument(user.id, {
        title: meta.title,
        subject: meta.subject,
        exam_type: meta.examType,
        total_pages: totalPages,
        total_chunks: chunks.length,
        chunks_json: JSON.stringify(chunks),
        status: 'processing',
        source_type: inputMode,
      })

      setUploadProgress(55)
      setUploadStatus('Identifying topics with AI...')

      const topics = await extractTopics(settings, chunks, {
        title: meta.title,
        subject: meta.subject,
        examType: meta.examType,
      })

      setUploadProgress(80)
      setUploadStatus('Saving topics...')

      if (topics.length > 0) {
        await saveTopics(topics.map((t, i) => ({
          document_id: doc.id,
          title: t.title,
          page_start: t.pageStart || null,
          page_end: t.pageEnd || null,
          keywords: t.keywords || [],
          estimated_difficulty: t.estimatedDifficulty || 'medium',
          order_index: i,
          status: 'not_started',
          mastery_score: 0,
        })))
      }

      // Mark doc as ready
      setUploadProgress(100)
      setUploadStatus('Done!')
      toast.success(`"${meta.title}" uploaded with ${topics.length} topics!`)
      setShowUpload(false)
      setSelectedFile(null)
      setTextInput('')
      setMeta({ title: '', subject: 'Physics', examType: 'NEET' })
      loadDocs()
    } catch (e) {
      toast.error(e.message || 'Upload failed')
    } finally {
      setUploading(false)
      setUploadProgress(0)
      setUploadStatus('')
    }
  }

  const loadTopics = async (docId) => {
    if (docTopics[docId]) return
    try {
      const topics = await getTopics(docId)
      setDocTopics(t => ({ ...t, [docId]: topics }))
    } catch {}
  }

  const handleExpandDoc = (docId) => {
    if (expandedDoc === docId) { setExpandedDoc(null); return }
    setExpandedDoc(docId)
    loadTopics(docId)
  }

  const handleDelete = async (docId, title) => {
    if (!confirm(`Delete "${title}"? This cannot be undone.`)) return
    try {
      await deleteDocument(docId)
      setDocs(d => d.filter(doc => doc.id !== docId))
      toast.success('Document deleted')
    } catch { toast.error('Delete failed') }
  }

  const inputStyle = {
    width: '100%', padding: '9px 13px', borderRadius: 10,
    border: '1px solid var(--border)', background: 'var(--bg-secondary)',
    color: 'var(--text-primary)', fontFamily: 'DM Sans', fontSize: 13, outline: 'none',
  }

  return (
    <div className="p-6 max-w-5xl mx-auto animate-fade-in">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 style={{ fontFamily: 'Syne', fontWeight: 800, fontSize: '1.75rem', color: 'var(--text-primary)' }}>My Library</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginTop: 4 }}>{docs.length} document{docs.length !== 1 ? 's' : ''} uploaded</p>
        </div>
        <button onClick={() => setShowUpload(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-white"
          style={{ background: 'var(--accent-blue)' }}>
          <Plus size={16} /> Upload Material
        </button>
      </div>

      {/* Upload Modal */}
      {showUpload && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.6)' }}>
          <div className="card w-full max-w-lg p-6 animate-slide-up" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="flex items-center justify-between mb-5">
              <h2 style={{ fontFamily: 'Syne', fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-primary)' }}>Upload Study Material</h2>
              <button onClick={() => !uploading && setShowUpload(false)}>
                <X size={18} style={{ color: 'var(--text-muted)' }} />
              </button>
            </div>

            {/* Input mode toggle */}
            <div className="flex gap-2 mb-4 p-1 rounded-xl" style={{ background: 'var(--bg-secondary)' }}>
              {['pdf', 'text'].map(m => (
                <button key={m} onClick={() => setInputMode(m)}
                  className="flex-1 py-2 rounded-lg text-sm font-medium capitalize transition-all"
                  style={{ background: inputMode === m ? 'var(--bg-card)' : 'transparent', color: inputMode === m ? 'var(--text-primary)' : 'var(--text-muted)', boxShadow: inputMode === m ? 'var(--shadow)' : 'none' }}>
                  {m === 'pdf' ? '📄 PDF Upload' : '📝 Paste Text'}
                </button>
              ))}
            </div>

            {/* PDF dropzone */}
            {inputMode === 'pdf' && (
              <div {...getRootProps()} className="rounded-xl p-6 text-center mb-4 cursor-pointer transition-all"
                style={{ border: `2px dashed ${isDragActive ? 'var(--accent-blue)' : 'var(--border)'}`, background: isDragActive ? 'rgba(89,144,255,0.05)' : 'var(--bg-secondary)' }}>
                <input {...getInputProps()} />
                {selectedFile ? (
                  <div className="flex items-center gap-3 justify-center">
                    <FileText size={24} style={{ color: 'var(--accent-blue)' }} />
                    <div className="text-left">
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>{selectedFile.name}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{(selectedFile.size / 1024 / 1024).toFixed(1)} MB</p>
                    </div>
                    <button onClick={(e) => { e.stopPropagation(); setSelectedFile(null) }} className="ml-2">
                      <X size={14} style={{ color: 'var(--text-muted)' }} />
                    </button>
                  </div>
                ) : (
                  <>
                    <Upload size={28} style={{ color: 'var(--accent-blue)', margin: '0 auto 8px' }} />
                    <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                      {isDragActive ? 'Drop PDF here...' : 'Drag & drop PDF or click to browse'}
                    </p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>NCERT, coaching material, textbooks</p>
                  </>
                )}
              </div>
            )}

            {/* Text input */}
            {inputMode === 'text' && (
              <textarea value={textInput} onChange={e => setTextInput(e.target.value)} rows={6}
                placeholder="Paste your study notes, chapter content, or any text here..."
                style={{ ...inputStyle, resize: 'vertical', marginBottom: 16 }} />
            )}

            {/* Metadata */}
            <div className="space-y-3 mb-5">
              <div>
                <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>Title *</label>
                <input style={inputStyle} placeholder="e.g. NCERT Biology Class 12" value={meta.title} onChange={e => setMeta(m => ({ ...m, title: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>Subject</label>
                  <select style={inputStyle} value={meta.subject} onChange={e => setMeta(m => ({ ...m, subject: e.target.value }))}>
                    {SUBJECTS.map(s => <option key={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-secondary)', display: 'block', marginBottom: 5 }}>Exam Type</label>
                  <select style={inputStyle} value={meta.examType} onChange={e => setMeta(m => ({ ...m, examType: e.target.value }))}>
                    {EXAM_TYPES.map(e => <option key={e}>{e}</option>)}
                  </select>
                </div>
              </div>
            </div>

            {/* Progress */}
            {uploading && (
              <div className="mb-4">
                <div className="flex justify-between text-xs mb-1.5">
                  <span style={{ color: 'var(--text-secondary)' }}>{uploadStatus}</span>
                  <span style={{ color: 'var(--accent-blue)' }}>{uploadProgress}%</span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: 'var(--bg-secondary)' }}>
                  <div style={{ width: `${uploadProgress}%`, height: '100%', borderRadius: 99, background: 'var(--accent-blue)', transition: 'width 0.3s ease' }} />
                </div>
              </div>
            )}

            <button onClick={handleUpload} disabled={uploading}
              className="w-full py-2.5 rounded-xl text-white font-semibold text-sm flex items-center justify-center gap-2"
              style={{ background: uploading ? 'var(--text-muted)' : 'var(--accent-blue)', cursor: uploading ? 'not-allowed' : 'pointer' }}>
              {uploading ? <><Loader2 size={15} className="animate-spin" /> Processing...</> : <><Upload size={15} /> Upload & Extract Topics</>}
            </button>
          </div>
        </div>
      )}

      {/* Document list */}
      {loading ? (
        <div className="space-y-4">{[1,2,3].map(i => <div key={i} className="shimmer h-20 rounded-2xl" />)}</div>
      ) : docs.length === 0 ? (
        <div className="card p-16 text-center">
          <BookOpen size={48} style={{ color: 'var(--text-muted)', margin: '0 auto 16px' }} />
          <h3 style={{ fontFamily: 'Syne', fontWeight: 600, color: 'var(--text-primary)', marginBottom: 8 }}>No documents yet</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: 14, marginBottom: 20 }}>Upload your first PDF to start studying</p>
          <button onClick={() => setShowUpload(true)} className="px-5 py-2.5 rounded-xl text-white font-semibold text-sm" style={{ background: 'var(--accent-blue)' }}>
            Upload Material
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {docs.map(doc => (
            <div key={doc.id} className="card overflow-hidden">
              <div className="flex items-center gap-4 p-4 cursor-pointer" onClick={() => handleExpandDoc(doc.id)}>
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-blue)' + '20' }}>
                  <FileText size={18} style={{ color: 'var(--accent-blue)' }} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate" style={{ color: 'var(--text-primary)', fontFamily: 'DM Sans' }}>{doc.title}</p>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {doc.subject} · {doc.exam_type} · {doc.total_pages} pages · {doc.total_chunks} chunks
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs px-2.5 py-1 rounded-full font-medium" style={{ background: statusColor(doc.status) + '20', color: statusColor(doc.status) }}>
                    {doc.status || 'ready'}
                  </span>
                  <button onClick={(e) => { e.stopPropagation(); handleDelete(doc.id, doc.title) }}
                    className="p-1.5 rounded-lg" style={{ color: 'var(--accent-rose)' }}>
                    <Trash2 size={14} />
                  </button>
                  <ChevronRight size={16} style={{ color: 'var(--text-muted)', transform: expandedDoc === doc.id ? 'rotate(90deg)' : 'none', transition: 'transform 0.2s' }} />
                </div>
              </div>

              {/* Topics list */}
              {expandedDoc === doc.id && (
                <div style={{ borderTop: '1px solid var(--border)', padding: '16px' }}>
                  {!docTopics[doc.id] ? (
                    <div className="flex items-center gap-2 py-2" style={{ color: 'var(--text-muted)' }}>
                      <Loader2 size={14} className="animate-spin" /> Loading topics...
                    </div>
                  ) : docTopics[doc.id].length === 0 ? (
                    <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No topics found. Try re-uploading.</p>
                  ) : (
                    <div className="space-y-2">
                      <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                        {docTopics[doc.id].length} Topics
                      </p>
                      {docTopics[doc.id].map(topic => (
                        <div key={topic.id} className="flex items-center gap-3 p-3 rounded-xl cursor-pointer card-hover"
                          style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border)' }}>
                          <div className="flex-1 min-w-0" onClick={() => navigate(`/study/${topic.id}`)}>
                            <p className="text-sm font-medium truncate" style={{ color: 'var(--text-primary)' }}>{topic.title}</p>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                                {topic.page_start ? `Pages ${topic.page_start}–${topic.page_end}` : 'All pages'}
                              </span>
                              <span className="text-xs px-1.5 py-0.5 rounded" style={{ background: diffColor(topic.estimated_difficulty) + '20', color: diffColor(topic.estimated_difficulty) }}>
                                {topic.estimated_difficulty}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div style={{ textAlign: 'right' }}>
                              <p className="text-sm font-bold" style={{ color: masteryColor(topic.mastery_score) }}>{topic.mastery_score || 0}%</p>
                              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>mastery</p>
                            </div>
                            <button onClick={() => navigate(`/study/${topic.id}`)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-white"
                              style={{ background: 'var(--accent-blue)' }}>Study</button>
                            <button onClick={() => navigate(`/test/${topic.id}`)}
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold"
                              style={{ background: 'var(--accent-emerald)' + '20', color: 'var(--accent-emerald)' }}>Test</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

const statusColor = (s) => s === 'mastered' ? 'var(--accent-emerald)' : s === 'in_progress' ? 'var(--accent-amber)' : 'var(--accent-blue)'
const diffColor = (d) => d === 'hard' ? 'var(--accent-rose)' : d === 'medium' ? 'var(--accent-amber)' : 'var(--accent-emerald)'
const masteryColor = (s) => s >= 80 ? 'var(--accent-emerald)' : s >= 50 ? 'var(--accent-amber)' : 'var(--accent-rose)'

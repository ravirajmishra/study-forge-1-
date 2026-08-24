import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || ''
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const supabase = createClient(supabaseUrl, supabaseKey)

// ─── Auth helpers ───────────────────────────────────────────────────────────
export const signUp = (email, password, meta) =>
  supabase.auth.signUp({ email, password, options: { data: meta } })

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password })

export const signOut = () => supabase.auth.signOut()

export const getUser = () => supabase.auth.getUser()

// ─── Documents ──────────────────────────────────────────────────────────────
export const saveDocument = async (userId, doc) => {
  const { data, error } = await supabase
    .from('documents')
    .insert({ user_id: userId, ...doc })
    .select()
    .single()
  if (error) throw error
  return data
}

export const getDocuments = async (userId) => {
  const { data, error } = await supabase
    .from('documents')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

export const deleteDocument = async (docId) => {
  const { error } = await supabase.from('documents').delete().eq('id', docId)
  if (error) throw error
}

// ─── Topics ─────────────────────────────────────────────────────────────────
export const saveTopics = async (topics) => {
  const { data, error } = await supabase.from('topics').insert(topics).select()
  if (error) throw error
  return data
}

export const getTopics = async (documentId) => {
  const { data, error } = await supabase
    .from('topics')
    .select('*')
    .eq('document_id', documentId)
    .order('order_index', { ascending: true })
  if (error) throw error
  return data
}

export const updateTopic = async (topicId, updates) => {
  const { data, error } = await supabase
    .from('topics')
    .update(updates)
    .eq('id', topicId)
    .select()
    .single()
  if (error) throw error
  return data
}

export const getTopicById = async (topicId) => {
  const { data, error } = await supabase
    .from('topics')
    .select('*, documents(title, subject, exam_type)')
    .eq('id', topicId)
    .single()
  if (error) throw error
  return data
}

// ─── Questions ──────────────────────────────────────────────────────────────
export const saveQuestions = async (questions) => {
  const { data, error } = await supabase.from('questions').insert(questions).select()
  if (error) throw error
  return data
}

export const getQuestions = async (topicId, tier) => {
  let query = supabase.from('questions').select('*').eq('topic_id', topicId)
  if (tier) query = query.eq('tier', tier)
  const { data, error } = await query
  if (error) throw error
  return data
}

// ─── Test Results ────────────────────────────────────────────────────────────
export const saveTestResult = async (result) => {
  const { data, error } = await supabase.from('test_results').insert(result).select().single()
  if (error) throw error
  return data
}

export const getTestResults = async (userId, topicId) => {
  let query = supabase
    .from('test_results')
    .select('*')
    .eq('user_id', userId)
    .order('taken_at', { ascending: false })
  if (topicId) query = query.eq('topic_id', topicId)
  const { data, error } = await query
  if (error) throw error
  return data
}

export const getAllTestResults = async (userId) => {
  const { data, error } = await supabase
    .from('test_results')
    .select('*, topics(title, document_id, documents(subject, exam_type))')
    .eq('user_id', userId)
    .order('taken_at', { ascending: false })
  if (error) throw error
  return data
}

// ─── Revision Schedule ───────────────────────────────────────────────────────
export const saveRevision = async (rev) => {
  const { data, error } = await supabase
    .from('revision_schedule')
    .upsert(rev, { onConflict: 'topic_id,user_id' })
    .select()
    .single()
  if (error) throw error
  return data
}

export const getDueRevisions = async (userId) => {
  const today = new Date().toISOString().split('T')[0]
  const { data, error } = await supabase
    .from('revision_schedule')
    .select('*, topics(title, mastery_score, document_id, documents(title, subject))')
    .eq('user_id', userId)
    .lte('next_revision_date', today)
    .order('next_revision_date', { ascending: true })
  if (error) throw error
  return data
}

export const getAllRevisions = async (userId) => {
  const { data, error } = await supabase
    .from('revision_schedule')
    .select('*, topics(title, mastery_score, document_id, documents(title, subject))')
    .eq('user_id', userId)
    .order('next_revision_date', { ascending: true })
  if (error) throw error
  return data
}

// ─── Analytics helpers ───────────────────────────────────────────────────────
export const getUserStats = async (userId) => {
  const [docs, results, revisions] = await Promise.all([
    getDocuments(userId),
    getAllTestResults(userId),
    getAllRevisions(userId),
  ])
  return { docs, results, revisions }
}

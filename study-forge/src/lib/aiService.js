// ─── AI Service ─────────────────────────────────────────────────────────────
// Supports: Gemini API (primary) + Ollama (local fallback)
// All prompts use strict grounding to prevent hallucination

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/models'
const OLLAMA_BASE = 'http://localhost:11434/api'

// ─── Provider detection ──────────────────────────────────────────────────────
export const detectOllama = async () => {
  try {
    const res = await fetch(`${OLLAMA_BASE}/tags`, { signal: AbortSignal.timeout(2000) })
    if (!res.ok) return { available: false, models: [] }
    const data = await res.json()
    return { available: true, models: data.models?.map(m => m.name) || [] }
  } catch {
    return { available: false, models: [] }
  }
}

// ─── Core prompt builder (anti-hallucination) ────────────────────────────────
const buildGroundedSystemPrompt = (task) => `
You are StudyForge AI, a precise study assistant. Your ONLY job is: ${task}.

STRICT ANTI-HALLUCINATION RULES — follow every rule without exception:
1. Use ONLY information explicitly stated in the provided source text.
2. NEVER add facts, explanations, or examples from outside the source text.
3. NEVER fabricate quotes, statistics, or data not in the source.
4. If information is insufficient or unclear in the source, say so explicitly.
5. Every point you make must be directly traceable to the source text.
6. All question answers MUST exist verbatim or inferably in the source text.
7. Output ONLY valid JSON — no markdown fences, no extra commentary.
`.trim()

// ─── Gemini call ─────────────────────────────────────────────────────────────
const callGemini = async (apiKey, prompt, systemPrompt, temperature = 0.2) => {
  const model = 'gemini-1.5-flash'
  const url = `${GEMINI_BASE}/${model}:generateContent?key=${apiKey}`
  const body = {
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature, topP: 0.8, maxOutputTokens: 2048 },
  }
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error?.message || `Gemini error ${res.status}`)
  }
  const data = await res.json()
  return data.candidates?.[0]?.content?.parts?.[0]?.text || ''
}

// ─── Ollama call ─────────────────────────────────────────────────────────────
const callOllama = async (model, prompt, systemPrompt) => {
  const res = await fetch(`${OLLAMA_BASE}/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt: `${systemPrompt}\n\n${prompt}`,
      stream: false,
      options: { temperature: 0.2, top_p: 0.8 },
    }),
  })
  if (!res.ok) throw new Error(`Ollama error ${res.status}`)
  const data = await res.json()
  return data.response || ''
}

// ─── Unified AI call ─────────────────────────────────────────────────────────
const callAI = async (settings, prompt, systemPrompt, temperature = 0.2) => {
  const { provider, geminiApiKey, ollamaModel } = settings

  if (provider === 'gemini' && geminiApiKey) {
    return await callGemini(geminiApiKey, prompt, systemPrompt, temperature)
  }
  if (provider === 'ollama' && ollamaModel) {
    return await callOllama(ollamaModel, prompt, systemPrompt)
  }
  throw new Error('No AI provider configured. Please set up in Settings.')
}

// ─── Safe JSON parse ─────────────────────────────────────────────────────────
const safeParseJSON = (text) => {
  const cleaned = text
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim()
  return JSON.parse(cleaned)
}

// ─── 1. Extract Topics from chunk ────────────────────────────────────────────
export const extractTopics = async (settings, chunks, documentMeta) => {
  const systemPrompt = buildGroundedSystemPrompt(
    'identify and list distinct study topics from the provided text'
  )

  // Process a sample of chunks for topic detection
  const sampleText = chunks
    .slice(0, Math.min(chunks.length, 10))
    .map(c => `[Page ${c.pageStart}-${c.pageEnd}]\n${c.text}`)
    .join('\n\n---\n\n')

  const prompt = `
SOURCE TEXT (from "${documentMeta.title}"):
${sampleText}

Extract all distinct topics/chapters/sections from this text.
Return ONLY this JSON (no markdown):
{
  "topics": [
    {
      "title": "exact topic name from text",
      "pageStart": <number>,
      "pageEnd": <number>,
      "estimatedDifficulty": "easy|medium|hard",
      "keywords": ["keyword1", "keyword2"]
    }
  ]
}
Topics must come only from the text above. Do not invent topics.`

  const raw = await callAI(settings, prompt, systemPrompt)
  const parsed = safeParseJSON(raw)
  return parsed.topics || []
}

// ─── 2. Summarize a topic chunk ───────────────────────────────────────────────
export const summarizeTopic = async (settings, chunk, topicMeta) => {
  const systemPrompt = buildGroundedSystemPrompt(
    `create a clear, concise study summary of the provided text for exam preparation (${topicMeta.examType || 'general'})`
  )

  const prompt = `
TOPIC: "${topicMeta.title}"
SOURCE PAGES: ${chunk.pageStart}–${chunk.pageEnd}
EXAM CONTEXT: ${topicMeta.examType || 'General'}
SUBJECT: ${topicMeta.subject || 'General'}

SOURCE TEXT:
${chunk.text}

Create a study summary. Return ONLY this JSON:
{
  "summary": "2-4 paragraph summary using only information from the source text",
  "keyPoints": [
    {
      "point": "concise key point",
      "sourcePage": <page number where this is found>,
      "importance": "high|medium|low"
    }
  ],
  "definitions": [
    { "term": "term from text", "definition": "definition exactly as in text" }
  ],
  "confidence": "high|medium|low",
  "warnings": ["any unclear or ambiguous sections"]
}`

  const raw = await callAI(settings, prompt, systemPrompt)
  return safeParseJSON(raw)
}

// ─── 3. Generate questions (grounded + validated) ────────────────────────────
export const generateQuestions = async (settings, chunk, topicMeta, tier) => {
  const systemPrompt = buildGroundedSystemPrompt(
    `generate ${tier} study questions that test understanding of ONLY the provided source text`
  )

  const tierConfig = {
    tier1: { count: 5, types: 'MCQ and True/False', desc: 'recall and recognition' },
    tier2: { count: 3, types: 'short answer (2-4 sentences)', desc: 'understanding and explanation' },
    tier3: { count: 2, types: 'open-ended explanation (Feynman technique)', desc: 'deep understanding and application' },
  }
  const config = tierConfig[tier] || tierConfig.tier1

  const prompt = `
TOPIC: "${topicMeta.title}"
SOURCE PAGES: ${chunk.pageStart}–${chunk.pageEnd}
TIER: ${tier} (${config.desc})
EXAM TYPE: ${topicMeta.examType || 'General'}

SOURCE TEXT:
${chunk.text}

Generate ${config.count} ${config.types} questions based STRICTLY on the source text above.
Each answer MUST be findable in the source text. 

Return ONLY this JSON:
{
  "questions": [
    {
      "type": "mcq|truefalse|shortanswer|feynman",
      "question": "question text",
      "options": ["A) ...", "B) ...", "C) ...", "D) ..."],
      "correctAnswer": "exact correct answer",
      "explanation": "why this is correct, referencing the source text",
      "sourcePage": <page number>,
      "sourceExcerpt": "brief quote or paraphrase from text that supports answer",
      "difficulty": "easy|medium|hard",
      "commonMistakes": "what students typically get wrong about this"
    }
  ],
  "validated": true
}`

  const raw = await callAI(settings, prompt, systemPrompt)
  const parsed = safeParseJSON(raw)

  // Validation pass — filter questions that lack source evidence
  const validated = (parsed.questions || []).filter(
    q => q.sourceExcerpt && q.correctAnswer && q.explanation
  )
  return validated
}

// ─── 4. Evaluate open-ended answer ───────────────────────────────────────────
export const evaluateAnswer = async (settings, question, userAnswer, chunk) => {
  const systemPrompt = buildGroundedSystemPrompt(
    'evaluate a student answer against the source text and the model answer'
  )

  const prompt = `
QUESTION: "${question.question}"
CORRECT ANSWER / KEY POINTS: "${question.correctAnswer}"
SOURCE TEXT EXCERPT: "${question.sourceExcerpt}"
STUDENT'S ANSWER: "${userAnswer}"

Evaluate the student's answer strictly against the correct answer and source text.
Return ONLY this JSON:
{
  "score": <0-100>,
  "grade": "A|B|C|D|F",
  "correct": <true|false>,
  "feedback": "detailed feedback explaining what was right and what was missed",
  "sillyMistake": <true|false>,
  "sillyMistakeDetail": "if it was a silly/careless mistake, describe what it was",
  "misconception": "any wrong concept the student holds based on their answer",
  "correctExplanation": "the correct explanation from the source text",
  "improvementTip": "specific tip to remember this better",
  "retentionStrategy": "memory technique for this specific content (acronym, analogy, story, etc.)"
}`

  const raw = await callAI(settings, prompt, systemPrompt, 0.1)
  return safeParseJSON(raw)
}

// ─── 5. Practice chat (topic Q&A) ────────────────────────────────────────────
export const practiceChat = async (settings, messages, chunk, topicMeta) => {
  const systemPrompt = buildGroundedSystemPrompt(
    `answer study questions about "${topicMeta.title}" using only the source text provided`
  )

  const contextualPrompt = `
SOURCE TEXT FOR "${topicMeta.title}" (Pages ${chunk.pageStart}-${chunk.pageEnd}):
${chunk.text}

CONVERSATION:
${messages.map(m => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.content}`).join('\n')}

Respond as a helpful tutor using ONLY the source text above.
If the question cannot be answered from the source, say: "This isn't covered in your current material — refer to [topic area]."
Keep response concise and educational. Plain text, no JSON needed.`

  return await callAI(settings, contextualPrompt, systemPrompt, 0.4)
}

// ─── 6. Calculate retention time prediction ──────────────────────────────────
export const predictRetention = (testResults) => {
  if (!testResults || testResults.length < 2) return null

  const scores = testResults
    .sort((a, b) => new Date(a.taken_at) - new Date(b.taken_at))
    .map(r => ({ score: r.score, date: new Date(r.taken_at), daysSinceFirst: 0 }))

  const firstDate = scores[0].date
  scores.forEach(s => {
    s.daysSinceFirst = Math.floor((s.date - firstDate) / (1000 * 60 * 60 * 24))
  })

  const latest = scores[scores.length - 1].score
  const trend = scores.length >= 2
    ? scores[scores.length - 1].score - scores[scores.length - 2].score
    : 0

  // Ebbinghaus forgetting curve approximation
  const retentionDays = latest >= 80 ? 14 : latest >= 60 ? 7 : latest >= 40 ? 3 : 1

  return {
    currentScore: latest,
    trend,
    predictedRetentionDays: retentionDays,
    nextRevisionDate: new Date(Date.now() + retentionDays * 86400000).toISOString().split('T')[0],
    improving: trend > 0,
  }
}

// ─── 7. Compute spaced repetition interval ───────────────────────────────────
export const getNextRevisionInterval = (score, attemptNumber) => {
  // Modified SM-2 algorithm
  const base = [1, 3, 7, 14, 30]
  const idx = Math.min(attemptNumber - 1, base.length - 1)
  let interval = base[idx]
  if (score >= 90) interval = Math.floor(interval * 1.5)
  else if (score < 50) interval = 1
  else if (score < 70) interval = Math.max(1, Math.floor(interval * 0.7))
  return interval
}

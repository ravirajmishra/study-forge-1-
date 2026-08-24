// PDF Parser — page-indexed chunking for anti-hallucination
// Uses PDF.js to extract text with exact page tracking

let pdfjsLib = null

const loadPDFJS = async () => {
  if (pdfjsLib) return pdfjsLib
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString()
  pdfjsLib = pdfjs
  return pdfjsLib
}

// ─── Extract text per page ────────────────────────────────────────────────────
export const extractPagesFromPDF = async (file, onProgress) => {
  const pdfjs = await loadPDFJS()
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise

  const totalPages = pdf.numPages
  const pages = []

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdf.getPage(pageNum)
    const textContent = await page.getTextContent()

    // Join text items with spacing logic
    let text = ''
    let lastY = null
    for (const item of textContent.items) {
      if ('str' in item) {
        if (lastY !== null && Math.abs(item.transform[5] - lastY) > 5) {
          text += '\n'
        }
        text += item.str + ' '
        lastY = item.transform[5]
      }
    }

    const cleanedText = cleanPageText(text)

    if (cleanedText.trim().length > 20) {
      pages.push({
        pageNumber: pageNum,
        text: cleanedText,
        wordCount: cleanedText.split(/\s+/).filter(Boolean).length,
      })
    }

    if (onProgress) onProgress(Math.round((pageNum / totalPages) * 100))
  }

  return pages
}

// ─── Clean extracted text ────────────────────────────────────────────────────
const cleanPageText = (text) => {
  return text
    // Remove page numbers (standalone numbers on a line)
    .replace(/^\s*\d+\s*$/gm, '')
    // Remove common headers/footers patterns
    .replace(/^\s*(chapter|section|page|©|copyright|\d{4})\s*.*$/gim, '')
    // Normalize whitespace
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// ─── Chunk pages into study segments ─────────────────────────────────────────
export const chunkPages = (pages, targetWordCount = 600) => {
  const chunks = []
  let currentChunk = { pages: [], text: '', wordCount: 0, pageStart: null, pageEnd: null }

  for (const page of pages) {
    if (
      currentChunk.wordCount > 0 &&
      currentChunk.wordCount + page.wordCount > targetWordCount * 1.4
    ) {
      // Finalize current chunk
      chunks.push({
        chunkIndex: chunks.length,
        text: currentChunk.text.trim(),
        wordCount: currentChunk.wordCount,
        pageStart: currentChunk.pageStart,
        pageEnd: currentChunk.pageEnd,
      })
      // Start new chunk
      currentChunk = { pages: [], text: '', wordCount: 0, pageStart: null, pageEnd: null }
    }

    currentChunk.text += `\n\n[Page ${page.pageNumber}]\n${page.text}`
    currentChunk.wordCount += page.wordCount
    if (currentChunk.pageStart === null) currentChunk.pageStart = page.pageNumber
    currentChunk.pageEnd = page.pageNumber
  }

  // Push final chunk
  if (currentChunk.wordCount > 0) {
    chunks.push({
      chunkIndex: chunks.length,
      text: currentChunk.text.trim(),
      wordCount: currentChunk.wordCount,
      pageStart: currentChunk.pageStart,
      pageEnd: currentChunk.pageEnd,
    })
  }

  return chunks
}

// ─── Process plain text input ─────────────────────────────────────────────────
export const chunkPlainText = (text, targetWordCount = 600) => {
  // Split by headings or double newlines
  const sections = text.split(/\n(?=[A-Z][^\n]{0,60}\n)|(?:\n\n)+/).filter(s => s.trim().length > 50)

  const chunks = []
  let currentText = ''
  let currentWords = 0
  let chunkIndex = 0

  for (const section of sections) {
    const words = section.split(/\s+/).filter(Boolean).length
    if (currentWords + words > targetWordCount * 1.3 && currentWords > 0) {
      chunks.push({
        chunkIndex,
        text: currentText.trim(),
        wordCount: currentWords,
        pageStart: chunkIndex + 1,
        pageEnd: chunkIndex + 1,
      })
      chunkIndex++
      currentText = section
      currentWords = words
    } else {
      currentText += '\n\n' + section
      currentWords += words
    }
  }

  if (currentText.trim()) {
    chunks.push({
      chunkIndex,
      text: currentText.trim(),
      wordCount: currentWords,
      pageStart: chunkIndex + 1,
      pageEnd: chunkIndex + 1,
    })
  }

  return chunks
}

// ─── Find best chunk for a topic ─────────────────────────────────────────────
export const findChunkForTopic = (chunks, topic) => {
  // Try page range match first
  if (topic.pageStart != null) {
    const match = chunks.find(
      c => c.pageStart <= topic.pageStart && c.pageEnd >= topic.pageStart
    )
    if (match) return match
  }

  // Keyword search fallback
  const keywords = (topic.keywords || [topic.title]).map(k => k.toLowerCase())
  let bestChunk = null
  let bestScore = 0

  for (const chunk of chunks) {
    const lower = chunk.text.toLowerCase()
    const score = keywords.reduce((acc, kw) => acc + (lower.includes(kw) ? 1 : 0), 0)
    if (score > bestScore) {
      bestScore = score
      bestChunk = chunk
    }
  }

  return bestChunk || chunks[0]
}

// ─── Get PDF metadata ─────────────────────────────────────────────────────────
export const getPDFMetadata = async (file) => {
  const pdfjs = await loadPDFJS()
  const arrayBuffer = await file.arrayBuffer()
  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise
  const meta = await pdf.getMetadata().catch(() => ({}))
  return {
    totalPages: pdf.numPages,
    title: meta?.info?.Title || file.name.replace('.pdf', ''),
    author: meta?.info?.Author || '',
  }
}

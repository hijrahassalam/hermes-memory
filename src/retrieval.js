/**
 * @fileoverview Semantic memory retrieval using TF-IDF.
 *
 * Provides search over conversation history without requiring external
 * embedding models. Uses Term Frequency–Inverse Document Frequency (TF-IDF)
 * for relevance ranking, with support for date and role filters.
 *
 * @module hermes-memory/retrieval
 */

/**
 * Stopwords to exclude from TF-IDF indexing.
 */
const STOPWORDS = new Set([
  'the', 'a', 'an', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could',
  'should', 'may', 'might', 'shall', 'can', 'to', 'of', 'in', 'for',
  'on', 'with', 'at', 'by', 'from', 'as', 'into', 'about', 'it', 'its',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'him', 'his',
  'she', 'her', 'they', 'them', 'their', 'this', 'that', 'these',
  'those', 'and', 'but', 'or', 'not', 'so', 'if', 'then', 'than',
  'just', 'very', 'really', 'also', 'too', 'what', 'which', 'who',
  'when', 'where', 'how', 'all', 'each', 'every', 'both', 'few',
  'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'only',
  'same', 'own', 'like', 'get', 'got', 'make', 'made',
]);

/**
 * Tokenize text into lowercase words, excluding stopwords.
 *
 * @param {string} text - Input text
 * @returns {Array<string>} Tokenized words
 */
function tokenize(text) {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Compute term frequency for a list of tokens.
 *
 * @param {Array<string>} tokens - Tokenized words
 * @returns {Map<string, number>} Term frequency map
 */
function termFrequency(tokens) {
  const tf = new Map();
  for (const token of tokens) {
    tf.set(token, (tf.get(token) || 0) + 1);
  }
  // Normalize by document length
  const len = tokens.length || 1;
  for (const [term, count] of tf) {
    tf.set(term, count / len);
  }
  return tf;
}

/**
 * MemoryRetrieval — TF-IDF based search over conversation history.
 */
export class MemoryRetrieval {
  constructor() {
    /** @type {Array<Object>} Indexed documents */
    this.documents = [];
    /** @type {Map<string, number>} Inverse document frequency per term */
    this.idf = new Map();
    /** @type {Array<Map<string, number>>} TF vectors per document */
    this.tfVectors = [];
    /** @type {boolean} Whether index needs rebuilding */
    this.dirty = false;
  }

  /**
   * Add a document to the index.
   *
   * @param {Object} doc - Document to index
   * @param {string} doc.id - Unique document ID
   * @param {string} doc.text - Text content to index
   * @param {string} [doc.role] - Message role
   * @param {number} [doc.timestamp] - Message timestamp
   * @param {string} [doc.conversationId] - Conversation ID
   */
  addDocument(doc) {
    this.documents.push(doc);
    const tokens = tokenize(doc.text);
    this.tfVectors.push(termFrequency(tokens));
    this.dirty = true;
  }

  /**
   * Rebuild the IDF index from all documents.
   * Called automatically before search if the index is dirty.
   */
  rebuildIndex() {
    const docCount = this.documents.length;
    if (docCount === 0) return;

    // Count document frequency for each term
    const df = new Map();
    for (const tf of this.tfVectors) {
      for (const term of tf.keys()) {
        df.set(term, (df.get(term) || 0) + 1);
      }
    }

    // Compute IDF: log(N / df)
    this.idf = new Map();
    for (const [term, count] of df) {
      this.idf.set(term, Math.log(docCount / count));
    }

    this.dirty = false;
  }

  /**
   * Search for documents relevant to a query.
   *
   * @param {string} query - Search query
   * @param {number} [topK=5] - Number of top results to return
   * @param {Object} [filters={}] - Optional filters
   * @param {string} [filters.role] - Filter by message role
   * @param {number} [filters.startDate] - Filter by start timestamp
   * @param {number} [filters.endDate] - Filter by end timestamp
   * @returns {Array<Object>} Ranked search results with scores
   */
  search(query, topK = 5, filters = {}) {
    if (this.documents.length === 0) return [];

    // Rebuild index if needed
    if (this.dirty) {
      this.rebuildIndex();
    }

    // Compute query TF-IDF vector
    const queryTokens = tokenize(query);
    const queryTF = termFrequency(queryTokens);
    const queryVec = new Map();
    for (const [term, tf] of queryTF) {
      const idf = this.idf.get(term) || 0;
      queryVec.set(term, tf * idf);
    }

    // Score each document using cosine similarity
    const scores = [];
    for (let i = 0; i < this.documents.length; i++) {
      const doc = this.documents[i];

      // Apply filters
      if (filters.role && doc.role !== filters.role) continue;
      if (filters.startDate && doc.timestamp < filters.startDate) continue;
      if (filters.endDate && doc.timestamp > filters.endDate) continue;

      const docVec = new Map();
      for (const [term, tf] of this.tfVectors[i]) {
        const idf = this.idf.get(term) || 0;
        docVec.set(term, tf * idf);
      }

      const similarity = _cosineSimilarity(queryVec, docVec);
      if (similarity > 0) {
        scores.push({
          document: doc,
          score: similarity,
        });
      }
    }

    // Sort by score descending, return top K
    scores.sort((a, b) => b.score - a.score);
    return scores.slice(0, topK).map(({ document, score }) => ({
      id: document.id,
      text: document.text,
      role: document.role,
      timestamp: document.timestamp,
      conversationId: document.conversationId,
      score: Math.round(score * 10000) / 10000,
    }));
  }

  /**
   * Get the total number of indexed documents.
   *
   * @returns {number} Document count
   */
  get size() {
    return this.documents.length;
  }

  /**
   * Clear all indexed documents.
   */
  clear() {
    this.documents = [];
    this.tfVectors = [];
    this.idf.clear();
    this.dirty = false;
  }
}

/**
 * Compute cosine similarity between two sparse vectors (Maps).
 *
 * @param {Map<string, number>} vecA - First vector
 * @param {Map<string, number>} vecB - Second vector
 * @returns {number} Cosine similarity (0 to 1)
 */
function _cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, weight] of vecA) {
    normA += weight * weight;
    const bWeight = vecB.get(term);
    if (bWeight !== undefined) {
      dotProduct += weight * bWeight;
    }
  }

  for (const weight of vecB.values()) {
    normB += weight * weight;
  }

  const denominator = Math.sqrt(normA) * Math.sqrt(normB);
  if (denominator === 0) return 0;

  return dotProduct / denominator;
}

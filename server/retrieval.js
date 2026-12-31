import { SCHEMES, localizeScheme } from './schemes.js';

// Lightweight multilingual BM25-style sparse retrieval built from scratch.
// Returns matched keywords + fields so the UI can explain *why* a scheme was retrieved.
// Good enough for a starter pack; swap for a real vector store + reranker in production.

const STOPWORDS = new Set([
  // English function words + question filler
  'a', 'an', 'the', 'is', 'are', 'am', 'was', 'were', 'be', 'been', 'being',
  'for', 'of', 'to', 'in', 'on', 'at', 'by', 'with', 'from', 'and', 'or', 'but',
  'what', 'how', 'why', 'when', 'where', 'who', 'which', 'can', 'could', 'should',
  'would', 'will', 'if', 'any', 'some', 'also', 'there', 'here', 'about',
  'i', 'me', 'my', 'we', 'our', 'you', 'your', 'it', 'this', 'that', 'these', 'those',
  'do', 'does', 'did', 'need', 'needs', 'want', 'please', 'tell', 'give', 'explain',
  'show', 'list', 'find', 'get', 'know', 'information', 'details', 'help', 'like',
  'scheme', 'schemes', 'yojana', 'yojna', 'sarkari', 'government', 'govt', 'india',
  // Hinglish (romanised Hindi)
  'ke', 'ki', 'ka', 'ko', 'se', 'me', 'mein', 'hai', 'hain', 'kya', 'kaise', 'mujhe',
  'mere', 'mera', 'liye', 'aur', 'ek', 'ye', 'yeh', 'wala', 'wali', 'konsa', 'kaun',
  // Hindi (Devanagari) — postpositions, auxiliaries, question words
  'स्कीम', 'योजना', 'योजनाएँ', 'योजनाएं',
  'कैसे', 'क्या', 'मुझे', 'मेरे', 'मेरा', 'मेरी', 'हमें', 'आपको', 'के', 'की', 'का', 'को',
  'से', 'पर', 'तक', 'में', 'लिए', 'और', 'या', 'तथा', 'एवं', 'भी', 'ही', 'तो', 'यह', 'वह',
  'इस', 'उस', 'जो', 'कि', 'नहीं', 'है', 'हैं', 'हूँ', 'हूं', 'हो', 'होता', 'होती', 'होते',
  'होने', 'कर', 'करें', 'करने', 'किया', 'गया', 'गई', 'गए', 'चाहिए', 'बताइए', 'बताएं',
  'जानकारी', 'कौन', 'कौनसा', 'कौनसे', 'किस', 'कितना', 'कितने', 'कहाँ', 'कब', 'क्यों',
  'मैं', 'आप', 'हम', 'कुछ', 'सकते', 'सकता', 'सकती', 'वाले', 'वाली', 'वाला', 'द्वारा',
  // Telugu — postpositions, auxiliaries, question words
  'నాకు', 'నేను', 'మీకు', 'మా', 'మీ', 'ఏమి', 'ఎలా', 'ఏమిటి', 'ఏం', 'ఎందుకు', 'ఎప్పుడు',
  'ఎక్కడ', 'ఎవరు', 'ఏ', 'కోసం', 'యోజన', 'పథకం', 'పథకాలు', 'మరియు', 'లేదా', 'ఈ', 'ఆ', 'ఒక',
  'కి', 'కు', 'లో', 'లోని', 'తో', 'నుండి', 'పై', 'గురించి', 'అర్హుడినా', 'అర్హురాలా',
  'కావాలి', 'చేయాలి', 'పొందాలి', 'చెప్పండి', 'తెలియజేయండి', 'ఇది', 'అది', 'ఇవి', 'అవి',
  'ఉంది', 'ఉన్నాయి', 'ఉన్న', 'యొక్క', 'ద్వారా', 'కూడా', 'మాత్రమే', 'చాలా', 'ఇంకా',
  'అని', 'అనే', 'వంటి', 'లాంటి',
]);

function tokenize(text) {
  if (!text) return [];
  // \p{M} keeps Devanagari/Telugu vowel signs attached to their word.
  const raw = String(text).toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu) || [];
  return raw.filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

function fieldMap(scheme) {
  const hi = localizeScheme(scheme, 'hi');
  const te = localizeScheme(scheme, 'te');
  const join = (...lists) => lists.flat().filter(Boolean).join(' ');
  return {
    name: `${scheme.name} ${scheme.shortName}`,
    category: scheme.category,
    tagline: join(scheme.tagline, hi.tagline, te.tagline),
    summary: join(scheme.summary, hi.summary, te.summary),
    benefits: join(scheme.benefits, hi.benefits, te.benefits),
    eligibility: join(scheme.eligibility, hi.eligibility, te.eligibility),
    documents: join(scheme.documents, hi.documents, te.documents),
    steps: join(scheme.steps, hi.steps, te.steps),
    tags: scheme.tags.join(' '),
  };
}

const FIELD_WEIGHT = {
  name: 1.3,
  category: 1.2,
  tagline: 1,
  summary: 1,
  benefits: 0.9,
  eligibility: 1.15,
  documents: 1.05,
  steps: 0.9,
  tags: 1.2,
};

const DOCS = SCHEMES.map((scheme) => {
  const fields = fieldMap(scheme);
  const fieldSets = {};
  for (const [name, text] of Object.entries(fields)) fieldSets[name] = new Set(tokenize(text));
  const fieldTexts = Object.values(fields);
  // Weight important fields by repeating their token streams a little.
  const weighted = [
    ...tokenize(fields.name),
    ...tokenize(fields.category),
    ...tokenize(fields.eligibility),
    ...tokenize(fields.documents),
    ...tokenize(fields.tags),
    ...tokenize(fields.tagline),
    ...tokenize(fields.summary),
    ...tokenize(fields.benefits),
    ...tokenize(fields.steps),
  ];
  const tf = new Map();
  for (const t of weighted) tf.set(t, (tf.get(t) || 0) + 1);
  return { scheme, tf, fieldSets, fieldCount: fieldTexts.length, length: weighted.length };
});

const N = DOCS.length;
const AVGDL = DOCS.reduce((sum, d) => sum + d.length, 0) / Math.max(1, N);
const DF = new Map();
for (const d of DOCS) {
  for (const t of d.tf.keys()) DF.set(t, (DF.get(t) || 0) + 1);
}

function idf(term) {
  const df = DF.get(term) || 0;
  return Math.log(1 + (N - df + 0.5) / (df + 0.5));
}

export function retrieveSchemes(query, limit = 3) {
  const qTokens = [...new Set(tokenize(query))];
  if (!qTokens.length) return [];
  const k1 = 1.4;
  const b = 0.7;
  const scored = DOCS.map((d) => {
    let score = 0;
    const termScores = [];
    const terms = [];
    const fieldHits = new Map();
    for (const term of qTokens) {
      const tf = d.tf.get(term) || 0;
      if (!tf) continue;
      const denom = tf + k1 * (1 - b + b * (d.length / AVGDL));
      const termScore = idf(term) * ((tf * (k1 + 1)) / denom);
      score += termScore;
      terms.push(term);
      termScores.push([term, termScore]);
      for (const [field, set] of Object.entries(d.fieldSets)) {
        if (set.has(term)) {
          const prev = fieldHits.get(field) || 0;
          fieldHits.set(field, prev + FIELD_WEIGHT[field] * (1 + Math.min(1, termScore)));
        }
      }
    }
    const matchedFields = [...fieldHits.entries()]
      .sort((a, b2) => b2[1] - a[1])
      .slice(0, 3)
      .map(([field]) => field);
    terms.sort((a, b2) => idf(b2) - idf(a));
    return { scheme: d.scheme, score, matchedTerms: terms.slice(0, 5), matchedFields };
  });
  return scored
    .filter((x) => x.score > 0.15)
    .sort((a, b2) => b2.score - a.score)
    .slice(0, limit);
}

export function detectCategory(text) {
  const t = String(text || '').toLowerCase();
  if (/(scholar|student|college|school|fee|education|padh|chhatra|छात्र|शिक्षा|स्कॉलर|विद्यार्थी|విద్య|స్కాలర్|చదువ)/.test(t)) return 'Education';
  if (/(health|hospital|medical|ayushman|treatment|insurance|स्वास्थ्य|इलाज|अस्पताल|आयुष्मान|ఆరోగ్య|ఆసుపత్రి|చికిత్స)/.test(t)) return 'Health';
  if (/(farmer|kisan|agri|land|crop|खेती|किसान|कृषि|రైతు|వ్యవసాయ|పంట)/.test(t)) return 'Farmers';
  if (/(house|housing|awas|home|घर|आवास|मकान|ఇల్లు|గృహ)/.test(t)) return 'Housing';
  if (/(girl|daughter|beti|women|सुकन्या|बेटी|लड़की|ఆడపిల్ల|కుమార్తె)/.test(t)) return 'Women';
  if (/(worker|labour|labor|artisan|pension|loan|business|मजदूर|श्रमिक|पेंशन|व्यापार|कारीगर|कामगार|కూలీ|పని|పెన్షన్|వ్యాపారం|రుణం)/.test(t)) return 'Workers';
  return null;
}

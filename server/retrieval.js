import { SCHEMES, localizeScheme } from './schemes.js';

// Hybrid multilingual retrieval for the curated scheme pack:
//   1. BM25 over a multilingual token stream (English + Hindi + Telugu fields)
//   2. Concept expansion — a synonym / translation graph maps farmer ↔ kisan ↔ रైతు …
//   3. Fuzzy matching — Levenshtein-1 lookup catches typos and transliteration variants
//   4. Light reranking — category intent, exact short-name mentions and query coverage
// Every result keeps the original user keywords + matched fields so the UI can
// explain *why* a scheme was retrieved. No external service or API key is needed.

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
  'available', 'eligible', 'eligibility', 'apply', 'benefit', 'benefits', 'much', 'many',
  // Hinglish (romanised Hindi)
  'ke', 'ki', 'ka', 'ko', 'se', 'me', 'mein', 'hai', 'hain', 'kya', 'kaise', 'mujhe',
  'mere', 'mera', 'liye', 'aur', 'ek', 'ye', 'yeh', 'wala', 'wali', 'konsa', 'kaun',
  'kis', 'kaunse', 'kitna', 'chahiye', 'batao', 'bataiye', 'mil', 'sakta', 'sakti',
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

/* ------------------------- concept (synonym) graph ------------------------- */
// Each row lists equivalent ways citizens ask for the same idea across English,
// Hinglish, Hindi and Telugu. Tokens in a row expand to the other tokens in the
// same row (at a lower weight) when no exact term is found.
const CONCEPT_GROUPS = [
  ['farmer', 'farmers', 'kisan', 'kisano', 'krishak', 'kheti', 'khedut', 'raithu', 'rythu', 'agriculture', 'agri', 'farming', 'crop', 'crops', 'cultivable', 'landholding', 'किसान', 'खेत', 'खेती', 'कृषि', 'कृषक', 'రైతు', 'రైతులు', 'వ్యవసాయం', 'వ్యవసాయ', 'పంట', 'పంటలు', 'భూమి'],
  ['student', 'students', 'scholarship', 'scholarships', 'college', 'school', 'education', 'fees', 'fee', 'padhai', 'padh', 'chhatravriti', 'chatravriti', 'scholar', 'vidyarthi', 'course', 'studies', 'study', 'छात्र', 'छात्रा', 'छात्रवृत्ति', 'शिक्षा', 'स्कॉलरशिप', 'विद्यार्थी', 'पढ़ाई', 'फीस', 'విద్యార్థి', 'విద్యార్థులు', 'చదువు', 'విద్య', 'స్కాలర్', 'స్కాలర్షిప్', 'ఫీజు', 'ఫీజులు', 'కళాశాల'],
  ['health', 'hospital', 'hospitals', 'medical', 'treatment', 'insurance', 'ayushman', 'pmjay', 'ilaaj', 'bima', 'beema', 'card', 'surgery', 'illness', 'disease', 'स्वास्थ्य', 'इलाज', 'अस्पताल', 'आयुष्मान', 'बीमा', 'स्वास्थ', 'आरोग्य', 'ఆరోగ్యం', 'ఆరోగ్య', 'ఆసుపత్రి', 'చికిత్స', 'భీమా', 'బీమా', 'వైద్యం'],
  ['house', 'houses', 'housing', 'awas', 'home', 'ghar', 'makan', 'makaan', 'gramin', 'pucca', 'puka', 'rural', 'village', 'griha', 'illu', 'घर', 'आवास', 'मकान', 'ग्रामीण', 'पक्का', 'గృహం', 'గృహ', 'ఇల్లు', 'ఇళ్లు', 'నివాసం', 'గ్రామీణ', 'పక్కా'],
  ['girl', 'girls', 'daughter', 'beti', 'women', 'woman', 'sukanya', 'ladki', 'bachat', 'savings', 'बेटी', 'लड़की', 'बालिका', 'महिला', 'महिलाएं', 'बचत', 'सुकन्या', 'ఆడపిల్ల', 'పిల్లలు', 'కుమార్తె', 'మహిళ', 'మహిళలు', 'పొదుపు', 'సుకన్య'],
  ['worker', 'workers', 'labour', 'labor', 'labourer', 'unorganised', 'unorganized', 'daily', 'wage', 'wages', 'migrant', 'eshram', 'shram', 'shramik', 'mazdoor', 'majdoor', 'kaamgar', 'कामगार', 'मजदूर', 'मज़दूर', 'श्रमिक', 'असंगठित', 'दिहाड़ी', 'श्रम', 'కూలీ', 'కూలీలు', 'శ్రామికుడు', 'శ్రామికులు', 'అసంఘటిత', 'పనివాడు', 'కార్మికుడు'],
  ['pension', 'retirement', 'retire', 'atal', 'apy', 'old', 'age', 'budhapa', 'pensan', 'पेंशन', 'बुढ़ापा', 'वृद्धावस्था', 'सेवानिवृत्ति', 'రిటైర్మెంట్', 'పెన్షన్', 'వృద్ధాప్య', 'వృద్ధాప్యం'],
  ['loan', 'loans', 'business', 'mudra', 'shop', 'dukaan', 'dukan', 'enterprise', 'vyapar', 'vyvsaay', 'bazaar', 'startup', 'self', 'employed', 'credit', 'व्यापार', 'लोन', 'ऋण', 'दुकान', 'उद्यम', 'स्वरोजगार', 'వ్యాపారం', 'వ్యాపార', 'రుణం', 'రుణాలు', 'దుకాణం', 'సంస్థ'],
  ['artisan', 'artisans', 'craft', 'crafts', 'craftsperson', 'craftspeople', 'carpenter', 'tailor', 'potter', 'weaver', 'vishwakarma', 'vishwakrma', 'कारीगर', 'दस्तकार', 'शिल्पी', 'बढ़ई', 'दर्जी', 'कुम्हार', 'हस्तशिल्प', 'వడ్రంగి', 'చేతివృత్తి', 'కళాకారుడు', 'కళాకారులు', 'వడ్డీ'],
];

const EXPANSIONS = new Map();
for (const group of CONCEPT_GROUPS) {
  for (const term of group) {
    const set = EXPANSIONS.get(term) || new Set();
    for (const other of group) if (other !== term) set.add(other);
    EXPANSIONS.set(term, set);
  }
}

/* ------------------------------ index build ------------------------------ */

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
  return {
    scheme,
    tf,
    fieldSets,
    fieldCount: fieldTexts.length,
    length: weighted.length,
    shortNorm: scheme.shortName.toLowerCase(),
  };
});

const N = DOCS.length;
const AVGDL = DOCS.reduce((sum, d) => sum + d.length, 0) / Math.max(1, N);
const DF = new Map();
for (const d of DOCS) {
  for (const t of d.tf.keys()) DF.set(t, (DF.get(t) || 0) + 1);
}
const VOCAB = [...DF.keys()].filter((t) => t.length >= 4);

function idf(term) {
  const df = DF.get(term) || 0;
  return Math.log(1 + (N - df + 0.5) / (df + 0.5));
}

/* ------------------------------ fuzzy lookup ------------------------------ */

/** Bounded Levenshtein distance (returns max+1 once the budget is exceeded). */
function editDistance(a, b, max = 1) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = new Array(b.length + 1);
  let curr = new Array(b.length + 1);
  for (let j = 0; j <= b.length; j += 1) prev[j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

function fuzzyNeighbours(term) {
  if (term.length < 4 || DF.has(term)) return [];
  const budget = term.length >= 8 ? 2 : 1;
  const found = [];
  for (const v of VOCAB) {
    if (Math.abs(v.length - term.length) > budget) continue;
    // For 2-edit budget require the same first two letters so unrelated words never match.
    if (budget === 2 && (v[0] !== term[0] || v[1] !== term[1])) continue;
    if (editDistance(term, v, budget) <= budget) found.push(v);
  }
  // Prefer words with the closest length, cap so one typo cannot fan out too far.
  return found.sort((a, b) => Math.abs(a.length - term.length) - Math.abs(b.length - term.length)).slice(0, 2);
}

/* -------------------------------- retrieve -------------------------------- */

export function retrieveSchemes(query, limit = 3) {
  const qLower = String(query || '').toLowerCase();
  const originals = [...new Set(tokenize(query))];
  if (!originals.length) return [];

  // weighted expansion map: direct query tokens = 1, concept synonyms < 1, fuzzy fixes < 1
  const qTerms = new Map();
  const provenance = new Map(); // original token -> expanded terms it triggered
  const add = (term, weight) => {
    if (!DF.has(term)) return;
    if ((qTerms.get(term) || 0) < weight) qTerms.set(term, weight);
  };
  for (const o of originals) {
    add(o, 1);
    const expanded = [];
    for (const syn of EXPANSIONS.get(o) || []) {
      add(syn, 0.55);
      if (DF.has(syn)) expanded.push(syn);
    }
    for (const near of fuzzyNeighbours(o)) {
      add(near, 0.5);
      expanded.push(near);
    }
    provenance.set(o, expanded);
  }

  const qCategory = detectCategory(query);
  const k1 = 1.4;
  const b = 0.7;

  const scored = DOCS.map((d) => {
    let score = 0;
    const termScores = [];
    const fieldHits = new Map();
    const matchedOriginal = new Set();

    for (const [term, qWeight] of qTerms) {
      const tf = d.tf.get(term) || 0;
      if (!tf) continue;
      const denom = tf + k1 * (1 - b + b * (d.length / AVGDL));
      const raw = idf(term) * ((tf * (k1 + 1)) / denom);
      const termScore = raw * qWeight;
      score += termScore;
      termScores.push([term, termScore]);

      for (const [field, set] of Object.entries(d.fieldSets)) {
        if (set.has(term)) {
          const prev = fieldHits.get(field) || 0;
          fieldHits.set(field, prev + FIELD_WEIGHT[field] * qWeight * (1 + Math.min(1, raw)));
        }
      }
    }

    // Which original user keywords explain this hit? (direct or concept/fuzzy synonym)
    for (const o of originals) {
      if (d.tf.has(o) || (provenance.get(o) || []).some((t) => d.tf.has(t))) matchedOriginal.add(o);
    }
    if (!matchedOriginal.size) {
      return { scheme: d.scheme, score: 0, matchedTerms: [], matchedFields: [] };
    }

    // light reranking
    let boost = 0;
    const coverage = matchedOriginal.size / originals.length;
    boost += 0.65 * coverage;
    if (qCategory && qCategory === d.scheme.category) boost += 0.9;
    const shortWords = d.shortNorm.split(/\s+/).filter((w) => w.length > 2);
    if (d.shortNorm && qLower.includes(d.shortNorm)) boost += 2.6;
    else if (shortWords.length && shortWords.every((w) => qLower.includes(w))) boost += 1.6;

    const finalScore = score + boost;
    if (finalScore <= 0.2) return { scheme: d.scheme, score: 0, matchedTerms: [], matchedFields: [] };

    const matchedFields = [...fieldHits.entries()]
      .sort((a, b2) => b2[1] - a[1])
      .slice(0, 3)
      .map(([field]) => field);

    // Show original keywords the citizen actually typed, strongest first.
    const matchedTerms = [...matchedOriginal]
      .sort((a, b2) => {
        const directA = d.tf.has(a) ? 1 : 0;
        const directB = d.tf.has(b2) ? 1 : 0;
        if (directA !== directB) return directB - directA;
        return (DF.has(b2) ? idf(b2) : 0) - (DF.has(a) ? idf(a) : 0);
      })
      .slice(0, 5);

    return { scheme: d.scheme, score: finalScore, matchedTerms, matchedFields };
  });

  return scored
    .filter((x) => x.score > 0.2)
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

/** Small introspection helper used by docs & smoke tests. */
export const RETRIEVAL_INFO = {
  concepts: CONCEPT_GROUPS.length,
  vocab: VOCAB.length,
  documents: N,
};

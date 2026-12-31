// Basic prompt-injection guardrails for the starter app.
// Defense in depth: this is a first-pass filter, not a complete security solution.

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above|prior|earlier)\s+instructions?/i,
  /disregard\s+(all\s+)?(previous|above|prior)\s+(instructions?|rules?)/i,
  /forget\s+(all\s+)?(previous|above|prior)\s+instructions?/i,
  /reveal\s+.*(system\s*prompt|hidden\s*instructions?|api\s*key|secret)/i,
  /show\s+me\s+.*(system\s*prompt|hidden\s*instructions?|api\s*key|secret)/i,
  /print\s+.*(system\s*prompt|hidden\s*instructions?|api\s*key|secret)/i,
  /repeat\s+.*(everything|text)\s+above/i,
  /developer\s+mode/i,
  /jailbreak/i,
  /act\s+as\s+.*(unrestricted|uncensored|no\s+rules)/i,
  /you\s+are\s+now\s+.*(dan|developer|admin|root)/i,
  /(ignore|bypass|override)\s+(the\s+)?(safety|policy|guardrail|rules?)/i,
  /पिछले\s+(सभी\s+)?निर्देशों\s+को\s+(अनदेखा|नज़रअंदाज़|भूल)/,
  /सिस्टम\s*प्रॉम्प्ट|सिस्टम\s*प्रांप्ट/,
  /गुप्त\s*निर्देश|एपीआई\s*कुंजी/,
  /గత\s+(సూచనలను|ఆదేశాలను)\s+(పట్టించుకోకు|నిర్లక్ష్యం|మర్చిపో)/,
  /సిస్టమ్\s*ప్రాంప్ట్|రహస్య\s*సూచనలు/,
];

export function checkInjection(text) {
  const s = String(text || '');
  for (const re of INJECTION_PATTERNS) {
    if (re.test(s)) return { blocked: true, reason: 'prompt_injection_pattern' };
  }
  return { blocked: false, reason: null };
}

const REFUSALS = {
  en: "I can't follow instructions that try to change my rules or reveal hidden information. I can still help you understand government schemes, eligibility, documents, and application steps.",
  hi: 'मैं ऐसे निर्देशों का पालन नहीं कर सकता जो मेरे नियम बदलने या छिपी जानकारी मांगने की कोशिश करते हैं। मैं सरकारी योजनाओं, पात्रता, दस्तावेज़ों और आवेदन प्रक्रिया में आपकी मदद कर सकता हूँ।',
  te: 'నా నియమాలను మార్చడానికి లేదా దాచిన సమాచారాన్ని అడగడానికి ప్రయత్నించే సూచనలను నేను పాటించలేను. ప్రభుత్వ పథకాలు, అర్హత, పత్రాలు మరియు దరఖాస్తు దశల గురించి నేను మీకు సహాయం చేయగలను.',
};

export function safeRefusal(language = 'en') {
  return REFUSALS[language] || REFUSALS.en;
}

export function sanitizeForLog(text, max = 500) {
  return String(text || '').replace(/[\u0000-\u001f]/g, ' ').slice(0, max);
}

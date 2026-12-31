// Transparent, rule-based eligibility check for the curated scheme pack.
// Rules mirror the eligibility text in schemes.js. Every uncertain point is
// surfaced as a "check" (not a silent yes/no) so citizens know what to verify.
// No personal data is stored or logged by this module.

import { SCHEMES, localizeScheme } from './schemes.js';

export const OCCUPATIONS = [
  'farmer', 'student', 'worker', 'artisan', 'business',
  'salaried', 'homemaker', 'retired', 'unemployed',
];
export const GENDERS = ['male', 'female', 'other'];
export const AREAS = ['rural', 'urban'];

const L = (lang, en, hi, te) => (lang === 'hi' ? hi : lang === 'te' ? te : en);
const c = (ok, lang, en, hi, te) => ({ ok, text: L(lang, en, hi, te) });

function finalize(scheme, checks, lang) {
  const failed = checks.filter((x) => x.ok === false).length;
  const uncertain = checks.filter((x) => x.ok === null).length;
  const status = failed > 0 ? 'not_eligible' : uncertain > 0 ? 'likely' : 'eligible';
  const top = checks.find((x) => x.ok === false) || checks.find((x) => x.ok === null) || checks[0];
  const loc = localizeScheme(scheme, lang);
  return {
    schemeId: scheme.id,
    name: loc.name,
    shortName: loc.shortName,
    category: scheme.category,
    color: scheme.color,
    tagline: loc.tagline,
    documents: loc.documents,
    url: loc.url,
    lastReviewed: loc.lastReviewed,
    status,
    checks,
    topReason: top ? top.text : '',
    reasonLine: L(
      lang,
      'A guidance check, not an official decision. Final eligibility is decided by the official portal.',
      'यह मार्गदर्शन जाँच है, आधिकारिक निर्णय नहीं। अंतिम पात्रता आधिकारिक पोर्टल तय करता है।',
      'ఇది మార్గనిర్దేశక తనిఖీ మాత్రమే, అధికారిక నిర్ణయం కాదు. తుది అర్హతను అధికారిక పోర్టల్ నిర్ణయిస్తుంది.'
    ),
  };
}

const hasBoth = (p) => p.hasAadhaar && p.hasBankAccount;

const RULES = {
  'nsp-post-matric': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.occupation !== 'student') {
      return [
        check(false, 'Available to students enrolled in a post-matric course', 'कक्षा 10 के बाद के कोर्स में नामांकित छात्रों के लिए', '10వ తరగతి తర్వాత కోర్సులో చేరిన విద్యార్థులకు'),
      ];
    }
    const incomeHigh = p.annualIncome > 800000;
    return [
      check(true, 'Currently a student', 'वर्तमान में छात्र/छात्रा हैं', 'ప్రస్తుతం విద్యార్థి/విద్యార్థిని'),
      check(p.age >= 15 ? true : null, 'Usually for students after Class 10 (age 15+)', 'सामान्यतः कक्षा 10 के बाद (आयु 15+)', 'సాధారణంగా 10వ తరగతి తర్వాత (వయస్సు 15+)'),
      check(null, 'Enrolled in a recognised post-matric course', 'मान्यता प्राप्त पोस्ट-मैट्रिक कोर्स में नामांकित', 'గుర్తింపు పొందిన పోస్ట్-మెట్రిక్ కోర్సులో చేరిక'),
      incomeHigh
        ? check(null, 'Your stated family income (above ₹8 lakh) is higher than most scholarship limits — verify the notified limit', 'आपकी बताई पारिवारिक आय (₹8 लाख से अधिक) अधिकांश छात्रवृत्ति सीमाओं से अधिक है — अधिसूचित सीमा जाँचें', 'మీరు తెలిపిన కుటుంబ ఆదాయం (₹8 లక్షలకు పైగా) చాలా స్కాలర్‌షిప్ పరిమితుల కంటే ఎక్కువ — నోటిఫై చేసిన పరిమితిని తనిఖీ చేయండి')
        : check(null, 'Family income within the limit notified for your scholarship', 'पारिवारिक आय छात्रवृत्ति की अधिसूचित सीमा के भीतर', 'మీ స్కాలర్‌షిప్‌కు నోటిఫై చేసిన పరిమితిలో కుటుంబ ఆదాయం'),
      check(null, 'Belongs to an eligible category or state scheme', 'पात्र श्रेणी या राज्य योजना से संबंधित', 'అర్హత కలిగిన వర్గం లేదా రాష్ట్ర పథకానికి చెందినవారు'),
    ];
  },

  pmjay: (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    return [
      check(null, 'Family covered under the notified beneficiary criteria', 'अधिसूचित लाभार्थी मानदंडों में शामिल परिवार', 'నోటిఫై చేసిన లబ్ధిదారు ప్రమాణాలలో ఉన్న కుటుంబం'),
      check(null, 'Identity and family verification through the PM-JAY portal or Ayushman app', 'PM-JAY पोर्टल या आयुष्मान ऐप से पहचान और परिवार सत्यापन', 'PM-JAY పోర్టల్ లేదా ఆయుష్మాన్ యాప్ ద్వారా గుర్తింపు, కుటుంబ ధృవీకరణ'),
      check(p.hasAadhaar ? true : null, p.hasAadhaar ? 'Aadhaar available for eKYC' : 'Aadhaar is needed for eKYC', p.hasAadhaar ? 'eKYC के लिए आधार उपलब्ध' : 'eKYC के लिए आधार आवश्यक', p.hasAadhaar ? 'eKYC కోసం ఆధార్ ఉంది' : 'eKYC కోసం ఆధార్ అవసరం'),
    ];
  },

  'pm-kisan': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.occupation !== 'farmer') {
      return [check(false, 'Income support is for landholding farmer families', 'यह आय सहायता भूमिधारक किसान परिवारों के लिए है', 'ఈ ఆదాయ సహాయం భూమి కలిగిన రైతు కుటుంబాలకు')];
    }
    return [
      check(true, 'Farmer family', 'किसान परिवार', 'రైతు కుటుంబం'),
      check(null, 'Family owns cultivable land as per records', 'रिकॉर्ड के अनुसार परिवार के पास कृषि योग्य भूमि', 'రికార్డుల ప్రకారం కుటుంబానికి వ్యవసాయ భూమి ఉంది'),
      check(null, 'Family is not excluded under the notified criteria', 'अधिसूचित मानदंडों से परिवार बाहर नहीं', 'నోటిఫై చేసిన ప్రమాణాల నుండి కుటుంబం మినహాయించబడలేదు'),
      check(hasBoth(p) ? true : null, hasBoth(p) ? 'Aadhaar and bank account available' : 'You will need an Aadhaar-seeded bank account', hasBoth(p) ? 'आधार और बैंक खाता उपलब्ध' : 'आधार से जुड़ा बैंक खाता आवश्यक', hasBoth(p) ? 'ఆధార్ మరియు బ్యాంకు ఖాతా ఉన్నాయి' : 'ఆధార్‌తో లింక్ అయిన బ్యాంకు ఖాతా అవసరం'),
    ];
  },

  'pm-vishwakarma': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.occupation !== 'artisan') {
      return [check(false, 'For artisans and craftspeople in notified family-based trades', 'अधिसूचित पारिवारिक दस्तकारी में लगे कारीगरों और शिल्पियों के लिए', 'నోటిఫై చేసిన కుటుంబ వృత్తుల్లోని కళాకారులు, చేతివృత్తిదారులకు')];
    }
    if (p.age < 18) {
      return [check(false, 'Applicant must be 18 years or older', 'आवेदक की आयु 18 वर्ष या अधिक होनी चाहिए', 'దరఖాస్తుదారు వయస్సు కనీసం 18 సంవత్సరాలు ఉండాలి')];
    }
    return [
      check(true, 'Artisan or craftsperson, aged 18+', 'कारीगर या शिल्पी, आयु 18+', 'కళాకారుడు లేదా చేతివృత్తిదారు, వయస్సు 18+'),
      check(null, 'Engaged in a notified family-based trade', 'अधिसूचित पारिवारिक व्यवसाय में लगे हुए', 'నోటిఫై చేసిన కుటుంబ వృత్తిలో నిమగ్నులై ఉన్నారు'),
      check(null, 'One member per family, subject to rules', 'नियमों के अनुसार प्रति परिवार एक सदस्य', 'నియమాల ప్రకారం కుటుంబానికి ఒక సభ్యుడు'),
      check(p.hasBankAccount ? true : null, p.hasBankAccount ? 'Bank account available' : 'A bank account is needed', p.hasBankAccount ? 'बैंक खाता उपलब्ध' : 'बैंक खाता आवश्यक', p.hasBankAccount ? 'బ్యాంకు ఖాతా ఉంది' : 'బ్యాంకు ఖాతా అవసరం'),
    ];
  },

  'e-shram': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.age < 16 || p.age > 59) {
      return [check(false, 'Unorganised workers aged 16–59 can register', '16–59 वर्ष के असंगठित श्रमिक पंजीकरण कर सकते हैं', '16–59 సంవత్సరాల అసంఘటిత కార్మికులు నమోదు చేసుకోవచ్చు')];
    }
    if (p.epfoEsicMember) {
      return [check(false, 'Not available to EPFO or ESIC members', 'EPFO या ESIC सदस्यों के लिए उपलब्ध नहीं', 'EPFO లేదా ESIC సభ్యులకు అందుబాటులో లేదు')];
    }
    if (p.occupation !== 'worker' && p.occupation !== 'artisan') {
      return [check(false, 'For unorganised workers such as daily-wage labourers and artisans', 'दैनिक वेतन मजदूरों और कारीगरों जैसे असंगठित श्रमिकों के लिए', 'రోజువారీ కూలీలు, కళాకారుల వంటి అసంఘటిత కార్మికులకు')];
    }
    return [
      check(true, 'Unorganised worker aged 16–59', '16–59 वर्ष के असंगठित श्रमिक', '16–59 సంవత్సరాల అసంఘటిత కార్మికుడు'),
      check(true, 'Not a member of EPFO or ESIC', 'EPFO या ESIC के सदस्य नहीं', 'EPFO లేదా ESIC సభ్యులు కాదు'),
      check(hasBoth(p) ? true : null, hasBoth(p) ? 'Aadhaar and bank account available' : 'You will need Aadhaar and a bank account', hasBoth(p) ? 'आधार और बैंक खाता उपलब्ध' : 'आधार और बैंक खाता आवश्यक', hasBoth(p) ? 'ఆధార్ మరియు బ్యాంకు ఖాతా ఉన్నాయి' : 'ఆధార్ మరియు బ్యాంకు ఖాతా అవసరం'),
    ];
  },

  'atal-pension': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.age < 18 || p.age > 40) {
      return [check(false, 'Open to Indian citizens aged 18–40', '18–40 वर्ष के भारतीय नागरिकों के लिए', '18–40 సంవత్సరాల భారతీయ పౌరులకు')];
    }
    if (p.isTaxPayer) {
      return [check(false, 'Not available to income-tax payers as per current rules', 'वर्तमान नियमों के अनुसार आयकर दाताओं के लिए उपलब्ध नहीं', 'ప్రస్తుత నియమాల ప్రకారం ఆదాయపు పన్ను చెల్లింపుదారులకు అందుబాటులో లేదు')];
    }
    return [
      check(true, 'Aged 18–40 and not an income-tax payer', 'आयु 18–40 और आयकर दाता नहीं', 'వయస్సు 18–40, ఆదాయపు పన్ను చెల్లింపుదారు కాదు'),
      check(p.hasBankAccount ? true : null, p.hasBankAccount ? 'Savings bank or post office account available' : 'A savings bank or post office account is needed', p.hasBankAccount ? 'बचत बैंक या डाकघर खाता उपलब्ध' : 'बचत बैंक या डाकघर खाता आवश्यक', p.hasBankAccount ? 'సేవింగ్స్ బ్యాంకు లేదా పోస్టాఫీసు ఖాతా ఉంది' : 'సేవింగ్స్ బ్యాంకు లేదా పోస్టాఫీసు ఖాతా అవసరం'),
      check(p.hasAadhaar ? true : null, p.hasAadhaar ? 'Aadhaar available' : 'Aadhaar is needed', p.hasAadhaar ? 'आधार उपलब्ध' : 'आधार आवश्यक', p.hasAadhaar ? 'ఆధార్ ఉంది' : 'ఆధార్ అవసరం'),
    ];
  },

  'pmay-gramin': (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.area !== 'rural') {
      return [check(false, 'For rural households only', 'केवल ग्रामीण परिवारों के लिए', 'గ్రామీణ కుటుంబాలకు మాత్రమే')];
    }
    if (p.hasPuccaHouse) {
      return [check(false, 'For households without a pucca house', 'पक्का घर न रखने वाले परिवारों के लिए', 'పక్కా ఇల్లు లేని కుటుంబాలకు')];
    }
    return [
      check(true, 'Rural household without a pucca house', 'पक्का घर न रखने वाला ग्रामीण परिवार', 'పక్కా ఇల్లు లేని గ్రామీణ కుటుంబం'),
      check(null, 'Name appears in the verified PMAY-G beneficiary list', 'सत्यापित PMAY-G लाभार्थी सूची में नाम', 'ధృవీకరించిన PMAY-G లబ్ధిదారుల జాబితాలో పేరు'),
      check(null, 'Does not own another pucca house as per rules', 'नियमों के अनुसार अन्य पक्का घर नहीं', 'నియమాల ప్రకారం మరో పక్కా ఇల్లు లేదు'),
    ];
  },

  mudra: (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (p.occupation !== 'business' && p.occupation !== 'artisan') {
      return [check(false, 'For non-farm micro and small enterprises or business ideas', 'गैर-कृषि सूक्ष्म और लघु उद्यमों या व्यापार विचारों के लिए', 'వ్యవసాయేతర సూక్ష్మ, చిన్న సంస్థలు లేదా వ్యాపార ఆలోచనలకు')];
    }
    return [
      check(true, 'Non-farm enterprise or business idea', 'गैर-कृषि उद्यम या व्यापार विचार', 'వ్యవసాయేతర సంస్థ లేదా వ్యాపార ఆలోచన'),
      check(null, 'Business plan and repayment capacity as assessed by the lender', 'ऋणदाता द्वारा मूल्यांकित व्यापार योजना और चुकाने की क्षमता', 'రుణదాత అంచనా వేసే వ్యాపార ప్రణాళిక, తిరిగి చెల్లించే సామర్థ్యం'),
      check(null, 'KYC, address proof and bank statements', 'KYC, पते का प्रमाण और बैंक विवरण', 'KYC, చిరునామా రుజువు మరియు బ్యాంకు స్టేట్‌మెంట్లు'),
    ];
  },

  sukanya: (p, lang) => {
    const check = (ok, en, hi, te) => c(ok, lang, en, hi, te);
    if (!p.girlChildUnder10) {
      return [check(false, 'For a girl child below 10 years in the family', 'परिवार में 10 वर्ष से कम आयु की बालिका के लिए', 'కుటుంబంలో 10 సంవత్సరాల లోపు ఆడపిల్ల కోసం')];
    }
    return [
      check(true, 'Girl child aged below 10 in the family', 'परिवार में 10 वर्ष से कम आयु की बालिका', 'కుటుంబంలో 10 సంవత్సరాల లోపు ఆడపిల్ల'),
      check(null, 'Account opened by a parent or legal guardian', 'माता-पिता या कानूनी संरक्षक द्वारा खाता', 'తల్లిదండ్రులు లేదా చట్టపరమైన సంరక్షకుడు ఖాతా తెరవాలి'),
      check(null, 'Maximum two accounts per family, subject to rules', 'नियमों के अनुसार प्रति परिवार अधिकतम दो खाते', 'నియమాల ప్రకారం కుటుంబానికి గరిష్ఠంగా రెండు ఖాతాలు'),
    ];
  },
};

export function computeEligibility(input) {
  const lang = input.language === 'hi' || input.language === 'te' ? input.language : 'en';
  const results = SCHEMES.map((scheme) => {
    const rule = RULES[scheme.id];
    const checks = rule ? rule(input, lang) : [];
    return finalize(scheme, checks, lang);
  });
  const rank = { eligible: 0, likely: 1, not_eligible: 2 };
  results.sort((a, b) => rank[a.status] - rank[b.status]);
  const summary = {
    eligible: results.filter((r) => r.status === 'eligible').length,
    likely: results.filter((r) => r.status === 'likely').length,
    notEligible: results.filter((r) => r.status === 'not_eligible').length,
  };
  return { language: lang, counts: summary, results };
}

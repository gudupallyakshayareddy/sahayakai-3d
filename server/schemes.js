// Starter scheme knowledge pack (curated for the SahayakAI 3D demo).
// Always show official links and ask users to verify current rules, deadlines and documents.

import { SCHEME_I18N } from './schemes-i18n.js';

export const CATEGORIES = ['Education', 'Health', 'Farmers', 'Workers', 'Women', 'Housing'];

export const SCHEMES = [
  {
    id: 'nsp-post-matric',
    name: 'National Scholarship Portal – Post-Matric Scholarship',
    shortName: 'Post-Matric Scholarship',
    category: 'Education',
    tagline: 'Scholarship support for eligible students after Class 10',
    summary:
      'A single window for several central and state post-matric scholarships. Eligible students can apply online, track institute verification and receive scholarship support through the National Scholarship Portal.',
    benefits: 'Tuition support and/or maintenance allowance as per the specific central or state scheme rules.',
    eligibility: [
      'Student belongs to an eligible category or state scheme',
      'Family income within the limit notified for that scholarship',
      'Enrolled in a recognised post-matric course',
    ],
    documents: ['Aadhaar', 'Bank account in student name', 'Income certificate', 'Category certificate (if applicable)', 'Previous marksheet', 'Bonafide/institute certificate'],
    steps: ['Register on the National Scholarship Portal', 'Fill the application and select the correct scheme', 'Upload documents', 'Submit for institute and state verification', 'Track status on the portal'],
    url: 'https://scholarships.gov.in',
    tags: ['scholarship', 'student', 'college', 'education', 'fees', 'scholarship', 'padhai', 'chhatravriti', 'छात्रवृत्ति', 'शिक्षा', 'स्कॉलरशिप', 'స్కాలర్షిప్', 'విద్యార్థి', 'చదువు', 'ఫీజు'],
    color: '#36e0c2',
    lastReviewed: 'December 2026',
  },
  {
    id: 'pmjay',
    name: 'Ayushman Bharat PM-JAY',
    shortName: 'Ayushman Bharat',
    category: 'Health',
    tagline: 'Health cover for eligible families',
    summary:
      'Ayushman Bharat Pradhan Mantri Jan Arogya Yojana provides health insurance cover for eligible families for secondary and tertiary hospitalisation at empanelled hospitals. Check eligibility and get an Ayushman card through the official portal or a CSC.',
    benefits: 'Cashless hospitalisation cover at empanelled hospitals for eligible families, as per current scheme rules.',
    eligibility: ['Family covered under the notified beneficiary criteria', 'Identity and family verification through the PM-JAY portal or Ayushman app'],
    documents: ['Aadhaar', 'Ration card / family record', 'Mobile number linked for OTP', 'Ayushman card (after verification)'],
    steps: ['Check eligibility on the PM-JAY portal or Ayushman app', 'Complete eKYC', 'Download the Ayushman card', 'Visit an empanelled hospital and show the card'],
    url: 'https://pmjay.gov.in',
    tags: ['health', 'hospital', 'insurance', 'ayushman', 'medical', 'treatment', 'card', 'स्वास्थ्य', 'इलाज', 'आयुष्मान', 'अस्पताल', 'ఆరోగ్యం', 'ఆసుపత్రి', 'భీమా', 'చికిత్స'],
    color: '#ffb454',
    lastReviewed: 'December 2026',
  },
  {
    id: 'pm-kisan',
    name: 'PM-KISAN Samman Nidhi',
    shortName: 'PM-KISAN',
    category: 'Farmers',
    tagline: 'Income support for eligible farmer families',
    summary:
      'Pradhan Mantri Kisan Samman Nidhi provides income support to eligible landholding farmer families, credited in instalments directly to the bank account. New eligible farmers can register through the PM-KISAN portal or a CSC.',
    benefits: 'Income support of ₹6,000 per year in three instalments, subject to eligibility and scheme rules.',
    eligibility: ['Farmer family owns cultivable land as per records', 'Family is not excluded under the notified criteria', 'Aadhaar-seeded bank account'],
    documents: ['Aadhaar', 'Land ownership records', 'Bank account details', 'Mobile number'],
    steps: ['Open the PM-KISAN portal or visit a CSC', 'Register as a new farmer', 'Complete eKYC and land seeding', 'Track instalment status on the portal'],
    url: 'https://pmkisan.gov.in',
    tags: ['farmer', 'kisan', 'agriculture', 'land', 'crop', 'income', 'किसान', 'खेती', 'कृषि', 'జమి', 'రైతు', 'వ్యవసాయం', 'పంట'],
    color: '#7cd66b',
    lastReviewed: 'December 2026',
  },
  {
    id: 'pm-vishwakarma',
    name: 'PM Vishwakarma Yojana',
    shortName: 'PM Vishwakarma',
    category: 'Workers',
    tagline: 'Support for artisans and traditional craftspeople',
    summary:
      'PM Vishwakarma supports eligible artisans and craftspeople with recognition, skill training, toolkit incentive, collateral-free credit support and digital/marketing assistance through the official portal and CSCs.',
    benefits: 'Skill training, toolkit incentive, collateral-free credit support and market linkage as per scheme guidelines.',
    eligibility: ['Artisan or craftsperson in a notified family-based trade', 'Age 18 years or above', 'One member per family, subject to rules'],
    documents: ['Aadhaar', 'Mobile number', 'Bank account', 'Proof of trade / self-declaration as required'],
    steps: ['Register at a CSC or on the PM Vishwakarma portal', 'Complete verification', 'Join skill training', 'Apply for toolkit and credit support'],
    url: 'https://pmvishwakarma.gov.in',
    tags: ['worker', 'artisan', 'craft', 'tailor', 'carpenter', 'potter', 'loan', 'business', 'कारीगर', 'दस्तकार', 'शिल्पी', 'వడ్రంగి', 'చేతివృత్తి', 'కళాకారుడు'],
    color: '#ff8f6b',
    lastReviewed: 'December 2026',
  },
  {
    id: 'e-shram',
    name: 'e-Shram Registration',
    shortName: 'e-Shram',
    category: 'Workers',
    tagline: 'National registration for unorganised workers',
    summary:
      'e-Shram is a national database for unorganised workers. Registration gives a Universal Account Number (UAN) card and helps workers access welfare information and scheme updates.',
    benefits: 'UAN card, portable worker identity and access to notified welfare and insurance-linked benefits.',
    eligibility: ['Unorganised worker aged 16–59', 'Not a member of EPFO or ESIC', 'Aadhaar and bank account required'],
    documents: ['Aadhaar', 'Aadhaar-linked mobile number', 'Bank account details'],
    steps: ['Visit the e-Shram portal or a CSC', 'Verify Aadhaar and mobile OTP', 'Fill occupation and skill details', 'Download the e-Shram card'],
    url: 'https://eshram.gov.in',
    tags: ['worker', 'labour', 'unorganised', 'job', 'daily wage', 'migrant', 'मजदूर', 'श्रमिक', 'कामगार', 'కూలీ', 'శ్రామికుడు', 'పని'],
    color: '#7c9cff',
    lastReviewed: 'December 2026',
  },
  {
    id: 'atal-pension',
    name: 'Atal Pension Yojana',
    shortName: 'Atal Pension Yojana',
    category: 'Workers',
    tagline: 'Pension savings for unorganised sector workers',
    summary:
      'Atal Pension Yojana is a government-backed pension scheme for workers in the unorganised sector. Eligible subscribers choose a pension amount and contribute regularly through their bank or post office.',
    benefits: 'Guaranteed monthly pension after age 60, based on the contribution plan chosen, as per scheme rules.',
    eligibility: ['Indian citizen aged 18–40', 'Has a savings bank or post office account', 'Not an income-tax payer as per current rules'],
    documents: ['Aadhaar', 'Savings bank / post office account', 'Mobile number', 'Nominee details'],
    steps: ['Visit your bank or post office', 'Fill the APY registration form', 'Choose pension amount and auto-debit', 'Keep contributing till age 60'],
    url: 'https://www.pfrda.org.in',
    tags: ['pension', 'atal', 'retirement', 'old age', 'savings', 'worker', 'पेंशन', 'बुढ़ापा', 'बचत', 'పెన్షన్', 'వృద్ధాప్యం', 'పొదుపు'],
    color: '#c59bff',
    lastReviewed: 'December 2026',
  },
  {
    id: 'pmay-gramin',
    name: 'PM Awas Yojana – Gramin',
    shortName: 'PM Awas Yojana',
    category: 'Housing',
    tagline: 'Pucca house assistance for eligible rural families',
    summary:
      'Pradhan Mantri Awas Yojana – Gramin provides assistance to eligible rural households for building a pucca house with basic amenities. Selection and verification are done through the Gram Panchayat and official survey lists.',
    benefits: 'House construction assistance and support for basic amenities as per current guidelines.',
    eligibility: ['Rural household without a pucca house', 'Household appears in the verified beneficiary list', 'Not owning another pucca house as per rules'],
    documents: ['Aadhaar', 'Job card / ration card', 'Bank account', 'Land / site documents as required'],
    steps: ['Check name in the PMAY-G beneficiary list', 'Contact the Gram Panchayat', 'Complete verification and geo-tagging', 'Receive instalments in stages'],
    url: 'https://pmayg.nic.in',
    tags: ['house', 'housing', 'awas', 'home', 'rural', 'gramin', 'घर', 'आवास', 'मकान', 'ఇల్లు', 'గృహం', 'నివాసం'],
    color: '#68c7e8',
    lastReviewed: 'December 2026',
  },
  {
    id: 'mudra',
    name: 'Pradhan Mantri MUDRA Yojana',
    shortName: 'PM MUDRA Loan',
    category: 'Workers',
    tagline: 'Collateral-free loans for small businesses',
    summary:
      'PMMY provides collateral-free loans to non-farm micro and small enterprises through banks, NBFCs and microfinance institutions. Loans are offered under Shishu, Kishor and Tarun categories based on business needs.',
    benefits: 'Collateral-free business loan under Shishu / Kishor / Tarun categories as per lender eligibility.',
    eligibility: ['Indian citizen with a non-farm micro enterprise or business idea', 'Business plan and repayment capacity as assessed by the lender'],
    documents: ['KYC / Aadhaar', 'Address proof', 'Bank statements', 'Business proof or project plan'],
    steps: ['Prepare a simple business plan', 'Approach a bank, NBFC or microfinance institution', 'Apply under the appropriate MUDRA category', 'Complete KYC and loan assessment'],
    url: 'https://www.mudra.org.in',
    tags: ['loan', 'business', 'mudra', 'shop', 'small business', 'enterprise', 'व्यापार', 'लोन', 'दुकान', 'వ్యాపారం', 'రుణం', 'దుకాణం'],
    color: '#ffd166',
    lastReviewed: 'December 2026',
  },
  {
    id: 'sukanya',
    name: 'Sukanya Samriddhi Yojana',
    shortName: 'Sukanya Samriddhi',
    category: 'Women',
    tagline: 'Small savings scheme for a girl child',
    summary:
      'Sukanya Samriddhi Yojana is a small savings scheme for a girl child below 10 years. A parent or legal guardian can open the account at a post office or authorised bank and deposit regularly.',
    benefits: 'Tax-advantaged savings with a government-notified interest rate; maturity proceeds for the girl child as per rules.',
    eligibility: ['Girl child aged below 10 years', 'Account opened by parent or legal guardian', 'Maximum two accounts per family, subject to rules'],
    documents: ['Birth certificate of the girl child', 'Aadhaar / ID of guardian', 'Address proof', 'Photograph'],
    steps: ['Visit a post office or authorised bank', 'Fill the account opening form', 'Submit birth certificate and guardian KYC', 'Deposit the minimum annual amount'],
    url: 'https://www.nsiindia.gov.in',
    tags: ['girl', 'daughter', 'beti', 'women', 'savings', 'sukanya', 'बेटी', 'बचत', 'लड़की', 'ఆడపిల్ల', 'పొదుపు', 'కుమార్తె'],
    color: '#ff9fc6',
    lastReviewed: 'December 2026',
  },
];

export function getSchemeById(id) {
  return SCHEMES.find((s) => s.id === id);
}

/** Returns a copy of a scheme with Hindi/Telugu explanations when available. */
export function localizeScheme(s, lang = 'en') {
  const l = lang === 'hi' || lang === 'te' ? lang : 'en';
  const translated = SCHEME_I18N[s.id]?.[l];
  if (!translated) return s;
  return { ...s, ...translated };
}

export function publicScheme(s, lang = 'en') {
  const l = lang === 'hi' || lang === 'te' ? lang : 'en';
  const loc = localizeScheme(s, l);
  return {
    id: loc.id,
    name: loc.name,
    shortName: loc.shortName,
    category: loc.category,
    tagline: loc.tagline,
    summary: loc.summary,
    benefits: loc.benefits,
    eligibility: loc.eligibility,
    documents: loc.documents,
    steps: loc.steps,
    url: loc.url,
    color: loc.color,
    lastReviewed: loc.lastReviewed,
    language: l,
  };
}

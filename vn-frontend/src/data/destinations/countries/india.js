// Public summary only. Figures that have not been checked against an official page are left out
// (costs show as "being verified") rather than estimated. Scholarship, visa and work details are
// served to signed-in users from app/data/destinations/india.json.
export default {
  slug: 'india',
  intro: 'India is a neighbouring country with a very large choice of universities and professional courses. The Government of India offers around 1,500 scholarships and seats to Nepali students every year through the Embassy of India in Kathmandu, and medical (MBBS/BDS) seats on a self-financed basis need a NEET-UG score.',
  quickFacts: [
    { label: 'Student visa', value: 'Confirm entry rules with the Embassy of India, Kathmandu' },
    { label: 'Work while studying', value: 'Being verified' },
    { label: 'After graduation', value: 'Being verified' },
    { label: 'Main intakes', value: 'Scholarship and self-financed applications open at set times of the year (see the Embassy schedule)' },
  ],
  overview: {
    system: 'Bachelor’s degrees, master’s degrees and PhDs at central, state, deemed and private universities and institutes, plus diploma courses. The Embassy of India in Kathmandu lists separate application schemes for diploma, undergraduate, postgraduate and PhD study.',
    fields: ['Engineering and technology (B.E./B.Tech)', 'Medicine (MBBS/BDS, self-financed)', 'Pharmacy', 'Agriculture and food technology', 'Nursing', 'Ayurveda, Homeopathy and Unani (AYUSH)', 'Hospitality and hotel management'],
    cities: [],
    advantages: ['Government of India scholarships for Nepali students (around 1,500 scholarships/seats a year)', 'Courses from diploma to PhD in many fields', 'Neighbouring country, so family visits are simpler'],
  },
  costs: {
    tuition: [],
    tuitionNote: 'Tuition and living costs for India are still being verified, so we are not showing figures yet. The Embassy of India says self-financed (SFS) students should check each institute’s own website for fees, and that the Government of India gives no financial aid or concession to students admitted under the SFS scheme.',
    living: [],
    cityNote: '',
    requirement: {
      type: 'official',
      text: 'For the self-financed medical scheme (MBBS/BDS) the Embassy of India in Kathmandu asks applicants to submit proof of financial capacity (a bank statement). No fixed amount is published on that page.',
      source: { label: 'Embassy of India, Kathmandu – Self Finance Scheme (Medical)', url: 'https://www.indembkathmandu.gov.in/sfsm' },
    },
  },
  admission: {
    academic: [
      'Self-financed MBBS/BDS (Embassy of India, Kathmandu): at least 50% aggregate marks, with at least 50% in Physics, Chemistry and Biology separately and 50% in English, in a qualification equivalent to Indian 10+2 (with an AIU equivalence certificate).',
      'Self-financed MBBS/BDS: NEET-UG at or above the 50th percentile in the year you apply.',
      'Other courses: eligibility is set by each scholarship scheme and each institute.',
    ],
    language: ['Language requirements depend on the institute and course. Check the institute’s own admission page.'],
    documents: [
      'Passport (first four pages)',
      'Citizenship certificate with English translation',
      'Birth certificate with English translation',
      'Character certificate',
      '10+2 marksheets and percentage conversion',
      'Valid NEET-UG scorecard (for MBBS/BDS)',
      'Proof of financial capacity (for self-financed seats)',
    ],
    timeline: [
      'Self-financed MBBS/BDS applications usually open in May/June (offline, submitted to the Education Wing, Embassy of India, Kathmandu).',
      'Scholarship schemes open at different times: for example ABVGSS (undergraduate) in February/March and SJSS (postgraduate and PhD) in February/March.',
      'Always check the Embassy notice for the exact dates and last date each year.',
    ],
    note: 'The Embassy of India says it does not recognise or receive applications through education consultants, middlemen or agencies in Nepal. Apply directly.',
  },
  visa: {
    name: 'Confirm with the Embassy',
    overview: 'We have not yet confirmed the current entry and residence rules for Nepali students from an official source, so we do not state them here. Check with the Embassy of India in Kathmandu before you travel.',
    requirements: [
      { label: 'Official rules', text: 'Confirm current entry and residence requirements for Nepali citizens with the Embassy of India in Kathmandu.', type: 'verify' },
    ],
    processing: 'Being verified.',
  },
  fit: {
    suits: ['Students seeking a Government of India scholarship for study in India', 'Students aiming for professional courses such as engineering, pharmacy, nursing or AYUSH', 'Students who want to study close to home'],
    pros: ['Government scholarship schemes for Nepali students at diploma, undergraduate, postgraduate and PhD level', 'Very wide choice of institutions and courses'],
    cons: ['Self-financed seats (including MBBS/BDS) receive no scholarship or concession from the Government of India', 'Several scheme deadlines fall in the same few months, so plan early'],
  },
  sources: [
    { label: 'Embassy of India, Kathmandu – Education and scholarships', url: 'https://www.indembkathmandu.gov.in/about-education-and-scholarship' },
    { label: 'Embassy of India, Kathmandu – Self Finance Scheme (Medical)', url: 'https://www.indembkathmandu.gov.in/sfsm' },
    { label: 'Study in India (Government of India)', url: 'https://www.studyinindia.gov.in/' },
  ],
  verify: [
    'Current entry and residence rules for Nepali students.',
    'Tuition, living costs and part-time work rules.',
    'Post-study options.',
    'Exact opening and closing dates for each scholarship and self-financed scheme this year.',
  ],
}

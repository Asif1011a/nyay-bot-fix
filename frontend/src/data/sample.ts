/**
 * Sample content for the design review. The questions and case are invented.
 * The statute text is quoted word for word from the Consumer Protection Act, 2019
 * (read at advocatekhoj.com on 10 Dec 2026).
 */
import { TEMPLATES, type Language } from '../lib/documents';
import { t } from '../lib/i18n';
import type { Passage } from '../lib/law';
import { newId, type CaseFile } from '../lib/store';

export type SampleSource = { id: number; n: string; heading: string; text: Passage };

export const ACT = 'Consumer Protection Act, 2019';

export const SOURCES: SampleSource[] = [
  {
    id: 1,
    n: '2(10)',
    heading: 'Meaning of “defect”',
    text: [
      '“defect” means any ',
      'fault, imperfection or shortcoming in the quality',
      ', quantity, potency, purity or standard which is required to be maintained by or under any law for the time being in force or under any contract, express or implied or as is claimed by the trader in any manner whatsoever in relation to any goods or product …',
    ],
  },
  {
    id: 2,
    n: '39(1)',
    heading: 'Findings of District Commission',
    text: [
      '(a) to remove the defect pointed out by the appropriate laboratory from the goods in question; (b) to replace the goods with new goods of similar description which shall be free from any defect; (c) ',
      'to return to the complainant the price',
      ', or, as the case may be, the charges paid by the complainant along with such interest on such price or charges as may be decided; …',
    ],
  },
  {
    id: 3,
    n: '34(2)(d)',
    heading: 'Jurisdiction of District Commission',
    text: [
      'A complaint shall be instituted in a District Commission within the local limits of whose jurisdiction … ',
      'the complainant resides or personally works for gain',
      '.',
    ],
  },
  {
    id: 4,
    n: '69(1)',
    heading: 'Limitation period',
    text: [
      'The District Commission, the State Commission or the National Commission shall not admit a complaint unless it is filed ',
      'within two years from the date on which the cause of action has arisen',
      '.',
    ],
  },
];

export const INTAKE = [
  { label: 'Fault noticed', question: 'When did you first notice the fault?', options: ['Within 10 days', 'Later, but under warranty', 'After the warranty ended', 'Not sure'] },
  { label: 'Seller’s reply', question: 'What did the seller say?', options: ['Refused', 'Offered a repair only', 'Did not reply', 'I have not asked yet'] },
  { label: 'You want', question: 'What outcome do you want?', options: ['Full refund', 'Replacement', 'Repair'] },
  { label: 'Proof of purchase', question: 'Do you have the bill or order email?', options: ['Yes', 'No', 'I can download it'] },
] as const;

export const ANSWER: { text: string; source: SampleSource }[] = [
  { text: 'A phone that stops switching on falls short of the quality you were promised when you bought it. The law calls that a defect.', source: SOURCES[0] },
  { text: 'If the consumer commission agrees with you, it can order the seller to repair the phone, replace it, or return your money with interest.', source: SOURCES[1] },
  { text: 'You do not need to travel to the seller’s city. You can file the complaint in the district where you live or work.', source: SOURCES[2] },
  { text: 'You have two years to file. After that, you would have to show a good reason for the delay.', source: SOURCES[3] },
];

/** What "Save as a case" makes from the example above. */
export const sampleCase = (): Partial<CaseFile> & { title: string } => ({
  title: t('Refund for a faulty phone'),
  question: t('I bought a phone online and it stopped switching on after nine days. The seller refuses to refund me.'),
  facts: [
    { label: t('Against'), value: t('Online seller') },
    { label: t('Amount paid'), value: '₹18,499' },
    { label: t('You want'), value: t('Full refund') },
  ],
  law: [
    { act: 'cpa', n: '39', act_name: ACT, heading: 'Findings of District Commission' },
    { act: 'cpa', n: '34', act_name: ACT, heading: 'Jurisdiction of District Commission' },
    { act: 'cpa', n: '69', act_name: ACT, heading: 'Limitation period' },
  ],
  steps: [
    { id: newId(), done: false, text: t('Ask the seller in writing'), detail: t('Email works. State the fault, the date and what you want.') },
    { id: newId(), done: false, text: t('Send a legal notice'), detail: t('It gives the seller a final date to respond and strengthens your record.') },
    { id: newId(), done: false, text: t('Call the National Consumer Helpline'), detail: t('They can contact the company for you.'), tel: '1915' },
    { id: newId(), done: false, text: t('File a consumer complaint online'), href: 'https://e-jagriti.gov.in/' },
  ],
  events: [
    { id: newId(), date: '2026-11-12', text: t('Bought the phone online') },
    { id: newId(), date: '2026-11-21', text: t('Phone stopped switching on') },
    { id: newId(), date: '2026-11-28', text: t('Seller refused a refund by chat') },
  ],
  dates: [{ id: newId(), date: '2028-11-20', text: t('Last day to file a consumer complaint'), why: t('Within two years of the problem'), act: 'cpa', n: '69' }],
  evidence: ['Bill or order confirmation', 'Photos or video of the fault', 'Messages with the seller', 'Warranty card', 'Service centre report'].map((text) => ({ id: newId(), text: t(text), have: false })),
  suggested: ['notice', 'consumer'],
});

/** Filled-in legal notices for the home page, one in each language. */
export const EXAMPLE_PAPERS = () => {
  const same = { matter: 'deposit', amount: '45000', days: '15', date: '2026-12-11', phone: '98••• •••••' };
  const people: [Language, Record<string, string>][] = [
    ['Hindi', { name: 'आशा राव', address: '12, गाँधी नगर, भोपाल', to: 'श्री मेहता', toAddress: '4, झील रोड, भोपाल', place: 'भोपाल', facts: 'मैंने 30 सितंबर 2026 को मकान खाली किया।\nजमा राशि अब तक वापस नहीं मिली है।' }],
    ['Tamil', { name: 'ஆஷா ராவ்', address: '12, காந்தி நகர், மதுரை', to: 'திரு. குமார்', toAddress: '4, ஏரிக்கரை சாலை, மதுரை', place: 'மதுரை', facts: '30 செப்டம்பர் 2026 அன்று வீட்டைக் காலி செய்தேன்.\nமுன்பணம் இன்னும் திருப்பித் தரப்படவில்லை.' }],
    ['English', { name: 'Asha Rao', address: '12 Gandhi Nagar, Pune', to: 'Mr Mehta', toAddress: '4 Lake Road, Pune', place: 'Pune', facts: 'I moved out of the flat on 30 September 2026.\nI returned the keys the same day.\nThe deposit has not been returned.' }],
  ];
  return people.map(([language, values]) => ({ language, blocks: TEMPLATES.notice.render(language, { ...same, ...values }) }));
};

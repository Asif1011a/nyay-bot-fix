import { t as say } from './i18n';
import { addDays, addMonths, daysUntil, isDate, longDate } from './dates';

export type Language = 'English' | 'Hindi' | 'Tamil';
export type Block = { kind: 'title' | 'heading' | 'para' | 'right' | 'item'; text: string; mark?: string };
export type Values = Record<string, string>;
export type Field = {
  id: string;
  label: string;
  type?: 'text' | 'area' | 'date' | 'amount' | 'choice';
  options?: [value: string, label: string][];
  hint?: string;
  optional?: boolean;
  /** The AI may tidy the wording of this field. */
  tidy?: boolean;
  when?: (v: Values) => boolean;
};
export type Kind = 'notice' | 'police' | 'consumer' | 'rti' | 'cheque';
export type Template = {
  kind: Kind;
  title: string;
  about: string;
  groups: { title: string; fields: Field[] }[];
  /** Sections the document relies on, for the reader to check. */
  law: (v: Values) => { act: string; n: string; label: string }[];
  after: string[];
  warn?: (v: Values) => string[];
  render: (language: Language, v: Values) => Block[];
};

// A missing detail is wrapped in these marks: highlighted on screen, a blank line in the file.
const OPEN = '⟦';
const CLOSE = '⟧';
export const GAP = /⟦([^⟧]*)⟧/g;
export const toBlank = (text: string) => text.replace(GAP, '__________');

const rupees = (raw: string) => {
  const n = Number(raw.replace(/[₹,\s]/g, ''));
  return raw.trim() && Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : raw;
};
const amount = (raw = '') => Number(raw.replace(/[₹,\s]/g, '')) || 0;
const lines = (text: string) => text.split('\n').map((l) => l.replace(/^\s*(?:\d+[.)]|[-•*])\s+/, '').trim()).filter(Boolean);
const numbered = (text: string[], from = 1): Block[] => text.map((t, i) => ({ kind: 'item', mark: `${from + i}.`, text: t }));
const para = (text: string): Block => ({ kind: 'para', text });
const heading = (text: string): Block => ({ kind: 'heading', text });

/** Reads one field for the document: formatted if filled, a marked gap if not. */
function reader(template: Pick<Template, 'groups'>, language: Language, v: Values) {
  const fields = new Map(template.groups.flatMap((g) => g.fields).map((f) => [f.id, f]));
  return (id: string) => {
    const f = fields.get(id)!;
    const raw = (v[id] ?? '').trim();
    if (!raw) return `${OPEN}${f.label}${CLOSE}`;
    if (f.type === 'date') return longDate(raw, language);
    if (f.type === 'amount') return rupees(raw);
    return raw;
  };
}
const pick =
  (language: Language) =>
  (en: string, hi: string, ta: string): string =>
    language === 'Hindi' ? hi : language === 'Tamil' ? ta : en;

const ME: Field[] = [
  { id: 'name', label: 'Your full name' },
  { id: 'address', label: 'Your address', type: 'area' },
  { id: 'phone', label: 'Your phone or email' },
];
const END: Field[] = [
  { id: 'place', label: 'Place' },
  { id: 'date', label: 'Date of this document', type: 'date' },
];
const FACTS = (hint: string): Field => ({ id: 'facts', label: 'What happened', type: 'area', hint, tidy: true });
const PAPERS: Field = { id: 'papers', label: 'Copies you will attach', type: 'area', optional: true, hint: 'One on each line' };

type T = (en: string, hi: string, ta: string) => string;
type Get = (id: string) => string;

const from = (t: T, g: Get): Block => para(`${t('From', 'प्रेषक', 'அனுப்புநர்')}\n${g('name')}\n${g('address')}\n${g('phone')}`);
const sign = (t: T, g: Get): Block[] => [
  para(`${t('Place', 'स्थान', 'இடம்')}: ${g('place')}\n${t('Date', 'दिनांक', 'தேதி')}: ${g('date')}`),
  { kind: 'right', text: `\n______________________\n${t('Signature', 'हस्ताक्षर', 'கையொப்பம்')}\n${g('name')}` },
];
const papers = (t: T, v: Values): Block[] =>
  v.papers?.trim() ? [heading(t('Copies attached', 'संलग्न प्रतियाँ', 'இணைக்கப்பட்ட நகல்கள்')), ...numbered(lines(v.papers))] : [];
const facts = (g: Get) => lines(g('facts'));

const CPA: [string, string, string] = [
  'Consumer Protection Act, 2019',
  'उपभोक्ता संरक्षण अधिनियम, 2019 (Consumer Protection Act, 2019)',
  'நுகர்வோர் பாதுகாப்புச் சட்டம், 2019 (Consumer Protection Act, 2019)',
];
const WAGES: [string, string, string] = ['Code on Wages, 2019', 'मजदूरी संहिता, 2019 (Code on Wages, 2019)', 'ஊதியச் சட்டத் தொகுப்பு, 2019 (Code on Wages, 2019)'];
const BNSS: [string, string, string] = [
  'Bharatiya Nagarik Suraksha Sanhita, 2023',
  'भारतीय नागरिक सुरक्षा संहिता, 2023',
  'பாரதிய நாகரிக் சுரக்ஷா சன்ஹிதா, 2023 (Bharatiya Nagarik Suraksha Sanhita, 2023)',
];
const RTI: [string, string, string] = ['Right to Information Act, 2005', 'सूचना का अधिकार अधिनियम, 2005', 'தகவல் அறியும் உரிமைச் சட்டம், 2005'];
const NI: [string, string, string] = [
  'Negotiable Instruments Act, 1881',
  'परक्राम्य लिखत अधिनियम, 1881 (Negotiable Instruments Act, 1881)',
  'மாற்றுமுறை ஆவணச் சட்டம், 1881 (Negotiable Instruments Act, 1881)',
];

const notice: Template = {
  kind: 'notice',
  title: 'Legal notice',
  about: 'A formal letter that states your claim and sets a final date to respond.',
  groups: [
    {
      title: 'The dispute',
      fields: [
        {
          id: 'matter',
          label: 'What is it about?',
          type: 'choice',
          options: [['deposit', 'Rent deposit'], ['salary', 'Unpaid salary'], ['refund', 'Refund or faulty goods'], ['money', 'Money lent'], ['other', 'Something else']],
        },
        { id: 'subject', label: 'Subject in a few words', when: (v) => v.matter === 'other' },
        {
          id: 'left',
          label: 'Do you still work there?',
          type: 'choice',
          options: [['no', 'No, I have left'], ['yes', 'Yes']],
          when: (v) => v.matter === 'salary',
        },
        FACTS('Dates, amounts and what was said. Start a new line for each event.'),
        { id: 'amount', label: 'Amount you are owed', type: 'amount', when: (v) => v.matter !== 'other' },
        { id: 'demand', label: 'What you want them to do', type: 'area', hint: 'For example: remove the post and confirm in writing', when: (v) => v.matter === 'other' },
        { id: 'days', label: 'Time to respond', type: 'choice', options: [['7', '7 days'], ['15', '15 days'], ['30', '30 days']] },
      ],
    },
    { title: 'Who it is for', fields: [{ id: 'to', label: 'Their name' }, { id: 'toAddress', label: 'Their address', type: 'area' }] },
    { title: 'Your details', fields: [...ME, ...END, PAPERS] },
  ],
  law: (v) =>
    v.matter === 'salary'
      ? [{ act: 'wages', n: '17', label: 'Time limit for paying wages' }, { act: 'wages', n: '45', label: 'Claims for unpaid wages' }]
      : v.matter === 'refund'
        ? [{ act: 'cpa', n: '39', label: 'What the Commission can order' }]
        : [],
  after: [
    'Print two copies and sign both. Keep one.',
    'Send it by Speed Post or registered post with proof of delivery, and keep the receipt.',
    'You can also email it. Note the date they receive it.',
  ],
  warn: (v) => (v.matter === 'deposit' ? [say('Rent deposits depend on your agreement and state law, so this notice does not name a section. A lawyer can add one.')] : []),
  render: (language, v) => {
    const t = pick(language);
    const g = reader(notice, language, v);
    const m = v.matter || 'other';
    const subject = {
      deposit: t('Return of my security deposit', 'मेरी सुरक्षा जमा राशि की वापसी', 'எனது முன்பணத்தைத் திருப்பித் தருவது குறித்து'),
      salary: t('Payment of my unpaid salary', 'मेरे बकाया वेतन का भुगतान', 'எனது நிலுவை ஊதியத்தை வழங்குவது குறித்து'),
      refund: t('Refund for faulty goods or service', 'खराब वस्तु या सेवा के लिए धन वापसी', 'குறைபாடுள்ள பொருள் அல்லது சேவைக்கான பணத்தைத் திருப்பித் தருவது குறித்து'),
      money: t('Return of money lent by me', 'मेरे द्वारा उधार दी गई राशि की वापसी', 'நான் கடனாகக் கொடுத்த பணத்தைத் திருப்பித் தருவது குறித்து'),
      other: g('subject'),
    }[m];
    const law: Record<string, string> = {
      deposit: t(
        'The deposit is my money, held by you as security. You may keep only unpaid dues and the cost of damage that I caused, and you must show how any deduction was worked out.',
        'जमा राशि मेरी धनराशि है, जो आपके पास केवल सुरक्षा के रूप में रखी गई थी। आप इसमें से केवल बकाया देय और मेरे कारण हुई क्षति का खर्च काट सकते हैं, और हर कटौती का हिसाब देना आपकी जिम्मेदारी है।',
        'முன்பணம் என்னுடைய பணம். அது உங்களிடம் பாதுகாப்புக்காக மட்டுமே வைக்கப்பட்டது. செலுத்தப்படாத நிலுவையையும் என்னால் ஏற்பட்ட சேதத்தின் செலவையும் மட்டுமே நீங்கள் கழிக்கலாம். ஒவ்வொரு கழிவுக்கும் கணக்குக் காட்ட வேண்டும்.',
      ),
      salary:
        v.left === 'yes'
          ? t(
              `Section 17 of the ${WAGES[0]} requires monthly wages to be paid before the seventh day of the following month ends.`,
              `${WAGES[1]} की धारा 17 के अनुसार मासिक वेतन का भुगतान अगले महीने के सातवें दिन की समाप्ति से पहले किया जाना आवश्यक है।`,
              `${WAGES[2]} பிரிவு 17-இன்படி, மாத ஊதியம் அடுத்த மாதத்தின் ஏழாம் நாள் முடிவதற்குள் வழங்கப்பட வேண்டும்.`,
            )
          : t(
              `Section 17 of the ${WAGES[0]} requires all wages to be paid within two working days after an employee resigns or is removed.`,
              `${WAGES[1]} की धारा 17 के अनुसार कर्मचारी के त्यागपत्र देने या हटाए जाने के दो कार्य दिवसों के भीतर पूरे वेतन का भुगतान किया जाना आवश्यक है।`,
              `${WAGES[2]} பிரிவு 17-இன்படி, ஊழியர் ராஜினாமா செய்த அல்லது நீக்கப்பட்ட இரண்டு வேலை நாட்களுக்குள் முழு ஊதியமும் வழங்கப்பட வேண்டும்.`,
            ),
      refund: t(
        `Under section 39 of the ${CPA[0]}, the Consumer Commission can order the removal of a defect, replacement of the goods, or return of the price with interest, and can award compensation.`,
        `${CPA[1]} की धारा 39 के अंतर्गत उपभोक्ता आयोग दोष दूर करने, वस्तु बदलने, या ब्याज सहित मूल्य लौटाने का आदेश दे सकता है, और मुआवजा भी दिला सकता है।`,
        `${CPA[2]} பிரிவு 39-இன்படி, குறைபாட்டை நீக்கவும், பொருளை மாற்றித் தரவும், வட்டியுடன் விலையைத் திருப்பித் தரவும், இழப்பீடு வழங்கவும் நுகர்வோர் ஆணையம் உத்தரவிடலாம்.`,
      ),
    };
    const pay = t(`pay me ${g('amount')}`, `मुझे ${g('amount')} का भुगतान करें`, `எனக்கு ${g('amount')} செலுத்தவும்`);
    const days = v.days || '15';
    const demand =
      m === 'other'
        ? [
            para(t(`Within ${days} days of receiving this notice, I ask you to do the following:`, `यह नोटिस मिलने के ${days} दिनों के भीतर आपसे निम्नलिखित करने की माँग है:`, `இந்த அறிவிப்பு கிடைத்த ${days} நாட்களுக்குள் பின்வருவதைச் செய்யுமாறு கோருகிறேன்:`)),
            ...numbered(lines(g('demand'))),
          ]
        : [para(t(`I ask you to ${pay} within ${days} days of receiving this notice.`, `यह नोटिस मिलने के ${days} दिनों के भीतर ${pay}।`, `இந்த அறிவிப்பு கிடைத்த ${days} நாட்களுக்குள் ${pay}.`))];
    return [
      { kind: 'title', text: t('LEGAL NOTICE', 'कानूनी नोटिस', 'சட்ட அறிவிப்பு') },
      { kind: 'right', text: `${t('Date', 'दिनांक', 'தேதி')}: ${g('date')}` },
      from(t, g),
      para(`${t('To', 'सेवा में', 'பெறுநர்')}\n${g('to')}\n${g('toAddress')}`),
      heading(`${t('Subject', 'विषय', 'பொருள்')}: ${subject}`),
      para(t('The facts of this matter are as follows:', 'इस मामले के तथ्य इस प्रकार हैं:', 'இந்த விவகாரத்தின் உண்மைகள் பின்வருமாறு:')),
      ...numbered(facts(g)),
      ...(law[m] ? [para(law[m])] : []),
      ...demand,
      para(
        t(
          'If you do not do so, I will take legal action without further notice, and I will ask for the cost of that action from you.',
          'ऐसा न होने पर, बिना किसी और सूचना के कानूनी कार्रवाई की जाएगी, और उसका खर्च भी आपसे माँगा जाएगा।',
          'அவ்வாறு செய்யாவிட்டால், மேலும் அறிவிப்பின்றி சட்ட நடவடிக்கை எடுப்பேன். அதற்கான செலவையும் உங்களிடமிருந்து கோருவேன்.',
        ),
      ),
      para(t('I have kept a copy of this notice.', 'इस नोटिस की एक प्रति मेरे पास सुरक्षित है।', 'இந்த அறிவிப்பின் நகல் என்னிடம் உள்ளது.')),
      ...papers(t, v),
      ...sign(t, g),
    ];
  },
};

const police: Template = {
  kind: 'police',
  title: 'Police complaint',
  about: 'A written complaint that asks the police to register an FIR.',
  groups: [
    {
      title: 'Where it goes',
      fields: [
        {
          id: 'level',
          label: 'Who are you writing to?',
          type: 'choice',
          options: [['station', 'The police station'], ['sp', 'The Superintendent, because the station refused']],
        },
        { id: 'station', label: 'Police station' },
        { id: 'district', label: 'District and state' },
        { id: 'refused', label: 'When did the station refuse?', type: 'date', when: (v) => v.level === 'sp' },
      ],
    },
    {
      title: 'What happened',
      fields: [
        { id: 'subject', label: 'The complaint in a few words', hint: 'For example: theft of my scooter' },
        { id: 'when', label: 'Date it happened', type: 'date' },
        { id: 'time', label: 'Time', optional: true },
        { id: 'where', label: 'Place it happened' },
        FACTS('Write what you saw and know, in order. Start a new line for each event.'),
        { id: 'who', label: 'Who did it', type: 'area', optional: true, hint: 'Names, phone numbers or descriptions, if you know them' },
        { id: 'loss', label: 'What you lost', type: 'area', optional: true, hint: 'Money, property or injuries' },
        { id: 'witnesses', label: 'Witnesses', type: 'area', optional: true, hint: 'One on each line' },
      ],
    },
    { title: 'Your details', fields: [...ME, ...END, PAPERS] },
  ],
  law: (v) => [
    { act: 'bnss', n: '173', label: v.level === 'sp' ? 'Writing to the Superintendent after a refusal' : 'How police must record a complaint' },
    { act: 'bns', n: '217', label: 'False complaints are an offence' },
  ],
  after: [
    'Sign two copies. Ask the station to stamp and date yours.',
    'If it is registered as an FIR, you are entitled to a free copy.',
    'If you send it by email, sign it at the station within three days.',
  ],
  warn: (v) => [
    say('If you or anyone else is in danger, call 112 first. If money was taken online, call 1930 first.'),
    ...(v.level === 'sp' ? [say('Send this one by post. Section 173(4) asks for it in writing and by post.')] : []),
  ],
  render: (language, v) => {
    const t = pick(language);
    const g = reader(police, language, v);
    const sp = v.level === 'sp';
    const extra = (title: string, id: string): Block[] => (v[id]?.trim() ? [heading(title), ...lines(v[id]).map(para)] : []);
    const time = v.time?.trim() ? `, ${v.time.trim()}` : '';
    return [
      { kind: 'title', text: t('COMPLAINT TO THE POLICE', 'पुलिस को शिकायत', 'காவல்துறைக்குப் புகார்') },
      { kind: 'right', text: `${t('Date', 'दिनांक', 'தேதி')}: ${g('date')}` },
      para(
        sp
          ? `${t('To', 'सेवा में', 'பெறுநர்')}\n${t('The Superintendent of Police', 'पुलिस अधीक्षक', 'காவல் கண்காணிப்பாளர்')}\n${g('district')}`
          : `${t('To', 'सेवा में', 'பெறுநர்')}\n${t('The Officer in Charge', 'थाना प्रभारी', 'காவல் நிலைய ஆய்வாளர்')}\n${g('station')}\n${g('district')}`,
      ),
      from(t, g),
      heading(`${t('Subject', 'विषय', 'பொருள்')}: ${g('subject')}`),
      para(
        t(
          `The incident took place on ${g('when')}${time}, at ${g('where')}. The facts are as follows:`,
          `यह घटना ${g('when')}${time} को ${g('where')} में हुई। तथ्य इस प्रकार हैं:`,
          `இந்தச் சம்பவம் ${g('when')}${time} அன்று ${g('where')} என்ற இடத்தில் நடந்தது. உண்மைகள் பின்வருமாறு:`,
        ),
      ),
      ...numbered(facts(g)),
      ...extra(t('Person complained against', 'जिसके विरुद्ध शिकायत है', 'யார் மீது புகார்'), 'who'),
      ...extra(t('Loss or injury', 'हानि या चोट', 'இழப்பு அல்லது காயம்'), 'loss'),
      ...extra(t('Witnesses', 'गवाह', 'சாட்சிகள்'), 'witnesses'),
      heading(t('Request', 'निवेदन', 'கோரிக்கை')),
      ...(sp
        ? [
            para(
              t(
                `I gave this information to the officer in charge of ${g('station')} on ${g('refused')}, and it was not recorded. I am therefore writing to you under section 173(4) of the ${BNSS[0]}. I ask you to have the case registered and investigated.`,
                `यह सूचना ${g('refused')} को ${g('station')} के थाना प्रभारी को दी गई थी, पर इसे दर्ज नहीं किया गया। इसलिए ${BNSS[1]} की धारा 173(4) के अंतर्गत यह आवेदन आपको भेजा जा रहा है। निवेदन है कि मामला दर्ज कराकर इसकी जाँच कराई जाए।`,
                `இந்தத் தகவலை ${g('refused')} அன்று ${g('station')} காவல் நிலையப் பொறுப்பு அதிகாரியிடம் கொடுத்தேன். அது பதிவு செய்யப்படவில்லை. எனவே ${BNSS[2]} பிரிவு 173(4)-இன்கீழ் உங்களுக்கு எழுதுகிறேன். வழக்கைப் பதிவு செய்து விசாரிக்க நடவடிக்கை எடுக்குமாறு கேட்டுக்கொள்கிறேன்.`,
              ),
            ),
          ]
        : numbered([
            t(
              `Please register an FIR under section 173 of the ${BNSS[0]} and investigate.`,
              `कृपया ${BNSS[1]} की धारा 173 के अंतर्गत एफआईआर दर्ज कर जाँच करें।`,
              `${BNSS[2]} பிரிவு 173-இன்கீழ் முதல் தகவல் அறிக்கை பதிவு செய்து விசாரிக்கவும்.`,
            ),
            t(
              'Please give me a free copy of the FIR, as section 173(2) requires.',
              'कृपया धारा 173(2) के अनुसार एफआईआर की एक निःशुल्क प्रति मुझे दें।',
              'பிரிவு 173(2)-இன்படி முதல் தகவல் அறிக்கையின் நகலை எனக்குக் கட்டணமின்றி வழங்கவும்.',
            ),
          ])),
      para(
        t(
          'What I have written here is true to the best of my knowledge and belief.',
          'यहाँ लिखी गई सभी बातें मेरी जानकारी और विश्वास के अनुसार सत्य हैं।',
          'இங்கு நான் எழுதியவை அனைத்தும் எனக்குத் தெரிந்தவரை உண்மை.',
        ),
      ),
      ...papers(t, v),
      ...sign(t, g),
    ];
  },
};

const consumer: Template = {
  kind: 'consumer',
  title: 'Consumer complaint',
  about: 'A complaint to the District Consumer Commission about goods or a service.',
  groups: [
    {
      title: 'The purchase',
      fields: [
        { id: 'item', label: 'What you bought' },
        { id: 'bought', label: 'Date you bought it', type: 'date' },
        { id: 'paid', label: 'Amount you paid', type: 'amount' },
        { id: 'arose', label: 'Date the problem first arose', type: 'date' },
        FACTS('What went wrong and what you did about it. Start a new line for each event.'),
      ],
    },
    {
      title: 'What you want',
      fields: [
        { id: 'relief', label: 'Main request', type: 'choice', options: [['refund', 'Full refund'], ['replace', 'Replacement'], ['repair', 'Repair']] },
        { id: 'compensation', label: 'Compensation for your trouble', type: 'amount', optional: true },
      ],
    },
    {
      title: 'Who it is against',
      fields: [
        { id: 'to', label: 'Seller or company name' },
        { id: 'toAddress', label: 'Their address', type: 'area' },
        { id: 'district', label: 'District of the Commission' },
        { id: 'basis', label: 'Why that district?', type: 'choice', options: [['live', 'I live or work there'], ['seller', 'The seller is there'], ['arose', 'The problem arose there']] },
      ],
    },
    { title: 'Your details', fields: [...ME, ...END, PAPERS] },
  ],
  law: () => [
    { act: 'cpa', n: '35', label: 'Who can complain, and how' },
    { act: 'cpa', n: '34', label: 'Which Commission' },
    { act: 'cpa', n: '69', label: 'Two-year time limit' },
    { act: 'cpa', n: '39', label: 'What the Commission can order' },
  ],
  after: [
    'File it online at e-jagriti.gov.in or at the District Commission office.',
    'Check the filing fee there. Ask whether you need an affidavit with it.',
    'Attach copies and keep the originals.',
  ],
  warn: (v) => {
    const out: string[] = [];
    if (amount(v.paid) > 5_000_000) out.push(say('You paid more than ₹50 lakh, so this goes to the State Commission or higher, not the District Commission.'));
    if (isDate(v.arose ?? '')) {
      const last = addDays(addMonths(v.arose, 24), -1);
      out.push(
        daysUntil(last) < 0
          ? say('The two-year limit ended on {date}. You must explain the delay, so speak to a lawyer first.', { date: longDate(last) })
          : say('File by {date}, two years from the day the problem arose.', { date: longDate(last) }),
      );
    }
    return out;
  },
  render: (language, v) => {
    const t = pick(language);
    const g = reader(consumer, language, v);
    const main = {
      refund: t(`Return the price of ${g('paid')} with interest.`, `${g('paid')} का मूल्य ब्याज सहित लौटाया जाए।`, `${g('paid')} விலையை வட்டியுடன் திருப்பித் தர வேண்டும்.`),
      replace: t('Replace the goods with new ones free from any defect.', 'वस्तु के बदले दोषरहित नई वस्तु दी जाए।', 'குறைபாடில்லாத புதிய பொருளை மாற்றித் தர வேண்டும்.'),
      repair: t('Remove the defect free of charge.', 'दोष को निःशुल्क दूर किया जाए।', 'குறைபாட்டைக் கட்டணமின்றி நீக்க வேண்டும்.'),
    }[v.relief || 'refund']!;
    const basis = {
      live: t('I live or work for gain within this district.', 'मेरा निवास या कार्यस्थल इसी जिले में है।', 'நான் இந்த மாவட்டத்தில் வசிக்கிறேன் அல்லது பணிபுரிகிறேன்.'),
      seller: t('The opposite party lives or carries on business within this district.', 'विपक्षी पक्ष का निवास या व्यवसाय इसी जिले में है।', 'எதிர்தரப்பினர் இந்த மாவட்டத்தில் வசிக்கிறார் அல்லது தொழில் செய்கிறார்.'),
      arose: t('The cause of action arose within this district.', 'वाद का कारण इसी जिले में उत्पन्न हुआ।', 'வழக்குக்கான காரணம் இந்த மாவட்டத்தில் எழுந்தது.'),
    }[v.basis || 'live']!;
    const relief = [
      main,
      ...(v.compensation?.trim()
        ? [t(`Pay ${g('compensation')} as compensation.`, `${g('compensation')} मुआवजे के रूप में दिए जाएँ।`, `${g('compensation')} இழப்பீடாக வழங்க வேண்டும்.`)]
        : []),
      t('Pay the cost of this complaint.', 'इस शिकायत का खर्च दिलाया जाए।', 'இந்தப் புகாருக்கான செலவை வழங்க வேண்டும்.'),
      t('Any other order the Commission finds fair.', 'कोई अन्य आदेश जो आयोग उचित समझे।', 'ஆணையம் நியாயம் எனக் கருதும் வேறு உத்தரவு.'),
    ];
    return [
      {
        kind: 'title',
        text: t(
          `BEFORE THE DISTRICT CONSUMER DISPUTES REDRESSAL COMMISSION, ${g('district')}`,
          `जिला उपभोक्ता विवाद प्रतितोष आयोग, ${g('district')} के समक्ष`,
          `மாவட்ட நுகர்வோர் குறைதீர் ஆணையம், ${g('district')} முன்பாக`,
        ),
      },
      para(t('Consumer Complaint No. __________', 'उपभोक्ता शिकायत संख्या __________', 'நுகர்வோர் புகார் எண் __________')),
      para(`${g('name')}\n${g('address')}\n${g('phone')}\n${t('Complainant', 'शिकायतकर्ता', 'புகார்தாரர்')}`),
      para(`${t('against', 'बनाम', 'எதிராக')}`),
      para(`${g('to')}\n${g('toAddress')}\n${t('Opposite party', 'विपक्षी पक्ष', 'எதிர்தரப்பினர்')}`),
      heading(t(`Complaint under section 35 of the ${CPA[0]}`, `${CPA[1]} की धारा 35 के अंतर्गत शिकायत`, `${CPA[2]} பிரிவு 35-இன்கீழ் புகார்`)),
      heading(t('Facts', 'तथ्य', 'உண்மைகள்')),
      ...numbered([
        t(
          `I bought ${g('item')} from the opposite party on ${g('bought')} and paid ${g('paid')}.`,
          `${g('bought')} को विपक्षी पक्ष से ${g('item')} खरीदा गया और ${g('paid')} का भुगतान किया गया।`,
          `${g('bought')} அன்று எதிர்தரப்பினரிடமிருந்து ${g('item')} வாங்கி ${g('paid')} செலுத்தினேன்.`,
        ),
        ...facts(g),
      ]),
      heading(t('Jurisdiction and time', 'अधिकार क्षेत्र और समय सीमा', 'அதிகார வரம்பும் காலமும்')),
      para(basis),
      para(
        t(
          `The problem arose on ${g('arose')}. This complaint is filed under the time limit in section 69 of the Act.`,
          `समस्या ${g('arose')} को उत्पन्न हुई। यह शिकायत अधिनियम की धारा 69 की समय सीमा के अनुसार प्रस्तुत है।`,
          `பிரச்சினை ${g('arose')} அன்று எழுந்தது. சட்டத்தின் பிரிவு 69-இல் உள்ள கால வரம்பின்படி இந்தப் புகார் தாக்கல் செய்யப்படுகிறது.`,
        ),
      ),
      heading(t('Orders requested', 'माँगी गई राहत', 'கோரப்படும் உத்தரவுகள்')),
      para(
        t(
          'I ask the Commission to order the opposite party, under section 39 of the Act, to:',
          'आयोग से निवेदन है कि अधिनियम की धारा 39 के अंतर्गत विपक्षी पक्ष को निम्नलिखित आदेश दिए जाएँ:',
          'சட்டத்தின் பிரிவு 39-இன்கீழ் எதிர்தரப்பினருக்குப் பின்வருமாறு உத்தரவிடுமாறு ஆணையத்தை வேண்டுகிறேன்:',
        ),
      ),
      ...numbered(relief),
      ...papers(t, v),
      heading(t('Verification', 'सत्यापन', 'சரிபார்ப்பு')),
      para(
        t(
          `I, ${g('name')}, state that the facts above are true to the best of my knowledge and that I have hidden nothing important.`,
          `मैं, ${g('name')}, यह सत्यापन करता/करती हूँ कि ऊपर दिए गए तथ्य मेरी जानकारी के अनुसार सत्य हैं और कोई महत्वपूर्ण बात छिपाई नहीं गई है।`,
          `${g('name')} ஆகிய நான், மேலே கூறிய உண்மைகள் எனக்குத் தெரிந்தவரை உண்மை என்றும், முக்கியமான எதையும் மறைக்கவில்லை என்றும் உறுதி கூறுகிறேன்.`,
        ),
      ),
      ...sign(t, g),
    ];
  },
};

const rti: Template = {
  kind: 'rti',
  title: 'RTI application',
  about: 'A request for records or information from a government office.',
  groups: [
    {
      title: 'The office',
      fields: [
        { id: 'level', label: 'Which government?', type: 'choice', options: [['central', 'Central'], ['state', 'State or local']] },
        { id: 'office', label: 'Office name and address', type: 'area', hint: 'The office most likely to hold the records' },
      ],
    },
    {
      title: 'What you want to know',
      fields: [
        { id: 'info', label: 'Information you want', type: 'area', hint: 'Ask for records, not opinions. One request on each line.', tidy: true },
        { id: 'period', label: 'Period it covers', optional: true, hint: 'For example: April 2025 to March 2026' },
        { id: 'form', label: 'How you want it', type: 'choice', options: [['copies', 'Paper copies'], ['email', 'By email'], ['inspect', 'See the records in person']] },
        { id: 'life', label: 'Does it concern someone’s life or liberty?', type: 'choice', options: [['no', 'No'], ['yes', 'Yes']] },
      ],
    },
    {
      title: 'The fee',
      fields: [
        {
          id: 'fee',
          label: 'How you are paying',
          type: 'choice',
          options: [['order', 'Postal order'], ['draft', 'Demand draft'], ['online', 'Online'], ['bpl', 'No fee, I have a BPL certificate']],
        },
        { id: 'ref', label: 'Order, draft or payment number', optional: true, when: (v) => v.fee !== 'bpl' },
      ],
    },
    { title: 'Your details', fields: [...ME, ...END] },
  ],
  law: () => [
    { act: 'rti', n: '6', label: 'How to ask' },
    { act: 'rti', n: '7', label: 'Reply within 30 days' },
    { act: 'rti', n: '19', label: 'Appeal if they do not reply' },
  ],
  after: [
    'For central offices, you can paste this into rtionline.gov.in, which takes up to 3,000 characters.',
    'By post, use Speed Post or registered post and keep the receipt. Check the fee and how to pay it with the office.',
    'You do not have to say why you want the information.',
  ],
  render: (language, v) => {
    const t = pick(language);
    const g = reader(rti, language, v);
    const ref = v.ref?.trim() ? ` (${v.ref.trim()})` : '';
    const fee = {
      order: t(`I enclose the application fee by postal order${ref}.`, `आवेदन शुल्क पोस्टल ऑर्डर${ref} द्वारा संलग्न है।`, `விண்ணப்பக் கட்டணம் அஞ்சல் ஆணை${ref} மூலம் இணைக்கப்பட்டுள்ளது.`),
      draft: t(`I enclose the application fee by demand draft${ref}.`, `आवेदन शुल्क डिमांड ड्राफ्ट${ref} द्वारा संलग्न है।`, `விண்ணப்பக் கட்டணம் வரைவோலை${ref} மூலம் இணைக்கப்பட்டுள்ளது.`),
      online: t(`I have paid the application fee online${ref}.`, `आवेदन शुल्क का भुगतान ऑनलाइन${ref} किया गया है।`, `விண்ணப்பக் கட்டணம் இணையவழியில்${ref} செலுத்தப்பட்டுள்ளது.`),
      bpl: t('I am below the poverty line, so no fee is due. A copy of my certificate is attached.', 'मैं गरीबी रेखा से नीचे की श्रेणी में हूँ, इसलिए कोई शुल्क देय नहीं है। प्रमाणपत्र की प्रति संलग्न है।', 'நான் வறுமைக் கோட்டிற்குக் கீழ் உள்ளவர் என்பதால் கட்டணம் இல்லை. சான்றிதழின் நகல் இணைக்கப்பட்டுள்ளது.'),
    }[v.fee || 'order']!;
    const form = {
      copies: t('Please send paper copies to the address above.', 'कृपया कागज़ी प्रतियाँ ऊपर दिए गए पते पर भेजें।', 'மேலே உள்ள முகவரிக்குக் காகித நகல்களை அனுப்பவும்.'),
      email: t('Please send the information by email to the address above.', 'कृपया सूचना ऊपर दिए गए ईमेल पर भेजें।', 'மேலே உள்ள மின்னஞ்சலுக்குத் தகவலை அனுப்பவும்.'),
      inspect: t('I would like to inspect the records. Please tell me the date, time and place.', 'मुझे अभिलेखों का निरीक्षण करना है। कृपया तिथि, समय और स्थान बताएँ।', 'பதிவேடுகளை நேரில் பார்வையிட விரும்புகிறேன். தேதி, நேரம், இடம் ஆகியவற்றைத் தெரிவிக்கவும்.'),
    }[v.form || 'copies']!;
    const officer = v.level === 'state' ? t('The State Public Information Officer', 'राज्य लोक सूचना अधिकारी', 'மாநிலப் பொதுத் தகவல் அலுவலர்') : t('The Central Public Information Officer', 'केंद्रीय लोक सूचना अधिकारी', 'மத்தியப் பொதுத் தகவல் அலுவலர்');
    return [
      { kind: 'title', text: t(`APPLICATION UNDER THE ${RTI[0].toUpperCase()}`, `${RTI[1]} के अंतर्गत आवेदन`, `${RTI[2]} - விண்ணப்பம்`) },
      { kind: 'right', text: `${t('Date', 'दिनांक', 'தேதி')}: ${g('date')}` },
      para(`${t('To', 'सेवा में', 'பெறுநர்')}\n${officer}\n${g('office')}`),
      from(t, g),
      para(
        t(
          'I am a citizen of India. Under section 6(1) of the Act, I request the following information:',
          'मैं भारत का/की नागरिक हूँ। अधिनियम की धारा 6(1) के अंतर्गत निम्नलिखित सूचना देने का निवेदन है:',
          'நான் இந்தியக் குடிமகன்/குடிமகள். சட்டத்தின் பிரிவு 6(1)-இன்கீழ் பின்வரும் தகவலைக் கோருகிறேன்:',
        ),
      ),
      ...numbered(lines(g('info'))),
      ...(v.period?.trim() ? [para(`${t('Period', 'अवधि', 'காலம்')}: ${v.period.trim()}`)] : []),
      para(form),
      ...(v.life === 'yes'
        ? [
            para(
              t(
                'This information concerns the life or liberty of a person. Section 7(1) requires it to be given within 48 hours.',
                'यह सूचना किसी व्यक्ति के जीवन या स्वतंत्रता से संबंधित है। धारा 7(1) के अनुसार इसे 48 घंटे के भीतर दिया जाना आवश्यक है।',
                'இந்தத் தகவல் ஒருவரின் உயிர் அல்லது சுதந்திரம் தொடர்பானது. பிரிவு 7(1)-இன்படி 48 மணி நேரத்திற்குள் வழங்கப்பட வேண்டும்.',
              ),
            ),
          ]
        : [
            para(
              t(
                'Section 7(1) requires a reply within 30 days of receiving this application.',
                'धारा 7(1) के अनुसार यह आवेदन मिलने के 30 दिनों के भीतर उत्तर देना आवश्यक है।',
                'பிரிவு 7(1)-இன்படி இந்த விண்ணப்பம் கிடைத்த 30 நாட்களுக்குள் பதிலளிக்க வேண்டும்.',
              ),
            ),
          ]),
      para(
        t(
          'If another office holds this information, please transfer this application under section 6(3) and tell me.',
          'यदि यह सूचना किसी अन्य कार्यालय के पास है, तो कृपया धारा 6(3) के अंतर्गत यह आवेदन वहाँ भेजकर मुझे सूचित करें।',
          'இந்தத் தகவல் வேறு அலுவலகத்திடம் இருந்தால், பிரிவு 6(3)-இன்கீழ் இந்த விண்ணப்பத்தை அங்கு அனுப்பி எனக்குத் தெரிவிக்கவும்.',
        ),
      ),
      para(fee),
      ...sign(t, g),
    ];
  },
};

const cheque: Template = {
  kind: 'cheque',
  title: 'Cheque-bounce notice',
  about: 'The written demand you must send before you can go to court over a bounced cheque.',
  groups: [
    {
      title: 'The cheque',
      fields: [
        { id: 'number', label: 'Cheque number' },
        { id: 'drawn', label: 'Date on the cheque', type: 'date' },
        { id: 'amount', label: 'Cheque amount', type: 'amount' },
        { id: 'bank', label: 'Bank and branch it was drawn on' },
        { id: 'debt', label: 'What the money was for', type: 'area', hint: 'For example: repayment of a loan given on 3 March 2026', tidy: true },
      ],
    },
    {
      title: 'How it bounced',
      fields: [
        { id: 'mybank', label: 'Your bank and branch' },
        { id: 'told', label: 'Date your bank told you', type: 'date', hint: 'The date you received the return memo' },
        { id: 'reason', label: 'Reason on the memo', hint: 'For example: funds insufficient' },
      ],
    },
    { title: 'Who gave the cheque', fields: [{ id: 'to', label: 'Their name' }, { id: 'toAddress', label: 'Their address', type: 'area' }] },
    { title: 'Your details', fields: [...ME, ...END, PAPERS] },
  ],
  law: () => [
    { act: 'ni', n: '138', label: 'The offence and the notice' },
    { act: 'ni', n: '142', label: 'Going to court' },
  ],
  after: [
    'Send it by Speed Post or registered post and keep the receipt and delivery proof. You need them in court.',
    'They have 15 days from receiving it to pay.',
    'If they do not pay, you have one month after that to file a complaint. See a lawyer before then.',
  ],
  warn: (v) => {
    if (!isDate(v.told ?? '')) return [say('This notice must go out within 30 days of your bank telling you the cheque bounced.')];
    const last = addDays(v.told, 30);
    return [
      daysUntil(last) < 0
        ? say('The 30 days to send this notice ended on {date}. Speak to a lawyer before sending it.', { date: longDate(last) })
        : say('Send it by {date}. After that day you lose the right to this remedy for this return.', { date: longDate(last) }),
    ];
  },
  render: (language, v) => {
    const t = pick(language);
    const g = reader(cheque, language, v);
    return [
      { kind: 'title', text: t('NOTICE OF DEMAND FOR A DISHONOURED CHEQUE', 'अनादरित चेक के लिए माँग नोटिस', 'திரும்பிய காசோலைக்கான கோரிக்கை அறிவிப்பு') },
      para(t(`Under section 138 of the ${NI[0]}`, `${NI[1]} की धारा 138 के अंतर्गत`, `${NI[2]} பிரிவு 138-இன்கீழ்`)),
      { kind: 'right', text: `${t('Date', 'दिनांक', 'தேதி')}: ${g('date')}` },
      from(t, g),
      para(`${t('To', 'सेवा में', 'பெறுநர்')}\n${g('to')}\n${g('toAddress')}`),
      ...numbered([
        t(
          `You gave me cheque number ${g('number')} dated ${g('drawn')} for ${g('amount')}, drawn on ${g('bank')}.`,
          `आपने मुझे ${g('drawn')} दिनांकित, ${g('amount')} का चेक संख्या ${g('number')} दिया, जो ${g('bank')} पर आहरित था।`,
          `${g('drawn')} தேதியிட்ட, ${g('amount')} மதிப்புள்ள, ${g('bank')} வங்கியின் ${g('number')} எண்ணுள்ள காசோலையை நீங்கள் எனக்குக் கொடுத்தீர்கள்.`,
        ),
        t(
          `The cheque was given to pay a debt or liability you legally owe me: ${g('debt')}`,
          `यह चेक आपके द्वारा मुझे विधिक रूप से देय ऋण या दायित्व के भुगतान के लिए दिया गया था: ${g('debt')}`,
          `சட்டப்படி நீங்கள் எனக்குச் செலுத்த வேண்டிய கடன் அல்லது பொறுப்புக்காக இந்தக் காசோலை கொடுக்கப்பட்டது: ${g('debt')}`,
        ),
        t(
          `I presented it through ${g('mybank')} within its validity. It was returned unpaid with the reason “${g('reason')}”. My bank told me this on ${g('told')}.`,
          `वैधता अवधि के भीतर इसे ${g('mybank')} के माध्यम से प्रस्तुत किया गया। यह “${g('reason')}” कारण के साथ बिना भुगतान लौटा दिया गया। मेरे बैंक ने ${g('told')} को इसकी सूचना दी।`,
          `செல்லுபடியாகும் காலத்திற்குள் ${g('mybank')} வழியாக இதைச் சமர்ப்பித்தேன். “${g('reason')}” என்ற காரணத்துடன் பணம் வழங்கப்படாமல் திரும்பியது. எனது வங்கி ${g('told')} அன்று இதை எனக்குத் தெரிவித்தது.`,
        ),
      ]),
      para(
        t(
          `I demand that you pay me the cheque amount of ${g('amount')} within fifteen days of receiving this notice.`,
          `माँग है कि यह नोटिस मिलने के पंद्रह दिनों के भीतर चेक की राशि ${g('amount')} का मुझे भुगतान करें।`,
          `இந்த அறிவிப்பு கிடைத்த பதினைந்து நாட்களுக்குள் காசோலைத் தொகையான ${g('amount')}-ஐ எனக்குச் செலுத்துமாறு கோருகிறேன்.`,
        ),
      ),
      para(
        t(
          'If you do not pay within that time, I will file a criminal complaint against you under sections 138 and 142 of the Act, and take any other legal step open to me.',
          'इस अवधि में भुगतान न होने पर अधिनियम की धारा 138 और 142 के अंतर्गत आपके विरुद्ध आपराधिक शिकायत दायर की जाएगी, और उपलब्ध अन्य कानूनी कदम भी उठाए जाएँगे।',
          'அந்தக் காலத்திற்குள் செலுத்தாவிட்டால், சட்டத்தின் பிரிவுகள் 138 மற்றும் 142-இன்கீழ் உங்கள் மீது குற்றவியல் புகார் தாக்கல் செய்வேன். எனக்குள்ள பிற சட்ட நடவடிக்கைகளையும் எடுப்பேன்.',
        ),
      ),
      ...papers(t, v),
      ...sign(t, g),
    ];
  },
};

export const TEMPLATES: Record<Kind, Template> = { notice, police, consumer, rti, cheque };

/** Choices start on their first option, so the document is never ambiguous. */
export function startingValues(kind: Kind): Values {
  const fields = TEMPLATES[kind].groups.flatMap((g) => g.fields);
  return Object.fromEntries(fields.filter((f) => f.type === 'choice').map((f) => [f.id, f.id === 'days' ? '15' : f.options![0][0]]));
}

export const shownFields = (kind: Kind, v: Values) => TEMPLATES[kind].groups.flatMap((g) => g.fields).filter((f) => !f.when || f.when(v));
export const missing = (kind: Kind, v: Values) => shownFields(kind, v).filter((f) => !f.optional && !v[f.id]?.trim());

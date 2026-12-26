import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../lib/store.jsx';
import { CountUp, Icon, Reveal, Ring, useToast } from '../components/ui.jsx';
import { SCHOLARSHIP_LAUNCH } from '../lib/config.js';

const TABS = ['overview', 'programs', 'roadmap', 'prep', 'tracker'];
const CHECKED = '2026-12-26';

const PROGRAMS = [
  {
    id: 'mext', name: 'MEXT Scholarship', country: { en: 'Japan', km: 'ជប៉ុន' }, region: 'asia', funded: true, strip: 'linear-gradient(90deg,#ffffff,#BC002D)',
    detail: { en: 'Government scholarship for undergraduate study in Japan, usually through embassy recommendation.', km: 'អាហារូបករណ៍រដ្ឋាភិបាលសម្រាប់ថ្នាក់បរិញ្ញាបត្រនៅជប៉ុន ជាទូទៅតាមការណែនាំស្ថានទូត។' },
    timeline: [{ label: { en: 'Embassy application opens', km: 'បើកពាក្យសុំនៅស្ថានទូត' }, value: 'Apr–May (indicative)' }, { label: { en: 'Written tests and interview', km: 'ប្រឡងសរសេរ និងសម្ភាសន៍' }, value: 'Jun–Aug (indicative)' }],
    eligibility: { en: 'Grade 12 graduates, age limits, strong academic record.', km: 'បញ្ចប់ថ្នាក់ទី១២ មានកំណត់អាយុ និងលទ្ធផលសិក្សាល្អ។' },
  },
  {
    id: 'gks', name: 'Global Korea Scholarship (GKS)', country: { en: 'South Korea', km: 'កូរ៉េខាងត្បូង' }, region: 'asia', funded: true, strip: 'linear-gradient(90deg,#ffffff,#003478,#CD2E3A)',
    detail: { en: 'Korean government scholarship for undergraduate and graduate study, through the embassy or university track.', km: 'អាហារូបករណ៍រដ្ឋាភិបាលកូរ៉េសម្រាប់បរិញ្ញាបត្រ និងបរិញ្ញាបត្រជាន់ខ្ពស់ តាមស្ថានទូត ឬមហាវិទ្យាល័យ។' },
    timeline: [{ label: { en: 'Application window', km: 'រយៈពេលដាក់ពាក្យ' }, value: 'Sep–Oct (indicative)' }, { label: { en: 'University and embassy review', km: 'ការពិនិត្យរបស់សាកលវិទ្យាល័យ និងស្ថានទូត' }, value: 'Nov–Dec (indicative)' }],
    eligibility: { en: 'Under 25, Grade 12 completed with strong grades.', km: 'អាយុក្រោម ២៥ បញ្ចប់ថ្នាក់ទី១២ ជាមួយពិន្ទុល្អ។' },
  },
  {
    id: 'csc', name: 'Chinese Government Scholarship (CSC)', country: { en: 'China', km: 'ចិន' }, region: 'asia', funded: true, strip: 'linear-gradient(90deg,#DE2910,#FFDE00)',
    detail: { en: 'Bilateral program for undergraduate study in China, often with a preparatory language year.', km: 'កម្មវិធីទ្វេភាគីសម្រាប់ថ្នាក់បរិញ្ញាបត្រនៅចិន ជាទូទៅមានឆ្នាំរៀនភាសាមួយឆ្នាំ។' },
    timeline: [{ label: { en: 'Online application', km: 'ដាក់ពាក្យតាមអនឡាញ' }, value: 'Dec–Mar (indicative)' }, { label: { en: 'Placement and visa', km: 'ការដាក់សាកលវិទ្យាល័យ និងទិដ្ឋាការ' }, value: 'Jul–Aug (indicative)' }],
    eligibility: { en: 'Grade 12 certificate, good health, age limits.', km: 'វិញ្ញាបនបត្រថ្នាក់ទី១២ សុខភាពល្អ និងកំណត់អាយុ។' },
  },
  {
    id: 'chevening', name: 'Chevening Scholarships', country: { en: 'United Kingdom', km: 'ចក្រភពអង់គ្លេស' }, region: 'europe', funded: true, strip: 'linear-gradient(90deg,#012169,#C8102E,#ffffff)',
    detail: { en: 'UK government scholarship for a one-year master’s degree. Requires work or leadership experience.', km: 'អាហារូបករណ៍រដ្ឋាភិបាលអង់គ្លេសសម្រាប់បរិញ្ញាបត្រជាន់ខ្ពស់មួយឆ្នាំ។ ត្រូវការបទពិសោធន៍ភាពជាអ្នកដឹកនាំ។' },
    timeline: [{ label: { en: 'Applications open', km: 'បើកពាក្យសុំ' }, value: 'Aug–Oct (indicative)' }, { label: { en: 'Interviews', km: 'សម្ភាសន៍' }, value: 'Feb–Apr (indicative)' }],
    eligibility: { en: 'Bachelor’s degree and two years of work experience; plan ahead after Grade 12.', km: 'បរិញ្ញាបត្រពីបឋម និងបទពិសោធន៍ការងារពីរឆ្នាំ។ គ្រោងទុកក្រោយថ្នាក់ទី១២។' },
  },
  {
    id: 'asean', name: 'ASEAN and Singapore Undergraduate Awards', country: { en: 'Singapore', km: 'សិង្ហបុរី' }, region: 'asia', funded: true, strip: 'linear-gradient(90deg,#EF3340,#ffffff,#00205B)',
    detail: { en: 'Scholarships for ASEAN students at Singaporean universities, including the ASEAN Undergraduate Scholarship.', km: 'អាហារូបករណ៍សម្រាប់និស្សិតអាស៊ាននៅសាកលវិទ្យាល័យសិង្ហបុរី។' },
    timeline: [{ label: { en: 'University application', km: 'ដាក់ពាក្យសាកលវិទ្យាល័យ' }, value: 'Oct–Mar (indicative)' }, { label: { en: 'Scholarship selection', km: 'ការជ្រើសរើសអាហារូបករណ៍' }, value: 'Apr–Jun (indicative)' }],
    eligibility: { en: 'Excellent Grade 12 results and strong English.', km: 'លទ្ធផលថ្នាក់ទី១២ ល្អណាស់ និងភាសាអង់គ្លេសរឹងមាំ។' },
  },
  {
    id: 'hungary', name: 'Stipendium Hungaricum', country: { en: 'Hungary', km: 'ហុងគ្រី' }, region: 'europe', funded: true, strip: 'linear-gradient(90deg,#CD2A3E,#ffffff,#436F4D)',
    detail: { en: 'Hungarian government scholarship for undergraduate, master’s and doctoral study, with a Cambodia partner agreement.', km: 'អាហារូបករណ៍រដ្ឋាភិបាលហុងគ្រីសម្រាប់បរិញ្ញាបត្រ និងបរិញ្ញាបត្រជាន់ខ្ពស់ ជាមួយកិច្ចព្រមព្រៀងដៃគូកម្ពុជា។' },
    timeline: [{ label: { en: 'Application opens', km: 'បើកពាក្យសុំ' }, value: 'Nov–Jan (indicative)' }, { label: { en: 'Entrance exam or interview', km: 'ប្រឡងចូល ឬសម្ភាសន៍' }, value: 'Feb–Apr (indicative)' }],
    eligibility: { en: 'Grade 12 completed; some programmes need a language certificate.', km: 'បញ្ចប់ថ្នាក់ទី១២ កម្មវិធីខ្លះត្រូវការវិញ្ញាបនបត្រភាសា។' },
  },
  {
    id: 'australia', name: 'Australia Awards Scholarships', country: { en: 'Australia', km: 'អូស្ត្រាលី' }, region: 'global', funded: true, strip: 'linear-gradient(90deg,#012169,#ffffff,#E4002B)',
    detail: { en: 'Australian government awards for study in Australia, with a focus on development leadership.', km: 'អាហារូបករណ៍រដ្ឋាភិបាលអូស្ត្រាលី ផ្តោតលើភាពជាអ្នកដឹកនាំអភិវឌ្ឍន៍។' },
    timeline: [{ label: { en: 'Applications open', km: 'បើកពាក្យសុំ' }, value: 'Feb–Apr (indicative)' }, { label: { en: 'Assessment and offers', km: 'ការវាយតម្លៃ និងការផ្តល់ជូន' }, value: 'Jul–Dec (indicative)' }],
    eligibility: { en: 'Grade 12 plus relevant work or leadership record for most awards.', km: 'ថ្នាក់ទី១២ បូកបទពិសោធន៍ការងារ ឬភាពជាអ្នកដឹកនាំ។' },
  },
  {
    id: 'teccho', name: 'Samdech Techo National BACII Scholars Programme', country: { en: 'Cambodia', km: 'កម្ពុជា' }, region: 'asia', funded: true, strip: 'linear-gradient(90deg,#032EA1,#E00025,#ffffff)',
    detail: { en: 'National recognition programme for top BACII achievers. Details are pending the official announcement.', km: 'កម្មវិធីទទួលស្គាល់ថ្នាក់ជាតិសម្រាប់អ្នកលទ្ធផល BACII ខ្ពស់។ ព័ត៌មានរង់ចាំការប្រកាសផ្លូវការ។' },
    timeline: [{ label: { en: 'Official announcement', km: 'ការប្រកាសផ្លូវការ' }, value: { en: 'Pending confirmation', km: 'រង់ចាំបញ្ជាក់' } }],
    eligibility: { en: 'Top national BACII results; exact criteria to be confirmed.', km: 'លទ្ធផល BACII ជាតិកម្រិតខ្ពស់ លក្ខណៈវិនិច្ឆ័យច្បាស់លាស់រង់ចាំបញ្ជាក់។' },
  },
];

const REGION_LABEL = {
  asia: { en: 'Asia', km: 'អាស៊ី' }, europe: { en: 'Europe', km: 'អឺរ៉ុប' }, global: { en: 'Global', km: 'សកល' },
};

const MILESTONES = [
  { year: '2026', title: { en: 'BACII preparation', km: 'ការត្រៀមប្រឡងបាក់ឌុប (BACII)' }, body: { en: 'Finish the 34-lesson core, sit weekly mock papers, and protect your study attendance streak.', km: 'បញ្ចប់មេរៀនស្នូលទាំង ៣៤ អនុវត្តវិញ្ញាសាសាកល្បងប្រចាំសប្តាហ៍ និងរក្សាវត្តមានសិក្សាជាប់គ្នា។' } },
  { year: '2027', title: { en: 'Language testing', km: 'ការប្រឡងតេស្តភាសាបរទេស' }, body: { en: 'Book IELTS, TOPIK, HSK, or JLPT once your practice scores are consistently at your target band.', km: 'ចុះឈ្មោះប្រឡង IELTS, TOPIK, HSK ឬ JLPT នៅពេលពិន្ទុហ្វឹកហាត់របស់អ្នកស្ថិតក្នុងកម្រិតគោលដៅជាប្រចាំ។' } },
  { year: '2027', title: { en: 'Personal statement drafting', km: 'ការព្រាងអត្ថបទណែនាំខ្លួន' }, body: { en: 'Draft, ask a teacher to review, and rewrite. Use the six-step guide in the Preparation hub.', km: 'សរសេរសេចក្តីព្រាង សុំគ្រូពិនិត្យកែតម្រូវ រួចកែសម្រួលឡើងវិញតាមមគ្គុទ្ទេសក៍ប្រាំមួយជំហានក្នុងផ្នែករៀបចំ។' } },
  { year: '2027', title: { en: 'Submission window', km: 'រយៈពេលដាក់ពាក្យ' }, body: { en: 'Track each programme in the application board and submit before the official deadline.', km: 'តាមដានកម្មវិធីនីមួយៗក្នុងក្តារតាមដាន ហើយដាក់ពាក្យមុនផុតកំណត់ផ្លូវការ។' } },
  { year: '2027', title: { en: 'Interviews', km: 'សម្ភាសន៍' }, body: { en: 'Practise the four flip-card questions until your answers are clear and honest.', km: 'ហាត់សំណួរកាតបង្វិលបួន រហូតដល់ចម្លើយច្បាស់ និងស្មោះត្រង់។' } },
  { year: '2028', title: { en: 'Offer and departure', km: 'ការផ្តល់ជូន និងការចេញដំណើរ' }, body: { en: 'Accept the offer, prepare documents and visa, and plan your travel and arrival.', km: 'ទទួលយកការផ្តល់ជូន រៀបចំឯកសារ និងទិដ្ឋាការ ហើយរៀបចំដំណើរ។' } },
];

const STATEMENT_STEPS = [
  { title: { en: 'Know your why', km: 'ដឹងពីហេតុផលរបស់អ្នក' }, body: { en: 'Write one sentence: what problem in Cambodia do you want to solve after you graduate?', km: 'សរសេរប្រយោគមួយ៖ តើបញ្ហាអ្វីនៅកម្ពុជាដែលអ្នកចង់ដោះស្រាយក្រោយបញ្ចប់ការសិក្សា?' } },
  { title: { en: 'Gather evidence', km: 'រៀបចំសម្ភារៈបញ្ជាក់' }, body: { en: 'List two achievements with numbers: hours taught, club wins, exam results.', km: 'រៀបចំសមិទ្ធផលពីរជាមួយលេខ៖ ម៉ោងបង្រៀន ជ័យជម្នះក្លឹប លទ្ធផលប្រឡង។' } },
  { title: { en: 'Connect to the programme', km: 'ភ្ជាប់ទៅកម្មវិធី' }, body: { en: 'Name one course or professor and say why it fits your plan.', km: 'បញ្ជាក់វគ្គសិក្សា ឬសាស្ត្រាចារ្យម្នាក់ ហើយពន្យល់ថាហេតុអ្វីស្របនឹងផែនការរបស់អ្នក។' } },
  { title: { en: 'Draft in plain words', km: 'សរសេរជាពាក្យងាយ' }, body: { en: 'Write a first draft without looking at samples. Short sentences are stronger.', km: 'សរសេរសេចក្តីព្រាងដំបូងដោយមិនមើលគំរូ។ ប្រយោគខ្លីៗខ្លាំងជាង។' } },
  { title: { en: 'Ask for a hard review', km: 'សុំការពិនិត្យតឹងរ៉ឹង' }, body: { en: 'Give it to a teacher or mentor and ask: which sentence would you cut?', km: 'ឱ្យគ្រូ ឬអ្នកណែនាំអាន ហើយសួរថា៖ តើប្រយោគណាដែលគួរកាត់ចោល?' } },
  { title: { en: 'Proofread and sign', km: 'ពិនិត្យអក្ខរាវិរុទ្ធ និងផ្ទៀងផ្ទាត់ចុងក្រោយ' }, body: { en: 'Read aloud, check names and dates, and keep the final file in the Tracker board.', km: 'អានផ្ទៀងផ្ទាត់ឱ្យឮ ត្រួតពិនិត្យឈ្មោះ និងកាលបរិច្ឆេទ រួចរក្សាទុកឯកសារចុងក្រោយក្នុងក្តារតាមដាន។' } },
];

const INTERVIEW = [
  { q: { en: 'Tell us about yourself.', km: 'សូមណែនាំខ្លួនអ្នក។' }, a: { en: 'Give name, school, one study focus and one result you are proud of. Keep it to 45 seconds.', km: 'ប្រាប់ឈ្មោះ សាលា មុខវិជ្ជាសំខាន់មួយ និងលទ្ធផលមួយដែលអ្នកមានមោទនភាព។ កុំឱ្យលើស ៤៥ វិនាទី។' } },
  { q: { en: 'Why this country and this programme?', km: 'ហេតុអ្វីប្រទេសនេះ និងកម្មវិធីនេះ?' }, a: { en: 'Connect one specific course to one problem you want to solve at home.', km: 'ភ្ជាប់វគ្គសិក្សាជាក់លាក់មួយទៅបញ្ហាមួយដែលអ្នកចង់ដោះស្រាយនៅស្រុកខ្លួន។' } },
  { q: { en: 'How will you use the scholarship?', km: 'តើអ្នកនឹងប្រើអាហារូបករណ៍យ៉ាងដូចម្តេច?' }, a: { en: 'Describe study, practice and the community you will serve after graduation.', km: 'ពណ៌នាការសិក្សា ការអនុវត្ត និងសហគមន៍ដែលអ្នកនឹងបម្រើក្រោយបញ្ចប់។' } },
  { q: { en: 'What is a weakness you are working on?', km: 'តើចំណុចខ្សោយអ្វីដែលអ្នកកំពុងកែលម្អ?' }, a: { en: 'Pick one real weakness, say what you changed, and show the improvement with a fact.', km: 'ជ្រើសចំណុចខ្សោយពិតមួយ ប្រាប់អ្វីដែលអ្នកបានប្ដូរ និងបង្ហាញភាពរីកចម្រើនដោយការពិតមួយ។' } },
];

const LANGUAGE_TARGETS = [
  { name: 'IELTS', band: '6.5–7.5', value: 7 / 9, icon: 'globe' },
  { name: 'TOPIK', band: '4–6', value: 5 / 6, icon: 'quill' },
  { name: 'HSK', band: '4–5', value: 4.5 / 6, icon: 'book' },
  { name: 'JLPT', band: 'N2–N3', value: 2.5 / 5, icon: 'book' },
];

const BOARD = [
  { col: 0, items: ['MEXT — eligibility checklist', 'Stipendium Hungaricum — draft'] },
  { col: 1, items: ['CSC — personal statement v2'] },
  { col: 2, items: ['GKS — recommendation letters', 'Australia Awards — CV'] },
  { col: 3, items: ['ASEAN — university application'] },
  { col: 4, items: ['Sample: interview invitation'] },
];

function daysUntil(dateStr) {
  return Math.max(0, Math.ceil((new Date(`${dateStr}T00:00:00`) - new Date()) / 86400000));
}

export default function Scholarship({ params = {}, openWaitlist }) {
  const { t, tx } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState(params.tab || 'overview');
  const [region, setRegion] = useState('all');
  const [fundedOnly, setFundedOnly] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [flipped, setFlipped] = useState({});
  const [drag, setDrag] = useState(null);
  const scrollerRef = useRef(null);

  useEffect(() => { if (params.tab) setTab(params.tab); }, [params.tab]);

  const days = daysUntil(SCHOLARSHIP_LAUNCH.date);
  const programs = useMemo(() => PROGRAMS.filter((p) => {
    if (region !== 'all' && p.region !== region) return false;
    if (fundedOnly && !p.funded) return false;
    return true;
  }), [region, fundedOnly]);

  const onRoadmapScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const p = max > 0 ? Math.min(1, el.scrollLeft / max) : 1;
    el.style.setProperty('--p', `${Math.max(4, p * 100)}%`);
  };

  return (
    <div className="page-enter">
      <div className="page-head">
        <div>
          <span className="eyebrow"><Icon name="medal" size="sm" /> {t('sc.title')} <span className="chip" style={{ marginLeft: 4 }}>{t('common.preview')}</span></span>
          <h1>{tx({ en: 'Scholarship exploration', km: 'ការស្វែងរកអាហារូបករណ៍' })}</h1>
        </div>
        <div className="tabstrip" role="tablist" aria-label={t('sc.title')}>
          {TABS.map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'active' : ''}`} onClick={() => setTab(k)}>
              {t(`common.${k === 'prep' ? 'preparation' : k}`)}
            </button>
          ))}
        </div>
      </div>

      {tab === 'overview' && (
        <>
          <section className="sch-hero glass">
            <span className="horizon" aria-hidden="true" />
            <div className="row between wrap">
              <span className="eyebrow"><Icon name="sparkles" size="sm" /> {t('common.preview')}</span>
              <span className="chip">v0.2</span>
            </div>
            <div>
              <div className="tiny upper muted">{t('sc.launch')} · {new Date(`${SCHOLARSHIP_LAUNCH.date}T00:00:00`).toLocaleDateString()}</div>
              <div className="row" style={{ alignItems: 'flex-end', gap: 10 }}>
                <CountUp value={days} className="display-num" style={{ fontSize: 'clamp(3.6rem, 8vw, 6.2rem)' }} />
                <span className="countdown-unit" style={{ paddingBottom: 14 }}>{t('dash.days')}</span>
              </div>
              <p className="tiny muted">{tx(SCHOLARSHIP_LAUNCH.note)}</p>
            </div>
            <div className="row wrap between gap-2">
              <div className="meta-row">
                {[{ en: '8 programmes', km: 'កម្មវិធី ៨' }, { en: '5 regions and tracks', km: 'តំបន់ និងផ្លូវ ៥' }, { en: 'Free waitlist', km: 'បញ្ជីរង់ចាំឥតគិតថ្លៃ' }].map((h, i) => (
                  <span key={i} className="chip">{tx(h)}</span>
                ))}
              </div>
              <button className="btn btn-accent" onClick={openWaitlist}>{t('sc.waitlist')} <span className="btn-orb"><Icon name="arrowUpRight" size="sm" /></span></button>
            </div>
          </section>
          <div className="banner-row mt-3">
            <button className="banner glass" onClick={() => setTab('programs')}><span className="icon-circle"><Icon name="globe" /></span><span className="grow"><h3>{t('common.programs')}</h3><p>{tx({ en: 'MEXT, GKS, CSC, Chevening and more', km: 'MEXT, GKS, CSC, Chevening និងផ្សេងៗទៀត' })}</p></span></button>
            <button className="banner glass" onClick={() => setTab('roadmap')}><span className="icon-circle"><Icon name="layers" /></span><span className="grow"><h3>{t('common.roadmap')}</h3><p>{tx({ en: 'Six milestones from 2026 to 2028', km: 'គោលដៅប្រាំមួយពី ២០២៦ ដល់ ២០២៨' })}</p></span></button>
            <button className="banner glass" onClick={() => setTab('prep')}><span className="icon-circle"><Icon name="book" /></span><span className="grow"><h3>{t('common.preparation')}</h3><p>{tx({ en: 'Language targets and interview practice', km: 'គោលដៅភាសា និងការហាត់សម្ភាសន៍' })}</p></span></button>
          </div>
          <p className="tiny muted mt-2">{t('sc.lastChecked')} · {CHECKED}</p>
        </>
      )}

      {tab === 'programs' && (
        <>
          <div className="card mb-3">
            <div className="row wrap between gap-2">
              <div className="row wrap" style={{ gap: 6 }}>
                <span className="small semibold muted">{t('sc.region')}</span>
                {['all', 'asia', 'europe', 'global'].map((r) => (
                  <button key={r} className={`chip ${region === r ? 'active' : ''}`} onClick={() => setRegion(r)}>{r === 'all' ? t('common.all') : tx(REGION_LABEL[r])}</button>
                ))}
              </div>
              <button className={`chip ${fundedOnly ? 'active' : ''}`} onClick={() => setFundedOnly((f) => !f)} aria-pressed={fundedOnly}>
                <Icon name="check" size="sm" /> {t('sc.fullyFunded')}
              </button>
            </div>
          </div>
          <div className="prog-grid">
            {programs.map((p, i) => {
              const open = openId === p.id;
              return (
                <Reveal key={p.id} delay={i * 45} className="prog-card glass">
                  <div className="row between">
                    <span className="flag-strip" style={{ background: p.strip }} aria-hidden="true" />
                    <span className="chip coral">{p.funded ? tx({ en: 'Fully funded', km: 'អាហារូបករណ៍ពេញលេញ' }) : tx({ en: 'Partial', km: 'មួយផ្នែក' })}</span>
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.08rem' }}>{p.name}</h3>
                    <div className="small muted">{tx(p.country)} · {tx(REGION_LABEL[p.region])}</div>
                  </div>
                  <div className="row between" style={{ marginTop: 'auto' }}>
                    <span className="tiny muted">{t('sc.checked')}: {CHECKED}</span>
                    <button className="btn btn-sm" onClick={() => setOpenId(open ? null : p.id)} aria-expanded={open}>
                      {open ? t('action.close') : tx({ en: 'Details', km: 'ព័ត៌មានលម្អិត' })} <Icon name={open ? 'chevronDown' : 'chevronRight'} size="sm" />
                    </button>
                  </div>
                  {open && (
                    <div className="prog-detail">
                      <p className="small">{tx(p.detail)}</p>
                      <div className="small"><b>{tx({ en: 'Eligibility', km: 'លក្ខណៈវិនិច្ឆ័យ' })}:</b> {tx(p.eligibility)}</div>
                      <div>
                        <div className="tiny upper muted" style={{ marginBottom: 6 }}>{t('sc.deadline')}</div>
                        {p.timeline.map((row, j) => (
                          <div key={j} className="timeline-row">
                            <span className="icon-circle" style={{ width: 24, height: 24, minWidth: 24 }}><Icon name="clock" size="sm" /></span>
                            <span>{tx(row.label)}: <b>{typeof row.value === 'string' ? row.value : tx(row.value)}</b></span>
                          </div>
                        ))}
                        <p className="tiny muted mt-1">{t('sc.lastChecked')}</p>
                      </div>
                    </div>
                  )}
                </Reveal>
              );
            })}
          </div>
          {programs.length === 0 && <div className="card empty-state"><p className="small muted">{t('common.empty')}</p></div>}
        </>
      )}

      {tab === 'roadmap' && (
        <>
          <div className="card">
            <div className="card-head"><h2 className="card-title">{t('common.roadmap')} 2026–2028</h2><span className="small muted">{tx({ en: 'Scroll to follow the line', km: 'រមូរដើម្បីតាមខ្សែ' })}</span></div>
            <div className="roadmap-scroller" ref={scrollerRef} onScroll={onRoadmapScroll} style={{ '--p': '6%' }}>
              <div className="roadmap-line" aria-hidden="true"><i /></div>
              {MILESTONES.map((m, i) => (
                <div key={i} className="milestone">
                  <span className="node">{i + 1}</span>
                  <div className="m-card glass">
                    <div className="row between">
                      <span className="chip coral">{m.year}</span>
                      <Icon name="layers" size="sm" />
                    </div>
                    <strong style={{ display: 'block', marginTop: 8 }}>{tx(m.title)}</strong>
                    <p className="small muted" style={{ marginTop: 4 }}>{tx(m.body)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {tab === 'prep' && (
        <>
          <section>
            <div className="section-head"><h2>{t('sc.languageTargets')}</h2></div>
            <div className="ring-gauges">
              {LANGUAGE_TARGETS.map((l, i) => (
                <Reveal key={l.name} delay={i * 50} className="gauge glass">
                  <div className="ring-wrap">
                    <Ring value={l.value} size={112} stroke={3} label={`${l.name} ${l.band}`} />
                    <div className="gauge-val"><b>{l.band}</b><span>{l.name}</span></div>
                  </div>
                  <span className="small semibold">{tx({ en: 'Target band', km: 'កម្រិតគោលដៅ' })}</span>
                  <span className="tiny muted">{tx({ en: 'Confirm the band for each programme before booking a test.', km: 'ផ្ទៀងផ្ទាត់កម្រិតសម្រាប់កម្មវិធីនីមួយៗមុនកក់ប្រឡង។' })}</span>
                </Reveal>
              ))}
            </div>
          </section>

          <section className="section">
            <div className="section-head"><h2>{t('sc.essayGuide')}</h2></div>
            <div className="card stepper">
              {STATEMENT_STEPS.map((s, i) => (
                <div key={i} className="step-row">
                  <span className="step-dot">{i + 1}</span>
                  <div>
                    <strong className="small">{tx(s.title)}</strong>
                    <p className="small muted">{tx(s.body)}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="section">
            <div className="section-head"><h2>{tx({ en: 'Interview questions', km: 'សំណួរសម្ភាសន៍' })} <span className="muted small">· {t('sc.flipHint')}</span></h2></div>
            <div className="flip-grid">
              {INTERVIEW.map((card, i) => (
                <button key={i} className={`flip-card ${flipped[i] ? 'flipped' : ''}`} onClick={() => setFlipped((f) => ({ ...f, [i]: !f[i] }))} aria-pressed={!!flipped[i]} aria-label={`${t('sc.question')} ${i + 1}: ${tx(card.q)}`}>
                  <div className="flip-inner">
                    <div className="flip-face front glass">
                      <span className="eyebrow">{t('sc.question')} {i + 1}</span>
                      <strong style={{ fontSize: '1.08rem', marginTop: 8 }}>{tx(card.q)}</strong>
                      <span className="tiny muted" style={{ marginTop: 'auto' }}>{t('sc.flipHint')} →</span>
                    </div>
                    <div className="flip-face back glass">
                      <span className="eyebrow">{t('sc.modelAnswer')}</span>
                      <p className="small" style={{ marginTop: 8 }}>{tx(card.a)}</p>
                      <span className="tiny muted" style={{ marginTop: 'auto' }}>← {t('sc.question')}</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </>
      )}

      {tab === 'tracker' && (
        <>
          <div className="dim-message"><Icon name="info" size="sm" /> {t('sc.previewNote')}</div>
          <div className="kanban">
            {[t('sc.saved'), t('sc.drafting'), t('sc.documents'), t('sc.submitted'), t('sc.interview')].map((col, ci) => (
              <div key={ci} className="kanban-col">
                <h4><span>{col}</span><span className="chip">{BOARD.find((b) => b.col === ci)?.items.length || 0}</span></h4>
                {(BOARD.find((b) => b.col === ci)?.items || []).map((item, ii) => {
                  const id = `${ci}-${ii}`;
                  const isDrag = drag?.id === id;
                  return (
                    <div
                      key={id}
                      className={`kcard ${isDrag ? 'dragging' : ''}`}
                      style={{ transform: isDrag ? `translate(${drag.dx}px, ${drag.dy}px) rotate(${Math.max(-8, Math.min(8, drag.dx / 20))}deg)` : 'none', transition: isDrag ? 'none' : 'transform 620ms cubic-bezier(0.32,0.72,0,1)' }}
                      onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setDrag({ id, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }); }}
                      onPointerMove={(e) => { if (drag?.id === id) setDrag({ ...drag, dx: e.clientX - drag.x, dy: e.clientY - drag.y }); }}
                      onPointerUp={() => { if (drag?.id === id) { setDrag(null); toast(tx({ en: 'Preview only. The card snaps back.', km: 'មើលសាកល្បងប៉ុណ្ណោះ។ កាតនឹងត្រឡប់មកវិញ។' })); } }}
                      onPointerCancel={() => setDrag(null)}
                    >
                      <span className="chip" style={{ marginBottom: 6 }}>{t('common.preview')}</span>
                      <div>{item}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

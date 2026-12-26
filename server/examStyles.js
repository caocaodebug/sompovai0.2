// Eight exam styles. A new paper for the same subject + lesson selection uses
// the next style in this list; after the eighth style the cycle starts again.
export const EXAM_STYLES = [
  {
    id: 'standard',
    name: { en: 'MoEYS Standard Paper', km: 'វិញ្ញាសាស្តង់ដារក្រសួងអប់រំ យុវជន និងកីឡា' },
    brief: 'Balanced written paper in the official MoEYS BACII format: multi-stage exercises that move from direct application to synthesis, covering every selected lesson.',
    kmBrief: 'វិញ្ញាសាសរសេរតាមទម្រង់ផ្លូវការរបស់ក្រសួងអប់រំ យុវជន និងកីឡា ដោយមានលំហាត់ច្រើនដំណាក់កាល ចាប់ពីការប្រើប្រាស់ផ្ទាល់រហូតដល់ការសំយោគ គ្របដណ្តប់មេរៀនដែលបានជ្រើសទាំងអស់។',
  },
  {
    id: 'applied',
    name: { en: 'Real-Life Application Paper', km: 'វិញ្ញាសាអនុវត្តក្នុងជីវភាពជាក់ស្តែង' },
    brief: 'Every exercise starts from a concrete Cambodian daily-life context (market, bridge, battery, medicine, rice field, weather). The student must model the situation with the lesson formulas, solve, and interpret the result in words.',
    kmBrief: 'លំហាត់នីមួយៗចាប់ផ្តើមពីស្ថានភាពជាក់ស្តែងក្នុងជីវភាពប្រចាំថ្ងៃនៅកម្ពុជា។ សិស្សត្រូវបង្កើតគំរូគណិតវិទ្យាតាមរូបមន្តមេរៀន ដោះស្រាយ និងបកស្រាយលទ្ធផលជាពាក្យសម្តី។',
  },
  {
    id: 'proof',
    name: { en: 'Proof and Reasoning Paper', km: 'វិញ្ញាសាស្រាយបញ្ជាក់ និងហេតុផលវិទ្យា' },
    brief: 'Focus on derivation, justification and logical argument. Ask the student to prove or derive the formula, justify every condition, and explain why a method is valid.',
    kmBrief: 'ផ្តោតលើការទាញយករូបមន្ត ការបញ្ជាក់ និងការត្រិះរិះហេតុផល។ សិស្សត្រូវបង្ហាញហេតុផលរាល់ជំហាន ផ្ទៀងផ្ទាត់លក្ខខណ្ឌ និងពន្យល់ពីភាពត្រឹមត្រូវនៃវិធីសាស្ត្រ។',
  },
  {
    id: 'spiral',
    name: { en: 'Spiral Mixed-Difficulty Paper', km: 'វិញ្ញាសាវិលជុំលំបាកចម្រុះ' },
    brief: 'Start easy and climb steadily to hard. Interleave the selected lessons so the student must recognise which formula family applies without a label.',
    kmBrief: 'ចាប់ផ្តើមងាយស្រួល រួចកើនលំបាកបន្តិចម្តងៗរហូតដល់កម្រិតខ្ពស់។ លាយលំហាត់មេរៀនដែលបានជ្រើស ដើម្បីឱ្យសិស្សស្គាល់ដោយខ្លួនឯងថាត្រូវប្រើរូបមន្តណា។',
  },
  {
    id: 'data',
    name: { en: 'Data and Graph Interpretation Paper', km: 'វិញ្ញាសាអានទិន្នន័យ និងក្រាប' },
    brief: 'Give tables, sequences of measurements, rates or graph descriptions in text. The student reads the data, extracts the needed values, applies the lesson formulas and comments on the trend.',
    kmBrief: 'ផ្តល់តារាងទិន្នន័យ លំដាប់ការវាស់ អត្រា ឬការពិពណ៌នាក្រាបជាអក្សរ។ សិស្សត្រូវអានទិន្នន័យ ទាញតម្លៃចាំបាច់ អនុវត្តរូបមន្តមេរៀន និងធ្វើអត្ថាធិប្បាយលើទំនោរ។',
  },
  {
    id: 'debug',
    name: { en: 'Error Analysis Paper', km: 'វិញ្ញាសាវិភាគកំហុស' },
    brief: 'Each exercise shows a short step-by-step solution that contains one deliberate mistake. The student must locate the wrong step, explain the error using the correct rule, and give the corrected answer.',
    kmBrief: 'លំហាត់នីមួយៗបង្ហាញដំណោះស្រាយខ្លីៗដែលមានកំហុសលាក់មួយកន្លែង។ សិស្សត្រូវរកជំហានខុស ពន្យល់កំហុសតាមច្បាប់ត្រឹមត្រូវ និងផ្តល់ចម្លើយកែតម្រូវ។',
  },
  {
    id: 'reverse',
    name: { en: 'Reverse Problem Paper', km: 'វិញ្ញាសាបញ្ច្រាសបញ្ហា' },
    brief: 'Give the final result or a target value and ask the student to work backwards: find the missing given data, construct a valid question, and verify the answer by substitution.',
    kmBrief: 'ផ្តល់លទ្ធផលចុងក្រោយ ឬតម្លៃគោលដៅ រួចឱ្យសិស្សធ្វើការថយក្រោយ៖ រកទិន្នន័យដែលខ្វះ បង្កើតសំណួរត្រឹមត្រូវ និងផ្ទៀងផ្ទាត់ចម្លើយដោយជំនួសតម្លៃវិញ។',
  },
  {
    id: 'olympiad',
    name: { en: 'Challenge Synthesis Paper', km: 'វិញ្ញាសាប្រកួតសំយោគកម្រិតខ្ពស់' },
    brief: 'Deep olympiad-style challenge: fewer long exercises, each combining several selected lessons in one scenario with demanding final stages that test insight, not memory.',
    kmBrief: 'លំហាត់ប្រកួតកម្រិតខ្ពស់៖ លំហាត់វែងៗតិចចំនួន ប៉ុន្តែនីមួយៗផ្សំមេរៀនជាច្រើនក្នុងស្ថានភាពតែមួយ ជាមួយដំណាក់កាលចុងក្រោយដែលសាកល្បងប្រាជ្ញាគំនិត មិនមែនការទន្ទេញ។',
  },
];

export const STYLE_COUNT = EXAM_STYLES.length;

export function styleById(id) {
  return EXAM_STYLES.find((s) => s.id === id) || null;
}

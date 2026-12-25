import type { DosageForm } from '@prisma/client';

export type SeedPharmacy = {
  key: string;
  name: string;
  license: string;
  phone: string;
  addressLine: string;
  district: string;
  city: string;
  governorate: string;
  lat: number;
  lng: number;
  deliveryFee: string;
  radiusKm: number;
  prepMinutes: number;
};

export const PHARMACIES: SeedPharmacy[] = [
  { key: 'dokki', name: 'صيدلية النور - الدقي (تجريبية)', license: 'SIM-EG-PH-0001', phone: '+201000000101', addressLine: 'شارع التحرير 12', district: 'الدقي', city: 'الجيزة', governorate: 'الجيزة', lat: 30.0381, lng: 31.2122, deliveryFee: '20', radiusKm: 8, prepMinutes: 20 },
  { key: 'mohandessin', name: 'صيدلية الشفاء - المهندسين (تجريبية)', license: 'SIM-EG-PH-0002', phone: '+201000000102', addressLine: 'شارع جامعة الدول العربية 40', district: 'المهندسين', city: 'الجيزة', governorate: 'الجيزة', lat: 30.0561, lng: 31.2001, deliveryFee: '25', radiusKm: 10, prepMinutes: 25 },
  { key: 'zamalek', name: 'صيدلية الرحمة - الزمالك (تجريبية)', license: 'SIM-EG-PH-0003', phone: '+201000000103', addressLine: 'شارع 26 يوليو 8', district: 'الزمالك', city: 'القاهرة', governorate: 'القاهرة', lat: 30.0606, lng: 31.2201, deliveryFee: '30', radiusKm: 9, prepMinutes: 15 },
  { key: 'nasrcity', name: 'صيدلية المدينة - مدينة نصر (تجريبية)', license: 'SIM-EG-PH-0004', phone: '+201000000104', addressLine: 'شارع عباس العقاد 22', district: 'مدينة نصر', city: 'القاهرة', governorate: 'القاهرة', lat: 30.0561, lng: 31.3301, deliveryFee: '22', radiusKm: 12, prepMinutes: 30 },
  { key: 'maadi', name: 'صيدلية المعادي الكبرى (تجريبية)', license: 'SIM-EG-PH-0005', phone: '+201000000105', addressLine: 'شارع 9 - المعادي', district: 'المعادي', city: 'القاهرة', governorate: 'القاهرة', lat: 29.9601, lng: 31.2501, deliveryFee: '18', radiusKm: 10, prepMinutes: 20 },
  { key: 'heliopolis', name: 'صيدلية مصر الجديدة (تجريبية)', license: 'SIM-EG-PH-0006', phone: '+201000000106', addressLine: 'شارع الحجاز 5', district: 'مصر الجديدة', city: 'القاهرة', governorate: 'القاهرة', lat: 30.0911, lng: 31.3401, deliveryFee: '28', radiusKm: 11, prepMinutes: 35 },
  { key: 'october', name: 'صيدلية 6 أكتوبر المركزية (تجريبية)', license: 'SIM-EG-PH-0007', phone: '+201000000107', addressLine: 'الحي الأول - 6 أكتوبر', district: '6 أكتوبر', city: 'الجيزة', governorate: 'الجيزة', lat: 29.9281, lng: 30.9181, deliveryFee: '35', radiusKm: 15, prepMinutes: 40 },
  { key: 'sheikhzayed', name: 'صيدلية الشيخ زايد (تجريبية)', license: 'SIM-EG-PH-0008', phone: '+201000000108', addressLine: 'الحي الأول - الشيخ زايد', district: 'الشيخ زايد', city: 'الجيزة', governorate: 'الجيزة', lat: 30.0101, lng: 30.9701, deliveryFee: '32', radiusKm: 14, prepMinutes: 30 },
  { key: 'haram', name: 'صيدلية الهرم (تجريبية)', license: 'SIM-EG-PH-0009', phone: '+201000000109', addressLine: 'شارع الهرم 200', district: 'الهرم', city: 'الجيزة', governorate: 'الجيزة', lat: 29.9901, lng: 31.1701, deliveryFee: '15', radiusKm: 9, prepMinutes: 25 },
  { key: 'shubra', name: 'صيدلية شبرا الخيمة (تجريبية)', license: 'SIM-EG-PH-0010', phone: '+201000000110', addressLine: 'شارع شبرا 300', district: 'شبرا', city: 'القاهرة', governorate: 'القاهرة', lat: 30.1101, lng: 31.2501, deliveryFee: '24', radiusKm: 12, prepMinutes: 30 },
];

/** 50 fictional catalogue entries. Active ingredients are real INNs; brands are invented. */
export const MEDICINES: { brand: string; generic: string; ingredient: string; strength: string; form: DosageForm; pack: string; manufacturer: string; rx: boolean }[] = [
  { brand: 'روشيتي-باراسيتامول', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '500 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Misr Pharma (simulated)', rx: false },
  { brand: 'روشيتي-باراسيتامول فورت', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '1 g', form: 'TABLET', pack: '16 tablets', manufacturer: 'Misr Pharma (simulated)', rx: false },
  { brand: 'روشيتي-إيبوبروفين', generic: 'Ibuprofen', ingredient: 'Ibuprofen', strength: '400 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Nile Labs (simulated)', rx: false },
  { brand: 'روشيتي-ديكلوفيناك', generic: 'Diclofenac Sodium', ingredient: 'Diclofenac Sodium', strength: '50 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Nile Labs (simulated)', rx: true },
  { brand: 'روشيتي-أسبرين', generic: 'Acetylsalicylic Acid', ingredient: 'Acetylsalicylic Acid', strength: '81 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Misr Pharma (simulated)', rx: false },
  { brand: 'روشيتي-أموكسيسيلين', generic: 'Amoxicillin', ingredient: 'Amoxicillin', strength: '500 mg', form: 'CAPSULE', pack: '12 capsules', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-أموكسيسيلين كلاف', generic: 'Amoxicillin + Clavulanic Acid', ingredient: 'Amoxicillin + Clavulanic Acid', strength: '1 g', form: 'TABLET', pack: '14 tablets', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-أزيثرومايسين', generic: 'Azithromycin', ingredient: 'Azithromycin', strength: '500 mg', form: 'TABLET', pack: '3 tablets', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-سيفيكسيم', generic: 'Cefixime', ingredient: 'Cefixime', strength: '400 mg', form: 'CAPSULE', pack: '10 capsules', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-ميترونيدازول', generic: 'Metronidazole', ingredient: 'Metronidazole', strength: '500 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Nile Labs (simulated)', rx: true },
  { brand: 'روشيتي-أوميبرازول', generic: 'Omeprazole', ingredient: 'Omeprazole', strength: '20 mg', form: 'CAPSULE', pack: '14 capsules', manufacturer: 'Cairo Gastro (simulated)', rx: false },
  { brand: 'روشيتي-إيزوميبرازول', generic: 'Esomeprazole', ingredient: 'Esomeprazole', strength: '40 mg', form: 'TABLET', pack: '14 tablets', manufacturer: 'Cairo Gastro (simulated)', rx: true },
  { brand: 'روشيتي-رانيتيدين', generic: 'Ranitidine', ingredient: 'Ranitidine', strength: '150 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Cairo Gastro (simulated)', rx: false },
  { brand: 'روشيتي-أوندانسيترون', generic: 'Ondansetron', ingredient: 'Ondansetron', strength: '4 mg', form: 'TABLET', pack: '10 tablets', manufacturer: 'Cairo Gastro (simulated)', rx: true },
  { brand: 'روشيتي-ميتوكلوبراميد', generic: 'Metoclopramide', ingredient: 'Metoclopramide', strength: '10 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cairo Gastro (simulated)', rx: true },
  { brand: 'روشيتي-لوراتادين', generic: 'Loratadine', ingredient: 'Loratadine', strength: '10 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Allergy Care (simulated)', rx: false },
  { brand: 'روشيتي-سيتريزين', generic: 'Cetirizine', ingredient: 'Cetirizine', strength: '10 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Allergy Care (simulated)', rx: false },
  { brand: 'روشيتي-سيتريزين شراب', generic: 'Cetirizine', ingredient: 'Cetirizine', strength: '5 mg/5 ml', form: 'SYRUP', pack: '100 ml', manufacturer: 'Allergy Care (simulated)', rx: false },
  { brand: 'روشيتي-كلورفينيرامين', generic: 'Chlorpheniramine', ingredient: 'Chlorpheniramine Maleate', strength: '4 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Allergy Care (simulated)', rx: false },
  { brand: 'روشيتي-سالبيوتامول', generic: 'Salbutamol', ingredient: 'Salbutamol', strength: '100 mcg/dose', form: 'INHALER', pack: '200 doses', manufacturer: 'Airway Labs (simulated)', rx: true },
  { brand: 'روشيتي-بوديسونيد', generic: 'Budesonide', ingredient: 'Budesonide', strength: '200 mcg/dose', form: 'INHALER', pack: '120 doses', manufacturer: 'Airway Labs (simulated)', rx: true },
  { brand: 'روشيتي-مونتيلوكاست', generic: 'Montelukast', ingredient: 'Montelukast', strength: '10 mg', form: 'TABLET', pack: '14 tablets', manufacturer: 'Airway Labs (simulated)', rx: true },
  { brand: 'روشيتي-أموكسيسيلين شراب', generic: 'Amoxicillin', ingredient: 'Amoxicillin', strength: '250 mg/5 ml', form: 'SUSPENSION', pack: '100 ml', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-باراسيتامول شراب', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '120 mg/5 ml', form: 'SYRUP', pack: '100 ml', manufacturer: 'Misr Pharma (simulated)', rx: false },
  { brand: 'روشيتي-أموكسيسيلين أطفال', generic: 'Amoxicillin', ingredient: 'Amoxicillin', strength: '125 mg/5 ml', form: 'SUSPENSION', pack: '60 ml', manufacturer: 'Delta Antibiotics (simulated)', rx: true },
  { brand: 'روشيتي-فيتامين د', generic: 'Cholecalciferol', ingredient: 'Cholecalciferol', strength: '50000 IU', form: 'CAPSULE', pack: '8 capsules', manufacturer: 'Nutri Misr (simulated)', rx: false },
  { brand: 'روشيتي-فيتامين سي', generic: 'Ascorbic Acid', ingredient: 'Ascorbic Acid', strength: '500 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Nutri Misr (simulated)', rx: false },
  { brand: 'روشيتي-حديد', generic: 'Ferrous Fumarate', ingredient: 'Ferrous Fumarate', strength: '200 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Nutri Misr (simulated)', rx: false },
  { brand: 'روشيتي-فوليك أسيد', generic: 'Folic Acid', ingredient: 'Folic Acid', strength: '5 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Nutri Misr (simulated)', rx: false },
  { brand: 'روشيتي-كالسيوم', generic: 'Calcium Carbonate', ingredient: 'Calcium Carbonate', strength: '500 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Nutri Misr (simulated)', rx: false },
  { brand: 'روشيتي-ميتفورمين', generic: 'Metformin', ingredient: 'Metformin HCl', strength: '850 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Gluco Misr (simulated)', rx: true },
  { brand: 'روشيتي-جليكلازيد', generic: 'Gliclazide', ingredient: 'Gliclazide', strength: '60 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Gluco Misr (simulated)', rx: true },
  { brand: 'روشيتي-إنسولين', generic: 'Insulin Glargine', ingredient: 'Insulin Glargine', strength: '100 IU/ml', form: 'INJECTION', pack: '3 ml pen', manufacturer: 'Gluco Misr (simulated)', rx: true },
  { brand: 'روشيتي-أملوديبين', generic: 'Amlodipine', ingredient: 'Amlodipine Besylate', strength: '5 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cardio Nile (simulated)', rx: true },
  { brand: 'روشيتي-أتورفاستاتين', generic: 'Atorvastatin', ingredient: 'Atorvastatin Calcium', strength: '20 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cardio Nile (simulated)', rx: true },
  { brand: 'روشيتي-بيسوبرولول', generic: 'Bisoprolol', ingredient: 'Bisoprolol Fumarate', strength: '5 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cardio Nile (simulated)', rx: true },
  { brand: 'روشيتي-لوسارتان', generic: 'Losartan', ingredient: 'Losartan Potassium', strength: '50 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cardio Nile (simulated)', rx: true },
  { brand: 'روشيتي-أسبرين بروتكت', generic: 'Acetylsalicylic Acid', ingredient: 'Acetylsalicylic Acid', strength: '100 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Cardio Nile (simulated)', rx: true },
  { brand: 'روشيتي-ليفوثيروكسين', generic: 'Levothyroxine', ingredient: 'Levothyroxine Sodium', strength: '50 mcg', form: 'TABLET', pack: '50 tablets', manufacturer: 'Thyro Misr (simulated)', rx: true },
  { brand: 'روشيتي-سيرترالين', generic: 'Sertraline', ingredient: 'Sertraline HCl', strength: '50 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Mind Care (simulated)', rx: true },
  { brand: 'روشيتي-إيسيتالوبرام', generic: 'Escitalopram', ingredient: 'Escitalopram Oxalate', strength: '10 mg', form: 'TABLET', pack: '28 tablets', manufacturer: 'Mind Care (simulated)', rx: true },
  { brand: 'روشيتي-بريجابالين', generic: 'Pregabalin', ingredient: 'Pregabalin', strength: '75 mg', form: 'CAPSULE', pack: '30 capsules', manufacturer: 'Mind Care (simulated)', rx: true },
  { brand: 'روشيتي-ميلاتونين', generic: 'Melatonin', ingredient: 'Melatonin', strength: '3 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Mind Care (simulated)', rx: false },
  { brand: 'روشيتي-بيتاميثازون كريم', generic: 'Betamethasone', ingredient: 'Betamethasone Valerate', strength: '0.1%', form: 'CREAM', pack: '30 g', manufacturer: 'Skin Misr (simulated)', rx: true },
  { brand: 'روشيتي-ميكونازول كريم', generic: 'Miconazole', ingredient: 'Miconazole Nitrate', strength: '2%', form: 'CREAM', pack: '30 g', manufacturer: 'Skin Misr (simulated)', rx: false },
  { brand: 'روشيتي-زنك أوكسيد', generic: 'Zinc Oxide', ingredient: 'Zinc Oxide', strength: '20%', form: 'OINTMENT', pack: '50 g', manufacturer: 'Skin Misr (simulated)', rx: false },
  { brand: 'روشيتي-قطرة عين مرطبة', generic: 'Carboxymethylcellulose', ingredient: 'Carboxymethylcellulose Sodium', strength: '0.5%', form: 'DROPS', pack: '10 ml', manufacturer: 'Eye Misr (simulated)', rx: false },
  { brand: 'روشيتي-قطرة أذن', generic: 'Ofloxacin', ingredient: 'Ofloxacin', strength: '0.3%', form: 'DROPS', pack: '5 ml', manufacturer: 'Eye Misr (simulated)', rx: true },
  { brand: 'روشيتي-لبوس جلسرين', generic: 'Glycerin', ingredient: 'Glycerin', strength: '2 g', form: 'SUPPOSITORY', pack: '10 suppositories', manufacturer: 'Nile Labs (simulated)', rx: false },
  { brand: 'روشيتي-أورسادون', generic: 'Zinc + ORS', ingredient: 'Zinc Sulphate + Oral Rehydration Salts', strength: '20 mg + 2.05 g', form: 'SACHET', pack: '10 sachets', manufacturer: 'Misr Pharma (simulated)', rx: false },
];

// District centroids are approximate; the individual shops and addresses are fictional.
export const DISTRICTS = [
  ['وسط البلد', 'القاهرة', 30.0468, 31.2399], ['جاردن سيتي', 'القاهرة', 30.0349, 31.2311],
  ['المنيل', 'القاهرة', 30.0226, 31.2253], ['مصر القديمة', 'القاهرة', 30.0080, 31.2291],
  ['المقطم', 'القاهرة', 30.0185, 31.3021], ['المعادى الجديدة', 'القاهرة', 29.9765, 31.2817],
  ['زهراء المعادي', 'القاهرة', 29.9555, 31.3029], ['حلوان', 'القاهرة', 29.8461, 31.3342],
  ['طُرة', 'القاهرة', 29.9228, 31.2943], ['المعصرة', 'القاهرة', 29.9014, 31.3142],
  ['العباسية', 'القاهرة', 30.0718, 31.2792], ['الظاهر', 'القاهرة', 30.0676, 31.2605],
  ['حدائق القبة', 'القاهرة', 30.0933, 31.2841], ['الزيتون', 'القاهرة', 30.1042, 31.3114],
  ['عين شمس', 'القاهرة', 30.1314, 31.3240], ['المطرية', 'القاهرة', 30.1213, 31.3115],
  ['النزهة', 'القاهرة', 30.1255, 31.3620], ['شيراتون', 'القاهرة', 30.1065, 31.3749],
  ['التجمع الخامس', 'القاهرة', 30.0031, 31.4296], ['الرحاب', 'القاهرة', 30.0609, 31.4927],
  ['مدينتي', 'القاهرة', 30.0896, 31.6416], ['الشروق', 'القاهرة', 30.1437, 31.6379],
  ['العبور', 'القليوبية', 30.2287, 31.4715], ['شبرا الخيمة', 'القليوبية', 30.1291, 31.2436],
  ['بهتيم', 'القليوبية', 30.1411, 31.2631], ['إمبابة', 'الجيزة', 30.0792, 31.2086],
  ['العجوزة', 'الجيزة', 30.0558, 31.2126], ['المنيب', 'الجيزة', 29.9817, 31.2113],
  ['فيصل', 'الجيزة', 29.9981, 31.1768], ['الطالبية', 'الجيزة', 29.9973, 31.1894],
  ['العمرانية', 'الجيزة', 30.0052, 31.1878], ['بولاق الدكرور', 'الجيزة', 30.0257, 31.1851],
  ['حدائق الأهرام', 'الجيزة', 29.9736, 31.1042], ['كفر طهرمس', 'الجيزة', 30.0178, 31.1659],
  ['أبو رواش', 'الجيزة', 30.0546, 31.0857], ['حدائق أكتوبر', 'الجيزة', 29.9091, 30.9912],
  ['الحي المتميز', 'الجيزة', 29.9694, 31.0042], ['الحي السابع بأكتوبر', 'الجيزة', 29.9320, 30.9192],
  ['الشيخ زايد - الحي 16', 'الجيزة', 30.0330, 30.9682], ['الوراق', 'الجيزة', 30.0961, 31.2126],
] as const;

export const FIRST_NAMES = [
  'منة', 'يوسف', 'فاطمة', 'عمر', 'أسماء', 'أحمد', 'مريم', 'عبد الله', 'ملك', 'زياد',
  'نور', 'علي', 'هنا', 'حسن', 'يارا', 'محمود', 'سلمى', 'ياسين', 'إسراء', 'آدم',
  'فرح', 'مصطفى', 'جنى', 'مروان', 'علا', 'طارق', 'نهى', 'عمرو', 'رحمة', 'أدهم',
];
export const FAMILY_NAMES = [
  'عبد المنعم', 'النجار', 'السيد', 'العشري', 'حلمي', 'الرفاعي', 'منصور', 'عادل', 'الشناوي', 'السقا',
  'عبد الحميد', 'شوقي', 'عزت', 'الخولي', 'البدري', 'سالم', 'مراد', 'رزق', 'الجندي', 'صبري',
];

export const DEMO_ADDRESSES = [
  { patient: 0, label: 'المنزل', recipientName: 'منى عبد الرحمن', phone: '+201000000002', line1: 'شارع التحرير 15، الدور الرابع', district: 'الدقي', city: 'الجيزة', governorate: 'الجيزة', postalCode: '12611', latitude: '30.039100', longitude: '31.211500', isDefault: true },
  { patient: 0, label: 'العمل', recipientName: 'منى عبد الرحمن', phone: '+201000000002', line1: 'شارع 26 يوليو 3، الدور الثاني', district: 'الزمالك', city: 'القاهرة', governorate: 'القاهرة', latitude: '30.060100', longitude: '31.219500', isDefault: false },
  { patient: 1, label: 'المنزل', recipientName: 'كريم فؤاد', phone: '+201000000003', line1: 'شارع عباس العقاد 30', district: 'مدينة نصر', city: 'القاهرة', governorate: 'القاهرة', latitude: '30.057500', longitude: '31.330500', isDefault: true },
];

// Egypt-market names and pack presentations are reference examples, not a live
// product list. All identifiers, prices, stock and Rx flags are demo fixtures.
export const MARKET_EXAMPLES: typeof MEDICINES = [
  { brand: 'Panadol Advance', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '500 mg', form: 'TABLET', pack: '24 tablets', manufacturer: 'Haleon', rx: false },
  { brand: 'Brufen', generic: 'Ibuprofen', ingredient: 'Ibuprofen', strength: '400 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Abbott', rx: false },
  { brand: 'Amaryl', generic: 'Glimepiride', ingredient: 'Glimepiride', strength: '2 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Sanofi', rx: true },
  { brand: 'Nexium', generic: 'Esomeprazole', ingredient: 'Esomeprazole Magnesium', strength: '40 mg', form: 'TABLET', pack: '28 tablets', manufacturer: 'AstraZeneca', rx: true },
  { brand: 'Flagyl', generic: 'Metronidazole', ingredient: 'Metronidazole', strength: '500 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Sanofi', rx: true },
  { brand: 'Cetal', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '500 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'EIPICO', rx: false },
  { brand: 'Cetal Drops', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '100 mg/ml', form: 'DROPS', pack: '15 ml', manufacturer: 'EIPICO', rx: false },
  { brand: 'Cetal Suspension', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '250 mg/5 ml', form: 'SUSPENSION', pack: '60 ml', manufacturer: 'EIPICO', rx: false },
  { brand: 'Cetal Infantile', generic: 'Paracetamol', ingredient: 'Paracetamol', strength: '120 mg', form: 'SUPPOSITORY', pack: '5 suppositories', manufacturer: 'EIPICO', rx: false },
  { brand: 'Epigesic', generic: 'Orphenadrine + Paracetamol', ingredient: 'Orphenadrine Citrate + Paracetamol', strength: '35 mg + 450 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'EIPICO', rx: true },
  { brand: 'Augmentin', generic: 'Amoxicillin + Clavulanic Acid', ingredient: 'Amoxicillin + Potassium Clavulanate', strength: '875 mg + 125 mg', form: 'TABLET', pack: '14 tablets', manufacturer: 'GSK', rx: true },
  { brand: 'Augmentin', generic: 'Amoxicillin + Clavulanic Acid', ingredient: 'Amoxicillin + Potassium Clavulanate', strength: '500 mg + 125 mg', form: 'TABLET', pack: '10 tablets', manufacturer: 'GSK', rx: true },
  { brand: 'Concor', generic: 'Bisoprolol', ingredient: 'Bisoprolol Fumarate', strength: '5 mg', form: 'TABLET', pack: '30 tablets', manufacturer: 'Merck', rx: true },
  { brand: 'Zyrtec', generic: 'Cetirizine', ingredient: 'Cetirizine Hydrochloride', strength: '10 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'UCB', rx: false },
  { brand: 'Zithromax', generic: 'Azithromycin', ingredient: 'Azithromycin', strength: '500 mg', form: 'TABLET', pack: '3 tablets', manufacturer: 'Pfizer', rx: true },
  { brand: 'Telfast', generic: 'Fexofenadine', ingredient: 'Fexofenadine Hydrochloride', strength: '180 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Sanofi', rx: false },
  { brand: 'Telfast Suspension', generic: 'Fexofenadine', ingredient: 'Fexofenadine Hydrochloride', strength: '30 mg/5 ml', form: 'SUSPENSION', pack: '100 ml', manufacturer: 'Sanofi', rx: false },
  { brand: 'Strepsils Honey & Lemon', generic: 'Dichlorobenzyl Alcohol + Amylmetacresol', ingredient: '2,4-Dichlorobenzyl Alcohol + Amylmetacresol', strength: '1.2 mg + 0.6 mg', form: 'OTHER', pack: '24 lozenges', manufacturer: 'Reckitt', rx: false },
  { brand: 'Ventolin', generic: 'Salbutamol', ingredient: 'Salbutamol Sulfate', strength: '2 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'GSK', rx: true },
  { brand: 'Cataflam', generic: 'Diclofenac Potassium', ingredient: 'Diclofenac Potassium', strength: '50 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Novartis', rx: false },
  { brand: 'Congestal', generic: 'Paracetamol + Pseudoephedrine + Chlorpheniramine', ingredient: 'Paracetamol + Pseudoephedrine Hydrochloride + Chlorpheniramine Maleate', strength: '500 mg + 30 mg + 2 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Sigma', rx: false },
  { brand: 'Voltaren', generic: 'Diclofenac Sodium', ingredient: 'Diclofenac Sodium', strength: '50 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'Novartis', rx: false },
  { brand: 'Zantac', generic: 'Ranitidine', ingredient: 'Ranitidine Hydrochloride', strength: '150 mg', form: 'TABLET', pack: '20 tablets', manufacturer: 'GSK', rx: false },
  { brand: 'Losec', generic: 'Omeprazole', ingredient: 'Omeprazole', strength: '20 mg', form: 'CAPSULE', pack: '14 capsules', manufacturer: 'AstraZeneca', rx: true },
];

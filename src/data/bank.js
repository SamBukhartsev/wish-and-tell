// Language-independent structure of the built-in content.
// Texts live in src/data/content/<lang>.js, keyed by the same ids.

// Interest tags (used to read answers without AI) and values.
export const TAGS = ['tr', 'na', 'ho', 'fo', 'cr', 'mu', 'bo', 'fi', 'ga', 'te', 'sp', 'we', 'st', 'le', 'pe', 'fa', 'ad', 'me', 'ca', 'an'];
export const VALUES = ['fr', 'cl', 'gr', 'se', 'jo', 'mn', 'rc', 'cu'];

// Decks. rel = who the deck suits; depth 1 light · 2 personal · 3 deep.
export const DECKS = [
  { id: 'base', color: '#C6B7F2', depth: 2, rel: 'all' },
  { id: 'light', color: '#F2A65A', depth: 1, rel: 'all' },
  { id: 'deep', color: '#7C7FE0', depth: 3, rel: 'close' },
  { id: 'couple', color: '#E0708A', depth: 2, rel: 'partner' },
  { id: 'memory', color: '#E3B341', depth: 2, rel: 'all' },
  { id: 'taste', color: '#E86F52', depth: 1, rel: 'all' },
  { id: 'whatif', color: '#5FB3D9', depth: 1, rel: 'all' },
  { id: 'family', color: '#8DBF6A', depth: 2, rel: 'family' },
  { id: 'team', color: '#4FB3A9', depth: 1, rel: 'work' },
];

// [id, deck, depth, tags for each of the 5 options]. Option order matches the text files.
const Q = [
  ['b01', 'base', 2, ['tr ad !fr', 'cr !mn', 'ho we', 'fa pe !cl', 'ca !gr']],
  ['b02', 'base', 1, ['te cr', 'cr bo', 'sp na', 'ga te', 'te le']],
  ['b03', 'base', 1, ['we', 'sp', 'ga fi', 'na we', 'fo pe']],
  ['b04', 'base', 2, ['tr ad', 'le !gr', 'ca cr', 'st te', 'we !fr']],
  ['b05', 'base', 2, ['!jo', '!se', 'cr', 'cr !mn', 'we !se']],
  ['b06', 'base', 2, ['!gr', 'cr ca', 'fa !cu', 'st', 'ca !rc']],
  ['b07', 'base', 3, ['we !se', 'na tr', 'ca !mn', 'fa pe', 'we !fr']],
  ['b08', 'base', 1, ['fo', 'na', '!cl', 'mu', 'ca !gr']],
  ['b09', 'base', 1, ['fo', 'na we', 'na tr', 'st', 'na ad']],
  ['b10', 'base', 2, ['fo !cu', '!cu', '!cl', 'me !jo', '!cl pe']],
  ['b11', 'base', 1, ['mu le', 'fo le', 'le tr', 'cr le', 'sp ad']],
  ['b12', 'base', 1, ['na', 'na ad', 'fo ho', 'ho we', 'tr ad']],

  ['l01', 'light', 1, ['we !fr', 'fo we', 'sp', 'fo pe', 'ca cr !gr']],
  ['l02', 'light', 1, ['mu', 'le bo', 'fi', 'we', 'pe fa']],
  ['l03', 'light', 1, ['we !fr', 'pe', 'tr ad', 'cr ca !gr', 'fo ho']],
  ['l04', 'light', 1, ['tr !fr', 'le tr', 'we', 'pe', 'le !gr']],
  ['l05', 'light', 1, ['fi !jo', 'fi ad', 'fi bo', 'fi bo', 'fi le']],
  ['l06', 'light', 1, ['tr ad !fr', 'tr we st', 'tr ad', 'tr le fo', 'ho']],
  ['l07', 'light', 1, ['!jo', '!jo', 'pe', 'an', 'pe !cl']],
  ['l08', 'light', 1, ['na !gr', 'na tr', 'ho st', 'ho fa', 'pe']],

  ['d01', 'deep', 3, ['cr !mn', '!cu !mn', 'le !gr', 'fa !cl', 'ca !gr']],
  ['d02', 'deep', 2, ['!se', '!jo', '!cu', '!se', '!fr']],
  ['d03', 'deep', 3, ['we', 'we !fr', 'ad tr', '!cl', 'ca !mn']],
  ['d04', 'deep', 2, ['na tr', 'bo pe', 'mu', 'fi bo', 'pe le']],
  ['d05', 'deep', 3, ['!rc', '!mn', '!cl', '!se', '!rc']],
  ['d06', 'deep', 3, ['!cl', '!cl', '!cu', '!cl', 'me st']],
  ['d07', 'deep', 2, ['we !fr', 'tr', 'st ho', 'fo', 'pe !cl']],
  ['d08', 'deep', 3, ['we', 'ad !fr', 'fa !cl', 'le !gr', '!fr']],

  ['c01', 'couple', 2, ['fo', 'na !cl', 'ho fi', 'sp ad', 'tr ad']],
  ['c02', 'couple', 2, ['fo ho', '!cl', 'ga fi', 'mu ho', 'we !cl']],
  ['c03', 'couple', 2, ['!cl', 'fo !cu', 'st na', '!cl me', '!cu']],
  ['c04', 'couple', 3, ['!cl', 'we', '!cl', '!jo', '!cu']],
  ['c05', 'couple', 2, ['tr', 'sp', 'mu cr', 'le', 'we']],
  ['c06', 'couple', 2, ['me !cl', 'tr me', '!cl', '!jo me', 'ho me']],
  ['c07', 'couple', 2, ['fo', 'tr me', 'we !cl', 'cr me', 'ga !jo']],
  ['c08', 'couple', 3, ['!cl', '!cl', 'fi fo', 'we', '!cu']],

  ['m01', 'memory', 1, ['ad na', 'cr', 'sp pe', 'bo', 'ga te']],
  ['m02', 'memory', 1, ['fo fa me', 'ho me', 'na tr me', 'bo le me', 'na me']],
  ['m03', 'memory', 2, ['ad te', '!cu an', 'cr mu', 'le te', 'tr ad']],
  ['m04', 'memory', 2, ['pe me', 'fa me', '!fr me', 'tr me', 'fa ho me']],
  ['m05', 'memory', 2, ['me', 'bo me', 'me cr', 'fa me st', 'me']],
  ['m06', 'memory', 2, ['fa', 'fa me', 'le sp', 'fa', 'bo fi']],
  ['m07', 'memory', 1, ['na fa me', 'pe ad me', 'na tr me', 'pe me', 'tr ad me']],
  ['m08', 'memory', 3, ['!fr me', 'fa me', 'pe me', 'me tr', '!gr me']],

  ['t01', 'taste', 1, ['st we', 'st ho', 'st na', 'st fo', 'fo bo']],
  ['t02', 'taste', 1, ['st ho', 'st na', 'st !jo', 'st', 'st']],
  ['t03', 'taste', 1, ['fo', 'fo', 'fo', 'fo', 'fo']],
  ['t04', 'taste', 1, ['fo tr', 'fo tr', 'fo', 'fo', 'fo fa']],
  ['t05', 'taste', 1, ['ho st', 'ho fo', 'bo', 'te', '!cl']],
  ['t06', 'taste', 1, ['st sp', 'st ca', 'st cr', 'sp st', 'st we']],
  ['t07', 'taste', 1, ['na ho', 'bo', 'ga me', 'ho', 'we']],
  ['t08', 'taste', 1, ['ho fo', 'tr me', 'bo cr', 'st', 'cr me']],
  ['t09', 'taste', 1, ['st te', 'st', 'st', 'st', 'st']],
  ['t10', 'taste', 1, ['mu !jo', 'mu', 'mu', 'mu', 'mu me']],
  // "Clue" questions: the answer names something concrete, so the secret envelope can suggest a specific gift.
  ['t11', 'taste', 1, ['mu te', 'tr st', 'ho', 'ho fo', 'sp na']],
  ['t12', 'taste', 1, ['bo le', 'ho st', 'sp na', 'cr bo', 'fo']],
  ['t13', 'taste', 1, ['cr', 'fo', 'sp ad', 'cr te', 'mu']],
  ['t14', 'taste', 1, ['fo', 'fo ho', 'mu', 'sp we', 'we ho']],
  ['t15', 'taste', 1, ['we', 'fo', 'st we', 'mu fi', 'te']],
  ['t16', 'taste', 1, ['te mu', 'sp na', 'bo cr', 'cr tr', 'fo']],

  // Direct questions: asked near the end of interviews and self sessions (never picked at random).
  ['t17', 'taste', 1, ['st', 'te', 'ho', 'bo le', 'cr']],
  ['t18', 'taste', 1, ['!cu', 'tr', '!jo', '!jo', 'me !cl']],
  ['t19', 'taste', 1, ['', '', '', '', '']], // what not to give: says nothing about interests

  ['w01', 'whatif', 1, ['we', 'tr ad', 'cr', 'pe', 'we fo']],
  ['w02', 'whatif', 1, ['tr', 'ho', 'fa !cu', 'ad te', '!se ca']],
  ['w03', 'whatif', 1, ['le me', 'cr le', 'mu st', 'mu me', 'te']],
  ['w04', 'whatif', 1, ['tr', 'fo', 'pe', 'te le', '!jo']],
  ['w05', 'whatif', 1, ['fo bo', 'fo', 'mu pe', 'an', 'fo we']],
  ['w06', 'whatif', 1, ['we', 'sp', 'cr ga', 'fa !cl', 'le']],

  ['f01', 'family', 2, ['fa fo', 'fa', 'fa tr', 'fo fa me', 'me fa']],
  ['f02', 'family', 2, ['fa pe me', 'ho me', '!se me', 'mu bo me', 'tr me']],
  ['f03', 'family', 2, ['!jo', 'ca', '!cu', 'me fa', 'le']],
  ['f04', 'family', 1, ['fo fa', 'fo fa', 'fo fa', 'fo fa', 'fo fa']],
  ['f05', 'family', 1, ['fo', 'ga', 'na', 'fi', 'ho cr']],
  ['f06', 'family', 2, ['tr', 'me fa cr', 'cr me', 'pe fa', 'fa']],

  ['e01', 'team', 1, ['ca', 'ca', 'we', 'pe', 'ad']],
  ['e02', 'team', 1, ['ca !rc', 'le !gr', 'pe', '!fr', '!cu']],
  ['e03', 'team', 1, ['fo', 'fo', 'fo', 'we', 'fo !jo']],
  ['e04', 'team', 1, ['mu', 'ad sp', 'cr', 'fo', 'ga']],
  ['e05', 'team', 1, ['fo pe', 'ga', 'na sp', 'cr le', 'we']],
  ['e06', 'team', 1, ['!rc', '!cl', 'ca !gr', 'ca', 'we !fr']],
];

export const QUESTIONS = Q.map(([id, deck, depth, tags]) => ({ id, deck, depth, tags: tags.map((s) => s.split(/\s+/).filter(Boolean)) }));
export const QBY = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

// The five starter questions of the original "Узнай меня" open every interview by default.
export const STARTERS = ['b01', 'b02', 'b03', 'b04', 'b05'];

// Offline gift and together ideas: per tag, 5 gifts [tier 1–3, type] and 3 together ideas.
// type: t = thing, x = experience, d = do it yourself
export const IDEA_META = {
  tr: [[3, 'x'], [1, 't'], [1, 't'], [2, 't'], [1, 'd']],
  na: [[2, 't'], [1, 't'], [2, 'x'], [2, 't'], [1, 'd']],
  ho: [[2, 't'], [1, 't'], [2, 't'], [1, 't'], [1, 'd']],
  fo: [[2, 'x'], [1, 't'], [2, 'x'], [2, 'x'], [1, 'd']],
  cr: [[1, 't'], [2, 'x'], [1, 't'], [3, 't'], [1, 'd']],
  mu: [[2, 'x'], [2, 't'], [1, 't'], [2, 'x'], [1, 'd']],
  bo: [[1, 't'], [2, 't'], [1, 't'], [1, 't'], [1, 'd']],
  fi: [[3, 't'], [1, 't'], [1, 'x'], [1, 't'], [1, 'd']],
  ga: [[1, 't'], [2, 't'], [2, 't'], [2, 'x'], [1, 'd']],
  te: [[1, 't'], [2, 't'], [3, 't'], [1, 't'], [1, 'd']],
  sp: [[2, 'x'], [1, 't'], [3, 't'], [2, 'x'], [1, 'd']],
  we: [[2, 'x'], [1, 't'], [1, 't'], [1, 't'], [1, 'd']],
  st: [[1, 't'], [3, 't'], [2, 't'], [2, 't'], [1, 'd']],
  le: [[2, 't'], [1, 'x'], [1, 't'], [2, 't'], [1, 'd']],
  pe: [[2, 'x'], [2, 'x'], [1, 't'], [1, 't'], [1, 'd']],
  fa: [[2, 'x'], [2, 't'], [1, 't'], [1, 't'], [1, 'd']],
  ad: [[3, 'x'], [2, 'x'], [2, 'x'], [3, 't'], [1, 'd']],
  me: [[2, 't'], [1, 'd'], [1, 't'], [1, 't'], [1, 'd']],
  ca: [[1, 't'], [2, 'x'], [2, 't'], [1, 't'], [1, 'd']],
  an: [[1, 't'], [2, 't'], [1, 'x'], [1, 't'], [1, 'd']],
};

// Concrete idea per option of each clue question: [tier, type]. Texts: content `clues`.
export const CLUE_META = {
  t11: [[2, 't'], [2, 't'], [2, 't'], [1, 't'], [2, 't']],
  t12: [[1, 't'], [1, 't'], [1, 't'], [1, 't'], [1, 't']],
  t13: [[2, 'x'], [2, 'x'], [2, 'x'], [2, 'x'], [2, 'x']],
  t14: [[1, 't'], [1, 't'], [1, 't'], [1, 't'], [1, 't']],
  t15: [[2, 'x'], [2, 'x'], [2, 't'], [2, 'x'], [3, 't']],
  t16: [[1, 't'], [1, 't'], [1, 't'], [1, 't'], [1, 't']],
  t17: [[2, 't'], [2, 't'], [2, 't'], [1, 't'], [1, 't']],
};
export const DIRECT_IDS = ['t17', 't18', 't19'];
export const CLUE_IDS = Object.keys(CLUE_META).filter((id) => !DIRECT_IDS.includes(id));

// Which "please don't give me this" answer (option index of t19) rules out which built-in ideas:
// 0 souvenirs · 1 cosmetics and perfume · 2 clothes · 3 sweets · 4 money and gift cards.
export const IDEA_AVOID = { tr: { 0: 4, 1: 0 }, na: { 4: 0 }, ho: { 4: 2 }, fo: { 3: 3 }, we: { 1: 1 }, st: { 0: 2, 2: 1, 3: 4, 4: 2 }, me: { 2: 0 }, an: { 0: 2 } };
export const CLUE_AVOID = { t11: { 4: 2 }, t12: { 0: 4, 1: 0, 4: 3 }, t14: { 3: 2 }, t15: { 2: 1 }, t16: { 4: 3 }, t17: { 0: 2 } };
// Ideas worded for the giver ("in their style", "a surprise party"): left out of a person's own wishlist.
export const SELF_SKIP = { fo: [0], cr: [2], st: [0, 2], le: [0], ca: [1, 3], ga: [0, 1], an: [0, 1, 3], pe: [0, 3], fa: [2], t12: [0], t14: [4], t16: [3, 4] };

// Rough price levels per tier in USD, used only when AI is off.
export const TIER_USD = { 1: [15, 50], 2: [50, 200], 3: [200, 800] };

// Countries → currency, for guessing the price currency from a city/country typed in setup.
export const CURRENCY_HINTS = [
  [/中国|china|北京|上海|广州|深圳|beijing|shanghai/i, 'CNY'],
  [/香港|hong.?kong/i, 'HKD'], [/台湾|台灣|taiwan|台北|taipei/i, 'TWD'],
  [/日本|japan|東京|tokyo|大阪|osaka|京都|kyoto/i, 'JPY'],
  [/भारत|india|delhi|दिल्ली|mumbai|मुंबई|bengaluru|bangalore|kolkata|कोलकाता|chennai|pune|पुणे|hyderabad/i, 'INR'],
  [/বাংলাদেশ|bangladesh|ঢাকা|dhaka|চট্টগ্রাম|chittagong/i, 'BDT'],
  [/پاکستان|pakistan|کراچی|karachi|لاہور|lahore|اسلام آباد|islamabad/i, 'PKR'],
  [/indonesia|jakarta|bali|surabaya|bandung/i, 'IDR'],
  [/việt nam|vietnam|viet nam|hà nội|hanoi|sài gòn|saigon|hồ chí minh|ho chi minh|đà nẵng|da nang/i, 'VND'],
  [/brasil|brazil|são paulo|sao paulo|rio de janeiro/i, 'BRL'],
  [/méxico|mexico|cdmx|guadalajara|monterrey/i, 'MXN'],
  [/argentina|buenos aires/i, 'ARS'], [/colombia|bogotá|bogota|medellín|medellin/i, 'COP'], [/chile|santiago/i, 'CLP'], [/perú|peru|lima\b/i, 'PEN'],
  [/السعودية|saudi|الرياض|riyadh|جدة|jeddah/i, 'SAR'],
  [/مصر|egypt|القاهرة|cairo|الإسكندرية|alexandria/i, 'EGP'],
  [/المغرب|morocco|maroc|الدار البيضاء|casablanca|marrakech/i, 'MAD'],
  [/한국|korea|서울|seoul/i, 'KRW'],
  [/израил|israel|tel.?aviv|тель.?авив|иерусалим|jerusalem|хайф|haifa|ישראל|תל.?אביב|ירושלים|חיפה|israël/i, 'ILS'],
  [/росси|russia|москв|moscow|петербург|petersburg|россия/i, 'RUB'],
  [/украин|ukrain|киев|київ|kyiv|kiev/i, 'UAH'],
  [/беларус|belarus|минск|minsk/i, 'BYN'],
  [/казах|kazakh|алмат|almaty|астан|astana/i, 'KZT'],
  [/грузи|georgia|тбилис|tbilisi|батум|batumi/i, 'GEL'],
  [/армени|armenia|ереван|yerevan/i, 'AMD'],
  [/турци|turkey|türkiye|стамбул|istanbul|анталь|antalya/i, 'TRY'],
  [/сша|usa|united states|new york|нью.?йорк|los angeles|америк|america|états-unis/i, 'USD'],
  [/великобрит|англи|uk\b|united kingdom|london|лондон|england/i, 'GBP'],
  [/польш|poland|polska|варшав|warsaw/i, 'PLN'],
  [/чехи|czech|прага|prague/i, 'CZK'],
  [/швейцар|switzerland|suisse|schweiz|zürich|zurich|genève|geneva/i, 'CHF'],
  [/канад|canada|toronto|торонто|montréal|montreal/i, 'CAD'],
  [/австрали|australia|sydney|сидне/i, 'AUD'],
  [/эмират|uae|dubai|дуба/i, 'AED'],
  [/таиланд|thailand|бангкок|bangkok|пхукет|phuket/i, 'THB'],
  [/серби|serbia|белград|belgrade/i, 'RSD'],
  [/герман|germany|deutschland|berlin|берлин|франци|france|paris|париж|итали|italy|spain|испани|нидерл|netherlands|austria|австри|wien|вена|europe|европ|lisbon|лиссабон|portugal|португал|кипр|cyprus|греци|greece|finland|финлянд|бельги|belgium|ireland|ирланд/i, 'EUR'],
];
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'ILS', 'RUB', 'CNY', 'JPY', 'INR', 'BRL', 'MXN', 'IDR', 'TRY', 'VND', 'PKR', 'BDT', 'SAR', 'AED', 'EGP', 'MAD', 'KRW', 'HKD', 'TWD', 'ARS', 'COP', 'CLP', 'PEN', 'UAH', 'BYN', 'KZT', 'GEL', 'AMD', 'PLN', 'CZK', 'CHF', 'CAD', 'AUD', 'THB', 'RSD'];
// Approximate value of 1 unit in USD (fallback when the live rate service is unreachable).
export const USD_RATE = { ILS: 0.27, USD: 1, EUR: 1.15, GBP: 1.33, RUB: 0.0125, UAH: 0.024, BYN: 0.31, KZT: 0.0019, GEL: 0.37, AMD: 0.0026, TRY: 0.025, PLN: 0.27, CZK: 0.046, CHF: 1.24, CAD: 0.73, AUD: 0.65, AED: 0.27, THB: 0.03, RSD: 0.0098, CNY: 0.14, JPY: 0.0067, INR: 0.0115, BRL: 0.18, MXN: 0.054, IDR: 0.00006, VND: 0.000038, PKR: 0.0036, BDT: 0.0082, SAR: 0.267, EGP: 0.02, MAD: 0.1, KRW: 0.00072, HKD: 0.128, TWD: 0.031, ARS: 0.0008, COP: 0.00025, CLP: 0.00105, PEN: 0.27 };

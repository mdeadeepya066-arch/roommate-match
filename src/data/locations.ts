export type SupportedState = 'Andhra Pradesh' | 'Telangana';

export type AndhraPradeshCity =
  | 'Visakhapatnam'
  | 'Vijayawada'
  | 'Guntur'
  | 'Tirupati'
  | 'Kakinada'
  | 'Rajahmundry';

export type TelanganaCity =
  | 'Hyderabad'
  | 'Warangal'
  | 'Karimnagar'
  | 'Nizamabad'
  | 'Khammam';

export type SupportedCity = AndhraPradeshCity | TelanganaCity;

export const SUPPORTED_STATES: readonly SupportedState[] = [
  'Andhra Pradesh',
  'Telangana',
] as const;

export const STATE_CITY_LOCALITIES: Record<SupportedState, Record<string, readonly string[]>> = {
  'Andhra Pradesh': {
    Visakhapatnam: [
      'MVP Colony',
      'Madhurawada',
      'Gajuwaka',
      'Rushikonda',
      'Seethammadhara',
      'Dwaraka Nagar',
      'NAD Junction',
    ],
    Vijayawada: [
      'Benz Circle',
      'Moghalrajpuram',
      'Governorpet',
      'Poranki',
      'Kanuru',
      'Patamata',
    ],
    Guntur: ['Brodipet', 'Arundelpet', 'Lakshmipuram'],
    Tirupati: ['Tiruchanur', 'Renigunta Road', 'Alipiri', 'SV University area'],
    Kakinada: ['Sarpavaram', 'Ramanayyapeta', 'Jagannaickpur'],
    Rajahmundry: ['Danavaipeta', 'Morampudi', 'Bommuru'],
  },
  Telangana: {
    Hyderabad: [
      'Gachibowli',
      'Madhapur',
      'Kondapur',
      'Kukatpally',
      'Miyapur',
      'Hitech City',
      'Manikonda',
      'Nallagandla',
      'Ameerpet',
      'Begumpet',
      'Dilsukhnagar',
      'LB Nagar',
      'Mehdipatnam',
      'Secunderabad',
      'Uppal',
    ],
    Warangal: ['Hanamkonda', 'Kazipet', 'Subedari', 'Naimnagar'],
    Karimnagar: ['Mukarampura', 'Kothirampur', 'Jyothinagar'],
    Nizamabad: ['Vinayak Nagar', 'Khaleelwadi', 'Bodhan Road'],
    Khammam: ['Wyra Road', 'Mamillaguda', 'NSP Colony'],
  },
};

export const ALL_SUPPORTED_CITIES: SupportedCity[] = [
  ...(Object.keys(STATE_CITY_LOCALITIES['Andhra Pradesh']) as AndhraPradeshCity[]),
  ...(Object.keys(STATE_CITY_LOCALITIES.Telangana) as TelanganaCity[]),
];

export const ALL_SUPPORTED_LOCALITIES: string[] = SUPPORTED_STATES.flatMap((state) =>
  Object.values(STATE_CITY_LOCALITIES[state]).flat()
);

export const CITY_COORDINATES: Record<SupportedCity, { lat: number; lng: number; zoom: number }> = {
  Hyderabad: { lat: 17.435, lng: 78.41, zoom: 12 },
  Warangal: { lat: 17.988, lng: 79.565, zoom: 13 },
  Karimnagar: { lat: 18.4386, lng: 79.1288, zoom: 13 },
  Nizamabad: { lat: 18.6725, lng: 78.0941, zoom: 13 },
  Khammam: { lat: 17.2473, lng: 80.1514, zoom: 13 },
  Visakhapatnam: { lat: 17.745, lng: 83.315, zoom: 12 },
  Vijayawada: { lat: 16.5062, lng: 80.648, zoom: 13 },
  Guntur: { lat: 16.3067, lng: 80.4365, zoom: 13 },
  Tirupati: { lat: 13.6288, lng: 79.4192, zoom: 13 },
  Kakinada: { lat: 16.9891, lng: 82.2475, zoom: 13 },
  Rajahmundry: { lat: 17.0005, lng: 81.804, zoom: 13 },
};

export function isSupportedState(val: unknown): val is SupportedState {
  return val === 'Andhra Pradesh' || val === 'Telangana';
}

export function isSupportedCity(val: unknown): val is SupportedCity {
  return typeof val === 'string' && (ALL_SUPPORTED_CITIES as string[]).includes(val);
}

export function getCitiesForState(state: SupportedState | 'All' | null | undefined): SupportedCity[] {
  if (!state || state === 'All') return ALL_SUPPORTED_CITIES;
  return Object.keys(STATE_CITY_LOCALITIES[state]) as SupportedCity[];
}

export function getStateForCity(city: string | null | undefined): SupportedState | null {
  if (!city) return null;
  const trimmed = city.trim().toLowerCase();
  for (const state of SUPPORTED_STATES) {
    for (const c of Object.keys(STATE_CITY_LOCALITIES[state])) {
      if (c.toLowerCase() === trimmed) return state;
    }
  }
  return null;
}

export function getLocalitiesForCity(
  city: string | null | undefined,
  state?: SupportedState | 'All' | null
): string[] {
  if (city && city !== 'All') {
    const resolvedState = getStateForCity(city);
    if (!resolvedState) return [];
    if (state && state !== 'All' && resolvedState !== state) return [];
    const list = STATE_CITY_LOCALITIES[resolvedState][city];
    return list ? [...list] : [];
  }
  if (state && state !== 'All') {
    return Object.values(STATE_CITY_LOCALITIES[state]).flat();
  }
  return ALL_SUPPORTED_LOCALITIES;
}

export function getCityAndStateForLocality(
  locality: string | null | undefined
): { state: SupportedState; city: SupportedCity; locality: string } | null {
  if (!locality || locality === 'All') return null;
  const lower = locality.trim().toLowerCase();
  for (const state of SUPPORTED_STATES) {
    const cityMap = STATE_CITY_LOCALITIES[state];
    for (const [city, localities] of Object.entries(cityMap)) {
      const matched = localities.find((loc) => loc.toLowerCase() === lower);
      if (matched) {
        return {
          state,
          city: city as SupportedCity,
          locality: matched,
        };
      }
    }
  }
  return null;
}

const CITY_PATTERNS: Array<{ city: SupportedCity; state: SupportedState; patterns: string[] }> = [
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['visakhapatnam', 'vishakhapatnam', 'vizag'] },
  { city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['vijayawada', 'bezawada'] },
  { city: 'Guntur', state: 'Andhra Pradesh', patterns: ['guntur'] },
  { city: 'Tirupati', state: 'Andhra Pradesh', patterns: ['tirupati', 'tirupathi'] },
  { city: 'Kakinada', state: 'Andhra Pradesh', patterns: ['kakinada'] },
  { city: 'Rajahmundry', state: 'Andhra Pradesh', patterns: ['rajahmundry', 'rajamahendravaram'] },
  { city: 'Hyderabad', state: 'Telangana', patterns: ['hyderabad', 'hyd'] },
  { city: 'Warangal', state: 'Telangana', patterns: ['warangal'] },
  { city: 'Karimnagar', state: 'Telangana', patterns: ['karimnagar'] },
  { city: 'Nizamabad', state: 'Telangana', patterns: ['nizamabad'] },
  { city: 'Khammam', state: 'Telangana', patterns: ['khammam'] },
];

const LOCALITY_PATTERNS: Array<{
  locality: string;
  city: SupportedCity;
  state: SupportedState;
  patterns: string[];
}> = [
  // Visakhapatnam
  { locality: 'MVP Colony', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['mvp colony', 'm.v.p colony', 'mvp'] },
  { locality: 'Madhurawada', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['madhurawada'] },
  { locality: 'Gajuwaka', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['gajuwaka'] },
  { locality: 'Rushikonda', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['rushikonda', 'rishikonda'] },
  { locality: 'Seethammadhara', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['seethammadhara'] },
  { locality: 'Dwaraka Nagar', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['dwaraka nagar', 'dwarakanagar'] },
  { locality: 'NAD Junction', city: 'Visakhapatnam', state: 'Andhra Pradesh', patterns: ['nad junction', 'nad kotha road', 'nad'] },
  // Vijayawada
  { locality: 'Benz Circle', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['benz circle'] },
  { locality: 'Moghalrajpuram', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['moghalrajpuram', 'mogalrajpuram'] },
  { locality: 'Governorpet', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['governorpet'] },
  { locality: 'Poranki', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['poranki'] },
  { locality: 'Kanuru', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['kanuru'] },
  { locality: 'Patamata', city: 'Vijayawada', state: 'Andhra Pradesh', patterns: ['patamata'] },
  // Guntur
  { locality: 'Brodipet', city: 'Guntur', state: 'Andhra Pradesh', patterns: ['brodipet'] },
  { locality: 'Arundelpet', city: 'Guntur', state: 'Andhra Pradesh', patterns: ['arundelpet'] },
  { locality: 'Lakshmipuram', city: 'Guntur', state: 'Andhra Pradesh', patterns: ['lakshmipuram'] },
  // Tirupati
  { locality: 'Tiruchanur', city: 'Tirupati', state: 'Andhra Pradesh', patterns: ['tiruchanur'] },
  { locality: 'Renigunta Road', city: 'Tirupati', state: 'Andhra Pradesh', patterns: ['renigunta road', 'renigunta'] },
  { locality: 'Alipiri', city: 'Tirupati', state: 'Andhra Pradesh', patterns: ['alipiri'] },
  { locality: 'SV University area', city: 'Tirupati', state: 'Andhra Pradesh', patterns: ['sv university area', 'sv university', 's v university', 'svu'] },
  // Kakinada
  { locality: 'Sarpavaram', city: 'Kakinada', state: 'Andhra Pradesh', patterns: ['sarpavaram'] },
  { locality: 'Ramanayyapeta', city: 'Kakinada', state: 'Andhra Pradesh', patterns: ['ramanayyapeta'] },
  { locality: 'Jagannaickpur', city: 'Kakinada', state: 'Andhra Pradesh', patterns: ['jagannaickpur', 'jagannadhapuram'] },
  // Rajahmundry
  { locality: 'Danavaipeta', city: 'Rajahmundry', state: 'Andhra Pradesh', patterns: ['danavaipeta'] },
  { locality: 'Morampudi', city: 'Rajahmundry', state: 'Andhra Pradesh', patterns: ['morampudi'] },
  { locality: 'Bommuru', city: 'Rajahmundry', state: 'Andhra Pradesh', patterns: ['bommuru'] },
  // Hyderabad
  { locality: 'Gachibowli', city: 'Hyderabad', state: 'Telangana', patterns: ['gachibowli', 'gachi bowli', 'dlf cyber city', 'iiit'] },
  { locality: 'Madhapur', city: 'Hyderabad', state: 'Telangana', patterns: ['madhapur', 'ayyappa society'] },
  { locality: 'Kondapur', city: 'Hyderabad', state: 'Telangana', patterns: ['kondapur', 'botanical garden'] },
  { locality: 'Kukatpally', city: 'Hyderabad', state: 'Telangana', patterns: ['kukatpally', 'kphb', 'jntu'] },
  { locality: 'Miyapur', city: 'Hyderabad', state: 'Telangana', patterns: ['miyapur'] },
  { locality: 'Hitech City', city: 'Hyderabad', state: 'Telangana', patterns: ['hitech city', 'hitec city', 'hi-tec city', 'hitec', 'hitech', 'mindspace', 'raidurg'] },
  { locality: 'Manikonda', city: 'Hyderabad', state: 'Telangana', patterns: ['manikonda'] },
  { locality: 'Nallagandla', city: 'Hyderabad', state: 'Telangana', patterns: ['nallagandla'] },
  { locality: 'Ameerpet', city: 'Hyderabad', state: 'Telangana', patterns: ['ameerpet'] },
  { locality: 'Begumpet', city: 'Hyderabad', state: 'Telangana', patterns: ['begumpet'] },
  { locality: 'Dilsukhnagar', city: 'Hyderabad', state: 'Telangana', patterns: ['dilsukhnagar', 'dilsukh nagar'] },
  { locality: 'LB Nagar', city: 'Hyderabad', state: 'Telangana', patterns: ['lb nagar', 'l.b. nagar', 'l b nagar'] },
  { locality: 'Mehdipatnam', city: 'Hyderabad', state: 'Telangana', patterns: ['mehdipatnam'] },
  { locality: 'Secunderabad', city: 'Hyderabad', state: 'Telangana', patterns: ['secunderabad'] },
  { locality: 'Uppal', city: 'Hyderabad', state: 'Telangana', patterns: ['uppal'] },
  // Warangal
  { locality: 'Hanamkonda', city: 'Warangal', state: 'Telangana', patterns: ['hanamkonda', 'hanmakonda'] },
  { locality: 'Kazipet', city: 'Warangal', state: 'Telangana', patterns: ['kazipet'] },
  { locality: 'Subedari', city: 'Warangal', state: 'Telangana', patterns: ['subedari'] },
  { locality: 'Naimnagar', city: 'Warangal', state: 'Telangana', patterns: ['naimnagar', 'naim nagar'] },
  // Karimnagar
  { locality: 'Mukarampura', city: 'Karimnagar', state: 'Telangana', patterns: ['mukarampura'] },
  { locality: 'Kothirampur', city: 'Karimnagar', state: 'Telangana', patterns: ['kothirampur'] },
  { locality: 'Jyothinagar', city: 'Karimnagar', state: 'Telangana', patterns: ['jyothinagar', 'jyothi nagar'] },
  // Nizamabad
  { locality: 'Vinayak Nagar', city: 'Nizamabad', state: 'Telangana', patterns: ['vinayak nagar'] },
  { locality: 'Khaleelwadi', city: 'Nizamabad', state: 'Telangana', patterns: ['khaleelwadi'] },
  { locality: 'Bodhan Road', city: 'Nizamabad', state: 'Telangana', patterns: ['bodhan road'] },
  // Khammam
  { locality: 'Wyra Road', city: 'Khammam', state: 'Telangana', patterns: ['wyra road'] },
  { locality: 'Mamillaguda', city: 'Khammam', state: 'Telangana', patterns: ['mamillaguda'] },
  { locality: 'NSP Colony', city: 'Khammam', state: 'Telangana', patterns: ['nsp colony'] },
];

const UNSUPPORTED_LOCATION_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Bengaluru', pattern: /\b(bengaluru|bangalore|blr|hsr layout|hsr|koramangala|indiranagar|whitefield|marathahalli|electronic city|btm layout|jayanagar)\b/i },
  { label: 'Chennai', pattern: /\b(chennai|madras|velachery|adyar|anna nagar|omr|t nagar|tambaram)\b/i },
  { label: 'Mumbai', pattern: /\b(mumbai|bombay|navi mumbai|thane|bandra|andheri|powai)\b/i },
  { label: 'Pune', pattern: /\b(pune|hinjewadi|kothrud|baner|wakad|kharadi|viman nagar)\b/i },
  { label: 'Delhi NCR', pattern: /\b(new delhi|delhi|noida|greater noida|gurugram|gurgaon|faridabad|ghaziabad)\b/i },
  { label: 'Kolkata', pattern: /\b(kolkata|calcutta|salt lake|new town)\b/i },
  { label: 'Ahmedabad', pattern: /\b(ahmedabad|gandhinagar|surat|vadodara)\b/i },
  { label: 'Kochi', pattern: /\b(kochi|cochin|ernakulam|trivandrum|thiruvananthapuram|kozhikode)\b/i },
  { label: 'Jaipur', pattern: /\b(jaipur|udaipur|jodhpur)\b/i },
  { label: 'Chandigarh', pattern: /\b(chandigarh|mohali|panchkula)\b/i },
  { label: 'Bhubaneswar', pattern: /\b(bhubaneswar|cuttack|puri)\b/i },
  { label: 'Nagpur', pattern: /\b(nagpur|nashik)\b/i },
  { label: 'Indore', pattern: /\b(indore|bhopal)\b/i },
  { label: 'Lucknow', pattern: /\b(lucknow|kanpur|varanasi|agra)\b/i },
  { label: 'Coimbatore', pattern: /\b(coimbatore|madurai|trichy|salem)\b/i },
  { label: 'Mysuru', pattern: /\b(mysuru|mysore|mangalore|mangaluru|hubli)\b/i },
  { label: 'Goa', pattern: /\b(goa|panaji)\b/i },
  { label: 'Patna', pattern: /\b(patna|ranchi)\b/i },
  { label: 'Guwahati', pattern: /\b(guwahati|shillong)\b/i },
  { label: 'Karnataka', pattern: /\bkarnataka\b/i },
  { label: 'Tamil Nadu', pattern: /\btamil\s*nadu\b/i },
  { label: 'Maharashtra', pattern: /\bmaharashtra\b/i },
  { label: 'Kerala', pattern: /\bkerala\b/i },
  { label: 'Gujarat', pattern: /\bgujarat\b/i },
  { label: 'Rajasthan', pattern: /\brajasthan\b/i },
  { label: 'Uttar Pradesh', pattern: /\buttar\s*pradesh\b/i },
  { label: 'West Bengal', pattern: /\bwest\s*bengal\b/i },
  { label: 'Odisha', pattern: /\b(odisha|orissa)\b/i },
  { label: 'Madhya Pradesh', pattern: /\bmadhya\s*pradesh\b/i },
  { label: 'Banjara Hills', pattern: /\bbanjara hills\b/i },
];

export interface ResolvedLocationQuery {
  state: SupportedState | null;
  city: SupportedCity | null;
  locality: string | null;
  unsupportedMention: string | null;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesWordPattern(lowerText: string, pattern: string): boolean {
  const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(pattern)}(?=$|[^a-z0-9])`, 'i');
  return re.test(lowerText);
}

export function resolveLocationFromText(rawText: string): ResolvedLocationQuery {
  const lower = rawText.toLowerCase().trim();
  let state: SupportedState | null = null;
  let city: SupportedCity | null = null;
  let locality: string | null = null;
  let unsupportedMention: string | null = null;

  // 1. Check exact locality first (most specific)
  for (const item of LOCALITY_PATTERNS) {
    if (item.patterns.some((pat) => matchesWordPattern(lower, pat))) {
      locality = item.locality;
      city = item.city;
      state = item.state;
      break;
    }
  }

  // 2. Check supported city
  for (const item of CITY_PATTERNS) {
    if (item.patterns.some((pat) => matchesWordPattern(lower, pat))) {
      city = item.city;
      state = item.state;
      // If locality belonged to a different city, discard mismatched locality
      if (locality) {
        const locInfo = getCityAndStateForLocality(locality);
        if (locInfo && locInfo.city !== city) {
          locality = null;
        }
      }
      break;
    }
  }

  // 3. Check explicit state mention if state not yet resolved
  if (!state) {
    if (/\b(andhra pradesh|andhra)\b/i.test(lower)) {
      state = 'Andhra Pradesh';
    } else if (/\b(telangana)\b/i.test(lower)) {
      state = 'Telangana';
    }
  }

  // 4. Check unsupported outside locations when no supported location was matched (or explicitly requested)
  for (const item of UNSUPPORTED_LOCATION_PATTERNS) {
    if (item.pattern.test(lower)) {
      unsupportedMention = item.label;
      break;
    }
  }

  // Also check explicit "in <Place>" or "to <Place>" patterns if nothing supported matched
  if (!state && !city && !locality && !unsupportedMention) {
    const explicitPlace = rawText.match(
      /(?:flat|room|rooms|roommate|roommates|living|move|relocate|preferred\s+(?:city|location|area)|target\s+city|city)\s+(?:in|to|near|at|is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/
    );
    if (explicitPlace) {
      const candidate = explicitPlace[1].trim();
      const nonPlaceWords = /^(All|Any|My|The|A|An|Under|Below|Vegetarian|Veg|Early|Night|Fully|Semi|Student|Working|Hybrid|India|Andhra|Telangana)$/i;
      if (!nonPlaceWords.test(candidate)) {
        unsupportedMention = candidate;
      }
    }
  }

  return { state, city, locality, unsupportedMention };
}

export const UNSUPPORTED_STATE_MESSAGE =
  'Roommate Match currently supports locations only in Andhra Pradesh and Telangana. Please select a supported city or locality in Andhra Pradesh (Visakhapatnam, Vijayawada, Guntur, Tirupati, Kakinada, Rajahmundry) or Telangana (Hyderabad, Warangal, Karimnagar, Nizamabad, Khammam).';

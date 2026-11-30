import {
  FoodPreference,
  FurnishingType,
  LanguageCode,
  ParsedVoiceQuery,
  SleepHabit,
  UserRole,
  WorkRoutine,
} from '../types';
import {
  resolveLocationFromText,
  UNSUPPORTED_STATE_MESSAGE,
} from '../data/locations';

export const SAMPLE_VOICE_PROMPTS: Record<LanguageCode, { label: string; text: string }> = {
  'en-IN': {
    label: 'Try Sample Query',
    text: 'Find me a fully furnished flat in Gachibowli, Hyderabad under 8000 rupees with vegetarian roommates who sleep early.',
  },
};

export const ENGLISH_SAMPLE_QUERIES: Array<{ label: string; text: string }> = [
  {
    label: 'Gachibowli Veg Early',
    text: 'Find me a fully furnished flat in Gachibowli, Hyderabad under 8000 rupees with vegetarian roommates who sleep early.',
  },
  {
    label: 'Madhurawada Vizag WFH',
    text: 'Find me a flat in Madhurawada, Visakhapatnam under 9000 rupees with quiet and WFH friendly roommates.',
  },
  {
    label: 'Benz Circle Vijayawada',
    text: 'Show me rooms in Benz Circle, Vijayawada under 8000 rupees.',
  },
];

const LIFESTYLE_KEYWORDS: Array<{ label: string; patterns: string[] }> = [
  { label: 'Smoke-Free', patterns: ['smoke free', 'smoke-free', 'non smoker', 'no smoking'] },
  { label: 'Quiet & Tidy', patterns: ['quiet', 'peaceful', 'calm', 'tidy', 'clean', 'neat'] },
  { label: 'Fitness Routine', patterns: ['gym', 'fitness', 'yoga', 'workout', 'runner', 'jogger'] },
  { label: 'Study Friendly', patterns: ['study', 'exam', 'gate', 'research'] },
  { label: 'WFH Friendly', patterns: ['wfh', 'work from home', 'remote', 'desk', 'ergonomic'] },
];

export function parseVoiceOrTextQuery(
  transcript: string,
  language: LanguageCode = 'en-IN'
): ParsedVoiceQuery {
  const normalized = transcript.toLowerCase().trim();

  // 1. Cascading State -> City -> Locality extraction (Andhra Pradesh & Telangana only)
  const resolvedLocation = resolveLocationFromText(transcript);
  const unsupportedLocationNotice =
    resolvedLocation.unsupportedMention &&
    !resolvedLocation.state &&
    !resolvedLocation.city &&
    !resolvedLocation.locality
      ? UNSUPPORTED_STATE_MESSAGE
      : null;

  // 2. Max Rent extraction (handles "8000", "8,000", "8k", and English number words)
  let maxRent: number | null = null;
  const cleanedNumbers = normalized.replace(/,/g, '');

  const kMatch = cleanedNumbers.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) {
    maxRent = Math.round(parseFloat(kMatch[1]) * 1000);
  } else {
    const numMatch = cleanedNumbers.match(/\b(\d{4,5})\b/);
    if (numMatch) {
      maxRent = parseInt(numMatch[1], 10);
    } else if (normalized.includes('eight thousand')) {
      maxRent = 8000;
    } else if (normalized.includes('nine thousand')) {
      maxRent = 9000;
    } else if (normalized.includes('ten thousand')) {
      maxRent = 10000;
    } else if (normalized.includes('twelve thousand')) {
      maxRent = 12000;
    } else if (normalized.includes('fifteen thousand')) {
      maxRent = 15000;
    }
  }

  // 3. Furnishing extraction
  let furnishing: FurnishingType | null = null;
  if (normalized.includes('semi furnished') || normalized.includes('semi-furnished')) {
    furnishing = 'Semi-Furnished';
  } else if (normalized.includes('unfurnished')) {
    furnishing = 'Unfurnished';
  } else if (
    normalized.includes('fully furnished') ||
    normalized.includes('full furnished') ||
    normalized.includes('furnished')
  ) {
    furnishing = 'Fully Furnished';
  }

  // 4. Food preference extraction
  let foodPreference: FoodPreference | null = null;
  if (
    normalized.includes('non-veg') ||
    normalized.includes('non veg') ||
    normalized.includes('non vegetarian')
  ) {
    foodPreference = 'Non-Vegetarian';
  } else if (normalized.includes('eggetarian') || normalized.includes('egg')) {
    foodPreference = 'Eggetarian';
  } else if (
    normalized.includes('vegetarian') ||
    normalized.includes('pure veg') ||
    /\bveg\b/.test(normalized)
  ) {
    foodPreference = 'Vegetarian';
  }

  // 5. Sleeping habit extraction
  let sleepingHabit: SleepHabit | null = null;
  if (
    normalized.includes('early sleeper') ||
    normalized.includes('early sleep') ||
    normalized.includes('sleep early') ||
    normalized.includes('sleeps early') ||
    normalized.includes('early riser') ||
    normalized.includes('morning person')
  ) {
    sleepingHabit = 'Early Sleeper';
  } else if (
    normalized.includes('night owl') ||
    normalized.includes('late sleeper') ||
    normalized.includes('sleep late')
  ) {
    sleepingHabit = 'Night Owl';
  }

  // 6. Work / Study routine extraction
  let workRoutine: WorkRoutine | null = null;
  if (
    normalized.includes('work from home') ||
    normalized.includes('wfh') ||
    normalized.includes('remote')
  ) {
    workRoutine = 'Work From Home';
  } else if (normalized.includes('hybrid')) {
    workRoutine = 'Hybrid / Tech';
  } else if (
    normalized.includes('9 to 6') ||
    normalized.includes('9-to-6') ||
    normalized.includes('office')
  ) {
    workRoutine = '9-to-6 Office';
  } else if (
    normalized.includes('college') ||
    normalized.includes('lecture') ||
    normalized.includes('university') ||
    normalized.includes('campus')
  ) {
    workRoutine = 'College Lectures';
  } else if (normalized.includes('night shift') || normalized.includes('rotational')) {
    workRoutine = 'Rotational Shift';
  }

  // 7. Role extraction
  let rolePreference: UserRole | null = null;
  if (
    normalized.includes('student') ||
    normalized.includes('college') ||
    normalized.includes('intern')
  ) {
    rolePreference = 'Student';
  } else if (
    normalized.includes('working') ||
    normalized.includes('professional') ||
    normalized.includes('engineer') ||
    normalized.includes('software')
  ) {
    rolePreference = 'Working Professional';
  }

  // 8. Lifestyle preferences extraction
  const lifestylePreferences: string[] = [];
  for (const item of LIFESTYLE_KEYWORDS) {
    if (item.patterns.some((pat) => normalized.includes(pat))) {
      lifestylePreferences.push(item.label);
    }
  }

  const matchedCount = [
    resolvedLocation.state,
    resolvedLocation.city,
    resolvedLocation.locality,
    maxRent,
    furnishing,
    foodPreference,
    sleepingHabit,
    workRoutine,
    lifestylePreferences.length > 0 ? 'lifestyle' : null,
  ].filter(Boolean).length;

  const confidenceLabel = unsupportedLocationNotice
    ? 'Unsupported region'
    : matchedCount >= 4
    ? 'High precision match'
    : matchedCount >= 2
    ? 'Requirements detected'
    : 'General search';

  return {
    rawTranscript: transcript.trim(),
    language,
    state: resolvedLocation.state,
    city: resolvedLocation.city,
    location: resolvedLocation.locality,
    maxRent,
    furnishing,
    foodPreference,
    sleepingHabit,
    workRoutine,
    lifestylePreferences,
    rolePreference,
    confidenceLabel,
    unsupportedLocationNotice,
  };
}

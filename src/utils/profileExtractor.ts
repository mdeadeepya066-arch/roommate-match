import {
  FoodPreference,
  LanguageCode,
  SleepHabit,
  UserProfile,
  UserRole,
  WorkRoutine,
} from '../types';
import {
  ALL_SUPPORTED_CITIES,
  ALL_SUPPORTED_LOCALITIES,
  getCityAndStateForLocality,
  getLocalitiesForCity,
  getStateForCity,
  isSupportedState,
  resolveLocationFromText,
  SupportedCity,
  SupportedState,
  UNSUPPORTED_STATE_MESSAGE,
} from '../data/locations';

export const LIFESTYLE_OPTIONS = [
  'Early Riser',
  'Smoke-Free',
  'Tidy Common Areas',
  'Quiet Study Hours',
  'Fitness Routine',
  'WFH Friendly',
  'Weekend Social',
  'Pure Veg Kitchen',
  'Flexible',
] as const;

export interface ExtractedProfileResult {
  hasProfileIntent: boolean;
  updates: Partial<UserProfile>;
  extractedFieldsSummary: string[];
  clarificationQuestion?: string;
  wantsImmediateSave: boolean;
  warnings: string[];
}

const NON_NAME_STOPWORDS = new Set([
  'a', 'an', 'the', 'looking', 'seeking', 'flexible', 'working', 'studying',
  'student', 'vegetarian', 'non', 'eggetarian', 'early', 'night', 'from',
  'living', 'staying', 'based', 'relocating', 'moving', 'interested', 'trying',
  'happy', 'quiet', 'tidy', 'clean', '20', '21', '22', '23', '24', '25', '26',
  '27', '28', '29', '30', 'here', 'new', 'good', 'fine', 'ready',
]);

function toTitleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((word) => {
      if (!word) return '';
      if (word.toUpperCase() === word && word.length <= 5) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function cleanCapturedPhrase(raw: string): string {
  return raw
    .replace(/[.,!?;:"'()\[\]]+$/g, '')
    .replace(/^(to|as|at|in|is|are|the|a|an)\s+/i, '')
    .trim();
}

function extractWordOrDigitNumber(text: string): number | null {
  const normalized = text.toLowerCase().replace(/,/g, '');

  const kMatch = normalized.match(/(\d+(?:\.\d+)?)\s*k\b/);
  if (kMatch) return Math.round(parseFloat(kMatch[1]) * 1000);

  const wordValues: Array<[RegExp, number]> = [
    [/\b(?:five thousand|5 thousand)\b/, 5000],
    [/\b(?:six thousand|6 thousand)\b/, 6000],
    [/\b(?:seven thousand|7 thousand)\b/, 7000],
    [/\b(?:eight thousand|8 thousand)\b/, 8000],
    [/\b(?:nine thousand|9 thousand)\b/, 9000],
    [/\b(?:ten thousand|10 thousand)\b/, 10000],
    [/\b(?:eleven thousand|11 thousand)\b/, 11000],
    [/\b(?:twelve thousand|12 thousand)\b/, 12000],
    [/\b(?:fifteen thousand|15 thousand)\b/, 15000],
    [/\b(?:twenty thousand|20 thousand)\b/, 20000],
  ];

  for (const [pattern, val] of wordValues) {
    if (pattern.test(normalized)) return val;
  }

  return null;
}

function extractAge(text: string): { age?: number; warning?: string } {
  const lower = text.toLowerCase();
  const patterns: RegExp[] = [
    /(?:my age is|age is|aged)\s*(\d{1,3})\b/i,
    /\bi\s*(?:am|'m)\s*(\d{1,3})\s*(?:years?\s*old|yrs?\s*old|yo)?(?=\s|[.,;!?]|$)/i,
    /\b(\d{1,3})\s*(?:years?\s*old|yrs?\s*old)\b/i,
  ];

  for (const re of patterns) {
    const match = lower.match(re);
    if (match) {
      const parsed = parseInt(match[1], 10);
      if (parsed >= 18 && parsed <= 80) {
        return { age: parsed };
      }
      if (parsed > 0 && parsed < 120) {
        return { warning: `Age must be between 18 and 80 (heard ${parsed}).` };
      }
    }
  }
  return {};
}

function extractName(text: string): string | undefined {
  const enMatch = text.match(
    /(?:my\s+full\s+name\s+is|my\s+name\s+is|name\s+is|call\s+me|change\s+my\s+name\s+to|update\s+my\s+name\s+to|set\s+my\s+name\s+to)\s+([A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){0,3})(?=\s*(?:[.,;!?]|\band\b|\bi\b|\bmy\b|$))/i
  );
  if (enMatch) {
    const candidate = cleanCapturedPhrase(enMatch[1]);
    const firstWord = candidate.split(/\s+/)[0]?.toLowerCase() || '';
    if (candidate.length >= 2 && !NON_NAME_STOPWORDS.has(firstWord)) {
      return toTitleCase(candidate).slice(0, 80);
    }
  }

  const iamMatch = text.match(
    /\b(?:i\s+am|i'm)\s+([A-Z][a-z.'-]+(?:\s+[A-Z][a-z.'-]+){0,2})(?=\s*(?:[.,;!?]|\band\b|\bi\b|\bmy\b|$))/
  );
  if (iamMatch) {
    const candidate = cleanCapturedPhrase(iamMatch[1]);
    const firstWord = candidate.split(/\s+/)[0]?.toLowerCase() || '';
    if (candidate.length >= 2 && !NON_NAME_STOPWORDS.has(firstWord)) {
      return candidate.slice(0, 80);
    }
  }

  return undefined;
}

function extractBudgetFromProfileText(text: string): { maxBudget?: number; warning?: string } {
  const lower = text.toLowerCase();
  const hasBudgetCue = /(budget|rent|cap|rupees|rs\.?|inr|₹|per month|monthly)/.test(lower);
  if (!hasBudgetCue) return {};

  const wordVal = extractWordOrDigitNumber(text);
  if (wordVal !== null) {
    if (wordVal >= 3000 && wordVal <= 50000) {
      return { maxBudget: wordVal };
    }
    return { warning: `Monthly budget must be between ₹3,000 and ₹50,000 (heard ₹${wordVal}).` };
  }

  const cleaned = lower.replace(/,/g, '');
  const budgetSpecific = cleaned.match(
    /(?:budget|rent|cap|under|below|max|maximum|to|is|at|₹|rs\.?)[^\d]{0,18}(\d{4,6})/i
  );
  const genericNum = cleaned.match(/\b(\d{4,6})\b/);
  const numStr = budgetSpecific?.[1] || genericNum?.[1];
  if (numStr) {
    const val = parseInt(numStr, 10);
    if (val >= 3000 && val <= 50000) {
      return { maxBudget: val };
    }
    return { warning: `Monthly budget must be between ₹3,000 and ₹50,000 (heard ₹${val}).` };
  }

  return {};
}

function extractCityAndLocation(
  text: string,
  currentProfile: UserProfile
): {
  state?: SupportedState;
  city?: SupportedCity;
  preferredLocation?: string;
  unsupportedMention?: string;
} {
  const resolved = resolveLocationFromText(text);

  if (
    resolved.unsupportedMention &&
    !resolved.state &&
    !resolved.city &&
    !resolved.locality
  ) {
    return { unsupportedMention: resolved.unsupportedMention };
  }

  const result: {
    state?: SupportedState;
    city?: SupportedCity;
    preferredLocation?: string;
  } = {};

  if (resolved.state) {
    result.state = resolved.state;
  }

  if (resolved.city) {
    result.city = resolved.city;
    result.state = getStateForCity(resolved.city) || result.state;
  }

  if (resolved.locality) {
    result.preferredLocation = resolved.locality;
  } else if (result.city && result.city !== currentProfile.city) {
    // Clear stale locality from another city when changing cities without naming a new locality
    const validForNewCity = getLocalitiesForCity(result.city);
    if (!validForNewCity.includes(currentProfile.preferredLocation)) {
      result.preferredLocation = '';
    }
  } else if (result.state && !result.city && result.state !== getStateForCity(currentProfile.city)) {
    const defaultCityForState =
      result.state === 'Andhra Pradesh' ? 'Visakhapatnam' : 'Hyderabad';
    result.city = defaultCityForState;
    result.preferredLocation = '';
  }

  return result;
}

function extractRoleAndOrganization(text: string): {
  role?: UserRole;
  organization?: string;
  workRoutine?: WorkRoutine;
} {
  const lower = text.toLowerCase();
  let role: UserRole | undefined;
  let organization: string | undefined;
  let workRoutine: WorkRoutine | undefined;

  if (/\b(student|studying|college|university|b\.?tech|m\.?tech|mba|pg|undergrad|intern)\b/.test(lower)) {
    role = 'Student';
  } else if (
    /\b(working professional|working|software engineer|engineer|developer|analyst|consultant|manager|designer|work at|employed at)\b/.test(
      lower
    )
  ) {
    role = 'Working Professional';
  }

  const orgPatterns: RegExp[] = [
    /(?:i\s+work\s+(?:at|for|with|in)|working\s+(?:at|for|with)|employed\s+at|engineer\s+at|developer\s+at|studying\s+at|student\s+at|study\s+at|(?:company|college|organization|org)\s+(?:is|to))\s+([A-Za-z0-9&.'/-]+(?:\s+[A-Za-z0-9&.'/-]+){0,4})(?=\s*(?:[.,;!?]|and\b|i\b|my\b|who\b|$))/i,
  ];

  const allPlaceLower = new Set([
    ...ALL_SUPPORTED_CITIES.map((c) => c.toLowerCase()),
    ...ALL_SUPPORTED_LOCALITIES.map((l) => l.toLowerCase()),
    'andhra pradesh',
    'telangana',
  ]);

  for (const re of orgPatterns) {
    const match = text.match(re);
    if (match) {
      const candidate = cleanCapturedPhrase(match[1]);
      const lowerCand = candidate.toLowerCase();
      if (candidate.length >= 2 && !allPlaceLower.has(lowerCand)) {
        organization = candidate.slice(0, 120);
        break;
      }
    }
  }

  if (/\b(work from home|wfh|remote)\b/.test(lower)) {
    workRoutine = 'Work From Home';
  } else if (/\bhybrid\b/.test(lower)) {
    workRoutine = 'Hybrid / Tech';
  } else if (/\b(9-to-6|9 to 6|nine to six|office routine|office hours)\b/.test(lower)) {
    workRoutine = '9-to-6 Office';
  } else if (/\b(college lectures|lectures|classes|campus schedule)\b/.test(lower) || role === 'Student') {
    workRoutine = 'College Lectures';
  } else if (/\b(rotational shift|night shift|shifts)\b/.test(lower)) {
    workRoutine = 'Rotational Shift';
  }

  return { role, organization, workRoutine };
}

function extractPreferencesAndLifestyle(
  text: string,
  currentTags: string[]
): {
  foodPreference?: FoodPreference;
  sleepingHabit?: SleepHabit;
  lifestyleTags?: string[];
} {
  const lower = text.toLowerCase();
  let foodPreference: FoodPreference | undefined;
  let sleepingHabit: SleepHabit | undefined;
  const matchedTags = new Set<string>();

  const isGloballyFlexible =
    /flexible\s+(?:with|about|on)\s+[^.!?;]*\bfood\b/i.test(lower) ||
    /(?:food|eating|diet|kitchen)[^.!?;]*\bflexible\b/i.test(lower);

  if (isGloballyFlexible) {
    foodPreference = 'Flexible';
  } else if (/\b(non-veg|non veg|non vegetarian|non-vegetarian)\b/.test(lower)) {
    foodPreference = 'Non-Vegetarian';
  } else if (/\b(eggetarian|egg only)\b/.test(lower)) {
    foodPreference = 'Eggetarian';
  } else if (/\b(vegetarian|pure veg|veg food|veg only)\b/.test(lower)) {
    foodPreference = 'Vegetarian';
  } else if (/\b(food|diet)\b/.test(lower) && /\bflexible\b/.test(lower)) {
    foodPreference = 'Flexible';
  }

  const sleepFlexible =
    /flexible\s+(?:with|about|on)\s+[^.!?;]*\bsleep/i.test(lower) ||
    /(?:sleep|sleeping|bedtime)[^.!?;]*\bflexible\b/i.test(lower);

  if (sleepFlexible) {
    sleepingHabit = 'Flexible';
  } else if (/\b(night owl|late sleeper|sleep late|stay(?:ing)? up late|study(?:ing)? late)\b/.test(lower)) {
    sleepingHabit = 'Night Owl';
  } else if (/\b(early sleeper|sleep early|sleeps early|early to bed)\b/.test(lower)) {
    sleepingHabit = 'Early Sleeper';
  }

  if (/\b(early riser|wake up early)\b/.test(lower)) matchedTags.add('Early Riser');
  if (/\b(smoke-free|smoke free|non-smoker|non smoker|no smoking)\b/.test(lower)) matchedTags.add('Smoke-Free');
  if (/\b(tidy|clean|neat|organized)\b/.test(lower)) matchedTags.add('Tidy Common Areas');
  if (/\b(quiet|peaceful|study hours|calm)\b/.test(lower)) matchedTags.add('Quiet Study Hours');
  if (/\b(fitness|gym|workout|yoga|runner)\b/.test(lower)) matchedTags.add('Fitness Routine');
  if (/\b(wfh friendly|work from home|remote work)\b/.test(lower)) matchedTags.add('WFH Friendly');
  if (/\b(weekend social|social|hangout)\b/.test(lower)) matchedTags.add('Weekend Social');
  if (/\b(pure veg kitchen|veg kitchen)\b/.test(lower)) matchedTags.add('Pure Veg Kitchen');
  if (/flexible\s+(?:with|about|on)\s+[^.!?;]*\blifestyle\b|lifestyle[^.!?;]*\bflexible\b/.test(lower)) {
    matchedTags.add('Flexible');
  }

  let lifestyleTags: string[] | undefined;
  if (matchedTags.size > 0) {
    lifestyleTags = Array.from(new Set([...currentTags, ...matchedTags])).slice(0, 10);
  }

  return { foodPreference, sleepingHabit, lifestyleTags };
}

function extractBio(text: string): { bio?: string; needsBioClarification: boolean } {
  const lower = text.toLowerCase();
  const explicitBio =
    text.match(/(?:update|change|set|write|edit)\s+(?:my\s+)?(?:intro|introduction|bio|about me)\s+(?:to|as|saying)\s+(.+)$/i) ||
    text.match(/(?:my\s+(?:intro|introduction|bio)\s+is)\s+(.+)$/i);

  if (explicitBio) {
    const cleaned = explicitBio[1].trim().slice(0, 500);
    if (cleaned.length >= 6) {
      return { bio: cleaned, needsBioClarification: false };
    }
  }

  if (/(?:update|change|edit|rewrite)\s+(?:my\s+)?(?:intro|introduction|bio|about me)\b/i.test(lower)) {
    return { needsBioClarification: true };
  }

  return { needsBioClarification: false };
}

export function buildExtractedFieldsSummary(
  patch: Partial<UserProfile>,
  _language: LanguageCode = 'en-IN'
): string[] {
  const items: string[] = [];

  if (patch.name) items.push(`Full Name: ${patch.name}`);
  if (typeof patch.age === 'number') items.push(`Age: ${patch.age}`);
  if (patch.role) items.push(`Role: ${patch.role}`);
  if (patch.organization) items.push(`College / Company: ${patch.organization}`);
  if (patch.state) items.push(`State: ${patch.state}`);
  if (patch.city) items.push(`City: ${patch.city}`);
  if (patch.preferredLocation !== undefined && patch.preferredLocation !== '') {
    items.push(`Preferred Locality: ${patch.preferredLocation}`);
  }
  if (typeof patch.maxBudget === 'number') {
    items.push(`Max Rent Budget: ₹${patch.maxBudget.toLocaleString('en-IN')}/mo`);
  }
  if (patch.foodPreference) items.push(`Food Preference: ${patch.foodPreference}`);
  if (patch.sleepingHabit) items.push(`Sleeping Habit: ${patch.sleepingHabit}`);
  if (patch.workRoutine) items.push(`Work Routine: ${patch.workRoutine}`);
  if (Array.isArray(patch.lifestyleTags) && patch.lifestyleTags.length > 0) {
    items.push(`Lifestyle: ${patch.lifestyleTags.join(', ')}`);
  }
  if (patch.bio) items.push(`Bio: "${patch.bio}"`);

  return items;
}

export function sanitizeProfilePatch(
  rawPatch: Record<string, unknown> | undefined | null,
  currentProfile: UserProfile
): Partial<UserProfile> {
  if (!rawPatch || typeof rawPatch !== 'object') return {};
  const clean: Partial<UserProfile> = {};

  if (typeof rawPatch.name === 'string' && rawPatch.name.trim().length >= 2) {
    clean.name = rawPatch.name.trim().slice(0, 80);
  }
  if (typeof rawPatch.age === 'number' && Number.isFinite(rawPatch.age)) {
    const rounded = Math.round(rawPatch.age);
    if (rounded >= 18 && rounded <= 80) clean.age = rounded;
  }

  // Enforce Andhra Pradesh & Telangana cascading State -> City -> Locality
  if (typeof rawPatch.city === 'string' && rawPatch.city.trim().length >= 2) {
    const resolvedCity = resolveLocationFromText(rawPatch.city);
    if (resolvedCity.city) {
      clean.city = resolvedCity.city;
      clean.state = getStateForCity(resolvedCity.city) || undefined;
    }
  }
  if (!clean.state && isSupportedState(rawPatch.state)) {
    clean.state = rawPatch.state;
  }

  if (typeof rawPatch.preferredLocation === 'string') {
    const trimmedLoc = rawPatch.preferredLocation.trim();
    if (trimmedLoc === '') {
      clean.preferredLocation = '';
    } else {
      const locMatch = getCityAndStateForLocality(trimmedLoc) || (() => {
        const res = resolveLocationFromText(trimmedLoc);
        return res.locality && res.city && res.state
          ? { locality: res.locality, city: res.city, state: res.state }
          : null;
      })();
      if (locMatch) {
        clean.preferredLocation = locMatch.locality;
        if (!clean.city) {
          clean.city = locMatch.city;
          clean.state = locMatch.state;
        } else if (clean.city !== locMatch.city) {
          clean.preferredLocation = '';
        }
      }
    }
  } else if (clean.city && clean.city !== currentProfile.city) {
    const valid = getLocalitiesForCity(clean.city);
    if (!valid.includes(currentProfile.preferredLocation)) {
      clean.preferredLocation = '';
    }
  }

  if (rawPatch.role === 'Student' || rawPatch.role === 'Working Professional') {
    clean.role = rawPatch.role;
  }
  if (typeof rawPatch.organization === 'string' && rawPatch.organization.trim().length >= 2) {
    clean.organization = rawPatch.organization.trim().slice(0, 120);
  }
  if (
    rawPatch.foodPreference === 'Vegetarian' ||
    rawPatch.foodPreference === 'Eggetarian' ||
    rawPatch.foodPreference === 'Non-Vegetarian' ||
    rawPatch.foodPreference === 'Flexible'
  ) {
    clean.foodPreference = rawPatch.foodPreference;
  }
  if (
    rawPatch.sleepingHabit === 'Early Sleeper' ||
    rawPatch.sleepingHabit === 'Night Owl' ||
    rawPatch.sleepingHabit === 'Flexible'
  ) {
    clean.sleepingHabit = rawPatch.sleepingHabit;
  }
  if (
    rawPatch.workRoutine === '9-to-6 Office' ||
    rawPatch.workRoutine === 'Hybrid / Tech' ||
    rawPatch.workRoutine === 'Work From Home' ||
    rawPatch.workRoutine === 'College Lectures' ||
    rawPatch.workRoutine === 'Rotational Shift'
  ) {
    clean.workRoutine = rawPatch.workRoutine;
  }
  if (Array.isArray(rawPatch.lifestyleTags) && rawPatch.lifestyleTags.length > 0) {
    const sanitizedTags = rawPatch.lifestyleTags
      .map((t) => String(t).trim().slice(0, 40))
      .filter(Boolean);
    if (sanitizedTags.length > 0) {
      clean.lifestyleTags = Array.from(
        new Set([...currentProfile.lifestyleTags, ...sanitizedTags])
      ).slice(0, 10);
    }
  }
  if (typeof rawPatch.bio === 'string' && rawPatch.bio.trim().length >= 4) {
    clean.bio = rawPatch.bio.trim().slice(0, 500);
  }
  if (typeof rawPatch.maxBudget === 'number' && Number.isFinite(rawPatch.maxBudget)) {
    const rounded = Math.round(rawPatch.maxBudget);
    if (rounded >= 3000 && rounded <= 50000) clean.maxBudget = rounded;
  }

  return clean;
}

export function extractProfileUpdatesFromText(
  rawText: string,
  language: LanguageCode,
  currentProfile: UserProfile
): ExtractedProfileResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const warnings: string[] = [];

  const explicitProfileVerb =
    /(?:update|edit|change|set|save|fill|complete|modify)\s+(?:my\s+)?(?:(?:preferred|target|monthly|rent|maximum|max)\s+)*(?:profile|details|info|information|preferences|budget|city|state|location|locality|area|name|age|bio|intro|introduction|food|sleep|routine|work|college|company)|(?:my\s+(?:name|age|preferred\s+city|preferred\s+location|preferred\s+locality|target\s+city|target\s+state|state|budget|monthly\s+rent\s+budget|bio|intro|introduction)\s+is)/.test(
      lower
    );

  const personalSelfIntro =
    /\b(?:i\s+am|i'm|my\s+name|i\s+work|i\s+study|i\s+prefer|i\s+am\s+flexible)\b/.test(lower) &&
    !/\b(?:find\s+(?:me\s+)?a\s+flat|search\s+for\s+flats|show\s+flats|show\s+listings)\b/.test(lower);

  const wantsImmediateSave = /(?:save\s+my\s+profile|save\s+profile)/.test(lower);

  const updates: Partial<UserProfile> = {};

  const extractedName = extractName(text);
  if (extractedName) updates.name = extractedName;

  const ageRes = extractAge(text);
  if (ageRes.age !== undefined) updates.age = ageRes.age;
  if (ageRes.warning) warnings.push(ageRes.warning);

  const locRes = extractCityAndLocation(text, currentProfile);
  if (locRes.state) updates.state = locRes.state;
  if (locRes.city) updates.city = locRes.city;
  if (locRes.preferredLocation !== undefined) updates.preferredLocation = locRes.preferredLocation;

  const { role, organization, workRoutine } = extractRoleAndOrganization(text);
  if (role) updates.role = role;
  if (organization) updates.organization = organization;
  if (workRoutine) updates.workRoutine = workRoutine;

  const { foodPreference, sleepingHabit, lifestyleTags } = extractPreferencesAndLifestyle(
    text,
    currentProfile.lifestyleTags
  );
  if (foodPreference) updates.foodPreference = foodPreference;
  if (sleepingHabit) updates.sleepingHabit = sleepingHabit;
  if (lifestyleTags) updates.lifestyleTags = lifestyleTags;

  const budgetRes = extractBudgetFromProfileText(text);
  if (budgetRes.maxBudget !== undefined) updates.maxBudget = budgetRes.maxBudget;
  if (budgetRes.warning) warnings.push(budgetRes.warning);

  const { bio, needsBioClarification } = extractBio(text);
  if (bio) updates.bio = bio;

  const fieldCount = Object.keys(updates).length;
  const hasProfileIntent =
    explicitProfileVerb ||
    wantsImmediateSave ||
    needsBioClarification ||
    (personalSelfIntro && fieldCount >= 1) ||
    warnings.length > 0;

  let clarificationQuestion: string | undefined;
  if (locRes.unsupportedMention && explicitProfileVerb && !locRes.city && !locRes.state) {
    clarificationQuestion = UNSUPPORTED_STATE_MESSAGE;
  } else if (needsBioClarification && !bio && fieldCount === 0) {
    clarificationQuestion =
      'What would you like your introduction bio to say? Please tell me a short sentence about yourself.';
  } else if (explicitProfileVerb && fieldCount === 0 && !wantsImmediateSave) {
    clarificationQuestion =
      warnings.length > 0
        ? warnings.join(' ')
        : 'Could you clarify which profile details you want to update (such as your name, age, city or locality in Andhra Pradesh or Telangana, food preference, or budget)?';
  }

  return {
    hasProfileIntent,
    updates,
    extractedFieldsSummary: buildExtractedFieldsSummary(updates, language),
    clarificationQuestion,
    wantsImmediateSave,
    warnings,
  };
}

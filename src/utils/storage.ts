import {
  ChatThread,
  ConnectionRecord,
  ReportRecord,
  SubscriptionState,
  UserProfile,
} from '../types';
import { INITIAL_CHAT_THREADS, SAMPLE_LISTINGS } from '../data/listings';
import {
  getCityAndStateForLocality,
  getLocalitiesForCity,
  getStateForCity,
} from '../data/locations';

export const MONTHLY_FREE_VOICE_LIMIT = 15;

const STORAGE_KEYS = {
  PROFILE: 'rm_match_profile_v1',
  CHATS: 'rm_match_chats_v1',
  CONNECTIONS: 'rm_match_connections_v1',
  REPORTS: 'rm_match_reports_v1',
  SUBSCRIPTION: 'rm_match_subscription_v1',
  SAVED_IDS: 'rm_match_saved_v1',
};

export const DEFAULT_USER_PROFILE: UserProfile = {
  name: 'Aarav Patel',
  age: 23,
  state: 'Telangana',
  city: 'Hyderabad',
  preferredLocation: 'Gachibowli',
  role: 'Working Professional',
  organization: 'Tech Mahindra / IIIT Alumni',
  foodPreference: 'Vegetarian',
  sleepingHabit: 'Early Sleeper',
  workRoutine: '9-to-6 Office',
  lifestyleTags: ['Early Riser', 'Smoke-Free', 'Tidy Common Areas', 'Quiet Study Hours'],
  bio: 'Friendly software developer relocating in Hyderabad. Prefer calm weekdays, clean shared kitchen, and early nights.',
  maxBudget: 8500,
};

export function sanitizeStoredUserProfile(profile: UserProfile): UserProfile {
  const validState = getStateForCity(profile.city);
  if (!validState) {
    const locInfo = getCityAndStateForLocality(profile.preferredLocation);
    if (locInfo) {
      return {
        ...profile,
        state: locInfo.state,
        city: locInfo.city,
        preferredLocation: locInfo.locality,
      };
    }
    return {
      ...profile,
      state: DEFAULT_USER_PROFILE.state,
      city: DEFAULT_USER_PROFILE.city,
      preferredLocation: DEFAULT_USER_PROFILE.preferredLocation,
    };
  }

  const validLocalities = getLocalitiesForCity(profile.city, validState);
  const validLoc = validLocalities.includes(profile.preferredLocation)
    ? profile.preferredLocation
    : '';

  return {
    ...profile,
    state: validState,
    preferredLocation: validLoc,
  };
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROFILE);
    if (!raw) return DEFAULT_USER_PROFILE;
    return sanitizeStoredUserProfile({ ...DEFAULT_USER_PROFILE, ...JSON.parse(raw) });
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  localStorage.setItem(STORAGE_KEYS.PROFILE, JSON.stringify(sanitizeStoredUserProfile(profile)));
}

export function loadChatThreads(): ChatThread[] {
  const validListingIds = new Set(SAMPLE_LISTINGS.map((l) => l.id));
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CHATS);
    if (!raw) return INITIAL_CHAT_THREADS;
    const parsed = JSON.parse(raw) as ChatThread[];
    if (!Array.isArray(parsed)) return INITIAL_CHAT_THREADS;
    const filtered = parsed.filter((t) => validListingIds.has(t.listingId));
    return filtered.length > 0 ? filtered : INITIAL_CHAT_THREADS;
  } catch {
    return INITIAL_CHAT_THREADS;
  }
}

export function saveChatThreads(threads: ChatThread[]): void {
  localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(threads));
}

export function loadConnections(): ConnectionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CONNECTIONS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveConnections(records: ConnectionRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.CONNECTIONS, JSON.stringify(records));
}

export function loadReports(): ReportRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.REPORTS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveReports(reports: ReportRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.REPORTS, JSON.stringify(reports));
}

export function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SAVED_IDS);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveSavedIds(ids: string[]): void {
  localStorage.setItem(STORAGE_KEYS.SAVED_IDS, JSON.stringify(ids));
}

export function loadSubscription(): SubscriptionState {
  const currentMonth = getCurrentMonthKey();
  const fallback: SubscriptionState = {
    plan: 'free',
    searchesUsedThisMonth: 0,
    monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
    monthKey: currentMonth,
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SUBSCRIPTION);
    if (!raw) return fallback;
    const parsed: SubscriptionState = JSON.parse(raw);
    if (parsed.monthKey !== currentMonth) {
      return {
        plan: parsed.plan === 'plus' ? 'plus' : 'free',
        searchesUsedThisMonth: 0,
        monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
        monthKey: currentMonth,
      };
    }
    return {
      plan: parsed.plan === 'plus' ? 'plus' : 'free',
      searchesUsedThisMonth: Math.max(0, Number(parsed.searchesUsedThisMonth || 0)),
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
      monthKey: currentMonth,
    };
  } catch {
    return fallback;
  }
}

export function saveSubscription(sub: SubscriptionState): void {
  localStorage.setItem(
    STORAGE_KEYS.SUBSCRIPTION,
    JSON.stringify({ ...sub, monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT })
  );
}

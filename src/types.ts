import type { SupportedCity, SupportedState } from './data/locations';

export type LanguageCode = 'en-IN';

export type FurnishingType = 'Fully Furnished' | 'Semi-Furnished' | 'Unfurnished';
export type FoodPreference = 'Vegetarian' | 'Eggetarian' | 'Non-Vegetarian' | 'Flexible';
export type SleepHabit = 'Early Sleeper' | 'Night Owl' | 'Flexible';
export type WorkRoutine =
  | '9-to-6 Office'
  | 'Hybrid / Tech'
  | 'Work From Home'
  | 'College Lectures'
  | 'Rotational Shift';
export type UserRole = 'Student' | 'Working Professional';

export interface RoommateProfile {
  id: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Any';
  role: UserRole;
  organization: string;
  foodPreference: FoodPreference;
  sleepingHabit: SleepHabit;
  workRoutine: WorkRoutine;
  lifestyleTags: string[];
  bio: string;
  maskedRelayNumber: string;
  languages: string[];
  responseTime: string;
}

export interface FlatListing {
  id: string;
  title: string;
  state: SupportedState;
  city: SupportedCity;
  location: string;
  landmark: string;
  lat: number;
  lng: number;
  bhk: string;
  rent: number;
  deposit: number;
  furnishing: FurnishingType;
  availableRooms: number;
  totalRooms: number;
  preferredGender: 'Male' | 'Female' | 'Any';
  imageUrl?: string;
  illustrationVariant?: 'studio-loft' | 'terrace-2bhk' | 'campus-flat' | 'metro-suite';
  amenities: string[];
  moveInDate: string;
  description: string;
  roommates: RoommateProfile[];
}

export interface MapsGroundingReviewSnippet {
  text: string;
  uri?: string;
  author?: string;
}

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  placeId?: string;
  reviewSnippets?: MapsGroundingReviewSnippet[];
}

export interface MapsGroundingResponse {
  answer: string;
  places: MapsGroundingPlace[];
}

export interface ParsedVoiceQuery {
  rawTranscript: string;
  language: LanguageCode;
  state: SupportedState | null;
  city: SupportedCity | null;
  location: string | null;
  maxRent: number | null;
  furnishing: FurnishingType | null;
  foodPreference: FoodPreference | null;
  sleepingHabit: SleepHabit | null;
  workRoutine: WorkRoutine | null;
  lifestylePreferences: string[];
  rolePreference: UserRole | null;
  confidenceLabel: string;
  unsupportedLocationNotice?: string | null;
}

export interface FilterState {
  state: SupportedState | 'All';
  city: SupportedCity | 'All';
  location: string;
  maxBudget: number;
  sortBy: 'compatibility' | 'rent-asc' | 'rent-desc';
  furnishing: FurnishingType | 'All';
  minAvailableRooms: number;
  foodPreference: FoodPreference | 'All';
  sleepingHabit: SleepHabit | 'All';
  onlySaved: boolean;
}

export interface CompatibilityBreakdown {
  factor: string;
  score: number;
  maxScore: number;
  note: string;
}

export interface CompatibilityResult {
  score: number;
  summaryLabel: string;
  reasons: string[];
  breakdown: CompatibilityBreakdown[];
}

export interface UserProfile {
  name: string;
  age: number;
  state?: SupportedState;
  city: string;
  preferredLocation: string;
  role: UserRole;
  organization: string;
  foodPreference: FoodPreference;
  sleepingHabit: SleepHabit;
  workRoutine: WorkRoutine;
  lifestyleTags: string[];
  bio: string;
  maxBudget: number;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'roommate';
  text: string;
  timestamp: string;
}

export interface ChatThread {
  listingId: string;
  roommateId: string;
  roommateName: string;
  listingTitle: string;
  location: string;
  maskedRelayNumber: string;
  messages: ChatMessage[];
}

export interface ConnectionRecord {
  listingId: string;
  status: 'requested' | 'connected';
  introNote: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  reason: string;
  notes: string;
  blocked: boolean;
  createdAt: string;
}

export interface SubscriptionState {
  plan: 'free' | 'plus';
  searchesUsedThisMonth: number;
  monthlyFreeLimit: number;
  monthKey: string;
}

export type AppTab = 'discover' | 'messages' | 'profile' | 'plans';

export type AssistantActionType =
  | 'none'
  | 'navigate'
  | 'apply_filters'
  | 'clear_filters'
  | 'sort_listings'
  | 'toggle_view_mode'
  | 'open_listing'
  | 'read_latest_message'
  | 'send_message'
  | 'connect_listing'
  | 'update_profile'
  | 'save_profile';

export interface AssistantAction {
  type: AssistantActionType;
  tab?: AppTab;
  viewMode?: 'grid' | 'map';
  listingId?: string;
  state?: SupportedState | 'All' | null;
  city?: SupportedCity | 'All' | null;
  location?: string | null;
  maxBudget?: number | null;
  furnishing?: FurnishingType | 'All' | null;
  foodPreference?: FoodPreference | 'All' | null;
  sleepingHabit?: SleepHabit | 'All' | null;
  minAvailableRooms?: number | null;
  sortBy?: 'compatibility' | 'rent-asc' | 'rent-desc' | null;
  messageText?: string;
  profilePatch?: Partial<UserProfile>;
}

export interface AssistantResolution {
  spokenReply: string;
  action: AssistantAction;
  requiresConfirmation: boolean;
  confirmationSummary?: string;
  extractedFieldsSummary?: string[];
  source: 'gemini' | 'local';
}


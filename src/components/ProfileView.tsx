import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  UserCheck,
  Save,
  RotateCcw,
  LogIn,
  LogOut,
  Cloud,
  Sparkles,
  MapPin,
} from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import {
  FoodPreference,
  ReportRecord,
  SleepHabit,
  UserProfile,
  UserRole,
  WorkRoutine,
} from '../types';
import {
  getCitiesForState,
  getLocalitiesForCity,
  getStateForCity,
  SUPPORTED_STATES,
  SupportedCity,
  SupportedState,
} from '../data/locations';
import { LIFESTYLE_OPTIONS } from '../utils/profileExtractor';

interface ProfileViewProps {
  profile: UserProfile;
  hasUnsavedChanges?: boolean;
  onDraftChange?: (next: UserProfile) => void;
  onDiscardDraft?: () => void;
  reports: ReportRecord[];
  onSaveProfile: (next: UserProfile) => void;
  onUnblockListing: (listingId: string) => void;
  firebaseUser: FirebaseUser | null;
  isFirebaseAvailable: boolean;
  onSignInWithGoogle: () => void;
  onSignOut: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  hasUnsavedChanges = false,
  onDraftChange,
  onDiscardDraft,
  reports,
  onSaveProfile,
  onUnblockListing,
  firebaseUser,
  isFirebaseAvailable,
  onSignInWithGoogle,
  onSignOut,
}) => {
  const [form, setForm] = useState<UserProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setForm(profile);
  }, [profile]);

  const handleFieldChange = <K extends keyof UserProfile>(key: K, val: UserProfile[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: val };
      onDraftChange?.(next);
      return next;
    });
    setSavedNotice(false);
  };

  const activeState: SupportedState =
    form.state || getStateForCity(form.city) || 'Telangana';
  const availableCities = getCitiesForState(activeState);
  const activeCity: SupportedCity = availableCities.includes(form.city as SupportedCity)
    ? (form.city as SupportedCity)
    : availableCities[0];
  const availableLocalities = getLocalitiesForCity(activeCity, activeState);

  const handleStateChange = (nextState: SupportedState) => {
    const citiesInState = getCitiesForState(nextState);
    const nextCity = citiesInState.includes(form.city as SupportedCity)
      ? form.city
      : citiesInState[0];
    const locsInCity = getLocalitiesForCity(nextCity, nextState);
    const nextLoc = locsInCity.includes(form.preferredLocation) ? form.preferredLocation : '';
    setForm((prev) => {
      const next: UserProfile = {
        ...prev,
        state: nextState,
        city: nextCity,
        preferredLocation: nextLoc,
      };
      onDraftChange?.(next);
      return next;
    });
    setSavedNotice(false);
  };

  const handleCityChange = (nextCity: SupportedCity) => {
    const nextState = getStateForCity(nextCity) || activeState;
    const locsInCity = getLocalitiesForCity(nextCity, nextState);
    const nextLoc = locsInCity.includes(form.preferredLocation) ? form.preferredLocation : '';
    setForm((prev) => {
      const next: UserProfile = {
        ...prev,
        state: nextState,
        city: nextCity,
        preferredLocation: nextLoc,
      };
      onDraftChange?.(next);
      return next;
    });
    setSavedNotice(false);
  };

  const toggleLifestyleTag = (tag: string) => {
    const exists = form.lifestyleTags.includes(tag);
    const nextTags = exists
      ? form.lifestyleTags.filter((t) => t !== tag)
      : [...form.lifestyleTags, tag];
    handleFieldChange('lifestyleTags', nextTags);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(form);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 3000);
  };

  const blockedReports = reports.filter((r) => r.blocked);

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Your Roommate Profile & Safety
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Compatibility scores across all flats update immediately when you save your routine and preferences.
          </p>
        </div>

        {isFirebaseAvailable && (
          <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-3 shadow-sm">
            {firebaseUser ? (
              <>
                <Cloud className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                <div className="text-xs">
                  <p className="font-semibold text-slate-900">
                    {firebaseUser.displayName || 'Google Account'}
                  </p>
                  <p className="text-slate-500">{firebaseUser.email} · Cloud synced</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="ml-2 min-h-[34px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </>
            ) : (
              <>
                <span className="text-xs text-slate-600">
                  Sync profile & 15-search quota across devices
                </span>
                <button
                  type="button"
                  onClick={onSignInWithGoogle}
                  className="min-h-[36px] px-3.5 rounded-lg bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign in with Google</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-5"
        >
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Lifestyle & Matching Preferences
            </h2>
            <span className="text-xs font-medium text-violet-700 inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              Live Compatibility
            </span>
          </div>

          {hasUnsavedChanges && (
            <div
              role="status"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950"
            >
              <span>
                <strong>Unsaved profile updates:</strong> Review the populated fields below and click{' '}
                <strong>Save Profile</strong> (or confirm in the Voice Assistant) to save.
              </span>
              {onDiscardDraft && (
                <button
                  type="button"
                  onClick={onDiscardDraft}
                  className="px-2.5 py-1 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-[11px] font-semibold text-amber-900 cursor-pointer"
                >
                  Discard
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="prof-name"
                type="text"
                required
                maxLength={80}
                value={form.name}
                onChange={(e) => handleFieldChange('name', e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-violet-700 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="prof-age" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Age
              </label>
              <input
                id="prof-age"
                type="number"
                min={18}
                max={80}
                value={form.age}
                onChange={(e) => handleFieldChange('age', Number(e.target.value))}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-slate-900 focus:border-violet-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="prof-state" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Target State
              </label>
              <select
                id="prof-state"
                value={activeState}
                onChange={(e) => handleStateChange(e.target.value as SupportedState)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                {SUPPORTED_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-city" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Target City
              </label>
              <select
                id="prof-city"
                value={activeCity}
                onChange={(e) => handleCityChange(e.target.value as SupportedCity)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                {availableCities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-location" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Locality
              </label>
              <select
                id="prof-location"
                value={availableLocalities.includes(form.preferredLocation) ? form.preferredLocation : ''}
                onChange={(e) => handleFieldChange('preferredLocation', e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                <option value="">Any Locality</option>
                {availableLocalities.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="prof-budget" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Max Rent (₹/mo)
              </label>
              <input
                id="prof-budget"
                type="number"
                min={3000}
                max={50000}
                step={500}
                value={form.maxBudget}
                onChange={(e) => handleFieldChange('maxBudget', Number(e.target.value))}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-sm font-mono tabular-nums text-slate-900 focus:border-violet-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="prof-role" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Role
              </label>
              <select
                id="prof-role"
                value={form.role}
                onChange={(e) => handleFieldChange('role', e.target.value as UserRole)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                <option value="Student">Student</option>
                <option value="Working Professional">Working Professional</option>
              </select>
            </div>

            <div>
              <label htmlFor="prof-org" className="block text-xs font-semibold text-slate-700 mb-1.5">
                College / Company
              </label>
              <input
                id="prof-org"
                type="text"
                maxLength={120}
                value={form.organization}
                onChange={(e) => handleFieldChange('organization', e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-violet-700 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="prof-food" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Food Preference
              </label>
              <select
                id="prof-food"
                value={form.foodPreference}
                onChange={(e) =>
                  handleFieldChange('foodPreference', e.target.value as FoodPreference)
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                <option value="Vegetarian">Vegetarian</option>
                <option value="Eggetarian">Eggetarian</option>
                <option value="Non-Vegetarian">Non-Vegetarian</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div>
              <label htmlFor="prof-sleep" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Sleeping Habit
              </label>
              <select
                id="prof-sleep"
                value={form.sleepingHabit}
                onChange={(e) =>
                  handleFieldChange('sleepingHabit', e.target.value as SleepHabit)
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                <option value="Early Sleeper">Early Sleeper</option>
                <option value="Night Owl">Night Owl</option>
                <option value="Flexible">Flexible</option>
              </select>
            </div>

            <div>
              <label htmlFor="prof-routine" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Work Routine
              </label>
              <select
                id="prof-routine"
                value={form.workRoutine}
                onChange={(e) =>
                  handleFieldChange('workRoutine', e.target.value as WorkRoutine)
                }
                className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm text-slate-900 focus:border-violet-700 focus:bg-white focus:outline-none"
              >
                <option value="9-to-6 Office">9-to-6 Office</option>
                <option value="Hybrid / Tech">Hybrid / Tech</option>
                <option value="Work From Home">Work From Home</option>
                <option value="College Lectures">College Lectures</option>
                <option value="Rotational Shift">Rotational Shift</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Lifestyle Preferences (Select all that match)
            </span>
            <div className="flex flex-wrap gap-2">
              {LIFESTYLE_OPTIONS.map((tag) => {
                const active = form.lifestyleTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleLifestyleTag(tag)}
                    aria-pressed={active}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                      active
                        ? 'bg-violet-700 border-violet-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-violet-300'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="prof-bio" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Short Intro Bio
            </label>
            <textarea
              id="prof-bio"
              rows={3}
              maxLength={500}
              value={form.bio}
              onChange={(e) => handleFieldChange('bio', e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-violet-700 focus:outline-none resize-none"
            />
          </div>

          <div className="pt-2 flex items-center justify-between gap-4">
            {savedNotice ? (
              <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                Profile saved & compatibility scores updated
              </span>
            ) : (
              <span className="text-xs text-slate-500">
                {firebaseUser ? 'Synced to Firestore & localStorage' : 'Stored locally in browser'}
              </span>
            )}

            <button
              type="submit"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>Save Profile</span>
            </button>
          </div>
        </form>

        {/* Right Column: Matching Snapshot + Safety & Blocked Listings */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100">
              <MapPin className="w-5 h-5 text-violet-700 shrink-0" aria-hidden="true" />
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Matching Snapshot
                </h2>
                <p className="text-xs text-slate-500">
                  Used to rank flats and compute roommate compatibility
                </p>
              </div>
            </div>

            <dl className="mt-4 space-y-3 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Search Focus</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {[form.preferredLocation, activeCity, activeState].filter(Boolean).join(', ')}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Monthly Rent Cap</dt>
                <dd className="font-mono font-bold tabular-nums text-blue-900">
                  ₹{Number(form.maxBudget || 0).toLocaleString('en-IN')}/mo
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Kitchen & Sleep</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {form.foodPreference} · {form.sleepingHabit}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-1.5">
                <dt className="text-slate-500">Work Rhythm</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {form.workRoutine}
                </dd>
              </div>
            </dl>
          </div>

          {/* Blocked & Reported Safety Log */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <UserCheck className="w-5 h-5 text-violet-700 shrink-0" aria-hidden="true" />
              <h2 className="font-display text-base font-bold text-slate-900">
                Safety & Blocked Listings ({blockedReports.length})
              </h2>
            </div>

            {blockedReports.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500 leading-relaxed">
                No listings blocked. You can report or block any suspicious listing from its detail
                view or chat header.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {blockedReports.map((rep) => (
                  <li key={rep.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 truncate">
                        {rep.listingTitle}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        Reason: {rep.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onUnblockListing(rep.listingId)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:border-violet-300 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Unblock</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

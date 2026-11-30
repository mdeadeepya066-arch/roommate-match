import React from 'react';
import { Check, Crown, RotateCcw, Sparkles, Cloud } from 'lucide-react';
import type { User as FirebaseUser } from 'firebase/auth';
import { SubscriptionState } from '../types';

interface PlansViewProps {
  subscription: SubscriptionState;
  onUpgradeToPlus: () => void;
  onDowngradeToFree: () => void;
  onResetMonthlyQuota: () => void;
  firebaseUser: FirebaseUser | null;
  isFirebaseAvailable: boolean;
  onSignInWithGoogle: () => void;
}

export const PlansView: React.FC<PlansViewProps> = ({
  subscription,
  onUpgradeToPlus,
  onDowngradeToFree,
  onResetMonthlyQuota,
  firebaseUser,
  isFirebaseAvailable,
  onSignInWithGoogle,
}) => {
  const remaining = Math.max(
    0,
    subscription.monthlyFreeLimit - subscription.searchesUsedThisMonth
  );
  const usagePct = Math.min(
    100,
    Math.round((subscription.searchesUsedThisMonth / subscription.monthlyFreeLimit) * 100)
  );

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
      <div className="text-center max-w-2xl mx-auto mb-8">
        <p className="text-xs font-semibold text-violet-700 mb-2">
          Transparent Plans · Zero Brokerage
        </p>
        <h1
          className="font-display text-2xl sm:text-4xl font-extrabold text-slate-900"
          style={{ textWrap: 'balance' }}
        >
          15 Free Voice Searches Every Month
        </h1>
        <p className="mt-3 text-sm sm:text-base text-slate-600">
          Every user receives 15 free English voice searches each calendar month. Manual text
          searches and filters are always unlimited.
        </p>
      </div>

      {/* Live Quota Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm mb-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-500">
              Current Monthly Voice Search Usage ({subscription.monthKey})
            </p>
            <p className="mt-1 font-display text-lg font-bold text-slate-900">
              {subscription.plan === 'plus' ? (
                <span>Vibe Plus Active · Unlimited Voice Searches</span>
              ) : (
                <span className="tabular-nums">
                  {remaining} of {subscription.monthlyFreeLimit} searches remaining
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isFirebaseAvailable && !firebaseUser && (
              <button
                type="button"
                onClick={onSignInWithGoogle}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-blue-900 hover:bg-blue-950 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Sign in to Sync Usage</span>
              </button>
            )}
            <button
              type="button"
              onClick={onResetMonthlyQuota}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-200 hover:border-violet-300 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Counter</span>
            </button>
          </div>
        </div>

        {subscription.plan === 'free' && (
          <div className="mt-4">
            <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  remaining === 0 ? 'bg-rose-600' : 'bg-violet-700'
                }`}
                style={{ width: `${usagePct}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
              <span>
                {subscription.searchesUsedThisMonth} used · {remaining} left on Free Tier (resets on
                the 1st of next month)
              </span>
              <span>
                {firebaseUser
                  ? `Synced to Google account (${firebaseUser.email})`
                  : 'Saved locally in your browser'}
              </span>
            </div>
          </div>
        )}

        {subscription.plan === 'free' && remaining === 0 && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-950">
            You have used all 15 free voice searches for {subscription.monthKey}. You can continue
            using unlimited manual text search and filters on Discover, or upgrade to Vibe Plus
            below.
          </div>
        )}
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        {/* Free Plan */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between shadow-sm">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-slate-900">Starter Free</h2>
              <span className="font-mono text-2xl font-bold tabular-nums text-slate-900">
                ₹0<span className="text-xs font-sans font-normal text-slate-500">/mo</span>
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Everything students and interns need to discover rooms without broker fees.
            </p>

            <ul className="mt-6 space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>15 English voice-first searches per calendar month</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Unlimited manual text searches & property filtering</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Full roommate compatibility scores & match explanations</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>In-app messaging & privacy-masked calling</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            {subscription.plan === 'free' ? (
              <div className="w-full min-h-[44px] rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold flex items-center justify-center">
                Current Active Plan
              </div>
            ) : (
              <button
                type="button"
                onClick={onDowngradeToFree}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
              >
                Switch Back to Free
              </button>
            )}
          </div>
        </div>

        {/* Vibe Plus Plan */}
        <div className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 flex flex-col justify-between shadow-md">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown className="w-5 h-5 text-violet-300" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold">Vibe Plus</h2>
              </div>
              <span className="font-mono text-2xl font-bold tabular-nums text-white">
                ₹299<span className="text-xs font-sans font-normal text-slate-400">/mo</span>
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-300">
              Built for active house-hunters relocating across Andhra Pradesh or Telangana who want zero limits.
            </p>

            <ul className="mt-6 space-y-3 text-sm text-slate-200">
              <li className="flex items-start gap-2.5">
                <Sparkles className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Unlimited English voice & requirement searches</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Priority placement in roommate connection requests</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Instant neighborhood rent trend & deposit insights</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>Shared flatmate agreement & expense split template</span>
              </li>
            </ul>
          </div>

          <div className="mt-8">
            {subscription.plan === 'plus' ? (
              <div className="w-full min-h-[44px] rounded-xl bg-violet-700/40 border border-violet-500 text-violet-100 text-sm font-semibold flex items-center justify-center">
                Vibe Plus Active
              </div>
            ) : (
              <button
                type="button"
                onClick={onUpgradeToPlus}
                className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Activate Vibe Plus
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

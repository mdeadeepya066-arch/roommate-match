import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X, RotateCcw, CheckCircle2, LayoutGrid, Map as MapIcon } from 'lucide-react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { onAuthStateChanged, signInWithPopup, signOut, type User as FirebaseUser } from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from './firebase';
import { SAMPLE_LISTINGS } from './data/listings';
import {
  getCityAndStateForLocality,
  getStateForCity,
  isSupportedCity,
  isSupportedState,
} from './data/locations';
import {
  AssistantAction,
  ChatThread,
  ConnectionRecord,
  FilterState,
  FlatListing,
  LanguageCode,
  ParsedVoiceQuery,
  ReportRecord,
  SubscriptionState,
  UserProfile,
} from './types';
import { computeCompatibility } from './utils/compatibility';
import { sendConversationalChatMessage } from './utils/chatResponder';
import { sanitizeProfilePatch } from './utils/profileExtractor';
import { useSpeechSynthesis } from './utils/speech';
import {
  getCurrentMonthKey,
  loadChatThreads,
  loadConnections,
  loadReports,
  loadSavedIds,
  loadSubscription,
  loadUserProfile,
  MONTHLY_FREE_VOICE_LIMIT,
  saveChatThreads,
  saveConnections,
  saveReports,
  saveSavedIds,
  saveSubscription,
  saveUserProfile,
} from './utils/storage';
import {
  loadChatThreadsFromFirestore,
  loadConnectionsFromFirestore,
  loadOrInitSubscription,
  loadOrInitUserProfile,
  loadReportsFromFirestore,
  loadSavedListingIdsFromFirestore,
  saveConnectionToFirestore,
  saveReportToFirestore,
  syncChatMessageToFirestore,
  syncSubscriptionToFirestore,
  syncUserProfileToFirestore,
  toggleSavedListingInFirestore,
  updateReportBlockedInFirestore,
} from './utils/firestoreSync';
import { ActiveTab, Header } from './components/Header';
import { VoiceHero } from './components/VoiceHero';
import { FilterBar } from './components/FilterBar';
import { ListingCard } from './components/ListingCard';
import { ListingDetailModal } from './components/ListingDetailModal';
import { ListingsMapView } from './components/ListingsMapView';
import { MaskedCallModal } from './components/MaskedCallModal';
import { ReportModal } from './components/ReportModal';
import { MessagesView } from './components/MessagesView';
import { ProfileView } from './components/ProfileView';
import { PlansView } from './components/PlansView';
import { GlobalVoiceAssistant } from './components/GlobalVoiceAssistant';

const DEFAULT_FILTERS: FilterState = {
  state: 'All',
  city: 'All',
  location: 'All',
  maxBudget: 20000,
  sortBy: 'compatibility',
  furnishing: 'All',
  minAvailableRooms: 1,
  foodPreference: 'All',
  sleepingHabit: 'All',
  onlySaved: false,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile>(() => loadUserProfile());
  const [profileDraft, setProfileDraft] = useState<UserProfile>(() => loadUserProfile());
  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() => loadChatThreads());
  const [connections, setConnections] = useState<ConnectionRecord[]>(() => loadConnections());
  const [reports, setReports] = useState<ReportRecord[]>(() => loadReports());
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [subscription, setSubscription] = useState<SubscriptionState>(() => loadSubscription());

  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [activeParsedQuery, setActiveParsedQuery] = useState<ParsedVoiceQuery | null>(null);

  const [selectedListing, setSelectedListing] = useState<FlatListing | null>(null);
  const [activeChatListingId, setActiveChatListingId] = useState<string | null>(
    chatThreads[0]?.listingId || null
  );
  const [maskedCallListing, setMaskedCallListing] = useState<FlatListing | null>(null);
  const [reportingListing, setReportingListing] = useState<FlatListing | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'map'>('grid');
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [mapsApiKey, setMapsApiKey] = useState<string>(
    () => import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
  );
  const voiceLanguage: LanguageCode = 'en-IN';
  const [autoSpeakReplies, setAutoSpeakReplies] = useState<boolean>(true);
  const [replyingListingId, setReplyingListingId] = useState<string | null>(null);

  const speechSynth = useSpeechSynthesis();

  const voiceInputRef = useRef<HTMLTextAreaElement | null>(null);
  const resultsSectionRef = useRef<HTMLDivElement | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  useEffect(() => {
    const handleQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  useEffect(() => {
    if (mapsApiKey) return;
    let active = true;
    fetch('/api/maps-config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { apiKey?: string } | null) => {
        if (active && data?.apiKey) {
          setMapsApiKey(data.apiKey);
        }
      })
      .catch(() => {
        // Ignore config fallback errors when offline
      });
    return () => {
      active = false;
    };
  }, [mapsApiKey]);

  // Sync authenticated Google user's state with Firestore when available
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) return;

      try {
        const localProf = loadUserProfile();
        const seededProfile: UserProfile = {
          ...localProf,
          name: user.displayName || localProf.name,
        };
        const remoteProfile = await loadOrInitUserProfile(user.uid, seededProfile, user.email);
        setUserProfile(remoteProfile);
        setProfileDraft(remoteProfile);
        saveUserProfile(remoteProfile);

        const localSub = loadSubscription();
        const remoteSub = await loadOrInitSubscription(user.uid, localSub);
        setSubscription(remoteSub);
        saveSubscription(remoteSub);

        const [remoteSaved, remoteConns, remoteReps, remoteChats] = await Promise.all([
          loadSavedListingIdsFromFirestore(user.uid),
          loadConnectionsFromFirestore(user.uid),
          loadReportsFromFirestore(user.uid),
          loadChatThreadsFromFirestore(user.uid),
        ]);

        if (remoteSaved.length > 0) {
          setSavedIds(remoteSaved);
          saveSavedIds(remoteSaved);
        }
        if (remoteConns.length > 0) {
          setConnections(remoteConns);
          saveConnections(remoteConns);
        }
        if (remoteReps.length > 0) {
          setReports(remoteReps);
          saveReports(remoteReps);
        }
        if (remoteChats.length > 0) {
          setChatThreads(remoteChats);
          saveChatThreads(remoteChats);
        }
      } catch (err) {
        console.warn('Firestore sync warning (localStorage remains active):', err);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleSignInWithGoogle = async () => {
    if (!auth || !googleProvider) {
      showToast('Firebase Auth is not configured in this environment.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in with Google — syncing your profile and monthly quota.');
    } catch (err) {
      console.warn('Google sign-in cancelled or failed:', err);
      showToast('Google sign-in was cancelled or blocked by popup settings.');
    }
  };

  const handleSignOut = async () => {
    if (!auth) return;
    try {
      await signOut(auth);
      showToast('Signed out. Local browser storage remains available.');
    } catch (err) {
      console.warn('Sign out error:', err);
    }
  };

  const blockedListingIds = useMemo(
    () => new Set(reports.filter((r) => r.blocked).map((r) => r.listingId)),
    [reports]
  );

  const currentMonthKey = getCurrentMonthKey();
  const effectiveUsedThisMonth =
    subscription.monthKey === currentMonthKey ? subscription.searchesUsedThisMonth : 0;
  const remainingFreeSearches = Math.max(0, MONTHLY_FREE_VOICE_LIMIT - effectiveUsedThisMonth);

  const handleFocusVoiceSearch = () => {
    setActiveTab('discover');
    setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      voiceInputRef.current?.focus();
    }, 50);
  };

  const handleApplyParsedQuery = (parsed: ParsedVoiceQuery, source: 'voice' | 'manual') => {
    if (source === 'voice') {
      if (subscription.plan === 'free' && remainingFreeSearches <= 0) {
        setActiveTab('plans');
        showToast(
          `All ${MONTHLY_FREE_VOICE_LIMIT} free voice searches used this month. Manual text search remains unlimited.`
        );
        return;
      }

      const updatedSub: SubscriptionState = {
        ...subscription,
        monthKey: currentMonthKey,
        monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
        searchesUsedThisMonth: effectiveUsedThisMonth + 1,
      };
      setSubscription(updatedSub);
      saveSubscription(updatedSub);
      if (firebaseUser) {
        void syncSubscriptionToFirestore(firebaseUser.uid, updatedSub);
      }
    }

    setActiveParsedQuery(parsed);
    setFilters((prev) => ({
      ...prev,
      state: parsed.state || 'All',
      city: parsed.city || 'All',
      location: parsed.location || 'All',
      maxBudget: parsed.maxRent ? Math.max(5500, Math.min(20000, parsed.maxRent)) : 20000,
      sortBy: 'compatibility',
      furnishing: parsed.furnishing || 'All',
      minAvailableRooms: 1,
      foodPreference: parsed.foodPreference || 'All',
      sleepingHabit: parsed.sleepingHabit || 'All',
    }));

    showToast(
      source === 'voice'
        ? 'Voice search processed — showing best roommate matches.'
        : 'Text search applied (unlimited manual mode).'
    );
    setTimeout(() => {
      resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
  };

  const handleClearParsedQuery = () => {
    setActiveParsedQuery(null);
    setFilters(DEFAULT_FILTERS);
  };

  const handleResetFilters = () => {
    setActiveParsedQuery(null);
    setFilters(DEFAULT_FILTERS);
  };

  const scoredAndFilteredListings = useMemo(() => {
    return SAMPLE_LISTINGS.filter((listing) => !blockedListingIds.has(listing.id))
      .filter((listing) => {
        if (filters.onlySaved && !savedIds.includes(listing.id)) return false;
        if (filters.state !== 'All' && listing.state !== filters.state) return false;
        if (filters.city !== 'All' && listing.city !== filters.city) return false;
        if (filters.location !== 'All' && listing.location !== filters.location) return false;
        if (listing.rent > filters.maxBudget) return false;
        if (filters.furnishing !== 'All' && listing.furnishing !== filters.furnishing)
          return false;
        if (listing.availableRooms < filters.minAvailableRooms) return false;

        if (filters.foodPreference !== 'All') {
          const matchesFood = listing.roommates.some(
            (rm) =>
              rm.foodPreference === filters.foodPreference || rm.foodPreference === 'Flexible'
          );
          if (!matchesFood) return false;
        }

        if (filters.sleepingHabit !== 'All') {
          const matchesSleep = listing.roommates.some(
            (rm) =>
              rm.sleepingHabit === filters.sleepingHabit || rm.sleepingHabit === 'Flexible'
          );
          if (!matchesSleep) return false;
        }

        return true;
      })
      .map((listing) => ({
        listing,
        compatibility: computeCompatibility(listing, userProfile, activeParsedQuery),
      }))
      .sort((a, b) => {
        if (filters.sortBy === 'rent-asc') return a.listing.rent - b.listing.rent;
        if (filters.sortBy === 'rent-desc') return b.listing.rent - a.listing.rent;
        return b.compatibility.score - a.compatibility.score;
      });
  }, [blockedListingIds, filters, savedIds, userProfile, activeParsedQuery]);

  const handleToggleSave = (listingId: string) => {
    const willSave = !savedIds.includes(listingId);
    const next = willSave
      ? [...savedIds, listingId]
      : savedIds.filter((id) => id !== listingId);
    setSavedIds(next);
    saveSavedIds(next);
    if (firebaseUser) {
      void toggleSavedListingInFirestore(firebaseUser.uid, listingId, willSave);
    }
  };

  const ensureChatThreadForListing = (listing: FlatListing, initialUserMsg?: string) => {
    const lead = listing.roommates[0];
    const existing = chatThreads.find((t) => t.listingId === listing.id);
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    if (existing) {
      if (initialUserMsg) {
        const newMsg = {
          id: `msg-${Date.now()}`,
          sender: 'user' as const,
          text: initialUserMsg,
          timestamp: nowTime,
        };
        const updatedThread = {
          ...existing,
          messages: [...existing.messages, newMsg],
        };
        const updated = chatThreads.map((t) =>
          t.listingId === listing.id ? updatedThread : t
        );
        setChatThreads(updated);
        saveChatThreads(updated);
        if (firebaseUser) {
          void syncChatMessageToFirestore(firebaseUser.uid, updatedThread, newMsg);
        }
      }
      return;
    }

    const firstMsg = {
      id: `msg-greet-${Date.now()}`,
      sender: 'roommate' as const,
      text: `Hi ${userProfile.name.split(' ')[0]}! Thanks for checking out our ${listing.bhk} in ${listing.location}. Feel free to ask about move-in dates or kitchen setup.`,
      timestamp: nowTime,
    };

    const messages = initialUserMsg
      ? [
          {
            id: `msg-user-${Date.now()}`,
            sender: 'user' as const,
            text: initialUserMsg,
            timestamp: nowTime,
          },
          {
            id: `msg-auto-${Date.now() + 1}`,
            sender: 'roommate' as const,
            text: `Hi ${userProfile.name.split(' ')[0]}! Got your connection request — our ${listing.furnishing.toLowerCase()} room at ₹${listing.rent.toLocaleString('en-IN')}/mo is open. Let's chat!`,
            timestamp: nowTime,
          },
        ]
      : [firstMsg];

    const newThread: ChatThread = {
      listingId: listing.id,
      roommateId: lead?.id || 'rm-default',
      roommateName: lead?.name || 'Flatmate',
      listingTitle: listing.title,
      location: listing.location,
      maskedRelayNumber: lead?.maskedRelayNumber || '+91 40-XXXX-5100',
      messages,
    };

    const nextThreads = [newThread, ...chatThreads];
    setChatThreads(nextThreads);
    saveChatThreads(nextThreads);
    if (firebaseUser) {
      for (const m of messages) {
        void syncChatMessageToFirestore(firebaseUser.uid, newThread, m);
      }
    }
  };

  const handleConnect = (listing: FlatListing, introNote?: string) => {
    const already = connections.find((c) => c.listingId === listing.id);
    if (!already) {
      const record: ConnectionRecord = {
        listingId: listing.id,
        status: 'requested',
        introNote:
          introNote ||
          `Hi ${listing.roommates[0]?.name.split(' ')[0]}, I'd love to connect about your ${listing.location} flat!`,
        createdAt: new Date().toISOString(),
      };
      const next = [...connections, record];
      setConnections(next);
      saveConnections(next);
      if (firebaseUser) {
        void saveConnectionToFirestore(firebaseUser.uid, record);
      }
      ensureChatThreadForListing(listing, record.introNote);
      showToast(`Connection request sent to ${listing.roommates[0]?.name || 'roommate'}.`);
    }
  };

  const handleOpenChat = (listing: FlatListing) => {
    ensureChatThreadForListing(listing);
    setActiveChatListingId(listing.id);
    setSelectedListing(null);
    setActiveTab('messages');
  };

  const handleSendMessage = (
    listingId: string,
    text: string,
    options?: { language?: LanguageCode; speakReply?: boolean }
  ) => {
    const replyLang = options?.language || voiceLanguage;
    const shouldSpeak = options?.speakReply ?? autoSpeakReplies;
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const listing = SAMPLE_LISTINGS.find((l) => l.id === listingId) || null;
    const userMsg = {
      id: `msg-${Date.now()}`,
      sender: 'user' as const,
      text,
      timestamp: nowTime,
    };

    let priorHistory: ChatThread['messages'] = [];
    let resolvedThread: ChatThread | null = null;

    setChatThreads((curr) => {
      const existing = curr.find((t) => t.listingId === listingId);
      if (existing) {
        priorHistory = [...existing.messages];
        resolvedThread = { ...existing, messages: [...existing.messages, userMsg] };
        const next = curr.map((t) => (t.listingId === listingId ? resolvedThread! : t));
        saveChatThreads(next);
        return next;
      }

      const lead = listing?.roommates[0];
      const newThread: ChatThread = {
        listingId,
        roommateId: lead?.id || 'rm-default',
        roommateName: lead?.name || 'Flatmate',
        listingTitle: listing?.title || 'Flat Listing',
        location: listing?.location || 'Hyderabad',
        maskedRelayNumber: lead?.maskedRelayNumber || '+91 40-XXXX-5100',
        messages: [userMsg],
      };
      resolvedThread = newThread;
      const next = [newThread, ...curr];
      saveChatThreads(next);
      return next;
    });

    if (firebaseUser && resolvedThread) {
      void syncChatMessageToFirestore(firebaseUser.uid, resolvedThread, userMsg);
    }

    setReplyingListingId(listingId);

    void sendConversationalChatMessage({
      message: text,
      language: replyLang,
      listing,
      userProfile,
      history: [...priorHistory, userMsg],
    })
      .then(({ reply }) => {
        const replyTime = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        const replyMsg = {
          id: `msg-reply-${Date.now()}`,
          sender: 'roommate' as const,
          text: reply,
          timestamp: replyTime,
        };
        setChatThreads((curr) => {
          const next = curr.map((t) =>
            t.listingId === listingId ? { ...t, messages: [...t.messages, replyMsg] } : t
          );
          saveChatThreads(next);
          const updatedThread = next.find((t) => t.listingId === listingId);
          if (firebaseUser && updatedThread) {
            void syncChatMessageToFirestore(firebaseUser.uid, updatedThread, replyMsg);
          }
          return next;
        });

        if (shouldSpeak) {
          speechSynth.speak(reply, replyLang);
        }
      })
      .finally(() => {
        setReplyingListingId((curr) => (curr === listingId ? null : curr));
      });
  };

  const hasUnsavedProfileChanges = useMemo(
    () => JSON.stringify(profileDraft) !== JSON.stringify(userProfile),
    [profileDraft, userProfile]
  );

  const handleSaveProfile = (nextProfile: UserProfile) => {
    setUserProfile(nextProfile);
    setProfileDraft(nextProfile);
    saveUserProfile(nextProfile);
    if (firebaseUser) {
      void syncUserProfileToFirestore(firebaseUser.uid, nextProfile, firebaseUser.email);
    }
    showToast('Profile saved — compatibility scores refreshed.');
  };

  const applyProfilePatchToDraft = (patch: Partial<UserProfile>) => {
    setSelectedListing(null);
    setActiveTab('profile');
    setProfileDraft((prev) => {
      const cleanPatch = sanitizeProfilePatch(patch as Record<string, unknown>, prev);
      return {
        ...prev,
        ...cleanPatch,
      };
    });
    showToast('Profile fields populated from voice — review and confirm to save.');
  };

  const handleSubmitReport = (reason: string, notes: string, blockListing: boolean) => {
    if (!reportingListing) return;
    const record: ReportRecord = {
      id: `rep-${Date.now()}`,
      listingId: reportingListing.id,
      listingTitle: reportingListing.title,
      reason,
      notes,
      blocked: blockListing,
      createdAt: new Date().toISOString(),
    };
    const nextReports = [record, ...reports];
    setReports(nextReports);
    saveReports(nextReports);
    if (firebaseUser) {
      void saveReportToFirestore(firebaseUser.uid, record);
    }

    if (blockListing) {
      const nextThreads = chatThreads.filter((t) => t.listingId !== reportingListing.id);
      setChatThreads(nextThreads);
      saveChatThreads(nextThreads);
      if (selectedListing?.id === reportingListing.id) {
        setSelectedListing(null);
      }
      showToast('Listing reported and blocked from your feed.');
    } else {
      showToast('Report submitted to our trust & safety team.');
    }
    setReportingListing(null);
  };

  const handleUnblockListing = (listingId: string) => {
    const affected = reports.filter((r) => r.listingId === listingId && r.blocked);
    const nextReports = reports.map((r) =>
      r.listingId === listingId ? { ...r, blocked: false } : r
    );
    setReports(nextReports);
    saveReports(nextReports);
    if (firebaseUser) {
      for (const rep of affected) {
        void updateReportBlockedInFirestore(firebaseUser.uid, rep.id, false);
      }
    }
    showToast('Listing unblocked and restored to Discover.');
  };

  const handleUpgradeToPlus = () => {
    const next: SubscriptionState = {
      ...subscription,
      plan: 'plus',
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
    };
    setSubscription(next);
    saveSubscription(next);
    if (firebaseUser) {
      void syncSubscriptionToFirestore(firebaseUser.uid, next);
    }
    showToast('Vibe Plus activated — unlimited voice searches unlocked.');
  };

  const handleDowngradeToFree = () => {
    const next: SubscriptionState = {
      ...subscription,
      plan: 'free',
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
    };
    setSubscription(next);
    saveSubscription(next);
    if (firebaseUser) {
      void syncSubscriptionToFirestore(firebaseUser.uid, next);
    }
    showToast('Switched back to Starter Free plan.');
  };

  const handleResetMonthlyQuota = () => {
    const next: SubscriptionState = {
      ...subscription,
      monthKey: currentMonthKey,
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
      searchesUsedThisMonth: 0,
    };
    setSubscription(next);
    saveSubscription(next);
    if (firebaseUser) {
      void syncSubscriptionToFirestore(firebaseUser.uid, next);
    }
    showToast(`Monthly free search quota reset to ${MONTHLY_FREE_VOICE_LIMIT} remaining.`);
  };

  const selectedListingCompatibility = useMemo(() => {
    if (!selectedListing) return null;
    return computeCompatibility(selectedListing, userProfile, activeParsedQuery);
  }, [selectedListing, userProfile, activeParsedQuery]);

  const activeThread = useMemo(
    () => chatThreads.find((t) => t.listingId === activeChatListingId) || chatThreads[0] || null,
    [chatThreads, activeChatListingId]
  );

  const activeChatListing = useMemo(
    () =>
      activeThread
        ? SAMPLE_LISTINGS.find((l) => l.id === activeThread.listingId) || null
        : null,
    [activeThread]
  );

  const executeAssistantAction = (action: AssistantAction): string | void => {
    switch (action.type) {
      case 'navigate':
        if (action.tab) {
          setSelectedListing(null);
          setActiveTab(action.tab);
        }
        break;
      case 'apply_filters':
        setSelectedListing(null);
        setActiveTab('discover');
        setFilters((prev) => {
          let nextState = prev.state;
          let nextCity = prev.city;
          let nextLocation = prev.location;

          const hasLocationArg = Boolean(action.location && action.location !== 'All');
          const hasCityArg = Boolean(action.city && action.city !== 'All');
          const hasStateArg = Boolean(action.state && action.state !== 'All');

          if (hasLocationArg) {
            const locInfo = getCityAndStateForLocality(action.location);
            if (locInfo) {
              nextState = locInfo.state;
              nextCity = locInfo.city;
              nextLocation = locInfo.locality;
            }
          } else if (hasCityArg && isSupportedCity(action.city)) {
            nextCity = action.city;
            nextState = getStateForCity(action.city) || nextState;
            nextLocation = 'All';
          } else if (hasStateArg && isSupportedState(action.state)) {
            nextState = action.state;
            nextCity = 'All';
            nextLocation = 'All';
          }

          return {
            ...prev,
            state: nextState,
            city: nextCity,
            location: nextLocation,
            maxBudget:
              typeof action.maxBudget === 'number' && action.maxBudget >= 3000
                ? Math.max(5500, Math.min(20000, action.maxBudget))
                : prev.maxBudget,
            furnishing: action.furnishing || prev.furnishing,
            foodPreference: action.foodPreference || prev.foodPreference,
            sleepingHabit: action.sleepingHabit || prev.sleepingHabit,
            minAvailableRooms:
              typeof action.minAvailableRooms === 'number'
                ? action.minAvailableRooms
                : prev.minAvailableRooms,
          };
        });
        setTimeout(() => {
          resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
        break;
      case 'clear_filters':
        setSelectedListing(null);
        setActiveTab('discover');
        handleResetFilters();
        break;
      case 'sort_listings':
        setSelectedListing(null);
        setActiveTab('discover');
        if (action.sortBy) {
          setFilters((prev) => ({ ...prev, sortBy: action.sortBy! }));
        }
        setTimeout(() => {
          resultsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
        break;
      case 'toggle_view_mode':
        setSelectedListing(null);
        setActiveTab('discover');
        if (action.viewMode) setViewMode(action.viewMode);
        break;
      case 'open_listing': {
        const found = SAMPLE_LISTINGS.find((l) => l.id === action.listingId);
        if (found) setSelectedListing(found);
        break;
      }
      case 'read_latest_message':
        setSelectedListing(null);
        setActiveTab('messages');
        if (action.listingId) setActiveChatListingId(action.listingId);
        break;
      case 'send_message': {
        const target =
          SAMPLE_LISTINGS.find((l) => l.id === action.listingId) ||
          selectedListing ||
          activeChatListing ||
          scoredAndFilteredListings[0]?.listing;
        if (target && action.messageText) {
          setSelectedListing(null);
          setActiveChatListingId(target.id);
          setActiveTab('messages');
          handleSendMessage(target.id, action.messageText, {
            language: voiceLanguage,
            speakReply: autoSpeakReplies,
          });
          return `Message sent to ${target.roommates[0]?.name || 'roommate'}. Waiting for their reply in Messages.`;
        }
        break;
      }
      case 'connect_listing': {
        const target =
          SAMPLE_LISTINGS.find((l) => l.id === action.listingId) || selectedListing;
        if (target) {
          handleConnect(target, action.messageText);
          return `Connection request sent to ${target.roommates[0]?.name || 'roommate'}.`;
        }
        break;
      }
      case 'update_profile': {
        const cleanPatch = sanitizeProfilePatch(
          (action.profilePatch || {}) as Record<string, unknown>,
          profileDraft
        );
        const nextProfile: UserProfile = {
          ...profileDraft,
          ...cleanPatch,
        };
        setSelectedListing(null);
        setActiveTab('profile');
        handleSaveProfile(nextProfile);
        return 'Your profile details have been updated and saved.';
      }
      case 'save_profile':
        setSelectedListing(null);
        setActiveTab('profile');
        handleSaveProfile(profileDraft);
        return 'Your profile has been saved.';
      default:
        break;
    }
  };

  const mainContent = (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col pb-16 md:pb-0">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onFocusVoiceSearch={handleFocusVoiceSearch}
        unreadCount={chatThreads.length}
      />

      <main className="flex-1">
        {activeTab === 'discover' && (
          <>
            <VoiceHero
              onApplyParsedQuery={handleApplyParsedQuery}
              activeParsedQuery={activeParsedQuery}
              onClearParsedQuery={handleClearParsedQuery}
              remainingFreeSearches={remainingFreeSearches}
              monthlyFreeLimit={MONTHLY_FREE_VOICE_LIMIT}
              isPlusPlan={subscription.plan === 'plus'}
              onOpenPlans={() => setActiveTab('plans')}
              voiceInputRef={voiceInputRef}
              firebaseUser={firebaseUser}
              isFirebaseAvailable={isFirebaseConfigured}
              onSignInWithGoogle={handleSignInWithGoogle}
              onSignOut={handleSignOut}
            />

            <div
              ref={resultsSectionRef}
              className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6"
            >
              <FilterBar
                filters={filters}
                totalResults={scoredAndFilteredListings.length}
                savedCount={savedIds.length}
                onChangeFilters={setFilters}
                onResetFilters={handleResetFilters}
              />

              {/* Active Voice Criteria Banner */}
              {activeParsedQuery && (
                <div className="bg-violet-50 border border-violet-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-violet-950">
                    <Sparkles className="w-4 h-4 text-violet-700 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="font-semibold">Requirements Active:</strong>{' '}
                      {[
                        (activeParsedQuery.location ||
                          activeParsedQuery.city ||
                          activeParsedQuery.state) &&
                          `Location: ${[
                            activeParsedQuery.location,
                            activeParsedQuery.city,
                            activeParsedQuery.state,
                          ]
                            .filter(Boolean)
                            .join(', ')}`,
                        activeParsedQuery.maxRent &&
                          `Under ₹${activeParsedQuery.maxRent.toLocaleString('en-IN')}`,
                        activeParsedQuery.furnishing,
                        activeParsedQuery.foodPreference,
                        activeParsedQuery.sleepingHabit,
                        activeParsedQuery.workRoutine,
                        ...activeParsedQuery.lifestylePreferences,
                      ]
                        .filter(Boolean)
                        .join(' · ') || 'Custom query'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearParsedQuery}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white border border-violet-200 text-xs font-semibold text-violet-800 hover:bg-violet-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Clear</span>
                  </button>
                </div>
              )}

              {/* Grid vs Google Map View Toggle */}
              {scoredAndFilteredListings.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-slate-600">
                    Showing{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {scoredAndFilteredListings.length}
                    </span>{' '}
                    {scoredAndFilteredListings.length === 1 ? 'matching flat' : 'matching flats'}
                  </p>

                  <div
                    role="group"
                    aria-label="Listings view mode"
                    className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200"
                  >
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white text-violet-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Grid View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('map')}
                      className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                        viewMode === 'map'
                          ? 'bg-white text-violet-700 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <MapIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Map View</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Listings Grid or Interactive Google Map */}
              {scoredAndFilteredListings.length > 0 ? (
                viewMode === 'map' ? (
                  <ListingsMapView
                    items={scoredAndFilteredListings}
                    mapsApiKey={mapsApiKey}
                    onSelectListing={setSelectedListing}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {scoredAndFilteredListings.map(({ listing, compatibility }) => (
                      <ListingCard
                        key={listing.id}
                        listing={listing}
                        compatibility={compatibility}
                        connection={connections.find((c) => c.listingId === listing.id)}
                        isSaved={savedIds.includes(listing.id)}
                        onToggleSave={handleToggleSave}
                        onSelectListing={setSelectedListing}
                        onQuickConnect={(item) => handleConnect(item)}
                        onOpenChat={handleOpenChat}
                        onStartMaskedCall={setMaskedCallListing}
                      />
                    ))}
                  </div>
                )
              ) : (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-10 text-center">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    No Flats Match All Selected Filters
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
                    Try increasing your max rent slider or clearing one of the furnishing/food
                    constraints to see nearby compatible flats.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-5 min-h-[42px] px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    <span>Show All Listings</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}

        {activeTab === 'messages' && (
          <MessagesView
            threads={chatThreads}
            activeListingId={activeChatListingId}
            listings={SAMPLE_LISTINGS}
            language={voiceLanguage}
            autoSpeakReplies={autoSpeakReplies}
            onToggleAutoSpeak={() => {
              if (autoSpeakReplies) speechSynth.stop();
              setAutoSpeakReplies((prev) => !prev);
            }}
            isSpeaking={speechSynth.isSpeaking}
            voiceNotice={speechSynth.voiceNotice}
            onClearVoiceNotice={speechSynth.clearVoiceNotice}
            onReplayLast={speechSynth.replay}
            onSpeakText={(text, lang) => {
              speechSynth.speak(text, lang);
            }}
            onStopSpeaking={speechSynth.stop}
            replyingListingId={replyingListingId}
            onSelectThread={setActiveChatListingId}
            onSendMessage={handleSendMessage}
            onStartMaskedCall={setMaskedCallListing}
            onReportListing={setReportingListing}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profileDraft}
            hasUnsavedChanges={hasUnsavedProfileChanges}
            onDraftChange={setProfileDraft}
            onDiscardDraft={() => setProfileDraft(userProfile)}
            reports={reports}
            onSaveProfile={handleSaveProfile}
            onUnblockListing={handleUnblockListing}
            firebaseUser={firebaseUser}
            isFirebaseAvailable={isFirebaseConfigured}
            onSignInWithGoogle={handleSignInWithGoogle}
            onSignOut={handleSignOut}
          />
        )}

        {activeTab === 'plans' && (
          <PlansView
            subscription={{
              ...subscription,
              monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
              searchesUsedThisMonth: effectiveUsedThisMonth,
              monthKey: currentMonthKey,
            }}
            onUpgradeToPlus={handleUpgradeToPlus}
            onDowngradeToFree={handleDowngradeToFree}
            onResetMonthlyQuota={handleResetMonthlyQuota}
            firebaseUser={firebaseUser}
            isFirebaseAvailable={isFirebaseConfigured}
            onSignInWithGoogle={handleSignInWithGoogle}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-slate-200 bg-slate-50/70 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900 text-sm">
              Roommate <span className="text-violet-700">Match</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>Find a Room, Find Your Vibe!</span>
          </div>
          <p className="text-center sm:text-right">
            Zero-brokerage roommate & flat discovery across Andhra Pradesh & Telangana · Works offline or with Google Sync
          </p>
        </div>
      </footer>

      {/* Modals */}
      {selectedListing && selectedListingCompatibility && (
        <ListingDetailModal
          listing={selectedListing}
          compatibility={selectedListingCompatibility}
          connection={connections.find((c) => c.listingId === selectedListing.id)}
          mapsApiKey={mapsApiKey}
          onClose={() => setSelectedListing(null)}
          onConnect={(item, note) => handleConnect(item, note)}
          onOpenChat={handleOpenChat}
          onStartMaskedCall={setMaskedCallListing}
          onReportListing={setReportingListing}
        />
      )}

      {maskedCallListing && (
        <MaskedCallModal
          listing={maskedCallListing}
          onClose={() => setMaskedCallListing(null)}
        />
      )}

      {reportingListing && (
        <ReportModal
          listing={reportingListing}
          onClose={() => setReportingListing(null)}
          onSubmitReport={handleSubmitReport}
        />
      )}

      {/* Persistent Global Two-Way Voice Assistant */}
      <GlobalVoiceAssistant
        language={voiceLanguage}
        autoSpeak={autoSpeakReplies}
        onToggleAutoSpeak={() => {
          if (autoSpeakReplies) speechSynth.stop();
          setAutoSpeakReplies((prev) => !prev);
        }}
        isSpeaking={speechSynth.isSpeaking}
        voiceNotice={speechSynth.voiceNotice}
        onClearVoiceNotice={speechSynth.clearVoiceNotice}
        onReplayLast={speechSynth.replay}
        onSpeak={(text, lang) => {
          speechSynth.speak(text, lang);
        }}
        onStopSpeaking={speechSynth.stop}
        context={{
          activeTab,
          viewMode,
          selectedListing,
          activeChatListing,
          activeThread,
          filters,
          userProfile: profileDraft,
          filteredListings: scoredAndFilteredListings.map((s) => s.listing),
        }}
        onPreviewProfileDraft={applyProfilePatchToDraft}
        onCancelPendingAction={(action) => {
          if (action.type === 'update_profile') {
            setProfileDraft(userProfile);
          }
        }}
        onExecuteAction={executeAssistantAction}
      />

      {/* Non-intrusive Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 md:bottom-6 left-4 sm:left-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-lg border border-slate-800 flex items-center gap-2.5 text-xs sm:text-sm max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );

  if (mapsApiKey) {
    return (
      <APIProvider
        apiKey={mapsApiKey}
        libraries={['marker']}
        language="en"
        region="IN"
      >
        {mainContent}
      </APIProvider>
    );
  }

  return mainContent;
}

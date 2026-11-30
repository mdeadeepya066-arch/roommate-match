import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase';
import {
  ChatMessage,
  ChatThread,
  ConnectionRecord,
  ReportRecord,
  SubscriptionState,
  UserProfile,
} from '../types';
import { getCurrentMonthKey, MONTHLY_FREE_VOICE_LIMIT } from './storage';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = auth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128) || 'item';
}

export async function loadOrInitUserProfile(
  uid: string,
  fallbackProfile: UserProfile,
  email?: string | null
): Promise<UserProfile> {
  if (!db) return fallbackProfile;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ...fallbackProfile,
        name: String(data.name || fallbackProfile.name).slice(0, 80),
        age: Number(data.age || fallbackProfile.age),
        city: String(data.city || fallbackProfile.city).slice(0, 80),
        preferredLocation: String(data.preferredLocation || fallbackProfile.preferredLocation).slice(0, 80),
        role: data.role === 'Student' ? 'Student' : 'Working Professional',
        organization: String(data.organization || fallbackProfile.organization).slice(0, 120),
        foodPreference: data.foodPreference || fallbackProfile.foodPreference,
        sleepingHabit: data.sleepingHabit || fallbackProfile.sleepingHabit,
        workRoutine: data.workRoutine || fallbackProfile.workRoutine,
        lifestyleTags: Array.isArray(data.lifestyleTags)
          ? data.lifestyleTags.slice(0, 10).map((t: unknown) => String(t).slice(0, 40))
          : fallbackProfile.lifestyleTags,
        bio: String(data.bio ?? fallbackProfile.bio).slice(0, 500),
        maxBudget: Number(data.maxBudget || fallbackProfile.maxBudget),
      };
    }

    const payload = {
      uid,
      name: (fallbackProfile.name || 'New User').slice(0, 80),
      email: (email || '').slice(0, 120),
      age: Math.min(80, Math.max(18, Math.round(fallbackProfile.age || 23))),
      city: (fallbackProfile.city || 'Hyderabad').slice(0, 80),
      preferredLocation: fallbackProfile.preferredLocation.slice(0, 80),
      role: fallbackProfile.role,
      organization: fallbackProfile.organization.slice(0, 120),
      foodPreference: fallbackProfile.foodPreference,
      sleepingHabit: fallbackProfile.sleepingHabit,
      workRoutine: fallbackProfile.workRoutine,
      lifestyleTags: fallbackProfile.lifestyleTags.slice(0, 10).map((t) => t.slice(0, 40)),
      bio: fallbackProfile.bio.slice(0, 500),
      maxBudget: Math.min(50000, Math.max(3000, Math.round(fallbackProfile.maxBudget || 8500))),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return fallbackProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncUserProfileToFirestore(
  uid: string,
  profile: UserProfile,
  email?: string | null
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const existing = await getDoc(ref);
    const sanitized = {
      name: (profile.name || 'New User').slice(0, 80),
      email: (email || '').slice(0, 120),
      age: Math.min(80, Math.max(18, Math.round(profile.age || 23))),
      city: (profile.city || 'Hyderabad').slice(0, 80),
      preferredLocation: profile.preferredLocation.slice(0, 80),
      role: profile.role,
      organization: profile.organization.slice(0, 120),
      foodPreference: profile.foodPreference,
      sleepingHabit: profile.sleepingHabit,
      workRoutine: profile.workRoutine,
      lifestyleTags: profile.lifestyleTags.slice(0, 10).map((t) => t.slice(0, 40)),
      bio: profile.bio.slice(0, 500),
      maxBudget: Math.min(50000, Math.max(3000, Math.round(profile.maxBudget || 8500))),
      updatedAt: serverTimestamp(),
    };

    if (existing.exists()) {
      await updateDoc(ref, sanitized);
    } else {
      await setDoc(ref, {
        uid,
        ...sanitized,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadOrInitSubscription(
  uid: string,
  fallbackSub: SubscriptionState
): Promise<SubscriptionState> {
  if (!db) return fallbackSub;
  const path = `users/${uid}/subscription/current`;
  const ref = doc(db, 'users', uid, 'subscription', 'current');
  const currentMonth = getCurrentMonthKey();

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      const storedMonth = String(data.monthKey || currentMonth);
      const needsReset = storedMonth !== currentMonth;
      const result: SubscriptionState = {
        plan: data.plan === 'plus' ? 'plus' : 'free',
        searchesUsedThisMonth: needsReset ? 0 : Number(data.searchesUsedThisMonth || 0),
        monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
        monthKey: currentMonth,
      };
      if (needsReset) {
        await updateDoc(ref, {
          searchesUsedThisMonth: 0,
          monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
          monthKey: currentMonth,
          updatedAt: serverTimestamp(),
        });
      }
      return result;
    }

    const initial: SubscriptionState = {
      plan: fallbackSub.plan,
      searchesUsedThisMonth:
        fallbackSub.monthKey === currentMonth ? fallbackSub.searchesUsedThisMonth : 0,
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
      monthKey: currentMonth,
    };
    await setDoc(ref, {
      uid,
      ...initial,
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncSubscriptionToFirestore(
  uid: string,
  sub: SubscriptionState
): Promise<void> {
  if (!db) return;
  const path = `users/${uid}/subscription/current`;
  const ref = doc(db, 'users', uid, 'subscription', 'current');

  try {
    const existing = await getDoc(ref);
    const payload = {
      plan: sub.plan,
      searchesUsedThisMonth: Math.max(0, Math.min(1000, Math.round(sub.searchesUsedThisMonth))),
      monthlyFreeLimit: MONTHLY_FREE_VOICE_LIMIT,
      monthKey: sub.monthKey,
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { uid, ...payload });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadSavedListingIdsFromFirestore(uid: string): Promise<string[]> {
  if (!db) return [];
  const path = `users/${uid}/savedListings`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'savedListings'));
    return snap.docs.map((d) => String(d.data().listingId || d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function toggleSavedListingInFirestore(
  uid: string,
  listingId: string,
  shouldSave: boolean
): Promise<void> {
  if (!db) return;
  const safeId = sanitizeId(listingId);
  const path = `users/${uid}/savedListings/${safeId}`;
  const ref = doc(db, 'users', uid, 'savedListings', safeId);

  try {
    if (shouldSave) {
      await setDoc(ref, {
        uid,
        listingId: safeId,
        savedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadConnectionsFromFirestore(uid: string): Promise<ConnectionRecord[]> {
  if (!db) return [];
  const path = `users/${uid}/connections`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'connections'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        listingId: String(data.listingId || d.id),
        status: data.status === 'connected' ? 'connected' : 'requested',
        introNote: String(data.introNote || ''),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveConnectionToFirestore(
  uid: string,
  record: ConnectionRecord
): Promise<void> {
  if (!db) return;
  const safeId = sanitizeId(record.listingId);
  const path = `users/${uid}/connections/${safeId}`;
  const ref = doc(db, 'users', uid, 'connections', safeId);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: record.status,
        introNote: record.introNote.slice(0, 400),
      });
    } else {
      await setDoc(ref, {
        uid,
        listingId: safeId,
        status: record.status,
        introNote: record.introNote.slice(0, 400),
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function loadReportsFromFirestore(uid: string): Promise<ReportRecord[]> {
  if (!db) return [];
  const path = `users/${uid}/reports`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'reports'));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        listingId: String(data.listingId || ''),
        listingTitle: String(data.listingTitle || ''),
        reason: String(data.reason || ''),
        notes: String(data.notes || ''),
        blocked: Boolean(data.blocked),
        createdAt: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveReportToFirestore(uid: string, report: ReportRecord): Promise<void> {
  if (!db) return;
  const safeReportId = sanitizeId(report.id);
  const path = `users/${uid}/reports/${safeReportId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reports', safeReportId), {
      uid,
      listingId: sanitizeId(report.listingId),
      listingTitle: report.listingTitle.slice(0, 160),
      reason: report.reason.slice(0, 120),
      notes: report.notes.slice(0, 500),
      blocked: Boolean(report.blocked),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateReportBlockedInFirestore(
  uid: string,
  reportId: string,
  blocked: boolean
): Promise<void> {
  if (!db) return;
  const safeId = sanitizeId(reportId);
  const path = `users/${uid}/reports/${safeId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reports', safeId), { blocked });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadChatThreadsFromFirestore(uid: string): Promise<ChatThread[]> {
  if (!db) return [];
  const path = `users/${uid}/chatThreads`;
  try {
    const threadSnaps = await getDocs(collection(db, 'users', uid, 'chatThreads'));
    const threads: ChatThread[] = [];
    for (const threadDoc of threadSnaps.docs) {
      const data = threadDoc.data();
      const msgPath = `users/${uid}/chatThreads/${threadDoc.id}/messages`;
      let messages: ChatMessage[] = [];
      try {
        const msgSnap = await getDocs(
          collection(db, 'users', uid, 'chatThreads', threadDoc.id, 'messages')
        );
        messages = msgSnap.docs
          .map((m) => {
            const md = m.data();
            return {
              id: m.id,
              sender: md.sender === 'user' ? ('user' as const) : ('roommate' as const),
              text: String(md.text || ''),
              timestamp: String(md.timestamp || ''),
              _sort: md.createdAt?.toMillis ? md.createdAt.toMillis() : 0,
            };
          })
          .sort((a, b) => a._sort - b._sort)
          .map(({ id, sender, text, timestamp }) => ({ id, sender, text, timestamp }));
      } catch (msgErr) {
        handleFirestoreError(msgErr, OperationType.LIST, msgPath);
      }
      threads.push({
        listingId: String(data.listingId || threadDoc.id),
        roommateId: String(data.roommateId || ''),
        roommateName: String(data.roommateName || ''),
        listingTitle: String(data.listingTitle || ''),
        location: String(data.location || ''),
        maskedRelayNumber: String(data.maskedRelayNumber || ''),
        messages,
      });
    }
    return threads;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function syncChatMessageToFirestore(
  uid: string,
  thread: ChatThread,
  message: ChatMessage
): Promise<void> {
  if (!db) return;
  const safeListingId = sanitizeId(thread.listingId);
  const safeMsgId = sanitizeId(message.id);
  const threadPath = `users/${uid}/chatThreads/${safeListingId}`;
  const threadRef = doc(db, 'users', uid, 'chatThreads', safeListingId);

  try {
    const snap = await getDoc(threadRef);
    if (!snap.exists()) {
      await setDoc(threadRef, {
        uid,
        listingId: safeListingId,
        roommateId: thread.roommateId.slice(0, 80),
        roommateName: thread.roommateName.slice(0, 80),
        listingTitle: thread.listingTitle.slice(0, 160),
        location: thread.location.slice(0, 80),
        maskedRelayNumber: thread.maskedRelayNumber.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(threadRef, {
        updatedAt: serverTimestamp(),
      });
    }

    const msgPath = `${threadPath}/messages/${safeMsgId}`;
    try {
      await setDoc(doc(db, 'users', uid, 'chatThreads', safeListingId, 'messages', safeMsgId), {
        uid,
        sender: message.sender,
        text: message.text.slice(0, 800),
        timestamp: message.timestamp.slice(0, 32),
        createdAt: serverTimestamp(),
      });
    } catch (msgErr) {
      handleFirestoreError(msgErr, OperationType.CREATE, msgPath);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, threadPath);
  }
}

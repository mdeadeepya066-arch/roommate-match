# Roommate Match Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` and its subcollections (`subscription`, `savedListings`, `connections`, `reports`, `chatThreads`, `messages`) is strictly private to the authenticated, email-verified user whose `request.auth.uid == userId`.
2. `uid` inside every document must equal `request.auth.uid` on create and remain immutable on update.
3. `createdAt` must equal `request.time` on create and remain immutable on update. `updatedAt` must equal `request.time` on create and update.
4. `monthlyFreeLimit` is strictly fixed to `15`, and `searchesUsedThisMonth` must be an integer/number between `0` and `1000`.
5. All string fields enforce explicit `.size()` boundaries; all document IDs enforce `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
6. Unbounded arrays are prohibited; `lifestyleTags` is strictly bounded to `<= 10` items and validated when non-empty. Chat messages use a dedicated subcollection rather than an unbounded array.

## 2. Adversarial Payloads Blocked ("Dirty Dozen")
1. Unauthenticated read/write to `/users/userA` -> DENIED (`request.auth != null`).
2. Cross-user read/write by `userB` on `/users/userA` -> DENIED (`request.auth.uid == userId`).
3. Unverified email account writing to `/users/userA` -> DENIED (`email_verified == true`).
4. Shadow field injection (`{ ..., "isAdmin": true }`) on `/users/userA` -> DENIED (`hasOnly(...)`).
5. Spoofed `uid` (`{ uid: "otherUser" }`) on create -> DENIED (`data.uid == request.auth.uid`).
6. Oversized `bio` (> 500 chars) or `id` (> 128 chars) -> DENIED (`size()` + `isValidId()`).
7. Invalid `monthKey` (`"2026/11"`) or negative `searchesUsedThisMonth` (`-5`) -> DENIED (regex + range check).
8. Forging `monthlyFreeLimit: 9999` -> DENIED (`data.monthlyFreeLimit == 15`).
9. Forging client-side `createdAt` timestamp -> DENIED (`createdAt == request.time`).
10. Mutating immutable `createdAt` or `uid` on update -> DENIED (`incoming().uid == existing().uid`).
11. Creating a chat message under another user's thread -> DENIED (Master Gate + `isOwner(userId)`).
12. Listing `/users` or cross-tenant subcollections -> DENIED (`allow list: if isOwner(userId)` or denied on `/users`).

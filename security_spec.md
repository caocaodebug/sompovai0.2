# Firestore Security Specification — Study Sanctuary

## 1. Data Invariants
1. **Strict Ownership**: A document at `/users/{userId}` can ONLY be read, created, updated, or deleted by an authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. **No Directory Listing**: `/users` MUST NOT allow `list` queries so no user can enumerate or scrape other students' emails or study records.
3. **UID & Creation Time Immutability**: On `/users/{userId}`, `uid` MUST match `request.auth.uid` on `create` and MUST remain equal to `existing().uid` and `request.auth.uid` on `update`. `createdAt` MUST equal `request.time` on `create` and remain unchanged on `update`.
4. **Server Timestamps**: `updatedAt` MUST equal `request.time` on every `create` and `update`.
5. **Bounded Types & Sizes**: Every string (`uid`, `email`, `displayName`, `photoURL`, `focusNote`), map (`profile`, `prefs`, `streak`, `schedule`, `videoNotes`), and list (`studied`, `personalFormulas`, `examResults`, `schoolScores`, `history`, `bookmarks`, `customVideos`, `watchedVideos`) is strictly type-checked and size-bounded to prevent resource poisoning and Denial-of-Wallet attacks.
6. **Zero Ghost Fields**: Exact `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update block any unmodeled shadow keys (such as `isAdmin` or `role`).

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous client attempts `getDoc(doc(db, 'users', 'victim_uid'))`.
2. **Cross-User Read (IDOR)**: Authenticated user `alice` attempts `getDoc(doc(db, 'users', 'bob'))`.
3. **Collection Enumeration**: Authenticated user attempts `getDocs(collection(db, 'users'))`.
4. **Unverified Email Write**: Auth token with `email_verified: false` attempts `setDoc(doc(db, 'users', uid), validPayload)`.
5. **Identity Spoofing on Create**: User `alice` creates `/users/alice` with `{ uid: 'bob', ... }`.
6. **Shadow / Ghost Field Injection**: User `alice` writes `{ ..., role: 'admin', isVerified: true }`.
7. **UID Mutation on Update**: User `alice` updates `/users/alice` changing `uid` to `'bob'`.
8. **Immutable `createdAt` Tampering**: User `alice` updates `/users/alice` modifying `createdAt`.
9. **Spoofed Future `updatedAt`**: Client passes `new Date('2099-01-01')` instead of `serverTimestamp()`.
10. **Path ID Poisoning**: Client writes to `/users/bad$id..slash` or >128 char path ID.
11. **Array / Payload Exhaustion**: Client writes `watchedVideos` with >200 items or `focusNote` >1000 chars.
12. **Type Poisoning**: Client passes `studied: "not-a-list"` or `mottoIndex: "hacked"`.

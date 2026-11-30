# Yellow Bridgeth — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A `/characters/{userId}` save document can only be read, created, updated, or deleted by the verified Firebase user whose `request.auth.uid == userId` and `incoming().ownerId == request.auth.uid`.
2. `ownerId` and `createdAt` are immutable once created. `createdAt` and `updatedAt` must equal `request.time`.
3. `publicProfiles/{userId}` never stores PII (`email`, `phone`, `address`) and can only be written by `request.auth.uid == userId` with `uid == request.auth.uid`.
4. All strings enforce `.size()` limits (`characterName <= 32`, `region` in allowlist), all IDs match `^[a-zA-Z0-9_-]+$`, and all arrays are strictly bounded (`visitedRegions <= 10`, `collectedIds <= 100`, `objectives <= 20`, `inventory <= 50`).
5. Shadow/ghost fields are blocked on both `create` (`hasAll` + `hasOnly`) and `update` (`affectedKeys().hasOnly(...)`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read on `/characters/uid_a`**: `auth = null` -> DENIED.
2. **Cross-user read on `/characters/uid_b` by `uid_a`**: `auth.uid = 'uid_a'` -> DENIED.
3. **Cross-user write spoofing `ownerId`**: `/characters/uid_a` with `ownerId: 'uid_b'` -> DENIED.
4. **Shadow field injection on create**: `/characters/uid_a` with extra key `isAdmin: true` -> DENIED.
5. **Shadow field injection on update**: `/characters/uid_a` updating `isAdmin: true` -> DENIED.
6. **Immutable `ownerId` mutation on update**: changing `ownerId` on existing `/characters/uid_a` -> DENIED.
7. **Client-forged timestamp**: `createdAt: new Date(0)` instead of `request.time` -> DENIED.
8. **Unverified email write**: `auth.token.email_verified = false` -> DENIED.
9. **Oversized string poisoning**: `characterName` of 500 characters -> DENIED.
10. **Invalid region enum**: `region: "mars"` -> DENIED.
11. **Oversized array DoS**: `collectedIds` with > 100 entries -> DENIED.
12. **PII injection in `/publicProfiles/{userId}`**: adding `email: "user@example.com"` -> DENIED.

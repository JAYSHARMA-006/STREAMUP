# STREAM UP Firestore Security Specification

## 1. Data Invariants
1. Public profile documents (`/profiles/{uid}`) contain zero PII (`email`, `kyc`, `bank`, `upi` are strictly stored in `/profiles/{uid}/private/info` or `/wallets/{creatorId}`).
2. Users cannot self-assign `role: "admin"`, `role: "ceo"`, `isVerified: true`, `accountStatus: "suspended"`, or `monetizationStatus: "approved"` on profile or channel creation/update.
3. CEO clearance (`isCeo()`) is strictly isolated from regular Admin clearance (`isAdmin()`): `isCeo()` requires verified email (`jay2182006@gmail.com`) AND an existing document in server-provisioned `/ceo_registry/{uid}`. Regular admins in `/admins/{uid}` have zero read or write access to CEO-only collections (`/ceo_registry`, `/ceo_login_history`, `/admins`, `/monetization_applications`, `/platform_settings` writes).
4. Streams (`/streams/{streamId}`) can only be created by the channel owner (`creatorId == request.auth.uid`) and cannot transition back from `ended` to `live` once terminated.
5. Financial collections (`/superchats`, `/transactions`, `/wallets`) never allow client-side balance inflation; wallet crediting happens server-side after Razorpay signature verification, and withdrawals validate `creatorId == request.auth.uid` and `amountInr >= 500`.
6. Every document ID passes `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and every string/list field enforces bounded `.size()`.

## 2. Adversarial Test Vectors
1. Unauthenticated read on `/profiles/{uid}/private/info` -> PERMISSION_DENIED
2. Non-owner read on `/wallets/{otherCreatorId}` -> PERMISSION_DENIED
3. Self-escalation on `/profiles/{uid}` setting `role: "admin"` or `role: "ceo"` -> PERMISSION_DENIED
4. Regular admin reading `/ceo_login_history` or writing `/admins/{uid}` -> PERMISSION_DENIED
5. Regular admin modifying `/platform_settings/global` -> PERMISSION_DENIED
6. Shadow field injection (`isVerified: true`, `monetizationStatus: "approved"`) on `/channels/{channelId}` create -> PERMISSION_DENIED
7. Spoofed `creatorId` on `/streams/{streamId}` create -> PERMISSION_DENIED
8. Client direct write to `/superchats`, `/transactions`, or `/ceo_registry` -> PERMISSION_DENIED
9. Non-CEO modifying `/monetization_applications/{appId}` -> PERMISSION_DENIED
10. Unverified email spoofing CEO email (`email_verified: false`) -> PERMISSION_DENIED
11. Creating withdrawal with `status: "approved"` directly -> PERMISSION_DENIED
12. Modifying or deleting immutable `/audit_logs/{logId}` -> PERMISSION_DENIED

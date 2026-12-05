# Security Specification — Pintar Jawi Tahun 4

## 1. Data Invariants
1. **Identity Ownership**: A `StudentProfile` at `/students/{studentId}` MUST have `studentId == request.auth.uid` and `data.uid == request.auth.uid` (unless modified by a verified admin).
2. **PII Isolation**: Email addresses are stored strictly in `/students/{studentId}/private/info` and are readable ONLY by the profile owner or a verified admin (`isAdmin()`).
3. **Verified Authentication**: All standard client writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Creation Fields & Server Timestamps**: `uid` and `createdAt` cannot be modified after creation. `createdAt == request.time` on create; `updatedAt == request.time` on update.
5. **Bounded Arrays & Strings**: Every string enforces `min/max` `.size()`, and `masteredCardIds` is strictly bounded to `<= 100` items with first-element type validation.
6. **Append-Only Quiz Integrity**: `QuizAttempt` records at `/quizAttempts/{attemptId}` require `data.uid == request.auth.uid`, valid tier `1..3`, score `0..100`, and cannot be updated once recorded (terminal record) except by an admin.
7. **Admin Protection**: `/admins/{adminUid}` is read-only from client SDKs; no user can self-assign admin privileges.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection (StudentProfile Create)**: `{ ...validStudent, isAdmin: true }` -> Rejected by `hasOnly(...)`.
2. **Identity Spoofing (StudentProfile Create)**: `studentId != request.auth.uid` or `data.uid != request.auth.uid` -> Rejected.
3. **Unverified Email Write**: Valid payload with `email_verified: false` -> Rejected.
4. **Timestamp Forgery (Create)**: `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> Rejected (`createdAt == request.time`).
5. **Immutable Field Tampering (Update)**: Changing `uid` or `createdAt` on `/students/{uid}` -> Rejected.
6. **Oversized String Poisoning**: `nama` with 500 characters (`> 80`) -> Rejected.
7. **ID Poisoning**: Document ID containing invalid characters or `> 128` chars -> Rejected by `isValidId()`.
8. **Unbounded Array Attack**: `masteredCardIds` with 101 elements -> Rejected (`size() <= 100`).
9. **Array Element Type Poisoning**: `masteredCardIds: [12345]` -> Rejected (`data.masteredCardIds[0] is string`).
10. **Quiz Score Inflation / Out-of-Range**: `QuizAttempt` with `score: 999` or `tier: 5` -> Rejected.
11. **Quiz Tampering After Submission**: Updating an existing `/quizAttempts/{attemptId}` as a non-admin student -> Rejected (terminal record).
12. **Blanket List Scraping**: Listing `/students` or `/quizAttempts` without `where('uid', '==', auth.uid)` as a non-admin -> Rejected (`allow list` checks `resource.data.uid == request.auth.uid || isAdmin()`).

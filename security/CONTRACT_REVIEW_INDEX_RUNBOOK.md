# Pending contract review index — staged rollout

Status: implementation candidate; not activated in production. Do not merge/deploy this writer release until the live Firestore Rules have been inspected and the compatible transition policy is published.

## Cost and behavior

- Admin only. Reuse a verified Contract Master cache when available.
- Without cache, read systemConfig/contractReviewIndexV1 and, only if ready=true/version=1, call getCountFromServer on contracts where contractReviewPending=true. No full document query, listener, polling, or additional Staff notification reads. The count aggregate costs one billed document read per up to 1,000 matching index entries, plus marker/rule evaluation reads where applicable. For ~10 pending contracts, two base reads, not including Security Rules profile evaluation or existing Payment loads.
- Inactive/missing marker: fall back to the prior exact source-scoped full read. Failed aggregate: surface the existing Admin Tools error, never show zero.
- New Payment-created contracts are marked pending within the original atomic save. Relevant edits mark pending in the original write; confirming review clears the flag in the original transaction. No separate ongoing write per notification.
- Strict policy blocks stale material edits that fail to mark pending. Legacy reviewed records are migrated using the existing fingerprint; never auto-approve a contract.

## Controlled rollout

1. The two CONTRACT_REVIEW_*_REVIEW_ONLY files now preserve the complete Admin-supplied 3 December 2026 live Rules snapshot (including amount CAS, IPC links and Noel). Only the contract-review marker and contracts policy block changed. Verify the console has not changed since that snapshot and preserve the original rollback copy before publishing. If it changed, rebase this narrow patch onto the new live policy and rerun the emulator tests. Do not overwrite unrelated rules.
2. After all tests pass, publish compatible CONTRACT_REVIEW_TRANSITION_REVIEW_ONLY in Firebase Console. Existing Staff clients can still save during transition. This policy denies activation marker ready=true.
3. Merge and deploy this code release to the production branch; verify both renderers and Contract Master. Have Staff refresh every old Payment tab.
4. Publish compatible CONTRACT_REVIEW_STRICT_REVIEW_ONLY. Old tabs attempting to create or materially change a Payment-created contract without maintaining the index are rejected, not silently missed. Confirm no unexpected production rule changes.
5. Owner Admin opens contract-master.html?review-index=1 and clicks Bật đếm nhanh hợp đồng. This explicitly performs an initial source-only read, transactionally backfills only records missing the correct flag, then performs a final source-only verification. It writes the ready marker only after complete verification. Transition rules cannot activate it. There are one-time reads and metadata writes; no financial or review-approval data is changed.
6. Refresh Payment and verify actual pending list and count with the Admin account. Compare client read audit and Firebase Usage. The browser audit is not a bill.
7. To disable, open the same Admin maintenance page and click Tắt đếm nhanh before rolling back Rules/code. The old exact scan resumes on the next refresh. Do not remove the flag or rules while current clients still write it.

No live Rules or data changes were performed by preparing this PR. The browser emulator retains the pre-existing V2-marker-negative fixture and overlays the new contract policy; the transition and strict Rules tests load the complete Admin-supplied-policy variants. A source-code check and emulator tests do not prove what is currently published in the production Firebase project.

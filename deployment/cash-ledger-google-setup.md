# Cash ledger preview — service-account setup

Production only, pinned owner only. Staff permissions and existing Google links are unchanged.
1. Create a dedicated Google Cloud service account for ledger reading; do not give it project Owner/Editor or Firebase roles. Enable Google Sheets API. Create a JSON key if allowed by organization policy. Prefer keyless workload identity when available; this implementation supports the dedicated JSON key only.
2. In Vercel project Environment Variables add `CASH_LEDGER_GOOGLE_SERVICE_ACCOUNT_JSON` as **Sensitive**, Production only. Paste the full JSON directly into Vercel, not GitHub or chat. Redeploy production after saving. Never expose or log the key.
3. Share PHU HUNG original spreadsheet with the service-account email as Viewer. Do not enable public sharing. Pilot read first; add other project files as Viewer only after verification. No changes to existing Google shares.
4. Open Index > Sổ dòng tiền > Xem thử bảng Excel. It automatically requests the selected project from server; no Google account prompt. A missing credential/permission permits explicit owner-only fallback with personal Google, as before.
5. Server validates Firebase owner and active Admin profile before reading a canonical allowlisted project. Only verified visible main-tab effective values are returned; hidden rows/columns are rejected. In-memory cache is at most 4 projects, 60 seconds, auth before cache; no persistent financial data. One profile read per server ledger request (plus possible security-rule dependent reads).
6. Do not enable Staff access until authorization and no-source-link response are tested end-to-end. Revoke the service account's file shares and rotate/delete its key if needed.

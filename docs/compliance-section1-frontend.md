# KampusKash: Launch compliance tasks for frontend (Section 1)

These are the changes the app needs before real users join. They come from Malaysian law that applies to any app with real users. Money, payments and AI financial advice are covered separately.

- **Status:** draft, 21 Nov 2026. This is not legal advice. A lawyer must review the Privacy Policy and Terms text before launch.
- **Scope:** frontend work, plus the backend and owner tasks the frontend depends on (marked **[BE]** and **[Owner]**).
- **Assumption:** users must be 18 or older. If under-18s are allowed, FE-3 changes to require parental consent.

## Placeholders the owner must fill in

| Placeholder | Example | Used in |
|---|---|---|
| `{OPERATOR_NAME}` | KampusKash Enterprise / Sdn Bhd | Privacy Policy, Terms, footer |
| `{SSM_NO}` | 202601234567 | Privacy Policy, Terms, footer |
| `{ADDRESS}` | Registered business address | Privacy Policy, Terms |
| `{PRIVACY_EMAIL}` | privacy@kampuskash.my (must be monitored) | Privacy Policy, account pages |
| `{LEGAL_VERSION}` | `2026-11-21` | Consent records (FE-3, FE-4) |

## Task summary

| ID | Task | Law | Priority | In the app today |
|---|---|---|---|---|
| FE-1 | Privacy Policy page (EN + BM) | PDPA 2010 s.7 | Must, before launch | Missing |
| FE-2 | Terms of Service page (EN + BM) | Contracts Act 1950, Electronic Commerce Act 2006 | Must, before launch | Missing |
| FE-3 | Signup consent, 18+ age check, re-consent for existing users | PDPA s.6, Contracts Act | Must, before launch | No checkbox; nothing stored |
| FE-4 | AI chat notice and consent (data goes to Groq in the US) | PDPA s.129 | Must, before launch | Missing |
| FE-5 | "Your data": view, correct and download everything | PDPA s.30–31, s.43A | Must | Partial (finance-only JSON export) |
| FE-6 | Delete account, and clear local data on sign-out | PDPA s.10 (retention), s.9 (security) | Must | Missing |
| FE-7 | Opt-in to being discoverable in Connect | PDPA s.6 | Must | Profile is public by default |
| FE-8 | Report and block that work across devices | CMA 1998 s.233 | Must | Partial (local-only block, reports can't be read) |
| FE-9 | Third-party attribution and branding | Provider terms | Should | Mostly done |
| FE-10 | University names: no logos, no implied endorsement | Trade Marks Act 2019 | Should | Names used; no disclaimer |

---

## FE-1. Privacy Policy page

**Why:** PDPA s.7 requires a written notice in **both Bahasa Malaysia and English**, given when you first collect data.

**Build:**
- Add a public page at `/privacy` that works **without signing in**. The app has no router library, so use the existing route handling in `src/config/appConstants.js` and `App.jsx`. Hosting already rewrites `**` to `index.html`, so deep links work.
- Add an EN/BM switch. Existing EN/BM strings live in `src/utils/authLabels.js`; follow that pattern or load two Markdown files.
- Link to the page from the landing page footer (`LandingPage.jsx`), the login and signup screens (`Login.jsx`, `Auth.jsx`), the Settings page, and the AI chat notice (FE-4).
- Show "Last updated" and the `{LEGAL_VERSION}` on the page.

**The content must cover the following.** The owner or lawyer writes the final text. This list matches what the app actually collects today:

| Section | What it must say |
|---|---|
| Who we are | `{OPERATOR_NAME}`, `{SSM_NO}`, `{ADDRESS}`, `{PRIVACY_EMAIL}` |
| Data we collect | Name, email, sign-in provider (Google, Microsoft, email); university, course, handle, avatar, bio; accounts, transactions, budgets and savings goals; demo wallet and ledger; friends, follows, blocks and friend requests; chat messages and images; location, only when the user shares it in chat; online status, last seen and typing; community posts and replies; AI chat history (`users/{uid}/aiConversations`); reports the user submits |
| Why we collect it | Run the finance tracker, social features, chat and the AI assistant; security; support |
| Required or optional | Account data is required. Discoverability, location sharing and AI chat are optional, and the policy must say what stops working without them. |
| Who we share it with | Google Firebase (Auth, Firestore, Realtime Database, Hosting, Storage), stored in **Singapore** (`asia-southeast1`). Groq, Inc. (**United States**) receives AI chat questions and financial data. Google and Microsoft handle sign-in. CARTO and OpenStreetMap provide map tiles and place data (they see the user's IP address and the map area). Other users see only the public profile. |
| Overseas transfer | Name Singapore and the US, and say how the data is protected (provider security terms). |
| How long we keep it | One retention period per data type, e.g. "until you delete your account" and "reports kept 12 months". The owner decides the periods. |
| Your rights | Access, correction, data download, withdrawing consent, deleting the account, and opting out of marketing. Give the in-app path (FE-5, FE-6) and `{PRIVACY_EMAIL}`. |
| Security and breaches | A short statement, plus a promise to notify users of a breach that is likely to cause significant harm |
| Changes | We notify users and ask them to accept again (FE-3) |

**Done when:**
- [ ] `/privacy` opens signed out, in a private window, on mobile and on desktop.
- [ ] The EN and BM versions are both complete, and the switch keeps the scroll position or returns to the top.
- [ ] The page is linked from the landing page, login, signup, Settings and the AI chat notice.

## FE-2. Terms of Service page

**Build:** Same as FE-1, at `/terms`, with the same links.

**The content must include:**
- **Minimum age 18.** Under Malaysian law, minors can't enter binding contracts.
- Acceptable use: no harassment, threats, hate speech, sexual content, scams, impersonation or spam. This supports CMA s.233 enforcement.
- What happens to rule-breakers: content removal, suspension, account termination.
- The wallet is a **demo with no real money**, while `DEMO_WALLET = true` in `src/config/appConstants.js`.
- AI answers are general information, not professional financial advice.
- Users must not post university logos or claim to speak for a university (see FE-10).
- Governing law (Malaysia), contact details, and how the Terms change.

**Done when:**
- [ ] `/terms` opens signed out, in EN and BM.
- [ ] It is linked from the same places as `/privacy`.

## FE-3. Signup consent, age check and re-consent

**Build:**
1. **Email signup** (`Auth.jsx` / `Login.jsx`): add a required checkbox that starts **unchecked**:
   > I am 18 or older and I agree to the [Terms of Service] and [Privacy Policy].
   
   The Sign up button stays disabled until the box is ticked. Both links open in a new tab or a modal, so the form isn't lost.
2. **Google or Microsoft sign-in** has no form. Show the same checkbox as a blocking step before `OnboardingWizard.jsx` can finish.
3. **Marketing**, only if KampusKash will send promotional email or push messages: add a separate optional checkbox that starts unchecked. Do not combine it with the Terms checkbox (PDPA s.43).
4. **Store the consent** on `users/{uid}`. The current rules already allow the owner to write this:
   ```js
   consent: {
     termsVersion: LEGAL_VERSION,
     privacyVersion: LEGAL_VERSION,
     ageConfirmed18: true,
     acceptedAt: serverTimestamp(),
     marketing: false,          // only if item 3 exists
     discoverable: <bool>,      // from FE-7
     aiChatAcceptedAt: null     // set by FE-4
   }
   ```
5. **Existing users and later policy changes:** after sign-in, if `consent.termsVersion` is missing or older than `LEGAL_VERSION`, show a blocking modal: "We've updated our Terms and Privacy Policy" with the links, the checkbox, and the FE-7 choice. Auth has 14 existing accounts with no consent record, so they will all see this modal.
6. **Demo and pitch users** (`user.isDemoUser`, Try Instant Demo): skip this step, because their data stays in memory only.

**Done when:**
- [ ] A new email user can't create an account without ticking the box.
- [ ] A new Google or Microsoft user can't reach the dashboard without ticking it.
- [ ] `users/{uid}.consent` exists with the right version and a server timestamp.
- [ ] An existing user with no `consent` sees the modal once; after accepting, they don't see it again.
- [ ] Changing `LEGAL_VERSION` makes the modal appear again for everyone.

## FE-4. AI chat notice and consent

**Why:** `src/services/aiService.js` sends the user's **profile, accounts, transactions, budgets and savings goals** with each AI request. The request goes to `/api/ai` (`server.js`), which forwards it to **Groq in the US**. That is an overseas transfer of financial data, so users must be told before it happens.

**Build:**
1. On the user's first AI chat use (`AIChatView.jsx`, `FloatingChatButton.jsx`, `ChatWindow.jsx`), show a notice:
   > To answer you, KampusKash sends your question and your financial data (accounts, transactions, budgets, savings goals) to Groq, Inc. in the United States. Don't share passwords, IC numbers or card details in chat. [Privacy Policy]
   
   Give it two buttons: **Agree and continue** and **Not now**.
2. Save the choice in `consent.aiChatAcceptedAt`. While it is unset, don't send any AI request. Disable the chat input and show the notice again.
3. In Settings, add a toggle "AI assistant can use my financial data". Turning it off clears `aiChatAcceptedAt` and blocks AI requests again.
4. **Send less data:** in `aiService.js`, strip `email`, `phoneNumber`, `photoURL`, the uid and other identifiers from `profile` before sending. Send only what the AI needs, such as display name and university.

**Done when:**
- [ ] No request reaches `/api/ai` before the user agrees. Check in the DevTools Network tab.
- [ ] After agreeing, the chat works. After switching it off in Settings, the chat is blocked again.
- [ ] The request body contains no email address or phone number.

## FE-5. "Your data": view, correct and download

**In the app today:** Settings has "Export JSON Data Backup", which exports finance data only (`SettingsView.jsx`). `ProfileModal.jsx` lets users edit their profile.

**Build:**
1. Rename the Settings card to **"Your data & privacy"**. Link to `/privacy` and `/terms` and show `{PRIVACY_EMAIL}` there.
2. Add **"Download all my data"**, which saves one JSON file containing:
   - Profile: `users/{uid}`, `publicProfiles/{uid}`, handle, QR code ID, consent record
   - Finance: accounts, transactions, budgets, savings goals, categories
   - Wallet: `wallets/{uid}`, plus `walletLedger` and `walletRequests` where the user is a party
   - Social: friendships, follows, blocks they made, friend requests, notifications
   - Messages: their conversations, and the messages **they sent**
   - AI chat history: `users/{uid}/aiConversations`
   - Community threads and replies they wrote
   - Local-only data from localStorage for this browser (groups, challenges, communities)
3. **Correction:** every profile field shown on the public profile must be editable, including display name, handle, university, course, bio and avatar. Add a "Change email" flow if email/password sign-in stays.
4. Keep the current finance backup and restore as it is.

**Done when:**
- [ ] A test user with data in every section downloads one file containing all of the above.
- [ ] The file contains no other user's private data. For conversations, include the other person's messages only if the owner agrees; the minimum is the user's own messages.

## FE-6. Delete account, and clear local data on sign-out

**Build (frontend):**
1. Settings → "Your data & privacy" → **Delete my account**:
   - The confirmation modal (`ConfirmModal.jsx`) explains what is deleted and what is kept.
   - The user types `DELETE` to confirm.
   - Firebase requires a recent login, so re-authenticate first (password prompt, or Google/Microsoft popup).
   - Call the [BE] `deleteMyAccount` function, then sign out, clear storage (below), and show a "Your account was deleted" screen.
2. **On sign-out and on account deletion**, clear this user's localStorage and IndexedDB data. Most social, group and community state is stored per browser, and students often use shared campus PCs.
3. Let users delete single AI chat conversations if `ConversationDrawer.jsx` doesn't already allow it.

**[BE] Required before FE-6 can work.** The client can't do this alone, because the rules block deleting `conversations`, `messages`, `wallets`, `walletLedger` and `communityReports`. The project is on the Blaze plan, so a callable Cloud Function `deleteMyAccount` (Admin SDK, `asia-southeast1`) can:
- Delete `users/{uid}` and its subcollections, `publicProfiles/{uid}`, `userHandles`, `userQrCodes`, `userPresence/{uid}`, RTDB `status/{uid}`, follows, friendships, friend requests, notifications, blocks, `spotSaves`, the wallet, and Storage images they uploaded.
- In other people's chats, replace the user's name with "Deleted user" and blank their message text, instead of deleting whole conversations. **[Owner] to confirm.**
- Remove personal details from `walletLedger` entries but keep the records. **[Owner] to confirm.**
- Keep `communityReports` for the retention period stated in the Privacy Policy.
- Delete the Firebase Auth user last.

**Done when:**
- [ ] After deleting a test account, none of the listed documents exist (check in the Firebase console), the Auth user is gone, and the user doesn't appear in Connect.
- [ ] The other person in a chat sees "Deleted user".
- [ ] After sign-out, localStorage contains no keys for that user.

## FE-7. Opt-in to being discoverable in Connect

**Why:** `publicProfiles/{uid}` is created automatically on sign-in (`ensurePublicProfileForUser`), and the rules let **anyone read it without logging in** (`allow read: if true`). Profiles can't contain email, phone or financial fields, because the rules forbid those keys. Name, handle, university and avatar are still public.

**Build:**
1. In onboarding (and in the FE-3 re-consent modal for existing users), ask: **"Let other KampusKash students find me in Connect?"** with **Yes** and **No**. Nothing is preselected, and the user must choose.
2. Save the answer to the existing `privacySettings.allowDiscovery` and to `consent.discoverable`.
3. If the answer is No, don't list the user in Connect search or suggestions. Friends can still find them through existing chats.
4. Don't create or backfill profiles for users who haven't signed in since this change.
5. **[Owner/BE] to decide:** whether `publicProfiles` should require sign-in to read (`allow read: if isSignedIn()`). This is recommended, but check first that nothing signed-out depends on it, such as QR profile cards.

**Done when:**
- [ ] A new user who picks No doesn't appear in Connect for another test user.
- [ ] Changing the setting in Settings takes effect immediately.

## FE-8. Report and block that work across devices

**In the app today:**
- Block and Report buttons exist (`socialService.js`: `blockUser`, `reportUserOrContent`; labels in `authLabels.js`).
- **Blocks only work in the blocker's own browser.** `isBlockedBetween()` reads localStorage only. The block is written to Firestore `blocks/{blockerId_blockedId}` but never read back. On their own device, the blocked person can still message the blocker, and the Firestore message rules don't check blocks.
- **Nobody can read reports.** Reports go to `communityReports`, and the rules set `read: false`. Community reports in `communityGroupService.js` stay in localStorage only.
- Report write errors are swallowed (`.catch(() => {})`), so the user sees success even when the save failed.

**Build:**
1. **Report everywhere users can post:** user profiles, every chat message (long-press or message menu), group chats, community threads, replies, and community posts.
2. **The report form** offers these reasons: Harassment or bullying, Hate speech, Sexual content, Scam or fraud, Spam, Self-harm, Impersonation, Other. It also has an optional details field (300 characters).
3. **The report payload** includes `targetType` (`user | message | thread | reply | post`), `targetId`, `conversationId` where relevant, and `contentSnapshot`, the reported text at the time of reporting. The snapshot keeps evidence if the content is later deleted.
4. Show an error if the report fails to save. Don't report success on a failed write.
5. **Make blocks sync:** after sign-in, load `blocks` where `blockerId == uid` and where `blockedId == uid` (the current rules allow both queries). Merge them into the local block map, and keep them updated with a listener.
6. When either person has blocked the other, hide the message box in that chat and show "You can't message this person".
7. After a report, offer "Also block this user?".
8. Link to the Terms (acceptable use) from the community and chat screens.

**[BE] Required:**
- Change the rules for `conversations/{id}/messages` create so it is denied when `blocks/{sender_recipient}` or `blocks/{recipient_sender}` exists.
- Give moderators a way to read reports and remove content (an admin page that calls a Cloud Function, or the Firebase console as a start).
- **[Owner]:** name who reviews reports and how fast (e.g. within 48 hours).

**Done when:**
- [ ] User A blocks B on device 1. B, on device 2, can't send A a message (the write is rejected, not just hidden).
- [ ] A report submitted from a message appears in Firestore with its snapshot. An offline report shows an error.

## FE-9. Third-party attribution and branding

- [ ] Google and Microsoft sign-in buttons follow each provider's branding rules (official logo, "Sign in with Google" / "Sign in with Microsoft"). `MicrosoftLogo.jsx` exists; check the Google button.
- [ ] Map attribution ("© OpenStreetMap contributors © CARTO") is visible on **every** map. `ExploreMap.jsx` already shows it; check `MapView.jsx` and any chat location previews.
- [ ] Make sure place data from the Overpass API isn't requested on every render, to respect its usage policy (`osmOverpassService.js`).
- [ ] Every third party is listed in the Privacy Policy (FE-1).
- [ ] If the Gemini chat in `functions/` is ever connected to the frontend, check the Gemini API age rules first.

## FE-10. University names and logos

University names appear in profile placeholders, Connect campus filters (`ConnectView.jsx` `CAMPUS_QUICK_FILTERS`), the starter community "UTP Students" (`appConstants.js`), map campuses (`mapConfig.js`), and demo data.

- [ ] Use university names only as plain text labels. Use no university logos, crests or official colours as branding.
- [ ] Don't imply a partnership: avoid "Official", "Verified by UTP" and similar wording on campus communities or badges.
- [ ] Add a footer line on the landing page and in Settings → About: *"KampusKash is an independent student app and is not affiliated with or endorsed by any university."*
- [ ] **[Owner]:** if a university partnership or student data from a university is planned, get a written agreement first.

---

## Owner and backend tasks (not frontend)

| Task | Owner |
|---|---|
| Fill in the placeholders and set up a monitored `{PRIVACY_EMAIL}` | Owner |
| Lawyer review and Bahasa Malaysia translation of the Privacy Policy and Terms | Owner |
| Write a breach response plan: who decides, how to notify the Commissioner within 72 hours, and how to notify users within 7 days | Owner |
| Accept the Google Cloud/Firebase data processing terms (Firebase console → Project settings → Privacy), and check Groq's data and retention terms | Owner |
| Keep a short record of overseas transfers: Firebase in Singapore, Groq in the US, and why each is allowed | Owner |
| Decide the retention period for each data type, for the Privacy Policy and FE-6 | Owner |
| `deleteMyAccount` Cloud Function (FE-6) | BE |
| Message rules that enforce blocks, plus moderator access to reports (FE-8) | BE |
| Decide whether `publicProfiles` reads require sign-in (FE-7) | BE + Owner |
| Make sure `server.js` doesn't log users' financial data or messages | BE |

## Suggested order

1. FE-1 and FE-2 (pages), then FE-3 (consent). Nothing else makes sense without these.
2. FE-4 (AI consent) and FE-7 (discoverability), which are small and high-risk.
3. FE-8 (block and report sync), together with the BE rules change.
4. FE-5 (data download), then FE-6 (delete), which needs the BE function.
5. FE-9 and FE-10 (checks and copy changes).

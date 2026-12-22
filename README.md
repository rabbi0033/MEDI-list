# MEDI list

**MEDI list** is a mobile-first **Medicine Exchange & Mutual Due Management** application built with React, TypeScript, Firebase Auth + Cloud Firestore, and **Capacitor 7 Android** (`com.econode.medilist`).

## Features

- **Independent Pharmacy Ledgers**: Track medicines received (payable) and medicines given (receivable) per partner pharmacy with automatic net mutual balance calculation.
- **Deferred Pricing & Partial Payments**: Record exchanges with or without an amount, add amounts later, and record partial/full installment payments with overpayment protection.
- **Permanent Audit Trail**: Transactions and payments are never deleted; edits and correction entries preserve full before/after history.
- **Inline Quick-Add & Two-Tap Safety**: Search or add pharmacies and medicines inline during transaction entry, with two-tap delete confirmation for pharmacy/medicine/category lists.
- **Bilingual (Bangla & English) + Light/Dark Mode**: Switch between `বাংলা` and `English` with localized numerals, native Android status bar theming, and hardware back button support.
- **Cloud Sync + JSON Backup & CSV Export**: Google Sign-In + Cloud Firestore sync across devices, plus offline cache, JSON backup/restore, and CSV export.

---

## Install on Your Android Phone (2 Ways)

### Option A: 1-Click Cloud APK Build via GitHub Actions (No Android Studio Needed)

1. Push this repository to GitHub.
2. Open your repository on GitHub → click the **Actions** tab.
3. Click **Build MEDI list Android APK** on the left → click **Run workflow**.
4. Wait ~2 minutes → open the completed run → scroll to **Artifacts** → download **`MEDI-list-debug-apk`**.
5. Extract `MEDI-list-debug.apk`, copy it to your Android phone via USB (or install with `adb install -r MEDI-list-debug.apk`), and tap to install.

### Option B: Local Build & Direct USB Debugging Installation (Android Studio / ADB)

**Prerequisites on your PC**:
- Node.js **20 or 22 LTS**
- **Android Studio** (includes JDK 21, Android SDK 35, and `adb`)

**Phone Setup (One-Time)**:
1. Open **Settings → About phone** and tap **Build number** 7 times to unlock Developer Options.
2. Open **Settings → System → Developer options** and enable **USB debugging**.
3. Connect your phone to your computer with a USB data cable and tap **Allow** on the phone's USB debugging prompt.

**Build & Install Commands**:
```bash
npm install
npm run android:sync
```

Then choose either:
- **Install & launch directly via CLI/ADB**:
  ```bash
  npm run android:apk
  npm run android:install
  ```
  *(APK output path: `android/app/build/outputs/apk/debug/app-debug.apk`)*
- **Or open & run in Android Studio**:
  ```bash
  npm run android:open
  ```
  Select your connected USB phone in the top toolbar and click **Run ▶**.

---

## Firebase Google Sign-In Configuration

- **Web / PWA deployments**: Add your deployed domain in [Firebase Console](https://console.firebase.google.com/) → **Authentication → Settings → Authorized domains**.
- **Android Capacitor APK (`https://localhost`)**: `localhost` is authorized by default in Firebase Auth. Note that modern Google OAuth security policies may restrict sign-in inside embedded Android WebViews (`403 disallowed_useragent`) on some Android versions; if you encounter WebView OAuth blocking on your device, register the Android package `com.econode.medilist` + your debug SHA-1 fingerprint in Firebase Console and download `google-services.json` into `android/app/google-services.json`.

---

## Development & Verification Scripts

```bash
npm run dev          # Local web dev server on http://localhost:3000
npm test             # Accounting, validation, CSV & backup unit tests
npm run lint         # TypeScript check (tsc --noEmit)
npm run lint:rules   # Firestore security rules lint
npm run build        # Production web + PWA bundle into dist/
npm run android:sync # Build web bundle and sync into android/
```

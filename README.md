# Job Application Tracker — Chrome Extension

A Manifest V3 Chrome extension that scrapes job posting details, uploads your resume to Google Drive, and logs the application to a Google Sheet — all from a single popup.

![Chrome Extension](https://img.shields.io/badge/Chrome-Extension-blue?logo=googlechrome)
![Manifest V3](https://img.shields.io/badge/Manifest-V3-green)
![Vanilla JS](https://img.shields.io/badge/JS-Vanilla-yellow)

---

## Features

- **Auto-scrapes** job title, company, description, and URL from the current tab
- Works on **LinkedIn, Indeed, Greenhouse, Lever, Workday, Glassdoor, ZipRecruiter**, and any generic job board
- All scraped fields are **editable** before saving
- **Resume upload** — attach via drag-and-drop or copy-paste (no file dialog needed)
- Uploads resume to **Google Drive** and makes it link-shareable
- Appends a row to a **Google Sheet** with all details + Drive link
- Status defaults to `Applied`, Notes column left blank for manual use

---

## Google Sheet columns

Create a sheet with these headers in row 1 (columns A–I):

| A | B | C | D | E | F | G | H | I |
|---|---|---|---|---|---|---|---|---|
| Date Applied | Company | Job Title | Job Description | Job URL | Resume File Name | Resume Drive Link | Status | Notes |

---

## Setup

### 1 — Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/job-application-tracker-extension.git
cd job-application-tracker-extension
```

### 2 — Create a Google Cloud project

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a new project.
2. Navigate to **APIs & Services → Library** and enable:
   - **Google Drive API**
   - **Google Sheets API**
3. Go to **APIs & Services → OAuth consent screen**:
   - User type: **External**
   - Fill in App name and contact email.
   - Add your Google account as a **Test User** (under *Test users* section).
   - Save and continue through all steps.
4. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Chrome Extension**
   - For *Item ID* paste your Extension ID (you get this in step 3 below).
   - Click **Create** and copy the **Client ID** (ends in `.apps.googleusercontent.com`).

### 3 — Load the extension to get your Extension ID

1. Open Chrome → `chrome://extensions/`
2. Enable **Developer mode** (toggle, top-right).
3. Click **Load unpacked** → select this project folder.
4. Copy the **Extension ID** shown on the card (32-character string).
5. Go back to your Google Cloud OAuth client, edit it, and paste the Extension ID.

### 4 — Paste your OAuth Client ID into `manifest.json`

```json
"oauth2": {
  "client_id": "YOUR_GOOGLE_OAUTH_CLIENT_ID.apps.googleusercontent.com",
  ...
}
```

### 5 — Create your Google Sheet and paste the ID into `background.js`

1. Create a new sheet at [sheets.google.com](https://sheets.google.com).
2. Add the column headers from the table above into row 1.
3. Copy the Sheet ID from the URL:
   ```
   https://docs.google.com/spreadsheets/d/  ← THIS PART →  /edit
   ```
4. Open `background.js` and replace the placeholder at the top:
   ```js
   const SPREADSHEET_ID = "YOUR_GOOGLE_SHEET_ID_HERE";
   ```

### 6 — Reload the extension

Go back to `chrome://extensions/` and click the **refresh icon** on the extension card.

---

## Usage

1. Navigate to any job posting.
2. Click the extension icon in the Chrome toolbar — a popup appears.
3. Review and edit the auto-filled fields.
4. Attach your resume using one of these two methods (no file dialog to avoid closing the popup):

   | Method | Steps |
   |--------|-------|
   | **Copy & Paste** | Select resume in Finder/Explorer → `Cmd+C` / `Ctrl+C` → click popup → `Cmd+V` / `Ctrl+V` |
   | **Drag & Drop** | Drag the resume file from Finder/Explorer onto the drop zone in the popup |

5. Click **Save Application**.
6. Approve the Google sign-in prompt (first time only).
7. Done — check your Google Sheet for the new row and Google Drive for the uploaded file.

---

## Project structure

```
job-application-tracker-extension/
├── manifest.json    — Extension config, OAuth scopes, permissions
├── popup.html       — Popup UI markup
├── popup.js         — Popup logic: scrape → form → send to background
├── content.js       — Injected into job pages to scrape data
├── background.js    — Service worker: Auth, Drive upload, Sheets append
├── styles.css       — Popup styling
└── README.md        — This file
```

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Authentication failed" | Make sure the OAuth Client ID in `manifest.json` matches your Google Cloud project and your Google account is a Test User on the OAuth consent screen. |
| "Sheets append failed (403)" | Confirm the Google Sheets API is enabled in your Cloud project. |
| "Drive upload failed (403)" | Confirm the Google Drive API is enabled in your Cloud project. |
| Fields are blank or wrong | The page may use dynamic rendering. Wait for it to fully load, then click the extension. You can always edit the fields manually. |
| Extension ID changed | This happens if you delete and re-add the unpacked extension. Update the Extension ID in your Google Cloud OAuth client. |
| Cannot run on this page | The extension cannot inject scripts into `chrome://` or browser-internal pages. Open a real job posting URL first. |

---

## Contributing

Pull requests welcome. Please keep the code vanilla JS / no build step so it stays easy to load as an unpacked extension.

---

## License

MIT

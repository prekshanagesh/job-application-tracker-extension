/**
 * background.js  (Manifest V3 service worker)
 *
 * Handles:
 *  1. Google OAuth via chrome.identity.getAuthToken
 *  2. Resume upload to Google Drive
 *  3. New row append to Google Sheets
 */

// ── Constants — edit these before using the extension ──────────────────────

const SPREADSHEET_ID = "YOUR_GOOGLE_SHEET_ID_HERE";
const SHEET_NAME = "Sheet1";

// ── Message listener ────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === "saveApplication") {
    handleSaveApplication(message.payload)
      .then((result) => sendResponse({ success: true, data: result }))
      .catch((err) => sendResponse({ success: false, error: err.message }));

    // Return true keeps the message channel open for the async response.
    return true;
  }
});

// ── Core workflow ────────────────────────────────────────────────────────────

async function handleSaveApplication(payload) {
  const {
    dateApplied,
    company,
    jobTitle,
    jobDescription,
    jobUrl,
    resumeName,
    resumeBase64,
    resumeMimeType,
  } = payload;

  // 1. Authenticate
  const token = await getAuthToken();

  // 2. Upload resume to Google Drive
  const { fileId, webViewLink } = await uploadResumeToDrive(
    token,
    resumeName,
    resumeBase64,
    resumeMimeType
  );

  // 3. Append row to Google Sheets
  await appendRowToSheet(token, [
    dateApplied,
    company,
    jobTitle,
    jobDescription,
    jobUrl,
    resumeName,
    webViewLink,
    "Applied",
    "", // Notes — blank
  ]);

  return { fileId, webViewLink };
}

// ── Google OAuth ─────────────────────────────────────────────────────────────

function getAuthToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      if (chrome.runtime.lastError) {
        reject(
          new Error(
            "Authentication failed: " + chrome.runtime.lastError.message
          )
        );
      } else if (!token) {
        reject(new Error("Authentication failed: no token returned."));
      } else {
        resolve(token);
      }
    });
  });
}

// ── Google Drive upload ───────────────────────────────────────────────────────

async function uploadResumeToDrive(token, fileName, base64Data, mimeType) {
  // Decode base64 to binary so we can send the raw file bytes.
  const binaryString = atob(base64Data);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  const fileBlob = new Blob([bytes], { type: mimeType });

  // Build multipart body: metadata part + file part.
  const boundary = "job_tracker_boundary_" + Date.now();
  const metadataJson = JSON.stringify({ name: fileName });

  // Assemble multipart body manually — FormData doesn't let us set the
  // Content-Type of the JSON metadata part to application/json precisely.
  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadataJson}\r\n`;

  const filePart =
    `--${boundary}\r\n` + `Content-Type: ${mimeType}\r\n\r\n`;

  const closingBoundary = `\r\n--${boundary}--`;

  // Combine text parts and binary file blob into one Blob.
  const body = new Blob([metadataPart, filePart, fileBlob, closingBoundary], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const response = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Drive upload failed (${response.status}): ${errText}`);
  }

  const data = await response.json();

  if (!data.id) {
    throw new Error("Drive upload succeeded but no file ID was returned.");
  }

  // Make the file readable by anyone with the link so the Sheet link is useful.
  await setDriveFilePublic(token, data.id);

  return {
    fileId: data.id,
    webViewLink:
      data.webViewLink ||
      `https://drive.google.com/file/d/${data.id}/view`,
  };
}

/** Give "anyone with the link" read access so the Drive link is shareable. */
async function setDriveFilePublic(token, fileId) {
  const response = await fetch(
    `https://www.googleapis.com/drive/v3/files/${fileId}/permissions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ role: "reader", type: "anyone" }),
    }
  );

  // Non-fatal — we still have the file even if sharing fails.
  if (!response.ok) {
    console.warn(
      "Could not set Drive file as public. The link may require sign-in to view."
    );
  }
}

// ── Google Sheets append ──────────────────────────────────────────────────────

async function appendRowToSheet(token, values) {
  const range = encodeURIComponent(`${SHEET_NAME}!A:I`);
  const url =
    `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}` +
    `/values/${range}:append?valueInputOption=USER_ENTERED`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: [values] }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Sheets append failed (${response.status}): ${errText}`);
  }
}

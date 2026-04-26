/**
 * popup.js
 * Runs in the extension popup.
 *
 * Flow:
 *  1. On load → inject content.js into the active tab and populate form.
 *  2. User drops or pastes their resume onto the drop zone (no file dialog).
 *  3. On "Save Application" → encode file as base64, send to background.js.
 *  4. Show success or error feedback.
 *
 * Why drag-and-drop + paste instead of a file picker?
 * ANY OS file dialog (including showOpenFilePicker) causes Chrome to close the
 * extension popup the instant it opens. Drag-and-drop and clipboard paste
 * never open an OS dialog, so the popup stays alive.
 *
 * How to attach a resume:
 *   Mac  — select file in Finder → Cmd+C, click drop zone, Cmd+V
 *   Win  — select file in Explorer → Ctrl+C, click drop zone, Ctrl+V
 *   Both — drag the file from Finder / Explorer onto the drop zone
 */

// ── DOM references ────────────────────────────────────────────────────────────

const loadingEl       = document.getElementById("loading");
const errorBanner     = document.getElementById("error-banner");
const errorText       = document.getElementById("error-text");
const savingOverlay   = document.getElementById("saving-overlay");
const savingStep      = document.getElementById("saving-step");
const formEl          = document.getElementById("form");
const successMsg      = document.getElementById("success-msg");
const driveLinkEl     = document.getElementById("drive-link");
const trackAnotherBtn = document.getElementById("track-another-btn");

const dateAppliedHidden  = document.getElementById("date-applied");
const dateAppliedDisplay = document.getElementById("date-applied-display");
const companyInput       = document.getElementById("company");
const jobTitleInput      = document.getElementById("job-title");
const jobUrlInput        = document.getElementById("job-url");
const jobDescInput       = document.getElementById("job-description");
const dropZone           = document.getElementById("drop-zone");
const fileNameEl         = document.getElementById("file-name");
const saveBtn            = document.getElementById("save-btn");

// ── Module-level file storage ─────────────────────────────────────────────────
// showOpenFilePicker() returns a File object we hold here between the pick
// event and the save button click.

let selectedFile = null;

// ── Initialise on load ────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", init);

async function init() {
  showLoading();
  clearError();
  selectedFile = null;
  fileNameEl.textContent = "No file selected";
  fileNameEl.classList.remove("selected");
  dropZone.classList.remove("drop-active");

  try {
    const tab = await getActiveTab();
    validateTab(tab);

    const [result] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });

    if (!result || !result.result) {
      throw new Error(
        "Could not read job details from this page. Try refreshing the job posting tab and clicking the extension icon again."
      );
    }

    populateForm(result.result);
    showForm();
  } catch (err) {
    showError(err.message);
  }
}

// ── Drag-and-drop ─────────────────────────────────────────────────────────────

dropZone.addEventListener("dragenter", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", (e) => {
  // Only remove if we're truly leaving the zone (not entering a child element)
  if (!dropZone.contains(e.relatedTarget)) {
    dropZone.classList.remove("drag-over");
  }
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  acceptFile(file, "drop");
});

// ── Clipboard paste ───────────────────────────────────────────────────────────
// User workflow: copy file in Finder/Explorer (Cmd+C / Ctrl+C),
// click the drop zone so it has focus, then paste (Cmd+V / Ctrl+V).

dropZone.addEventListener("paste", (e) => {
  e.preventDefault();
  const file = e.clipboardData.files[0];
  acceptFile(file, "paste");
});

// Also listen on the document in case focus is elsewhere in the form
document.addEventListener("paste", (e) => {
  const file = e.clipboardData && e.clipboardData.files[0];
  if (file) {
    e.preventDefault();
    acceptFile(file, "paste");
  }
});

// ── File validation & storage ─────────────────────────────────────────────────

function acceptFile(file, source) {
  if (!file) {
    if (source === "paste") showError("No file found in clipboard. Copy the file first (Cmd+C), then paste.");
    return;
  }
  const ext = file.name.split(".").pop().toLowerCase();
  if (!["pdf", "doc", "docx"].includes(ext)) {
    showError(`Unsupported file type ".${ext}". Please use a .pdf, .doc, or .docx file.`);
    return;
  }
  clearError();
  selectedFile = file;
  fileNameEl.textContent = `📎 ${file.name}`;
  fileNameEl.classList.add("selected");
  dropZone.classList.add("drop-active");
}

// ── Save handler ──────────────────────────────────────────────────────────────

saveBtn.addEventListener("click", async () => {
  clearError();

  if (!selectedFile) {
    showError("Please choose a resume file before saving.");
    return;
  }

  let resumeBase64;
  try {
    resumeBase64 = await readFileAsBase64(selectedFile);
  } catch (err) {
    showError(err.message);
    return;
  }

  const payload = {
    dateApplied:    dateAppliedHidden.value.trim(),
    company:        companyInput.value.trim(),
    jobTitle:       jobTitleInput.value.trim(),
    jobDescription: jobDescInput.value.trim(),
    jobUrl:         jobUrlInput.value.trim(),
    resumeName:     selectedFile.name,
    resumeMimeType: selectedFile.type || "application/octet-stream",
    resumeBase64,
  };

  showSaving();

  const steps = [
    "Authenticating with Google…",
    "Uploading resume to Google Drive…",
    "Saving row to Google Sheets…",
  ];
  let stepIdx = 0;
  savingStep.textContent = steps[0];
  const stepInterval = setInterval(() => {
    stepIdx = Math.min(stepIdx + 1, steps.length - 1);
    savingStep.textContent = steps[stepIdx];
  }, 2500);

  chrome.runtime.sendMessage({ action: "saveApplication", payload }, (response) => {
    clearInterval(stepInterval);

    if (chrome.runtime.lastError) {
      hideSaving();
      showError("Extension error: " + chrome.runtime.lastError.message);
      return;
    }

    if (!response || !response.success) {
      hideSaving();
      showError(response?.error || "An unknown error occurred. Please try again.");
      return;
    }

    hideSaving();
    showSuccess(response.data.webViewLink);
  });
});

// ── "Track Another" resets and re-scrapes ─────────────────────────────────────

trackAnotherBtn.addEventListener("click", () => {
  successMsg.classList.remove("visible");
  init();
});

// ── UI state helpers ──────────────────────────────────────────────────────────

function showLoading() {
  loadingEl.style.display = "flex";
  formEl.classList.remove("visible");
  savingOverlay.classList.remove("visible");
  successMsg.classList.remove("visible");
}

function showForm() {
  loadingEl.style.display = "none";
  formEl.classList.add("visible");
}

function showSaving() {
  saveBtn.disabled = true;
  formEl.classList.remove("visible");
  savingOverlay.classList.add("visible");
}

function hideSaving() {
  saveBtn.disabled = false;
  savingOverlay.classList.remove("visible");
  formEl.classList.add("visible");
}

function showSuccess(driveLink) {
  formEl.classList.remove("visible");
  savingOverlay.classList.remove("visible");
  driveLinkEl.href = driveLink;
  successMsg.classList.add("visible");
}

function showError(message) {
  loadingEl.style.display = "none";
  errorText.textContent = message;
  errorBanner.classList.add("visible");
  if (!formEl.classList.contains("visible")) {
    formEl.classList.add("visible");
  }
}

function clearError() {
  errorBanner.classList.remove("visible");
  errorText.textContent = "";
}

// ── Data helpers ──────────────────────────────────────────────────────────────

function populateForm(data) {
  const today = new Date().toISOString().split("T")[0];
  dateAppliedHidden.value        = data.dateApplied || today;
  dateAppliedDisplay.textContent = dateAppliedHidden.value;
  companyInput.value             = data.company      || "";
  jobTitleInput.value            = data.jobTitle     || "";
  jobUrlInput.value              = data.jobUrl       || "";
  jobDescInput.value             = data.jobDescription || "";
}

/** Return the currently active tab in the window that owns this popup. */
function getActiveTab() {
  return new Promise((resolve, reject) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (!tabs || tabs.length === 0) {
        reject(new Error("No active tab found."));
      } else {
        resolve(tabs[0]);
      }
    });
  });
}

/** Throw a user-friendly error for pages where content scripts can't run. */
function validateTab(tab) {
  const url = tab.url || "";
  const blocked = ["chrome://", "chrome-extension://", "edge://", "about:", "data:"];
  for (const prefix of blocked) {
    if (url.startsWith(prefix)) {
      throw new Error(
        "This extension cannot run on browser internal pages. " +
        "Navigate to a job posting and click the extension icon again."
      );
    }
  }
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    throw new Error(
      "Please navigate to a job posting website (http/https) and try again."
    );
  }
}

/** Read a File and return its contents as a base64 string (no data-URL prefix). */
function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(new Error("Failed to read the resume file."));
    reader.readAsDataURL(file);
  });
}

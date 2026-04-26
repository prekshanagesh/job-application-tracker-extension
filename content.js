/**
 * content.js
 * Injected into the active job posting tab to scrape job details.
 * Returns: { dateApplied, company, jobTitle, jobDescription, jobUrl }
 *
 * Strategy:
 *  1. Try site-specific selectors for the most common job boards.
 *  2. Fall back to generic CSS selectors.
 *  3. Final fallback: page title / body text.
 */

(function () {

  const hostname = window.location.hostname;

  // ── Utility: return trimmed innerText of the first matching selector ────────

  function getText(...selectors) {
    for (const sel of selectors) {
      try {
        const el = document.querySelector(sel);
        if (el) {
          const text = (el.innerText || el.textContent || "").trim();
          if (text) return text;
        }
      } catch (_) {
        // skip invalid selector
      }
    }
    return "";
  }

  /**
   * Iterate all elements with a class attribute and return the text of the
   * first element whose class list contains any of the given keywords
   * AND whose text length is within [minLen, maxLen].
   *
   * minLen/maxLen guard against matching tiny labels or giant page-wide containers.
   */
  function getTextByClass(keywords, minLen = 1, maxLen = 50000) {
    const all = document.querySelectorAll("[class]");
    for (const el of all) {
      const cls = (el.className && typeof el.className === "string")
        ? el.className.toLowerCase()
        : "";
      for (const kw of keywords) {
        if (cls.includes(kw)) {
          const text = (el.innerText || el.textContent || "").trim();
          if (text.length >= minLen && text.length <= maxLen) {
            return text;
          }
        }
      }
    }
    return "";
  }

  // ── Date & URL ────────────────────────────────────────────────────────────

  const dateApplied = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  const jobUrl = window.location.href;

  // ── Job Title ─────────────────────────────────────────────────────────────

  let jobTitle = "";

  if (hostname.includes("linkedin.com")) {
    jobTitle = getText(
      ".job-details-jobs-unified-top-card__job-title h1",
      ".jobs-unified-top-card__job-title h1",
      ".t-24.t-bold.inline",
      ".topcard__title",
      "h1"
    );
  } else if (hostname.includes("indeed.com")) {
    jobTitle = getText(
      '[data-testid="jobsearch-JobInfoHeader-title"]',
      "h1.jobsearch-JobInfoHeader-title",
      "h1"
    );
  } else if (hostname.includes("greenhouse.io") || hostname.includes("boards.greenhouse.io")) {
    jobTitle = getText(".app-title", "h1.app-title", "h1");
  } else if (hostname.includes("lever.co")) {
    jobTitle = getText(".posting-headline h2", "h2", "h1");
  } else if (hostname.includes("workday.com")) {
    jobTitle = getText(
      '[data-automation-id="jobPostingHeader"]',
      "h2",
      "h1"
    );
  } else if (hostname.includes("glassdoor.com")) {
    jobTitle = getText(
      '[data-test="jobTitle"]',
      ".job-title",
      "h1"
    );
  } else if (hostname.includes("ziprecruiter.com")) {
    jobTitle = getText(".job_title", "h1");
  }

  // Generic fallback
  if (!jobTitle) {
    jobTitle = getText(
      '[class*="job-title"]',
      '[class*="jobtitle"]',
      '[class*="position-title"]',
      '[class*="posting-title"]',
      '[data-testid*="title"]',
      "[itemprop='title']",
      "h1"
    );
  }

  if (!jobTitle) jobTitle = document.title;

  // ── Company ───────────────────────────────────────────────────────────────

  let company = "";

  if (hostname.includes("linkedin.com")) {
    company = getText(
      ".job-details-jobs-unified-top-card__company-name a",
      ".job-details-jobs-unified-top-card__company-name",
      ".jobs-unified-top-card__company-name a",
      ".topcard__org-name-link"
    );
  } else if (hostname.includes("indeed.com")) {
    company = getText(
      '[data-testid="inlineHeader-companyName"] span',
      '[data-testid="inlineHeader-companyName"]',
      ".jobsearch-InlineCompanyRating-companyHeader",
      '[data-testid="jobsearch-CompanyInfoHeader"]'
    );
  } else if (hostname.includes("greenhouse.io") || hostname.includes("boards.greenhouse.io")) {
    company = getText(
      ".company-name",
      '[class*="company"]'
    );
  } else if (hostname.includes("lever.co")) {
    // Lever puts the company name in the logo alt text
    const logoImg = document.querySelector(".main-header-logo img, .logo img");
    if (logoImg && logoImg.alt) company = logoImg.alt.trim();
    if (!company) company = getText('[class*="company"]', '[class*="org"]');
  } else if (hostname.includes("workday.com")) {
    company = getText(
      '[data-automation-id="jobPostingCompany"]',
      '[class*="company"]'
    );
  } else if (hostname.includes("glassdoor.com")) {
    company = getText(
      '[data-test="employerName"]',
      ".employer-name"
    );
  }

  // Generic CSS selector fallback (company names are short — cap at 100 chars)
  if (!company) {
    company = getText(
      '[class*="company-name"]',
      '[class*="companyname"]',
      '[class*="employer-name"]',
      '[data-testid*="company"]',
      "[itemprop='hiringOrganization'] [itemprop='name']",
      "[itemprop='name']"
    );
  }

  // Class-keyword fallback — only accept short text so we don't grab paragraphs
  if (!company) {
    company = getTextByClass(["company-name", "company", "employer"], 1, 100);
  }

  // ── Job Description ───────────────────────────────────────────────────────

  let jobDescription = "";

  if (hostname.includes("linkedin.com")) {
    jobDescription = getText(
      "#job-details",
      ".jobs-description__content .jobs-box__html-content",
      ".jobs-description-content__text",
      ".description__text"
    );
  } else if (hostname.includes("indeed.com")) {
    jobDescription = getText(
      "#jobDescriptionText",
      '[data-testid="jobsearch-JobComponent-description"]',
      ".jobsearch-jobDescriptionText"
    );
  } else if (hostname.includes("greenhouse.io") || hostname.includes("boards.greenhouse.io")) {
    jobDescription = getText(
      "#content",
      ".job-post .content",
      ".job-description",
      "section.job-description"
    );
  } else if (hostname.includes("lever.co")) {
    jobDescription = getText(
      ".posting-description",
      ".posting-content section"
    );
  } else if (hostname.includes("workday.com")) {
    jobDescription = getText(
      '[data-automation-id="jobPostingDescription"]',
      '[data-automation-id="job-requisition-description"]'
    );
  } else if (hostname.includes("glassdoor.com")) {
    jobDescription = getText(
      '[data-test="jobDescriptionContent"]',
      ".jobDescriptionContent"
    );
  }

  // Generic CSS selector fallback
  if (!jobDescription) {
    jobDescription = getText(
      '[class*="job-description"]',
      '[class*="jobdescription"]',
      '[class*="job-details"]',
      '[class*="jobdetails"]',
      '[class*="description-content"]',
      '[class*="posting-description"]',
      '[data-testid*="description"]'
    );
  }

  // Class-keyword fallback — require at least 200 chars so we skip labels/headings
  if (!jobDescription) {
    jobDescription = getTextByClass(["description", "details", "posting"], 200, 50000);
  }

  // Final fallback: first 5000 chars of body text
  if (!jobDescription) {
    jobDescription = document.body.innerText.slice(0, 5000).trim();
  }

  // Truncate very long descriptions so the textarea stays usable
  if (jobDescription.length > 3000) {
    jobDescription = jobDescription.slice(0, 3000) + "…";
  }

  // ── Return ────────────────────────────────────────────────────────────────

  return { dateApplied, company, jobTitle, jobDescription, jobUrl };

})();

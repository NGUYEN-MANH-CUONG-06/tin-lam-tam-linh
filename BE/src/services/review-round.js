const { editorialContentHash } = require("./editorial-content-hash");

// Logs arrive newest first. Saving a draft does not close a review round.
function isPreviousRound(logs, feedback) {
  for (const event of logs) {
    if (event === feedback) break;
    if (event.target_id === feedback.target_id &&
        ["CONTENT_CREATED", "CONTENT_EDITED"].includes(event.action) &&
        event.details?.editorialStatus === "IN_REVIEW") return true;
  }
  return false;
}

function prayerRevisionHash(row) {
  const clean = value => String(value ?? "").normalize("NFC").replace(/\s+/gu, " ").trim();
  const fields = {};
  for (const key of ["title","category","region","ritual_id","language_style","content","source"]) {
    fields[key] = clean(row[key]);
  }
  fields.locator = clean(row.editorial_metadata?.sourceLocator);
  return editorialContentHash(fields);
}
module.exports = { isPreviousRound, prayerRevisionHash };

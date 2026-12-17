const { isPreviousRound, prayerRevisionHash } = require("./review-round");
const ApiError = require("../utils/api-error");
function baseline(logs, row) {
  const request = logs.find(x => ["CONTENT_CHANGES_REQUESTED","CONTENT_APPROVAL_REVOKED"].includes(x.action));
  if (!request || request.action !== "CONTENT_CHANGES_REQUESTED" || isPreviousRound(logs, request)) return null;
  const prior = logs.slice(0,logs.indexOf(request));
  const carried = prior.find(x => x.action === "CONTENT_EDITED" && x.details?.returnedPrayerHash);
  let hash = request.details?.prayerRevisionHashV1 || carried?.details.returnedPrayerHash;
  if (!hash && !prior.length && row.updated_at && request.details?.after?.updated_at === new Date(row.updated_at).toJSON()) {
    hash = prayerRevisionHash(row);
  }
  return { hash: hash || null };
}
async function checkRevision(tx, before, data, submit, explain, note) {
  const logs = await tx.admin_audit_logs.findMany({
    where: { target_type: "prayers", target_id: before.id,
      action: { in: ["CONTENT_CREATED","CONTENT_EDITED","CONTENT_CHANGES_REQUESTED","CONTENT_APPROVAL_REVOKED"] } },
    orderBy: { created_at:"desc" }, select: { action:true, details:true }
  });
  const base = baseline(logs,before);
  if (!base) return {};
  if (!submit) return base.hash ? { returnedPrayerHash:base.hash } : {};
  if (base.hash && prayerRevisionHash({...before,...data}) !== base.hash) return { revisionMode:"changed" };
  if (!explain || typeof note !== "string" || note.trim().length < 8 || note.trim().length > 500)
    throw new ApiError(422, "Hãy kiểm tra lại bài hoặc xác nhận giải trình trong ghi chú gửi duyệt.");
  return { revisionMode: base.hash ? "unchanged" : "unknown" };
}
module.exports = { baseline, checkRevision };

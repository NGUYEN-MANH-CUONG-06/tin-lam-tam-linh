import type { ContentMetadata } from "../data/contentMetadata";

interface ContentProvenanceProps {
  metadata: ContentMetadata;
}

export function ContentProvenance({
  metadata,
}: ContentProvenanceProps) {
  if (metadata.editorialStatus !== "published") return null;
  const kind = metadata.contentKind === "folk" ? "Tư liệu dân gian"
    : metadata.contentKind === "ai-generated" ? "Nội dung do AI tạo" : "Nội dung biên tập";
  return (
    <details className="content-provenance">
      <summary>Nguồn và thẩm định</summary>
      <p>{kind} · Đang phát hành</p>
      {metadata.contentAuthor && <p>Biên soạn · {metadata.contentAuthor}</p>}
      {metadata.contentRightsBasis && <p>Căn cứ quyền sử dụng · {metadata.contentRightsBasis}</p>}
      {metadata.reviewedBy && <p>Người duyệt · {metadata.reviewedBy}</p>}
      {metadata.reviewedOn && <p>Ngày duyệt · {metadata.reviewedOn}</p>}
      {metadata.sources?.map(source => (
        <p key={source.id}>{[source.title, source.authorOrOrganization, source.locator].filter(Boolean).join(" · ")}</p>
      ))}
    </details>
  );
}

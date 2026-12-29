export type EditorialStatus =
  | "draft"
  | "in-review"
  | "approved"
  | "published"
  | "hidden"
  | "revoked";

export interface ContentSource {
  id: string;
  title: string;
  authorOrOrganization?: string;
  authorLabel?: string;
  url?: string;
  bibliographicReference?: string;
  locator?: string;
  accessedOn?: string;
}

export interface ContentMetadata {
  contentKind: "editorial" | "folk" | "ai-generated";
  editorialStatus: EditorialStatus;
  contentType?: "GROUP_AUTHORED" | "FACT" | "LEGEND" | "QUOTATION";
  contentAuthor?: string;
  contentRightsBasis?: string;
  scope?: string;
  originCommunity?: string;

  sources: ContentSource[];
  imageSource?: string;
  imageCredit?: string;
  imageRightsBasis?: string;

  // Tách việc kiểm chứng câu trích dẫn
  // khỏi việc duyệt lời diễn giải.
  quotationVerified: boolean;

  // Chỉ xác nhận quyền sử dụng khi hồ sơ quyền đã được đối chiếu.
  usageRights?: {
    status: "confirmed" | "public-domain" | "group-authored" | "permission-required" | "unknown";
    note: string;
  };

  reviewedBy?: string;
  reviewedOn?: string;
  editorialNote?: string;
}


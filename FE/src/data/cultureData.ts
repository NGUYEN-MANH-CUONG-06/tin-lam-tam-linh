import type { ContentMetadata } from "./contentMetadata";

export type RegionKey = "Bắc Bộ" | "Trung Bộ" | "Nam Bộ";

export type CultureCategoryKey =
  | "Không gian tín ngưỡng"
  | "Điển tích xưa"
  | "Lễ hội truyền thống"
  | "Phong tục & Nghi lễ"
  | "Sinh hoạt văn hóa";

export interface PracticalCard {
  title: string;
  desc: string;
}

export interface ArticleSection {
  id: string;
  title: string;
  paragraphs: string[];
  quote?: string;
  practicalCards?: PracticalCard[];
}

export interface CultureSource {
  title: string;
  author: string;
  sourceType:
    | "Tác phẩm kinh điển"
    | "Di sản Quốc gia / UNESCO"
    | "Khảo cứu học thuật"
    | "Thông tin cơ quan / đơn vị"
    | "Tư liệu tham khảo";
  annotation: string;
}

export interface CultureArticle {
  id: string;
  title: string;
  subtitle: string;
  region: string;
  category: string;
  image: string;
  caption: string;
  readingTime: string;
  excerpt: string;
  sections: ArticleSection[];
  editorialNote: string;
  sources: CultureSource[];
  metadata?: ContentMetadata;
  audioRecordingIds?: string[];
}


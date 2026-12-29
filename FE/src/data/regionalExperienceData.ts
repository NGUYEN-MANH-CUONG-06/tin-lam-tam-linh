import type { RemoteContentItem } from "./contentService";

export type RegionalExperienceKind =
  | "chau-van"
  | "sea-prayer"
  | "southern-culture";

export type RegionalIconKey =
  | "landmark"
  | "waves"
  | "compass"
  | "music"
  | "heart"
  | "anchor"
  | "sparkles"
  | "flame";

export interface ChauVanVerse {
  id: string;
  deity: string;
  domain: string;
  tempo: string;
  lyrics: string[];
  meaning: string;
  sourceNote: string;
}

export interface ChauVanEnsembleFact {
  id: string;
  title: string;
  eyebrow: string;
  description: string;
  meta: string;
  image?: string;
  imageAlt?: string;
  imageCredit?: string;
}

export interface SeaPrayerIntent {
  id: string;
  title: string;
  tagline: string;
  icon: RegionalIconKey;
}

export interface SouthernHighlight {
  id: string;
  title: string;
  description: string;
  badge: string;
  icon: RegionalIconKey;
  image?: string;
  imageAlt?: string;
  imageCredit?: string;
  location?: string;
}

export interface SouthernCultureFact {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  meta: string;
}

export interface SouthernFolkVerse {
  id: string;
  title: string;
  region: string;
  lines: string[];
  meaning: string;
  sourceNote: string;
}

export interface RegionalReflectionPrompt {
  title: string;
  body: string;
}

export interface RegionalCrossLink {
  kind: RegionalExperienceKind;
  regionLabel: string;
  title: string;
  description: string;
  icon: RegionalIconKey;
}

export interface RegionalConfig {
  kind: RegionalExperienceKind;
  regionLabel: "Bắc Bộ" | "Trung Bộ" | "Nam Bộ";
  breadcrumbLabel: string;
  badgeLabel: string;
  wishCategory: string;
  title: string;
  subtitle: string;
  quote: string;
  intro: string;
  heroImage: string;
  heroAlt: string;
  heroCaption: string;
  heroCredit: string;
  secondaryImage?: string;
  audioTitleIdle: string;
  audioTitlePlaying: string;
  audioSubtitle: string;
  audioStatusIdle: string;
  audioStatusPlaying: string;
  audioNote: string;
  stageEyebrow: string;
  stageTitle: string;
  stageSubtitle: string;
  reflectionPrompts: RegionalReflectionPrompt[];
  journalPlaceholder: string;
}

export const CHAU_VAN_SOURCE_NOTE =
  "Đoạn lời trích minh họa theo thi pháp hát văn dân gian Bắc Bộ, biên soạn phục vụ tìm hiểu văn hóa.";

export const REGIONAL_CONFIGS: Record<RegionalExperienceKind, RegionalConfig> = {
  "chau-van": {
    kind: "chau-van",
    regionLabel: "Bắc Bộ",
    breadcrumbLabel: "Hát chầu văn",
    badgeLabel: "Bắc Bộ · Di sản UNESCO 2016",
    wishCategory: "Cảm nhận Chầu Văn",
    title: "Một nhịp chầu văn thật chậm",
    subtitle:
      "Lời ca diễn xướng, cung đàn nguyệt thong dong và không gian văn hóa thờ Mẫu Bắc Bộ",
    quote:
      "“Đàn nguyệt dạo năm cung ngân giữa điện — Lời văn xưa kể chuyện nghĩa non sông.”",
    intro:
      "Hát chầu văn (hát văn) là nghệ thuật diễn xướng âm nhạc gắn với Thực hành Tín ngưỡng thờ Mẫu Tam phủ của người Việt — được UNESCO ghi danh là Di sản văn hóa phi vật thể đại diện của nhân loại năm 2016. Trong hồ sơ di sản gọi tên Tam phủ (Thiên, Nhạc, Thoải), còn trong sinh hoạt dân gian thường kết hợp cả Địa phủ nên vẫn quen gọi Tứ phủ. Từng nhịp phách, tiếng đàn nguyệt và lời thơ lục bát giúp người nghe lắng lại và hướng về cội nguồn.",
    heroImage: "/images/hau_dong_chau_van.jpg",
    heroAlt: "Thực hành diễn xướng Chầu văn và Tín ngưỡng thờ Mẫu Tam phủ",
    heroCaption:
      "Không gian diễn xướng Chầu văn cùng cung văn đàn nguyệt, trống chầu",
    heroCredit: "Đền Mẫu Đông Cuông · Tư liệu Wikimedia CC BY-SA 4.0",
    secondaryImage: "/images/phu_tay_ho.jpg",
    audioTitleIdle: "Bật nhịp phách & chuông mô phỏng",
    audioTitlePlaying: "Đang phát nhịp phách & chuông mô phỏng",
    audioSubtitle:
      "Thanh âm mô phỏng gõ phách mộc và chuông đồng trầm giúp giữ nhịp đọc chậm, thư giãn",
    audioStatusIdle: "Tĩnh lặng",
    audioStatusPlaying: "Đang giữ nhịp",
    audioNote:
      "Bản thu nghệ nhân đang được hoàn thiện quyền sử dụng; hiện dùng nhịp phách và chuông mô phỏng để giữ nhịp đọc.",
    stageEyebrow: "Chiếu nhạc cụ 3D tương tác",
    stageTitle: "Đàn nguyệt, trống chầu, phách tre & cảnh đồng",
    stageSubtitle:
      "Chạm trực tiếp vào từng nhạc cụ trên chiếu 3D hoặc bấm bảng phím bên dưới để gảy 5 cung ngũ cung và nghe thử 4 làn điệu chầu văn",
    reflectionPrompts: [
      {
        title: "Uống nước nhớ nguồn",
        body: "Trân trọng công đức tiền nhân, các nhân vật lịch sử và những giá trị đạo lý được truyền lại qua lời ca.",
      },
      {
        title: "Lắng nhịp tâm trí",
        body: "Thả chậm hơi thở theo tiết tấu phách tre và tiếng đàn trầm ấm, tạm gác những vội vã thường ngày.",
      },
      {
        title: "Gìn giữ hồn di sản",
        body: "Nhìn nhận tín ngưỡng thờ Mẫu dưới góc độ văn hóa, nghệ thuật trình diễn và sự gắn kết cộng đồng.",
      },
    ],
    journalPlaceholder:
      "Một hình ảnh, một câu văn ca hay một cảm xúc an yên bạn muốn ghi lại hôm nay…",
  },
  "sea-prayer": {
    kind: "sea-prayer",
    regionLabel: "Trung Bộ",
    breadcrumbLabel: "Tín ngưỡng biển miền Trung",
    badgeLabel: "Trung Bộ · Lễ hội Cầu Ngư",
    wishCategory: "Lời cầu bình an ra biển",
    title: "Gửi lời cầu bình an ra biển",
    subtitle:
      "Một khoảng dừng lấy cảm hứng từ đời sống vạn chài miền Trung duyên hải",
    quote:
      "“Biển rộng trời cao ơn trời bể — Sóng yên gió lặng khách bình an.”",
    intro:
      "Dải đất miền Trung gắn bó mật thiết với biển cả, nắng gió và những chuyến vươn khơi. Tín ngưỡng thờ Cá Ông (Nam Hải Đại Tướng Quân) cùng Lễ hội Cầu Ngư là nét sinh hoạt cộng đồng giàu tính nhân văn, gửi gắm lòng tri ân thiên nhiên và tinh thần tương trợ của người dân vùng biển.",
    heroImage: "/images/cau_ngu.jpg",
    heroAlt:
      "Tranh minh họa lễ rước thuyền trong Lễ hội Cầu Ngư duyên hải miền Trung",
    heroCaption:
      "Lễ rước thuyền Cầu Ngư và không gian sinh hoạt cộng đồng duyên hải miền Trung",
    heroCredit:
      "Minh họa văn hóa biển miền Trung · Bộ sưu tập Tín Lắm Tâm Linh",
    audioTitleIdle: "Bật thanh âm sóng biển mô phỏng",
    audioTitlePlaying: "Đang phát thanh âm sóng biển mô phỏng",
    audioSubtitle:
      "Tiếng sóng dâng rút dịu nhẹ mô phỏng bằng âm học giúp thư giãn và thả lỏng nhịp thở",
    audioStatusIdle: "Tĩnh lặng",
    audioStatusPlaying: "Đang ngân sóng",
    audioNote:
      "Thanh âm sóng biển mô phỏng nhẹ nhàng để hỗ trợ tự suy ngẫm, có thể bật hoặc tắt bất kỳ lúc nào.",
    stageEyebrow: "Không gian biển 3D tương tác",
    stageTitle: "Biển khơi duyên hải, thuyền vạn chài & hoa đăng bình an",
    stageSubtitle:
      "Chuyển đổi Bình minh · Ban ngày · Hoàng hôn, ngắm cận cảnh thuyền vạn chài – thuyền thúng và thả hoa đăng sen mang lời chúc lành ra khơi",
    reflectionPrompts: [
      {
        title: "Biết ơn biển mẹ",
        body: "Trân quý nguồn sống tự nhiên và giữ thái độ gìn giữ, tôn trọng môi trường biển đảo.",
      },
      {
        title: "Nghĩa tình đùm bọc",
        body: "Tưởng nhớ sự bền bỉ, tương thân tương ái của những cộng đồng vạn chài miền Trung.",
      },
      {
        title: "Tĩnh tâm vững vàng",
        body: "Gửi đi những bồn chồn thường nhật, giữ lại sự bình tĩnh và bao dung trong lòng.",
      },
    ],
    journalPlaceholder:
      "Một lời chúc lành gửi đến người thân, chuyến đi xa hay chính mình hôm nay…",
  },
  "southern-culture": {
    kind: "southern-culture",
    regionLabel: "Nam Bộ",
    breadcrumbLabel: "Văn hóa Nam Bộ",
    badgeLabel: "Nam Bộ · Miền sông nước",
    wishCategory: "Cảm nhận văn hóa Nam Bộ",
    title: "Dòng sông kể chuyện nhà",
    subtitle:
      "Khám phá nếp sống rộng rãi, nghĩa tình của miền sông nước Cửu Long",
    quote:
      "“Gió đưa bông sậy về trời — Người thương ở lại trọn đời nhớ ơn.”",
    intro:
      "Nhịp sống nương theo con nước lớn ròng đã bồi đắp tính cách hào sảng, đôn hậu và trọng nghĩa tình của người Nam Bộ. Từ lễ vía Bà Chúa Xứ Núi Sam, đêm hoa đăng bến Ninh Kiều đến lễ hội Ok Om Bok của đồng bào Khmer, đất phù sa phương Nam luôn mở lòng giao hòa đa văn hóa.",
    heroImage: "/images/hoa_dang_ninh_kieu.jpg",
    heroAlt: "Không gian bến Ninh Kiều bên dòng sông Hậu, Cần Thơ",
    heroCaption:
      "Bến Ninh Kiều bên dòng sông Hậu — nét đẹp nghĩa tình đất phương Nam",
    heroCredit: "Bến Ninh Kiều, Cần Thơ · Tư liệu Wikimedia Public domain",
    audioTitleIdle: "Bật thanh âm sông nước mô phỏng",
    audioTitlePlaying: "Đang phát thanh âm sông nước mô phỏng",
    audioSubtitle:
      "Âm thanh mặt nước dập dềnh dịu êm gợi không khí khúc sông quê thanh bình",
    audioStatusIdle: "Tĩnh lặng",
    audioStatusPlaying: "Đang ngân nước",
    audioNote:
      "Thanh âm sông nước mô phỏng nhẹ nhàng giúp bạn đọc chậm và giữ nhịp thở thư thái.",
    stageEyebrow: "Không gian mô phỏng 3D tương tác",
    stageTitle: "Đêm hội hoa đăng bến Ninh Kiều & sông nước Cửu Long",
    stageSubtitle:
      "Chuyển đổi Toàn cảnh sông · Xuồng ba lá · Dòng hoa đăng và thả hoa đăng chở theo tâm nguyện an lành",
    reflectionPrompts: [
      {
        title: "Thơm thảo hào sảng",
        body: "Học hỏi nếp sống cởi mở, sẵn lòng sẻ chia và quý trọng tình làng nghĩa xóm.",
      },
      {
        title: "Tạ ơn đất trời",
        body: "Nhớ về công lao mở cõi của tiền nhân và dòng phù sa nuôi dưỡng đồng bằng.",
      },
      {
        title: "Giao hòa đa văn hóa",
        body: "Trân trọng nét đẹp gắn kết lâu đời giữa cộng đồng Kinh, Khmer, Hoa ở Nam Bộ.",
      },
    ],
    journalPlaceholder:
      "Một kỷ niệm miền sông nước, một điều bạn thấy ấm lòng hoặc muốn gìn giữ…",
  },
};

export const CHAU_VAN_VERSES: ChauVanVerse[] = [
  {
    id: "co-bo",
    deity: "Văn Cô Bơ Thoải Phủ",
    domain: "Thoải Phủ · Sông Mã – Thác Hàn",
    tempo: "Nhịp Phú Bình · Thanh thoát",
    lyrics: [
      "Thuyền rồng lướt nhẹ dòng sông Mã,",
      "Bóng Cô Bơ thấp thoáng giữa bờ hoa.",
      "Nhịp chèo khua nước trong veo,",
      "Gợi lòng hiền thiện nhớ về cố hương.",
    ],
    meaning:
      "Hình tượng Cô Bơ gắn với vùng sông Mã, đền Hàn Sơn (Thanh Hóa), ca ngợi vẻ đẹp thanh thoát, lòng nhân ái và ước vọng đi lại bình yên trên sông nước của cư dân Bắc Bộ xưa.",
    sourceNote: CHAU_VAN_SOURCE_NOTE,
  },
  {
    id: "quan-de-tam",
    deity: "Văn Quan Lớn Đệ Tam",
    domain: "Thoải Cung · Đền Lảnh Giang",
    tempo: "Nhịp Cờ Mở · Dõng dạc",
    lyrics: [
      "Sóng nước Lảnh Giang ngân tiếng trống,",
      "Khí phách ngay thẳng sáng nghìn xưa.",
      "Lòng trung giữ trọn non sông,",
      "Đời đời dân nhớ tấm gương công bình.",
    ],
    meaning:
      "Ca ngợi tinh thần chính trực, khí phách quả cảm và ý thức giữ gìn kỷ cương vì cộng đồng trong truyền thống tín ngưỡng thờ Quan Lớn Đệ Tam vùng sông nước.",
    sourceNote: CHAU_VAN_SOURCE_NOTE,
  },
  {
    id: "chua-thac-bo",
    deity: "Văn Chúa Thác Bờ",
    domain: "Vùng sông Đà · Hòa Bình",
    tempo: "Nhịp Sa Mạc · Trầm bổng",
    lyrics: [
      "Núi non xanh ngát dòng Đà giang,",
      "Thác gập ghềnh mây phủ sườn ngàn.",
      "Bè mảng ngược xuôi đôi bờ nhớ,",
      "Nghĩa tình hai bà thuở mở đường.",
    ],
    meaning:
      "Gợi nhắc truyền thuyết về hai vị nữ anh hùng người Mường và người Dao vùng sông Đà từng giúp quân dân thời vua Lê Lợi, biểu trưng cho tinh thần tương trợ vượt qua hiểm trở.",
    sourceNote: CHAU_VAN_SOURCE_NOTE,
  },
  {
    id: "co-chin",
    deity: "Văn Cô Chín Sòng Sơn",
    domain: "Đền Sòng Sơn · Thanh Hóa",
    tempo: "Nhịp Dồn Phách · Tươi vui",
    lyrics: [
      "Quạt hoa nhẹ bước đồi trà sớm,",
      "Sòng Sơn mây trắng rợp non xanh.",
      "Gửi vào một nén tâm hương,",
      "Sống trọn đạo nghĩa, an nhiên mỗi ngày.",
    ],
    meaning:
      "Gắn với thắng tích Sòng Sơn (Thanh Hóa), nhịp Dồn Phách tươi sáng làm nổi bật nét duyên dáng của nghệ thuật diễn xướng cổ truyền và lời nhắc giữ lòng thành, sống ngay thẳng.",
    sourceNote: CHAU_VAN_SOURCE_NOTE,
  },
];

export const CHAU_VAN_ENSEMBLE_FACTS: ChauVanEnsembleFact[] = [
  {
    id: "instruments",
    eyebrow: "Nhạc cụ chủ đạo",
    title: "Kết cấu một canh đàn chầu văn",
    description:
      "Đàn nguyệt giữ trục giai điệu ngũ cung trầm ấm; phách tre và trống con dẫn dắt tiết tấu từ khoan thai (Phú Bình, Sa Mạc) đến dồn dập (Dồn Phách); cảnh đồng và sáo trúc điểm xuyết không gian lễ hội.",
    meta: "Đàn nguyệt · Phách tre · Trống chầu",
  },
  {
    id: "unesco",
    eyebrow: "Ghi danh quốc tế",
    title: "Mốc Di sản UNESCO 2016",
    description:
      "Ngày 01/12/2016, UNESCO ghi danh “Thực hành Tín ngưỡng thờ Mẫu Tam phủ của người Việt” vào Danh sách Di sản văn hóa phi vật thể đại diện của nhân loại, tôn vinh âm nhạc, thơ ca và nghệ thuật tạo hình dân gian.",
    meta: "Tam phủ: Thiên · Nhạc · Thoải (dân gian mở rộng Địa phủ)",
  },
  {
    id: "landmark",
    eyebrow: "Không gian tiêu biểu",
    title: "Phủ Tây Hồ & các di tích thờ Mẫu",
    description:
      "Phủ Tây Hồ (Hà Nội), quần thể Phủ Dầy (Nam Định) và Đền Mẫu Đông Cuông (Yên Bái) là những điểm hẹn văn hóa tiêu biểu, lưu giữ kiến trúc gỗ truyền thống, hoành phi câu đối và sinh hoạt hát văn lâu đời.",
    meta: "Tư liệu ảnh Wikimedia CC BY-SA 3.0",
    image: "/images/phu_tay_ho.jpg",
    imageAlt: "Toàn cảnh Phủ Tây Hồ bên hồ Tây, Hà Nội",
    imageCredit: "Phủ Tây Hồ · Hà Nội",
  },
];

export interface CentralSeaFact {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
  meta: string;
}

export const CENTRAL_SEA_FACTS: CentralSeaFact[] = [
  {
    id: "ca-ong",
    eyebrow: "Lăng Ông Nam Hải",
    title: "Tín ngưỡng thờ Cá Ông",
    description:
      "Cộng đồng vạn chài duyên hải miền Trung tôn kính cá voi là Nam Hải Đại Tướng Quân, lập Lăng Ông ven biển tưởng nhớ sự chở che giữa sóng gió và nuôi dưỡng ý thức gìn giữ biển cả.",
    meta: "Đà Nẵng · Quảng Nam · Bình Định · Khánh Hòa",
  },
  {
    id: "ba-trao",
    eyebrow: "Nghệ thuật lễ hội",
    title: "Diễn xướng Hát Bả Trạo",
    description:
      "Tổ hợp múa chèo thuyền, hát xướng và trống chiêng tái hiện cảnh ngư dân đồng lòng vượt sóng trong các kỳ tế lễ Cầu Ngư, gửi gắm tinh thần đoàn kết và lạc quan.",
    meta: "Tổng mũi · Tổng lái · Đội trạo",
  },
  {
    id: "cau-ngu",
    eyebrow: "Di sản Phi vật thể Quốc gia",
    title: "Lễ hội Cầu Ngư",
    description:
      "Được Bộ Văn hóa, Thể thao và Du lịch ghi danh tại nhiều địa phương duyên hải miền Trung, Lễ hội Cầu Ngư là dịp tri ân thiên nhiên và gắn kết nghĩa tình xóm chài.",
    meta: "Tổ chức vào đầu mùa đánh bắt hằng năm",
  },
];

export function formatSeaPrayerWishContent(
  intentTitle: string,
  text: string,
): string {
  const prefix = `[Lời cầu ra biển · ${intentTitle.trim()}]: `;
  const maxBody = Math.max(0, 1000 - prefix.length);
  const body = text.trim().slice(0, maxBody);
  return `${prefix}${body}`;
}

export const SEA_PRAYER_INTENTS: SeaPrayerIntent[] = [
  {
    id: "distant-love",
    title: "Cầu cho người thân nơi xa",
    tagline:
      "Dặm trường cách trở, mong bước chân luôn vững vàng, an khang trọn vẹn.",
    icon: "heart",
  },
  {
    id: "fishermen",
    title: "Cầu cho ngư dân & người ra khơi",
    tagline:
      "Thuận buồm xuôi gió, biển lặng sóng êm, chuyến đi bình yên trở về bến đỗ.",
    icon: "anchor",
  },
  {
    id: "inner-peace",
    title: "Cầu tâm an tĩnh tại",
    tagline:
      "Gửi muộn phiền theo sóng trôi xa, giữ lại trong lòng sự bao dung rộng lớn của biển trời.",
    icon: "waves",
  },
];

export const SOUTHERN_HIGHLIGHTS: SouthernHighlight[] = [
  {
    id: "ba-chua-xu",
    title: "Miếu Bà Chúa Xứ Núi Sam",
    description:
      "Không gian hành hương lớn tại An Giang mỗi độ tháng tư âm lịch, gắn với nếp sinh hoạt cộng đồng và khát vọng bình an của cư dân Nam Bộ.",
    badge: "Di sản Phi vật thể Quốc gia",
    icon: "landmark",
    image: "/images/mieu_ba_chua_xu.jpg",
    imageAlt: "Kiến trúc Miếu Bà Chúa Xứ dưới chân núi Sam, Châu Đốc, An Giang",
    location: "Châu Đốc, An Giang",
    imageCredit: "Châu Đốc, An Giang · Tư liệu Wikimedia CC BY-SA 3.0",
  },
  {
    id: "cai-rang",
    title: "Chợ nổi Cái Răng & Sông Hậu",
    description:
      "Nhịp sống ghe xuồng giao thương từ sáng sớm phản ánh tính cách phóng khoáng, đôn hậu và nếp sinh hoạt nương theo con nước lớn ròng miền Tây.",
    badge: "Văn hóa Sông nước Cần Thơ",
    icon: "sparkles",
    image: "/images/mekong_nam_bo.jpg",
    imageAlt: "Chợ nổi Cái Răng trên dòng sông Hậu, Cần Thơ",
    location: "Cần Thơ",
    imageCredit: "Cần Thơ · Tư liệu Wikimedia CC BY-SA 4.0",
  },
  {
    id: "nui-ba-den",
    title: "Danh thắng Núi Bà Đen",
    description:
      "Ngọn núi cao nhất Đông Nam Bộ tại Tây Ninh, điểm tựa tinh thần và hành hương mùa xuân lâu đời kết nối cộng đồng dân cư phương Nam.",
    badge: "Di tích Lịch sử & Danh thắng",
    icon: "compass",
    image: "/images/nui_ba_den.jpg",
    imageAlt: "Toàn cảnh danh thắng Núi Bà Đen, Tây Ninh",
    location: "Tây Ninh",
    imageCredit: "Tây Ninh · Tư liệu Wikimedia CC BY-SA 4.0",
  },
];

export const SOUTHERN_CULTURE_FACTS: SouthernCultureFact[] = [
  {
    id: "don-ca-tai-tu",
    eyebrow: "Ghi danh UNESCO 2013",
    title: "Đờn ca tài tử Nam Bộ",
    description:
      "Nghệ thuật âm nhạc thính phòng dân gian ra đời cuối thế kỷ XIX, kết nối tiếng đờn kìm, đờn tranh, đờn bầu và lời ca lục bát mộc mạc sau những buổi lao động đồng bằng.",
    meta: "20 bài bản tổ · Di sản văn hóa phi vật thể nhân loại",
  },
  {
    id: "ok-om-bok",
    eyebrow: "Giao lưu đa dân tộc",
    title: "Lễ hội Cúng Trăng Ok Om Bok",
    description:
      "Dịp rằm tháng mười âm lịch, đồng bào Khmer Nam Bộ dâng cốm dẹp tạ ơn trời đất sau mùa gặt, hòa quyện cùng lễ hội thả đèn nước và đua ghe ngo rộn ràng.",
    meta: "Sóc Trăng · Trà Vinh · Gắn kết Kinh – Khmer – Hoa",
  },
  {
    id: "ninh-kieu-lantern",
    eyebrow: "Nghĩa tình đất phương Nam",
    title: "Đêm hoa đăng Bến Ninh Kiều",
    description:
      "Trên bến sông Hậu hiền hòa, mỗi chiếc đèn sen thả trôi gửi gắm lời tri ân cha mẹ, lòng thơm thảo sẻ chia và ước vọng bình an cho gia đình, xóm làng.",
    meta: "Không gian văn hóa cộng đồng Cần Thơ",
  },
];

export const SOUTHERN_FOLK_VERSES: SouthernFolkVerse[] = [
  {
    id: "can-tho-gao-trang",
    title: "Cần Thơ gạo trắng nước trong",
    region: "Cần Thơ · Sông Hậu",
    lines: [
      "Cần Thơ gạo trắng nước trong,",
      "Ai đi đến đó lòng không muốn về.",
    ],
    meaning:
      "Lời ca dao quen thuộc ngợi ca vẻ trù phú, dịu dàng của đất Tây Đô và tấm lòng hiếu khách khiến người phương xa lưu luyến mãi.",
    sourceNote: "Ca dao dân gian Nam Bộ lưu truyền phổ biến.",
  },
  {
    id: "dong-thap-muoi",
    title: "Tháp Mười đẹp nhất bông sen",
    region: "Đồng Tháp · Đồng bằng Cửu Long",
    lines: [
      "Tháp Mười đẹp nhất bông sen,",
      "Việt Nam đẹp nhất có tên Bác Hồ.",
    ],
    meaning:
      "Hình tượng hoa sen giữa vùng đầm lầy đất phù sa gợi tinh thần thanh cao, bền bỉ và niềm tự hào về quê hương đất nước.",
    sourceNote: "Câu hát dân gian quen thuộc vùng Đồng Tháp Mười.",
  },
  {
    id: "gio-dua-bong-say",
    title: "Thương nhớ đất phù sa",
    region: "Tây Nam Bộ · Văn hóa sông nước",
    lines: [
      "Gió đưa bông sậy về trời,",
      "Người thương ở lại trọn đời nhớ ơn.",
    ],
    meaning:
      "Nhắc nhớ đạo lý trọng tình trọng nghĩa, biết ơn những người đã sẻ chia, đùm bọc cùng mình qua những mùa nước nổi và ngày tháng đổi thay.",
    sourceNote: "Câu ca lục bát dân gian gợi nhắc nghĩa tình miền sông nước.",
  },
];

export function formatSouthernLanternWishContent(
  text: string,
  royal: boolean,
): string {
  const prefix = royal
    ? "[Hoa đăng Nam Bộ · Đèn Hoàng Gia]: "
    : "[Hoa đăng Nam Bộ]: ";
  const maxBody = Math.max(0, 1000 - prefix.length);
  const body = text.trim().slice(0, maxBody);
  return `${prefix}${body}`;
}

export const REGIONAL_CROSS_LINKS: RegionalCrossLink[] = [
  {
    kind: "chau-van",
    regionLabel: "Bắc Bộ",
    title: "Hát chầu văn & không gian thờ Mẫu",
    description:
      "Khám phá nghệ thuật diễn xướng đàn nguyệt, phách tre và chiếu nhạc cụ Chầu văn 3D.",
    icon: "music",
  },
  {
    kind: "sea-prayer",
    regionLabel: "Trung Bộ",
    title: "Tín ngưỡng biển & Lễ hội Cầu Ngư",
    description:
      "Lắng nghe tiếng sóng mô phỏng và tìm hiểu nét đẹp nghĩa tình của cộng đồng vạn chài.",
    icon: "waves",
  },
  {
    kind: "southern-culture",
    regionLabel: "Nam Bộ",
    title: "Sông nước nghĩa tình & Hoa đăng",
    description:
      "Tìm hiểu nếp sống phóng khoáng miền Cửu Long và không gian hoa đăng bến Ninh Kiều 3D.",
    icon: "compass",
  },
];

export function filterRegionalArticles(
  articles: RemoteContentItem[],
  regionLabel: string,
  limit = 3,
): RemoteContentItem[] {
  return articles
    .filter((item) => item.verified === true && item.region === regionLabel)
    .slice(0, limit);
}

export function formatRegionalArticleMeta(item: RemoteContentItem): string {
  const parts: string[] = [];
  if (typeof item.category === "string" && item.category.trim()) {
    parts.push(item.category.trim());
  }
  if (typeof item.readingTime === "string" && item.readingTime.trim()) {
    parts.push(item.readingTime.trim());
  }
  return parts.join(" · ") || "Bài viết khảo cứu";
}

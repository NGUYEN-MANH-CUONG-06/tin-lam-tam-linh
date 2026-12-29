export type WishTopic = "Bình an" | "Gia đạo" | "Công danh" | "Tình duyên";
export type WishMode = "journal" | "ephemeral";

export const WISH_TOPICS: readonly WishTopic[] = [
  "Bình an",
  "Gia đạo",
  "Công danh",
  "Tình duyên",
];

export const SAMPLE_WISHES: Record<WishTopic, string> = {
  "Bình an":
    "Mong cho những ngày sắp tới trong lòng bớt xao động, công việc dẫu còn bộn bề nhưng mỗi chiều về nhà vẫn tìm được một khoảng bình an bên mâm cơm ấm.",
  "Gia đạo":
    "Mong mình có khoảng riêng để nghĩ về điều cần thiết trong các mối quan hệ và giữ những giới hạn phù hợp.",
  "Công danh":
    "Mong cho tâm trí luôn sáng suốt, bền chí trước những chặng đường mới và thu nhận được nhiều tri thức hữu ích để vững bước trong tương lai.",
  "Tình duyên":
    "Mong mỗi cuộc gặp gỡ được nuôi dưỡng bằng sự chân thành, lắng nghe và tôn trọng lựa chọn của nhau.",
};

export interface LanternQuickPrompt {
  id: string;
  label: string;
  wish: string;
}

export const LANTERN_QUICK_PROMPTS: ReadonlyArray<LanternQuickPrompt> = [
  {
    id: "inner-peace",
    label: "Bình an nội tâm",
    wish: "Mong tâm trí dịu lại giữa những ngày bận rộn, giữ được sự tĩnh tại và vững vàng trước mọi thay đổi.",
  },
  {
    id: "family-harmony",
    label: "Gia đạo an hòa",
    wish: "Nguyện chúc gia đình luôn mạnh khỏe, bình an, các thành viên thấu hiểu và gắn bó bên nhau.",
  },
  {
    id: "work-progress",
    label: "Công việc hanh thông",
    wish: "Mong công việc sắp tới thuận lợi, đủ sáng suốt để đưa ra lựa chọn phù hợp và bền chí với mục tiêu.",
  },
  {
    id: "let-go",
    label: "Buông nhẹ âu lo",
    wish: "Xin gửi theo ánh đèn những băn khoăn chưa kịp gọi tên, để lòng nhẹ nhõm hơn khi bước sang ngày mới.",
  },
];

export function getRoyalLanternRequestKey(email: string): string {
  return `tltl-royal-lantern-request:${email.trim().toLowerCase()}`;
}

export interface RoyalLanternBalanceState {
  badge: string;
  hint: string;
  needsTopUp: boolean;
}

export function formatRoyalLanternBalance(
  isLoggedIn: boolean,
  count: number | null,
): RoyalLanternBalanceState {
  if (!isLoggedIn) {
    return {
      badge: "Cần đăng nhập",
      hint: "Đăng nhập để dùng Đèn Hoàng Gia trong kho. Đèn An Yên luôn miễn phí.",
      needsTopUp: false,
    };
  }
  if (count === null) {
    return {
      badge: "Từ kho vật phẩm",
      hint: "Đèn Hoàng Gia dùng 1 lượt trong kho vật phẩm của bạn.",
      needsTopUp: false,
    };
  }
  if (count <= 0) {
    return {
      badge: "Hết lượt trong kho",
      hint: "Bạn hiện chưa có lượt Đèn Hoàng Gia. Hãy chọn Đèn An Yên miễn phí hoặc ghé Cửa hàng để sở hữu thêm.",
      needsTopUp: true,
    };
  }
  return {
    badge: `Còn ${count} lượt`,
    hint: `Dùng 1 lượt trong kho khi thả (hiện còn ${count} lượt Đèn Hoàng Gia).`,
    needsTopUp: false,
  };
}

export interface WishCompanionContent {
  image: string;
  verifiedRegistry: boolean;
  alt: string;
  caption: string;
  badge: string;
  title: string;
  description: string;
  prompts: readonly string[];
  footerNote: string;
}

export function getWishCompanionContent(mode: WishMode): WishCompanionContent {
  if (mode === "ephemeral") {
    return {
      image: "/images/experience-hoa-dang.jpg",
      verifiedRegistry: false,
      alt: "Hoa đăng sen phát sáng trôi nhẹ trên mặt nước",
      caption: "Hoa đăng · Buông xả nhẹ lòng",
      badge: "Nghi thức buông xả",
      title: "Gửi lời nguyện theo ánh hoa đăng",
      description:
        "Khi bạn chọn thả hoa đăng, lời viết sẽ trôi trên dòng sông 3D ngay trong tab hiện tại để bạn chậm lại và buông nhẹ ưu tư — không lưu vào lịch sử tài khoản.",
      prompts: [
        "Điều gì bạn muốn nhẹ nhàng buông xuống sau hôm nay?",
        "Một lời chúc bình an bạn muốn gửi đi mà không cần giữ lại?",
        "Khoảnh khắc nào gần đây khiến bạn thấy biết ơn và ấm lòng?",
      ],
      footerNote:
        "Ánh hoa đăng là nghi thức biểu tượng giúp tâm trí thư giãn và hướng về điều lành.",
    };
  }

  return {
    image: "/images/do_paper_still_life.jpg",
    verifiedRegistry: true,
    alt: "Giấy dó truyền thống và chén trà bên cửa sổ",
    caption: "Giấy dó · Lưu giữ riêng tư",
    badge: "Sổ tay cá nhân",
    title: "Lưu giữ điều tâm đắc cho riêng mình",
    description:
      "Mỗi dòng viết trên trang giấy dó được giữ riêng trong Góc của tôi để bạn có thể đọc lại vào những dịp nhìn lại hành trình, đánh dấu quan trọng hoặc xóa bất cứ khi nào muốn.",
    prompts: [
      "Điều gì khiến bạn băn khoăn hay trăn trở nhất lúc này?",
      "Có lời tri ân hoặc lời chúc nào bạn muốn lưu lại cho người thân yêu?",
      "Một thói quen tích cực hoặc việc thiện lành bạn tự nhủ sẽ thực hiện?",
    ],
    footerNote:
      "Chỉ tài khoản của bạn mới xem lại được những lời nguyện đã lưu trong Góc của tôi.",
  };
}

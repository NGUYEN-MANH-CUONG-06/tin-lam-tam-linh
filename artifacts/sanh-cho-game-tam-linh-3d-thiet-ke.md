# Thiết Kế Bản Preview Sảnh Chờ Game 3D Tâm Linh Trực Tuyến Đa Người Dùng
**Dự án:** Tin Lắm Tâm Linh (Startup EXE101)  
**Phạm vi:** Tài liệu thiết kế trải nghiệm & Bản xem thử tương tác (Interactive Preview Only)  
**Tập tin Preview trực tiếp:** [preview-san-tuong-tac.html](file:///d:/SEMESTERS_FPTU/SEMESTER7/EXE101/Startup/tin-lam-tam-linh/FE/preview-san-tuong-tac.html)  
**Mã nguồn Preview:** [san-tuong-tac-preview.ts](file:///d:/SEMESTERS_FPTU/SEMESTER7/EXE101/Startup/tin-lam-tam-linh/FE/src/prototypes/san-tuong-tac-preview.ts) & [san-tuong-tac-preview.css](file:///d:/SEMESTERS_FPTU/SEMESTER7/EXE101/Startup/tin-lam-tam-linh/FE/src/prototypes/san-tuong-tac-preview.css)

---

## 1. Bối cảnh & Mục tiêu Sản phẩm

### 1.1 Hiện tượng "Đi chùa online" & Sức hút mạng xã hội
Các ứng dụng và trang web mang chủ đề tâm linh/chữa lành như "Đi chùa online", "Gõ mõ tích công đức", "Thắp hương online", "Thả hoa đăng cầu duyên" liên tục tạo nên làn sóng viral mạnh mẽ trên TikTok, Facebook và Threads, đặc biệt với thế hệ Gen Z và dân văn phòng nhờ:
- **Giải tỏa căng thẳng tức thì (Instant Stress Relief):** Âm thanh mõ "Cốc!", tiếng chuông ngân trầm, khói nhang mờ ảo tạo cảm giác an bình (ASMR tâm linh).
- **Cơ chế Game hóa vui vẻ (Gamification & Social Proof):** Bộ đếm công đức `+1 Công Đức ✨`, `Tâm An +1 🌿`, `Nghiệp Lực -1 🕊️`.
- **Cảm giác gắn kết cộng đồng (Presence & Collective Empathy):** Thấy người khác cũng đang viếng sảnh, đọc được những lời chúc chân thành của khách thập phương bốn phương.

### 1.2 Bài toán của "Tin Lắm Tâm Linh"
Trước đây, sản phẩm có nhiều tính năng xuất sắc (Xin xăm, Xin keo, Bàn thờ gia tiên, Tàng thư văn hóa, Lịch cát nhật, Thiền định) nhưng nằm rải rác ở các trang con độc lập. Người dùng mới vào web khó hình dung được sự phong phú của hệ sinh thái.
**Giải pháp:** Xây dựng **Sảnh Chờ 3D Game-Like (Spiritual Sanctuary Hub)** làm cổng chào trải nghiệm sống động, kết nối toàn bộ tính năng thật của dự án.

---

## 2. Các Trụ Cột Trải Nghiệm Trong Sảnh Chờ Preview

```
               [ SẢNH CHỜ CHÁNH ĐIỆN 3D ]
                            │
    ┌───────────────────────┼────────────────────────┐
    ▼                       ▼                        ▼
[ KHÍ THẾ ĐỒNG BỘ 3D ]  [ 6 NGHI THỨC HÀNH LỄ ]  [ CẢNH QUAN THIÊN NHIÊN ]
• 100% Nhân vật Monk 3D • 1. Khai Lễ Dâng Hương  • Điện thờ Chánh Điện 3D
• 14 Khách thập phương  • 2. Gõ Mõ Tụng Kinh    • Bến Sen Thả Hoa Đăng
• Bảng tên & Quê quán   • 3. Xin Xăm Linh Ứng    • Cây Bồ Đề Ước Nguyện
• Bong bóng nguyện ước  • 4. Thả Hoa Đăng Cầu An • Rặng tre trúc & dừa xanh
• 3,842 người cùng viếng • 5. Treo Dải Lụa Đỏ    • Núi non mờ sương đêm trăng
• Sắc áo tu hành đa dạng• 6. Tàng Thư & Cát Nhật • Gạch Bát Tràng rêu phong
```

### 2.1 Đồng bộ 100% Nhân vật 3D Chân Thực (Harmonized 3D Avatars)
- **Xóa bỏ hoàn toàn hình nhân khối đất sét/chibi:** Tất cả nhân vật (người chơi và 14 khách thập phương) đều sử dụng mô hình 3D `polyfork-monk.glb` có đầy đủ xương khớp, hoạt ảnh đi lại và đứng tĩnh tọa mượt mà.
- **Sắc màu y áo tu hành và cư sĩ đa dạng:** Khách thập phương được phân hóa màu áo tự nhiên (áo vàng nghệ, nâu sồng, lam khói, đỏ huyết dụ, đất nung, xanh rêu) tạo nên không khí trang nghiêm, ấm cúng.
- **Bảng tên 3D lơ lửng & Bong bóng cầu an:** Mỗi khách thập phương đại diện cho một tỉnh thành (`Thiện Tâm - Hà Nội`, `Diệu An - Sài Gòn`, `Minh Đăng - Đà Nẵng`...) liên tục phát ra những lời nguyện đẹp đẽ bay lên bầu trời.

### 2.2 Cảnh quan Thiên nhiên & Kiến trúc Chùa Cổ Sống động
- **Kiến trúc Chánh Điện 3D:** Sử dụng mô hình điện thờ cổ truyền với mái ngói cong vút, chạm trổ góc mái, hoành phi sơn son thiếp vàng `"VẠN CỔ ANH LINH"`, câu đối `"PHÚC ĐỨC VÔ LƯỢNG"` / `"TÂM AN BÌNH THẢN"`.
- **Lễ vật trang trọng trên bàn thờ:** Mâm xôi gấc đỏ tươi (`offering-sticky-rice.glb`), gà lễ cánh tiên ngậm hoa hồng (`offering-chicken.glb`), lư hương đồng tỏa khói trầm nghi ngút.
- **Sân gạch Bát Tràng & Lan can đá:** Sân gạch nung nứt rêu phong cổ kính, bao quanh bởi lan can đá chạm trổ và đèn đá lục giác phát ánh sáng vàng ấm.
- **Bến sen thanh tịnh:** Hồ nước lung linh phản chiếu ánh trăng rằm, điểm xuyết hoa sen hồng 3D (`pink-lotus.glb`), khóm lau sậy và bụi cỏ xanh (`reeds.glb`, `grass-clump.glb`).
- **Rặng dừa & Trúc quân tử:** Hai bên cánh viện rợp bóng cây xanh cổ thụ (`coconut-palm-tall.glb`, `coconut-palm-leaning.glb`).
- **Hậu cảnh Dãy núi mờ sương đêm trăng:** Bầu trời đêm sâu thẳm với vầng trăng rằm chiếu rọi, các dãy núi Yên Tử mờ sương lượn sóng và đom đóm lập lòe.

### 2.3 Sổ Hành Lễ: 6 Nghi Thức Trải Nghiệm Toàn Diện
1. **Nghi Thức 1 - Khai Lễ Dâng Hương (Chánh Điện):** Thắp 3 nén tâm hương, cúi mình thành kính, tiếng chuông đại hồng ngân vang, tích +15 công đức.
2. **Nghi Thức 2 - Gõ Mõ Tụng Kinh (Góc Tĩnh Tâm):** Gõ mõ gỗ thật (bằng phím `Space` hoặc nút gõ mõ), dùi mõ gõ xuống phát âm thanh "CỐC!" đanh chắc, các chữ vàng kim `+1 Công Đức ✨`, `Tâm An +1 🌿` bay lên.
3. **Nghi Thức 3 - Xin Xăm Quán Âm & Gieo Quẻ Thánh Keo (Gian Tiền Điện):** Lắc ống xăm rào rào, rút quẻ thơ thất ngôn độc bản, gieo 2 đồng keo âm dương thỉnh ý chư vị.
4. **Nghi Thức 4 - Thả Hoa Đăng Cầu An (Bến Sen Ánh Trăng):** Chọn hoa đăng Sen Hồng, Sen Vàng hoặc Ngọc Bích, gửi gắm lời chúc và bấm thả đèn, hoa sen 3D lập tức bồng bềnh trôi trên mặt nước.
5. **Nghi Thức 5 - Treo Dải Lụa Cầu An (Cội Bồ Đề Ngàn Năm):** Chọn điều ước bình an, tình duyên hoặc công danh, buộc dải lụa đỏ thắm lên cành cây cổ thụ đung đưa theo gió đêm.
6. **Nghi Thức 6 - Tàng Thư Các & Tra Cứu Cát Nhật:** Tra cứu giờ hoàng đạo hôm nay, việc nên làm và kiêng kỵ, đọc điển tích phong tục lễ nghi truyền thống.
7. **Phần thưởng viên mãn:** Hoàn thành 6 nghi thức sẽ nhận **Thẻ Phù Bình An / Chứng Nhận Công Đức** với ấn triện son đỏ linh nghiệm.

---

## 3. Cách Khởi Chạy & Trải Nghiệm Bản Preview

1. Khởi động môi trường dev:
   ```bash
   cd FE
   npm run dev
   ```
2. Mở trình duyệt truy cập trực tiếp đường dẫn preview:
   ```
   http://localhost:3000/preview-san-tuong-tac.html
   ```
3. **Phím tắt & Thao tác điều khiển:**
   - `W`, `A`, `S`, `D` hoặc các phím `Mũi tên`: Di chuyển nhân vật.
   - `Click chuột` / `Chạm màn hình`: Di chuyển theo điểm đến hoặc tương tác trực tiếp với các gian.
   - `Nút [Dẫn đường ➔]` trên đầu màn hình: Tự động lướt đến nghi thức tiếp theo trong Sổ Hành Lễ.
   - `Phím Space` / Bấm nút Mõ góc phải: Gõ mõ tích công đức.
   - `Phím E`: Mở nhanh gian tương tác gần nhất.
   - `Phím Esc`: Đóng bảng hội thoại/modal.

---

## 4. Cam Kết Phạm Vi (Zero-Impact on Production Code)
- Toàn bộ thiết kế và nâng cấp nằm trọn vẹn trong các file độc lập thuộc phân hệ prototype:
  - `FE/preview-san-tuong-tac.html`
  - `FE/src/prototypes/san-tuong-tac-preview.ts`
  - `FE/src/prototypes/san-tuong-tac-preview.css`
- **Không thay đổi** bất kỳ file backend (`BE/*`), không sửa routing hay logic app chính (`FE/src/App.tsx`, `screens/*`, `components/*`).
- Đã chạy kiểm tra `npm run lint` và `npm run build` xác nhận cấu hình và build sạch 100%.

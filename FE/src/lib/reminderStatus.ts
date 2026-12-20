export type Delivery={lunar:boolean;memorial:boolean;push:boolean};
export function reminderStatus(config:Delivery|null|undefined,kind:"memorial"|"lunar"){
  if(config===undefined)return "Đang kiểm tra trạng thái nhắc lịch…";
  if(!config || typeof config[kind]!=="boolean" || typeof config.push!=="boolean")
    return "Chưa xác định được trạng thái nhắc tự động. Hãy kiểm tra lại kết nối.";
  if(!config[kind])return "Lịch được lưu vào tài khoản. Nhắc tự động đang tắt.";
  return config.push
    ? "Khi bật nhắc, bạn có thể xem thông báo ở biểu tượng chuông. Để nhận trên thiết bị, hãy bật và đăng ký trong Cài đặt."
    : "Khi bật nhắc, bạn có thể xem thông báo ở biểu tượng chuông. Gửi đến thiết bị đang tắt.";
}

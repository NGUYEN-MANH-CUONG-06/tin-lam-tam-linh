import type { SavedXinXamItem } from "../screens/AccountScreen";

export function guestRequest(item: SavedXinXamItem, topic: string) {
  if (!item.drawId?.startsWith("guest:") || !item.drawId.slice(6).trim() || !item.resultToken?.trim())
    throw new Error("Thiếu mã xác nhận lượt rút.");
  return { drawId:item.drawId, resultToken:item.resultToken, stickNumber:item.stickNumber,
    topic, region:item.region, category:item.category, fortuneType:item.fortuneType, quote:item.quote };
}

export function confirmGuestDraw(item: SavedXinXamItem, saved: SavedXinXamItem) {
  const id = item.drawId?.slice(6);
  if (!item.drawId?.startsWith("guest:") || !id || saved?.id !== id || saved.drawId !== id ||
      saved.stickNumber !== item.stickNumber)
    throw new Error("Chưa xác nhận đúng quẻ đã rút.");
  return saved;
}

export function guestFailure(status?: number) {
  if (status === 422) return {retry:false,message:"Mã lượt rút không hợp lệ hoặc đã quá 24 giờ. Hãy rút quẻ mới để lưu."};
  if (status === 404) return {retry:false,message:"Quẻ này không còn được phát hành."};
  return {retry:true,message:"Chưa xác nhận được việc lưu. Hãy thử lại trong tab này trước khi tải lại trang."};
}

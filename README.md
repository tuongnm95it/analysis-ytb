# YouTube Stats for Me

Chrome extension cá nhân hiển thị thống kê của kênh YouTube bạn sở hữu. Bản đầu có ba thẻ thống kê trong popup và biểu đồ lượt xem cộng dồn trên trang video thuộc kênh đã kết nối.

## Cài đặt

1. Mở [Google Cloud Console](https://console.cloud.google.com/), tạo một project và bật **YouTube Data API v3** cùng **YouTube Analytics API**.
2. Cấu hình màn hình đồng ý OAuth. Nếu ứng dụng ở chế độ Testing, thêm địa chỉ Google quản lý kênh của bạn vào danh sách test users.
3. Mở `chrome://extensions`, bật **Developer mode**, chọn **Load unpacked** và trỏ đến thư mục dự án này. Sao chép **ID** của extension vừa tải.
4. OAuth Client ID loại **Chrome Extension** đã được cấu hình trong `manifest.json` với Item ID `gfhemlapncagnoapllkihdidcphdldcl`. Kiểm tra ID hiển thị trong `chrome://extensions` có đúng giá trị này. Nếu dùng thêm Chrome profile khác, tải extension từ cùng thư mục và kiểm tra ID ở profile đó cũng khớp.
5. Quay lại `chrome://extensions` và bấm **Reload** sau khi cập nhật extension.
6. Mở popup của extension, bấm **Kết nối kênh** và chấp thuận quyền chỉ đọc.

Extension này có biểu tượng **Y màu trắng trên nền tròn xanh**. Trong menu mảnh ghép của Chrome, tìm **YouTube Stats for Me** và bấm biểu tượng ghim để luôn thấy icon Y trên thanh công cụ. Popup của vidIQ dùng icon **IQ**, không phải popup của project này.

Giữ thư mục extension ở cùng vị trí khi tải lại để ID không thay đổi. Nếu ID thay đổi, cần tạo hoặc sửa OAuth client tương ứng. Không cần API key hoặc backend cho bản này. OAuth Client ID là mã nhận diện ứng dụng, không phải client secret.

## Chọn Brand Account hoặc nhiều kênh cùng email

Luồng OAuth mặc định của Chrome có thể tự chọn kênh gắn với tài khoản Google của Chrome profile. Để chọn từng kênh mà không thay đổi kênh mặc định trên YouTube:

1. Trong **cùng Google Cloud project**, mở **Google Auth Platform → Clients → Create client**. Chọn **Web application** và đặt tên tùy ý.
2. Trong **Authorized redirect URIs**, thêm chính xác `https://gfhemlapncagnoapllkihdidcphdldcl.chromiumapp.org/oauth2`. Có thể để trống **Authorized JavaScript origins**.
3. Web Client ID đã được điền vào `WEB_OAUTH_CLIENT_ID` trong `config.js`. Không đưa Client secret vào extension.
4. Mở `chrome://extensions` và bấm **Reload**. Trong popup, bấm **Kết nối kênh**, chọn email quản lý kênh, rồi chọn đúng kênh YouTube ở màn hình cấp quyền. Tên kênh được cấp quyền sẽ hiện trên popup; kiểm tra trước khi đọc số liệu.
5. Khi tạo kênh mới, bấm **Chọn kênh khác** trong popup và chọn kênh mới. Mỗi Chrome profile giữ phiên kết nối riêng. Nếu ứng dụng còn ở chế độ Testing và kênh mới do email khác quản lý, thêm email đó vào danh sách test users.

Google cấp access token ngắn hạn cho luồng này. Khi phiên hết hạn hoặc sau khi đóng trình duyệt, bấm **Kết nối kênh** để cấp quyền lại. Mã hiện tại giữ một kênh đang xem tại mỗi thời điểm trong mỗi Chrome profile; nút **Chọn kênh khác** đổi kênh đó.

## Dữ liệu và giới hạn

- Popup: khoảng 7, 28 hoặc 365 ngày; lượt xem, giờ xem và người đăng ký **tăng thêm**. So sánh với khoảng liền trước cùng độ dài. Khi kỳ trước bằng 0, không hiển thị phần trăm.
- Trang video: biểu đồ lượt xem cộng dồn trong 7 hoặc 28 ngày kể từ khi đăng. “Thông thường” là trung vị của tối đa 10 video đã đăng trước đó, tính ở cùng số ngày từ khi đăng. Chỉ có biểu đồ cho video thuộc kênh đã kết nối.
- Dữ liệu YouTube Analytics thường trễ 48–72 giờ. Bản này chủ động yêu cầu báo cáo đến 3 ngày trước theo ngày Pacific. Đây là dữ liệu đã xử lý, không phải số liệu 24/48 giờ thời gian thực.
- Extension dùng ID kênh cụ thể từ YouTube Data API khi hỏi YouTube Analytics. Nếu Analytics không trả dòng dữ liệu nào, popup hiển thị ID kênh và tổng lượt xem công khai thay vì coi báo cáo rỗng là số 0. Muốn xem Brand Account hoặc kênh khác cùng email, dùng luồng chọn kênh ở trên.
- Các video khác định dạng (ví dụ Shorts, livestream) vẫn nằm trong tập 10 video so sánh. Đây là đường tham chiếu đơn giản của extension, không phải đường “Typical” của vidIQ hoặc YouTube Studio.
- Câu trả lời API được lưu trong `chrome.storage.local` 30 phút; metadata video được lưu 24 giờ. Nút ↻ trong popup yêu cầu lại báo cáo kênh. **Ngắt kết nối** xóa token và dữ liệu cache của extension.

## Kiểm tra

Chạy `npm run check` để kiểm tra cú pháp JavaScript và logic tính toán. Không cần cài package.

Sau khi kết nối tài khoản, mở một video của chính kênh để xem biểu đồ. So sánh một khoảng ngày trong popup với báo cáo tương ứng trong YouTube Studio, lưu ý mốc ngày Pacific và độ trễ xử lý.

## Cấu trúc

- `background.js`: OAuth, gọi API, cache, và tổng hợp báo cáo.
- `config.js` và `lib/oauth.js`: cấu hình và tạo luồng chọn kênh.
- `lib/stats.js`: tính khoảng ngày, tổng, biểu đồ cộng dồn, đường trung vị.
- `popup.*`: bảng thống kê kênh.
- `content.*`: khối biểu đồ trên trang xem video.

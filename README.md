# Bếp Nhà Mình

Ứng dụng web quản lý và gợi ý công thức nấu ăn. Frontend dùng HTML, CSS, JavaScript và Bootstrap; backend dùng Node.js, Express và REST API; dữ liệu được lưu trong MongoDB.

## Chạy trên máy cá nhân

Yêu cầu Node.js 18 trở lên và MongoDB Community 8.0 đang chạy. Cấu hình MongoDB và `JWT_SECRET` trong `.env` (tham khảo `.env.example`), sau đó:

```bash
npm install
npm start
```

Mở **http://localhost:3000**. Không mở `index.html` bằng `file://`, vì các chức năng cần backend.

### Dữ liệu ban đầu

- Có dữ liệu cũ trong `server/database.sqlite`: chạy `npm run migrate:sqlite` để sao chép sang MongoDB. Lệnh không sửa hoặc xóa file SQLite.
- Có tài khoản/dữ liệu trong Atlas cũ: cấu hình `SOURCE_MONGODB_URI` trong `.env`, giữ `MONGODB_URI` trỏ tới Atlas mới, rồi xem trước bằng `npm run migrate:atlas`. Lệnh chỉ ghi khi chạy với `--apply` và database đích chưa có dữ liệu.
- Cài mới/chưa có SQLite: chạy `npm run seed`. Lệnh chỉ nạp dữ liệu mẫu nếu các collection đang trống.
- Muốn bổ sung nội dung vào database hiện có: chạy `npm run add:demo-content`. Lệnh chỉ thêm 10 món, 5 tài khoản DEMO và 20 đánh giá mẫu; không sửa hoặc xóa dữ liệu đang có và có thể chạy lại an toàn.

## 👤 Danh sách tài khoản người dùng

Hệ thống đã cập nhật toàn bộ tên người dùng thành các tên phổ biến, quen thuộc tại Việt Nam:

| Vai trò | Tên đăng nhập (Username) | Họ và tên | Mật khẩu mặc định |
|---|---|---|---|
| Admin | `admin` | Quản trị viên | `admin123` |
| Thành viên | `nguyenvana` | Nguyễn Văn An | `123456` |
| Thành viên | `tranthib` | Trần Thị Bình | `123456` |
| Thành viên | `nguyenminhtuan` | Nguyễn Minh Tuấn | `123456` |
| Thành viên | `lethithuha` | Lê Thị Thu Hà | `123456` |
| Thành viên | `tranhoangnam` | Trần Hoàng Nam | `123456` |
| Thành viên | `phamthanhhuong` | Phạm Thanh Hương | `123456` |
| Thành viên | `dangquanghuy` | Đặng Quang Huy | `123456` |
| Thành viên | `vuthimai` | Vũ Thị Mai | `123456` |
| Thành viên | `buiducthang` | Bùi Đức Thắng | `123456` |
| Thành viên | `hoangphuongthao` | Hoàng Phương Thảo | `123456` |
| Thành viên | `nguyenthanhlong` | Nguyễn Thành Long | `123456` |
| Thành viên | `doanthimy` | Đoàn Thị Mỹ | `123456` |

---

## 🌟 Các tính năng nổi bật mới

1. **🍳 Công thức của tôi (My Recipes)**:
   - Truy cập nhanh qua menu **🍳 Món của tôi** trên thanh điều hướng hoặc bộ lọc toolbar.
   - Hiển thị danh sách các món ăn do chính tài khoản của bạn tạo hoặc lưu về.
   - Hiển thị đầy đủ: Tên món, biểu tượng/hình ảnh, thời gian nấu, khẩu phần (số người ăn), độ khó, nguyên liệu và các bước làm.

2. **📸 Thành phẩm & Góp ý từ cộng đồng (Community Cooksnap)**:
   - Bấm nút **📸 Thành phẩm & Góp ý** trên đầu trang.
   - Khi xem các feedback thành phẩm của cộng đồng: hiển thị trực tiếp hình ảnh/icon món, thời gian, số người ăn, các thành phần nguyên liệu và các bước nấu.
   - Có nút **"📖 Xem công thức đầy đủ"** để mở chi tiết món ăn.

3. **💾 Lưu thành công thức của tôi (Sao chép công thức)**:
   - Khi xem bất kỳ công thức hay feedback nào của người khác, bạn có thể bấm **"💾 Lưu thành công thức của tôi"**.
   - Hệ thống tự động nhân bản công thức đó vào sổ tay cá nhân mang tên bạn, cho phép bạn tự do chỉnh sửa gia vị, các bước theo khẩu vị riêng!

## Triển khai GitHub Pages + Render + MongoDB Atlas

GitHub Pages chỉ lưu trữ frontend tĩnh. Backend Express phải chạy trên dịch vụ riêng và dùng MongoDB Atlas (MongoDB local trên máy không thể được truy cập từ Internet).

1. Tạo MongoDB Atlas cluster và database user. Trong **Network Access**, cho phép kết nối từ Render theo hướng dẫn của dịch vụ. Không đưa URI hoặc mật khẩu vào mã nguồn.
2. Trên Render, tạo dịch vụ mới bằng **Blueprint** từ repository này. Blueprint ở `render.yaml` tạo web service Node.js. Điền `MONGODB_URI` trong phần biến môi trường Render; `JWT_SECRET` được Render tạo ngẫu nhiên. `CORS_ORIGIN` được đặt cho `https://rinn15.github.io`.
3. Nếu Atlas còn trống và bạn muốn dữ liệu mẫu, chạy `MONGODB_URI='URI-cua-Atlas' npm run seed` trong Terminal trên máy bạn. Chỉ thay URI trực tiếp trong Terminal, không gửi URI qua chat hoặc lưu trong Git. Cho phép IP hiện tại của máy trong Atlas Network Access trong lúc nạp dữ liệu, rồi cấu hình lại danh sách IP cho Render. Lệnh seed chỉ thêm dữ liệu vào database trống.
4. Trong GitHub repository **Settings → Pages**, chọn nguồn **GitHub Actions**.
5. Trong **Settings → Secrets and variables → Actions → Variables**, tạo biến `API_BASE_URL` với URL HTTPS của dịch vụ Render (ví dụ `https://bep-nha-minh-api-bjqm.onrender.com`, không thêm `/api`).
6. Đẩy commit lên nhánh `main` hoặc chạy workflow **Deploy frontend to GitHub Pages** ở tab **Actions**. Trang dự án sẽ ở `https://rinn15.github.io/cong_thuc_nau_an/`.

Workflow chỉ đóng gói frontend và Bootstrap; không đưa mã backend, `.env` hay dữ liệu SQLite lên Pages. Atlas là database riêng, không tự sao chép dữ liệu MongoDB đang có trên máy. Nếu muốn chuyển dữ liệu hiện tại lên Atlas, cần thực hiện riêng sau khi xác nhận dữ liệu nào được phép tải lên. Nếu đổi tên miền Pages, cập nhật `CORS_ORIGIN` trong `render.yaml` và triển khai lại dịch vụ backend.

Gói Render miễn phí có thể tạm ngừng khi không hoạt động, nên lần truy cập đầu có thể cần chờ backend khởi động.

## Triển khai Netlify + Render + MongoDB Atlas

Netlify chỉ phục vụ frontend tĩnh, không chạy máy chủ Express. Hãy kết nối repository GitHub này với Netlify để Netlify dùng cấu hình trong `netlify.toml`. Cấu hình đã đặt `API_BASE_URL` mặc định là `https://bep-nha-minh-api-bjqm.onrender.com`, trùng với tên dịch vụ trong `render.yaml`; nếu Render cấp URL khác, hãy ghi đè biến này trong **Site configuration → Environment variables**. Bản dựng sẽ báo lỗi rõ ràng nếu thiếu URL hợp lệ và tự đưa Bootstrap vào thư mục xuất bản.

Trên Render, tạo/kích hoạt dịch vụ Blueprint từ repository này, rồi đặt `MONGODB_URI` trỏ tới MongoDB Atlas. `CORS_ORIGIN` phải chứa URL Netlify `https://dulcet-boba-8e1143.netlify.app`; `render.yaml` đã cho phép URL này và GitHub Pages. Nếu URL Netlify của bạn khác, cập nhật `CORS_ORIGIN` trên Render rồi triển khai lại backend. Trước khi kiểm tra, mở `https://bep-nha-minh-api-bjqm.onrender.com/api/recipes`; API phải trả JSON. Nếu Netlify chưa kết nối repository này, kết nối repository hoặc chạy lại deploy sau khi cập nhật cấu hình.

## Kiểm thử

```bash
npm test
```

Bộ kiểm thử cần MongoDB đang chạy và sử dụng database kiểm thử riêng.

## Chép dữ liệu local lên database online

Vercel đang có 0 công thức nhưng database local có dữ liệu riêng. Nếu muốn đưa dữ liệu lên database mà Vercel đang dùng, thêm URI MongoDB của Vercel vào biến `TARGET_MONGODB_URI` trong `.env`; giữ nguyên `MONGODB_URI` để nó tiếp tục trỏ tới database local. Không gửi URI qua chat hoặc lưu trong Git.

Chạy xem trước trước:

```bash
npm run migrate:local-data
```

Lệnh này không ghi dữ liệu. Kiểm tra database đích và số món/đánh giá trong kết quả; nếu đúng, chạy:

```bash
npm run migrate:local-data -- --apply
```

Công cụ chỉ thêm món và đánh giá còn thiếu, không xóa hoặc ghi đè nội dung trùng tên nhưng khác dữ liệu. Tài khoản hiện có ở online không bị thay đổi; quyền chủ sở hữu món được đặt thành chỉ quản trị viên quản lý, còn tên người đánh giá được giữ nguyên. Hãy sao lưu database online trước khi xác nhận `--apply`.

### Di trú tài khoản từ Atlas cũ sang Atlas mới

Trong `.env`, đặt `SOURCE_MONGODB_URI` là URI của Atlas cũ và giữ `MONGODB_URI` là URI đích của Atlas mới. Không gửi các URI này qua chat hoặc lưu trong Git. Chạy xem trước:

```bash
npm run migrate:atlas
```

Nếu số bản ghi và tên database nguồn/đích chính xác, chạy:

```bash
npm run migrate:atlas -- --apply
```

Lệnh sao chép tài khoản (bao gồm hash mật khẩu), danh mục, công thức và đánh giá trong một transaction; chỉ chạy khi các collection dữ liệu ở đích còn trống. Dữ liệu nguồn không bị xóa. Sau khi hoàn tất, xóa `SOURCE_MONGODB_URI` khỏi `.env`. Nếu ứng dụng chạy trên Render, cập nhật `MONGODB_URI` của Render trỏ tới Atlas mới.

## Chức năng chính

- Đăng ký, đăng nhập, đăng xuất; mật khẩu được băm bằng bcrypt.
- Xem và cập nhật hồ sơ, đổi mật khẩu.
- Thêm, xem, sửa, xóa công thức qua REST API; chỉ tác giả hoặc quản trị viên được sửa/xóa.
- Tìm kiếm, lọc danh mục/độ khó/yêu thích; hiển thị toàn bộ công thức phù hợp trên một trang.
- Quản lý người dùng dành cho quản trị viên; backend xác thực vai trò và trạng thái tài khoản.
- Thống kê công thức, món yêu thích, món nhanh và thời gian nấu trung bình.

MongoDB lưu bốn collection có liên hệ bằng mã định danh: `users`, `categories`, `recipes`, `reviews`. Collection `counters` cấp mã tăng dần.

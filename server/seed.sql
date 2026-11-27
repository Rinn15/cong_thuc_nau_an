-- ============================================================
-- DỮ LIỆU MẪU ĐỂ KIỂM THỬ HỆ THỐNG (SEED DATA)
-- Mật khẩu mặc định của tất cả tài khoản mẫu là: 123456
-- (Được mã hóa bcrypt: $2a$10$7R9rR0U7m1w4fH6f0d1sIuWnE0t0W8o1xXq6uUuT3/c2oDk1m5B1K)
-- Riêng tài khoản admin có mật khẩu: admin123
-- ============================================================

-- 1. TÀI KHOẢN MẪU
INSERT INTO users (id, username, password, fullName, email, phone, bio, avatar, role, status) VALUES
(1, 'admin', '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Quản trị viên', 'admin@bepnhaminh.vn', '0900000000', 'Quản trị viên hệ thống Bếp Nhà Mình', '🛡️', 'admin', 'active'),
(2, 'nguyenvana', '$2a$10$3e87u975cWlO1mX8aP6dbeZc1t4v8d6c8b9a1z2x3c4v5b6n7m8a9', 'Nguyễn Văn A', 'nguyenvana@gmail.com', '0912345678', 'Đam mê nấu ăn gia đình và ẩm thực ba miền.', '👨‍🍳', 'user', 'active'),
(3, 'tranthib', '$2a$10$3e87u975cWlO1mX8aP6dbeZc1t4v8d6c8b9a1z2x3c4v5b6n7m8a9', 'Trần Thị B', 'tranthib@gmail.com', '0987654321', 'Yêu thích làm bánh ngọt và pha chế đồ uống.', '👩‍🍳', 'user', 'active');

-- 2. DANH MỤC MẪU
INSERT INTO categories (id, name, icon, description) VALUES
(1, 'Món chính', '🍲', 'Các món cơm, phở, bún, món kho mặn bữa ăn chính'),
(2, 'Món phụ', '🥗', 'Các món rau, gỏi, salad, món nhẹ ăn kèm'),
(3, 'Tráng miệng', '🍮', 'Các loại bánh, chè, thạch sau bữa ăn'),
(4, 'Đồ uống', '🍹', 'Trà, sinh tố, nước ép và giải khát');

-- 3. CÔNG THỨC MÓN ĂN MẪU
INSERT INTO recipes (id, name, categoryId, level, time, servings, ingredients, steps, favorite, authorId, authorName) VALUES
(1, 'Phở bò', 1, 'Khó', 180, 4,
  '["500 g thịt bò", "1 kg xương ống", "400 g bánh phở", "2 củ hành tây", "1 nhánh gừng", "3 hoa hồi"]',
  '["Ninh xương ống trong 3 tiếng", "Nướng hành, gừng rồi cho vào nồi nước dùng", "Thái mỏng thịt bò", "Trụng bánh phở, xếp thịt và chan nước dùng"]',
  1, 1, 'Quản trị viên'),

(2, 'Gỏi cuốn tôm thịt', 2, 'Dễ', 30, 4,
  '["200 g tôm", "200 g thịt ba chỉ", "20 lá bánh tráng", "100 g bún", "1 bó rau sống"]',
  '["Luộc tôm và thịt", "Thái thịt mỏng, bóc vỏ tôm", "Cuốn bánh tráng với bún, rau, tôm, thịt", "Pha nước chấm tương đậu"]',
  0, 2, 'Nguyễn Văn A'),

(3, 'Cá kho tộ', 1, 'Trung bình', 60, 3,
  '["500 g cá basa", "2 muỗng nước mắm", "1 muỗng đường", "3 tép tỏi", "1 quả ớt"]',
  '["Ướp cá với nước mắm, đường, tỏi trong 20 phút", "Thắng nước màu", "Cho cá vào kho lửa nhỏ 30 phút"]',
  1, 2, 'Nguyễn Văn A'),

(4, 'Chè đậu xanh', 3, 'Dễ', 45, 5,
  '["200 g đậu xanh", "150 g đường", "200 ml nước cốt dừa", "1 lá dứa"]',
  '["Ngâm đậu 2 tiếng", "Nấu đậu với lá dứa đến khi mềm", "Thêm đường, khuấy đều", "Chan nước cốt dừa khi ăn"]',
  0, 3, 'Trần Thị B'),

(5, 'Trà đào cam sả', 4, 'Dễ', 15, 2,
  '["2 túi trà đen", "4 miếng đào ngâm", "1 quả cam", "2 cây sả", "30 ml siro đào"]',
  '["Hãm trà với nước sôi 5 phút", "Đập dập sả, vắt cam", "Cho tất cả vào ly cùng đá và đào"]',
  0, 3, 'Trần Thị B'),

(6, 'Bánh flan', 3, 'Trung bình', 50, 6,
  '["4 quả trứng", "400 ml sữa tươi", "80 g đường", "1 ống vani"]',
  '["Làm caramel đổ vào khuôn", "Đánh trứng với sữa, đường, vani", "Lọc hỗn hợp, đổ vào khuôn", "Hấp lửa nhỏ 25 phút"]',
  0, 1, 'Quản trị viên');

-- 4. ĐÁNH GIÁ MẪU
INSERT INTO reviews (id, recipeId, userId, userName, avatar, rating, comment) VALUES
(1, 1, 2, 'Nguyễn Văn A', '👨‍🍳', 5, 'Nước dùng phở bò rất thanh và đậm đà đúng điệu truyền thống!'),
(2, 2, 3, 'Trần Thị B', '👩‍🍳', 5, 'Món thanh mát, cuốn nhanh ăn kèm nước tương đậu cực ngon.'),
(3, 5, 2, 'Nguyễn Văn A', '👨‍🍳', 5, 'Uống mùa hè rất sảng khoái, thơm mùi sả và cam.');

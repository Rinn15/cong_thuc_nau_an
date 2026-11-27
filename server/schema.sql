-- ============================================================
-- SCRIPT TẠO CƠ SỞ DỮ LIỆU: BẾP NHÀ MÌNH (QUẢN LÝ CÔNG THỨC NẤU ĂN)
-- Thiết kế: 4 Bảng có quan hệ khóa chính - khóa ngoại rõ ràng
-- ============================================================

-- BẬT RÀNG BUỘC KHÓA NGOẠI
PRAGMA foreign_keys = ON;

-- 1. BẢNG NGƯỜI DÙNG (USERS)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL,
  fullName TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  bio TEXT,
  avatar TEXT DEFAULT '👤',
  role TEXT DEFAULT 'user',        -- 'admin' hoặc 'user'
  status TEXT DEFAULT 'active',    -- 'active' hoặc 'blocked'
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. BẢNG DANH MỤC MÓN ĂN (CATEGORIES)
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  icon TEXT DEFAULT '🍽️',
  description TEXT
);

-- 3. BẢNG CÔNG THỨC MÓN ĂN (RECIPES)
CREATE TABLE IF NOT EXISTS recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  categoryId INTEGER NOT NULL,
  level TEXT DEFAULT 'Dễ',          -- 'Dễ', 'Trung bình', 'Khó'
  time INTEGER NOT NULL,            -- Số phút nấu
  servings INTEGER NOT NULL,        -- Số người ăn
  ingredients TEXT NOT NULL,        -- Danh sách nguyên liệu (dạng JSON)
  steps TEXT NOT NULL,              -- Các bước thực hiện (dạng JSON)
  favorite INTEGER DEFAULT 0,       -- 1: Yêu thích, 0: Bình thường
  authorId INTEGER NOT NULL,        -- Người đăng (Khóa ngoại)
  authorName TEXT,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (categoryId) REFERENCES categories(id) ON DELETE CASCADE,
  FOREIGN KEY (authorId) REFERENCES users(id) ON DELETE CASCADE
);

-- 4. BẢNG ĐÁNH GIÁ & BÌNH LUẬN (REVIEWS)
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  recipeId INTEGER NOT NULL,        -- Món ăn được đánh giá (Khóa ngoại)
  userId INTEGER NOT NULL,          -- Người đánh giá (Khóa ngoại)
  userName TEXT NOT NULL,
  avatar TEXT DEFAULT '👤',
  rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment TEXT NOT NULL,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (recipeId) REFERENCES recipes(id) ON DELETE CASCADE,
  FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE
);

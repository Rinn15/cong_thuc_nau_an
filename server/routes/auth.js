const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { getDatabase, nextId } = require("../database");
const { JWT_SECRET, authenticateToken } = require("../middleware/auth");

const router = express.Router();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phonePattern = /^[0-9]{9,11}$/;

function publicUser(user) {
  const { _id, password, savedRecipeEdits, ...safeUser } = user;
  return safeUser;
}

function createToken(user) {
  return jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: "7d" });
}

router.post("/register", async (req, res) => {
  const body = req.body || {};
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const heightCm = Number(body.heightCm);
  const weightKg = Number(body.weightKg);

  if (fullName.length < 2 || fullName.length > 60) {
    return res.status(400).json({ message: "Họ và tên phải từ 2 đến 60 ký tự." });
  }
  if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
    return res.status(400).json({ message: "Tên đăng nhập gồm 3-30 chữ, số hoặc dấu gạch dưới." });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ message: "Mật khẩu phải từ 6 đến 128 ký tự." });
  }
  if (!Number.isInteger(heightCm) || heightCm < 100 || heightCm > 250) {
    return res.status(400).json({ message: "Chiều cao phải từ 100 đến 250 cm." });
  }
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
    return res.status(400).json({ message: "Cân nặng phải từ 25 đến 300 kg." });
  }

  const collection = getDatabase().collection("users");
  if (await collection.findOne({ username })) {
    return res.status(409).json({ message: "Tên đăng nhập này đã được sử dụng!" });
  }

  const user = {
    id: await nextId("users"),
    username,
    password: await bcrypt.hash(password, 10),
    fullName,
    email: "",
    phone: "",
    bio: "",
    avatar: "👤",
    heightCm,
    weightKg,
    role: "user",
    status: "active",
    createdAt: new Date().toISOString()
  };
  await collection.insertOne(user);

  const safeUser = publicUser(user);
  return res.status(201).json({
    message: "Đăng ký thành công!",
    token: createToken(user),
    user: safeUser
  });
});

router.post("/login", async (req, res) => {
  const body = req.body || {};
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!username || !password) {
    return res.status(400).json({ message: "Vui lòng nhập tên đăng nhập và mật khẩu!" });
  }

  const user = await getDatabase().collection("users").findOne({ username });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: "Tên đăng nhập hoặc mật khẩu không chính xác!" });
  }
  if (user.status !== "active") {
    return res.status(403).json({ message: "Tài khoản của bạn đã bị khóa bởi Quản trị viên!" });
  }

  const safeUser = publicUser(user);
  return res.json({
    message: "Đăng nhập thành công!",
    token: createToken(user),
    user: safeUser
  });
});

router.get("/me", authenticateToken, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

router.put("/profile", authenticateToken, async (req, res) => {
  const body = req.body || {};
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const bio = typeof body.bio === "string" ? body.bio.trim() : "";
  const avatar = typeof body.avatar === "string" ? body.avatar.trim() : "";
  const heightCm = Number(body.heightCm);
  const weightKg = Number(body.weightKg);

  if (fullName.length < 2 || fullName.length > 60) {
    return res.status(400).json({ message: "Họ và tên phải từ 2 đến 60 ký tự." });
  }
  if (email && (email.length > 254 || !emailPattern.test(email))) {
    return res.status(400).json({ message: "Địa chỉ email không đúng định dạng." });
  }
  if (phone && !phonePattern.test(phone)) {
    return res.status(400).json({ message: "Số điện thoại gồm 9 - 11 chữ số." });
  }
  if (bio.length > 500 || avatar.length > 32) {
    return res.status(400).json({ message: "Giới thiệu hoặc biểu tượng đại diện quá dài." });
  }
  if (!Number.isInteger(heightCm) || heightCm < 100 || heightCm > 250) {
    return res.status(400).json({ message: "Chiều cao phải từ 100 đến 250 cm." });
  }
  if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 300) {
    return res.status(400).json({ message: "Cân nặng phải từ 25 đến 300 kg." });
  }

  const users = getDatabase().collection("users");
  const result = await users.findOneAndUpdate(
    { id: req.user.id },
    { $set: { fullName, email, phone, bio, avatar: avatar || "👤", heightCm, weightKg } },
    { returnDocument: "after", includeResultMetadata: true }
  );
  if (!result.value) {
    return res.status(404).json({ message: "Không tìm thấy người dùng!" });
  }

  await getDatabase().collection("recipes")
    .updateMany({ authorId: req.user.id }, { $set: { authorName: fullName } });

  const user = publicUser(result.value);
  return res.json({
    message: "Cập nhật thông tin thành công!",
    token: createToken(user),
    user
  });
});

router.put("/change-password", authenticateToken, async (req, res) => {
  const body = req.body || {};
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!currentPassword || newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ message: "Mật khẩu mới phải từ 6 đến 128 ký tự." });
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ message: "Mật khẩu mới không được trùng với mật khẩu cũ!" });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: req.user.id });
  if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
    return res.status(400).json({ message: "Mật khẩu hiện tại không chính xác!" });
  }

  await users.updateOne(
    { id: req.user.id },
    { $set: { password: await bcrypt.hash(newPassword, 10) } }
  );
  return res.json({ message: "Đổi mật khẩu thành công!" });
});

module.exports = router;

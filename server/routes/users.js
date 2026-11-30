const express = require("express");
const bcrypt = require("bcryptjs");
const { getDatabase } = require("../database");
const { authenticateToken, requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.use(authenticateToken, requireAdmin);

router.get("/", async (req, res) => {
  const users = await getDatabase().collection("users")
    .find({}, { projection: { _id: 0, password: 0, savedRecipeEdits: 0 } })
    .sort({ id: 1 })
    .toArray();
  const stats = await getDatabase().collection("users").aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        adminCount: { $sum: { $cond: [{ $eq: ["$role", "admin"] }, 1, 0] } },
        blockedCount: { $sum: { $cond: [{ $eq: ["$status", "blocked"] }, 1, 0] } }
      }
    }
  ]).next();

  return res.json({
    users,
    stats: {
      total: stats ? stats.total : 0,
      adminCount: stats ? stats.adminCount : 0,
      activeCount: stats ? stats.total - stats.blockedCount : 0,
      blockedCount: stats ? stats.blockedCount : 0
    }
  });
});

router.patch("/:id/status", async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId < 1) {
    return res.status(400).json({ message: "Mã người dùng không hợp lệ." });
  }
  if (targetId === req.user.id) {
    return res.status(400).json({ message: "Không thể tự khóa tài khoản của chính mình!" });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: targetId });
  if (!user) {
    return res.status(404).json({ message: "Không tìm thấy người dùng!" });
  }
  const status = user.status === "blocked" ? "active" : "blocked";
  await users.updateOne({ id: targetId }, { $set: { status } });
  return res.json({
    message: status === "blocked" ? `Đã khóa tài khoản @${user.username}` : `Đã mở khóa tài khoản @${user.username}`,
    status
  });
});

router.patch("/:id/role", async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId < 1) {
    return res.status(400).json({ message: "Mã người dùng không hợp lệ." });
  }
  if (targetId === req.user.id) {
    return res.status(400).json({ message: "Không thể tự thay đổi vai trò của chính mình!" });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: targetId });
  if (!user) {
    return res.status(404).json({ message: "Không tìm thấy người dùng!" });
  }
  const role = user.role === "admin" ? "user" : "admin";
  await users.updateOne({ id: targetId }, { $set: { role } });
  return res.json({
    message: role === "admin" ? `Đã nâng @${user.username} lên Quản trị viên` : `Đã hạ quyền @${user.username} xuống Thành viên`,
    role
  });
});

router.post("/:id/reset-password", async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId < 1) {
    return res.status(400).json({ message: "Mã người dùng không hợp lệ." });
  }
  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: targetId });
  if (!user) {
    return res.status(404).json({ message: "Không tìm thấy người dùng!" });
  }

  await users.updateOne(
    { id: targetId },
    { $set: { password: await bcrypt.hash("123456", 10) } }
  );
  return res.json({ message: `Đã đặt lại mật khẩu cho @${user.username} thành: 123456` });
});

router.delete("/:id", async (req, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId < 1) {
    return res.status(400).json({ message: "Mã người dùng không hợp lệ." });
  }
  if (targetId === req.user.id) {
    return res.status(400).json({ message: "Không thể xóa chính tài khoản của bạn!" });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: targetId });
  if (!user) {
    return res.status(404).json({ message: "Không tìm thấy người dùng!" });
  }

  await getDatabase().collection("recipes")
    .updateMany({ authorId: targetId }, { $set: { authorId: null } });
  await getDatabase().collection("reviews").deleteMany({ userId: targetId });
  await users.deleteOne({ id: targetId });
  return res.json({ message: `Đã xóa tài khoản @${user.username} thành công!` });
});

module.exports = router;

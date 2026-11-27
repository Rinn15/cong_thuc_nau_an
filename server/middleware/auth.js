const jwt = require("jsonwebtoken");
const { getDatabase } = require("../database");

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error("JWT_SECRET phải được cấu hình trong .env và có ít nhất 32 ký tự.");
}

async function authenticateToken(req, res, next) {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Vui lòng đăng nhập để thực hiện thao tác này!" });
  }

  let tokenUser;
  try {
    tokenUser = jwt.verify(token, JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Phiên đăng nhập đã hết hạn hoặc không hợp lệ!" });
  }

  const user = await getDatabase().collection("users").findOne(
    { id: Number(tokenUser.id) },
    { projection: { password: 0 } }
  );
  if (!user || user.status !== "active") {
    return res.status(401).json({ message: "Tài khoản không tồn tại hoặc đã bị khóa." });
  }

  req.user = user;
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== "admin") {
    return res.status(403).json({ message: "Chỉ Quản trị viên (Admin) mới có quyền truy cập!" });
  }
  next();
}

module.exports = {
  JWT_SECRET,
  authenticateToken,
  requireAdmin
};

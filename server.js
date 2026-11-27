const express = require("express");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

const { closeDatabase, connectDatabase } = require("./server/database");

const authRoutes = require("./server/routes/auth");
const categoryRoutes = require("./server/routes/categories");
const recipeRoutes = require("./server/routes/recipes");
const reviewRoutes = require("./server/routes/reviews");
const userRoutes = require("./server/routes/users");

const app = express();
const PORT = process.env.PORT || 3000;
const allowedOrigins = new Set(
  (process.env.CORS_ORIGIN || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

// Middleware
app.use(cors({
  origin(origin, callback) {
    return callback(null, !origin || allowedOrigins.has(origin));
  }
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Phục vụ các API RESTful
app.use("/api/auth", authRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/recipes", recipeRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/users", userRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ message: "Không tìm thấy API này." });
});

app.get("/vendor/bootstrap.min.css", (req, res, next) => {
  res.sendFile(
    path.join(__dirname, "node_modules", "bootstrap", "dist", "css", "bootstrap.min.css"),
    (error) => {
      if (error) next(error);
    }
  );
});

// Phục vụ Frontend tĩnh (HTML, CSS, JS)
app.use((req, res, next) => {
  const requestPath = req.path.toLowerCase();
  if (requestPath === "/server" || requestPath.startsWith("/server/")) {
    return res.sendStatus(404);
  }
  return next();
});
app.use(express.static(path.join(__dirname)));

// Route dự phòng cho SPA (Tương thích Express v5)
app.use((req, res, next) => {
  if (req.method === "GET" && !req.path.startsWith("/api/")) {
    return res.sendFile(path.join(__dirname, "index.html"));
  }
  next();
});

// Middleware xử lý lỗi tập trung
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.code === 11000) {
    return res.status(409).json({ message: "Dữ liệu này đã tồn tại." });
  }

  console.error("Lỗi máy chủ:", err);
  return res.status(500).json({ message: "Đã xảy ra lỗi nội bộ trên máy chủ!" });
});

async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET trong .env phải có ít nhất 32 ký tự.");
  }

  await connectDatabase();
  const server = app.listen(PORT, () => {
    console.log("==================================================");
    console.log("🍳 Bếp Nhà Mình Server đang chạy tại:");
    console.log(`👉 http://localhost:${PORT}`);
    console.log(`📡 API RESTful: http://localhost:${PORT}/api/recipes`);
    console.log("==================================================");
  });

  async function stopServer() {
    server.close(async () => {
      await closeDatabase();
      process.exit(0);
    });
  }

  process.once("SIGINT", stopServer);
  process.once("SIGTERM", stopServer);
}

startServer().catch((error) => {
  console.error("Không thể khởi động máy chủ:", error.message);
  process.exitCode = 1;
});

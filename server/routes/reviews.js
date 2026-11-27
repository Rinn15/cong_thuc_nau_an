const express = require("express");
const { getDatabase, nextId } = require("../database");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

router.get("/recipe/:recipeId", async (req, res) => {
  const recipeId = Number(req.params.recipeId);
  if (!Number.isInteger(recipeId) || recipeId < 1) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }

  const reviews = await getDatabase().collection("reviews")
    .find({ recipeId }, { projection: { _id: 0 } })
    .sort({ id: -1 })
    .toArray();
  return res.json({ reviews });
});

router.post("/", authenticateToken, async (req, res) => {
  const body = req.body || {};
  const recipeId = Number(body.recipeId);
  const rating = Number(body.rating);
  const comment = typeof body.comment === "string" ? body.comment.trim() : "";
  if (!Number.isInteger(recipeId) || recipeId < 1 ||
      !Number.isInteger(rating) || rating < 1 || rating > 5 ||
      !comment || comment.length > 2000) {
    return res.status(400).json({ message: "Đánh giá cần mã món, số sao từ 1 đến 5 và nội dung hợp lệ." });
  }

  const recipe = await getDatabase().collection("recipes").findOne({ id: recipeId });
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy công thức để đánh giá." });
  }

  const review = {
    id: await nextId("reviews"),
    recipeId,
    userId: req.user.id,
    userName: req.user.fullName || req.user.username,
    avatar: req.user.avatar || "👤",
    rating,
    comment,
    createdAt: new Date().toISOString()
  };
  await getDatabase().collection("reviews").insertOne(review);
  return res.status(201).json({
    message: "Cảm ơn bạn đã gửi đánh giá! ⭐",
    reviewId: review.id
  });
});

module.exports = router;

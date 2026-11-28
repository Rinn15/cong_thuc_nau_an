const express = require("express");
const { estimateRecipeCalories } = require("../calorie-estimator");
const jwt = require("jsonwebtoken");
const { getDatabase, nextId } = require("../database");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();

// Lấy danh sách thành phẩm & góp ý cộng đồng
router.get("/community", async (req, res) => {
  try {
    const reviews = await getDatabase().collection("reviews")
      .find({})
      .sort({ id: -1 })
      .limit(60)
      .toArray();

    const recipeIds = [...new Set(reviews.map((r) => r.recipeId).filter(Boolean))];
    const recipes = await getDatabase().collection("recipes")
      .find({ id: { $in: recipeIds } }, {
        projection: {
          id: 1,
          name: 1,
          categoryId: 1,
          category: 1,
          level: 1,
          time: 1,
          servings: 1,
          calories: 1,
          ingredients: 1,
          steps: 1
        }
      })
      .toArray();
    const recipeMap = new Map(recipes.map((r) => [r.id, r]));

    const communityReviews = reviews.map((r) => {
      const rec = recipeMap.get(r.recipeId);
      return {
        id: r.id,
        recipeId: r.recipeId,
        recipeName: r.recipeName || (rec ? rec.name : "Món ngon tự nấu"),
        userId: r.userId,
        userName: r.userName || "Khách yêu bếp",
        avatar: r.avatar || "👤",
        rating: r.rating || 5,
        dishIcon: r.dishIcon || "🍲",
        comment: r.comment || "",
        tips: r.tips || "",
        createdAt: r.createdAt,
        recipe: rec ? {
          id: rec.id,
          name: rec.name,
          category: rec.category,
          level: rec.level || "Dễ",
          time: rec.time || 30,
          servings: rec.servings || 4,
          calories: rec.calories || 300,
          ingredients: rec.ingredients || [],
          steps: rec.steps || []
        } : null
      };
    });

    return res.json({ communityReviews });
  } catch (error) {
    return res.status(500).json({ message: "Không thể tải danh sách góp ý cộng đồng." });
  }
});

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
    recipeName: recipe.name,
    userId: req.user.id,
    userName: req.user.fullName || req.user.username,
    avatar: req.user.avatar || "👤",
    rating,
    dishIcon: body.dishIcon || "🍲",
    tips: typeof body.tips === "string" ? body.tips.trim() : "",
    comment,
    createdAt: new Date().toISOString()
  };
  await getDatabase().collection("reviews").insertOne(review);
  return res.status(201).json({
    message: "Cảm ơn bạn đã gửi đánh giá! ⭐",
    reviewId: review.id
  });
});

// Endpoint gửi Feedback & Up thành phẩm (kèm bí quyết / tạo công thức mới)
router.post("/feedback", async (req, res) => {
  try {
    const body = req.body || {};
    let user = null;

    // Kiểm tra token nếu có
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith("Bearer ")) {
      try {
        const token = authHeader.split(" ")[1];
        user = jwt.verify(token, process.env.JWT_SECRET);
      } catch (e) {}
    }

    const rating = Math.min(5, Math.max(1, Number(body.rating) || 5));
    const comment = typeof body.comment === "string" ? body.comment.trim() : "";
    const tips = typeof body.tips === "string" ? body.tips.trim() : "";
    const dishIcon = typeof body.dishIcon === "string" && body.dishIcon.trim() ? body.dishIcon.trim() : "🍳";
    let recipeName = typeof body.recipeName === "string" ? body.recipeName.trim() : "";
    let recipeId = Number(body.recipeId) || null;

    if (!comment) {
      return res.status(400).json({ message: "Vui lòng nhập lời nhận xét hoặc cảm nhận của bạn." });
    }

    // Nếu chọn món có sẵn
    if (recipeId) {
      const existing = await getDatabase().collection("recipes").findOne({ id: recipeId });
      if (existing) {
        recipeName = existing.name;
      }
    }

    if (!recipeName) {
      recipeName = "Món ngon tự nấu";
    }

    const authorName = user ? (user.fullName || user.username) : (body.authorName || "Khách yêu bếp");
    const avatar = user ? (user.avatar || "👤") : (body.avatar || "👨‍🍳");
    const authorId = user ? user.id : 0;

    // Nếu người dùng chọn lưu thành một công thức mới trên Bếp Nhà Mình
    let createdRecipeId = null;
    if (body.createAsNewRecipe && Array.isArray(body.ingredients) && body.ingredients.length > 0) {
      const nameKey = recipeName.toLocaleLowerCase("vi");
      const existing = await getDatabase().collection("recipes").findOne({ nameKey });
      if (!existing) {
        createdRecipeId = await nextId("recipes");
        const categoryId = Number(body.categoryId) || 1;
        const categoryMap = { 1: "Món chính", 2: "Món phụ", 3: "Tráng miệng", 4: "Đồ uống" };
        const newRecipe = {
          id: createdRecipeId,
          name: recipeName,
          nameKey,
          categoryId,
          category: categoryMap[categoryId] || "Món chính",
          level: body.level || "Dễ",
          time: Number(body.time) || 30,
          servings: Number(body.servings) || 2,
          calories: Number.isInteger(Number(body.calories))
            ? Number(body.calories)
            : estimateRecipeCalories(body.ingredients, Number(body.servings) || 2, recipeName, body.steps),
          ingredients: body.ingredients,
          steps: Array.isArray(body.steps) && body.steps.length > 0 ? body.steps : ["Nấu theo bí quyết riêng của tác giả."],
          favorite: false,
          authorId,
          authorName,
          createdAt: new Date().toISOString()
        };
        await getDatabase().collection("recipes").insertOne(newRecipe);
        recipeId = createdRecipeId;
      }
    }

    // Lưu vào collection reviews
    const feedbackDoc = {
      id: await nextId("reviews"),
      recipeId: recipeId || 0,
      recipeName,
      userId: authorId,
      userName: authorName,
      avatar,
      rating,
      dishIcon,
      comment,
      tips,
      isFeedback: true,
      createdAt: new Date().toISOString()
    };
    await getDatabase().collection("reviews").insertOne(feedbackDoc);

    return res.status(201).json({
      message: "Cảm ơn bạn đã chia sẻ thành phẩm và góp ý công thức! 🎉",
      feedback: feedbackDoc,
      createdRecipeId
    });
  } catch (error) {
    console.error("Lỗi gửi feedback:", error);
    return res.status(500).json({ message: "Không thể lưu chia sẻ của bạn lúc này." });
  }
});

module.exports = router;

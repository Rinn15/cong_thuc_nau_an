const express = require("express");
const { getDatabase, nextId } = require("../database");
const { authenticateToken } = require("../middleware/auth");

const router = express.Router();
const levels = new Set(["Dễ", "Trung bình", "Khó"]);
const sortOptions = {
  newest: { id: -1 },
  name: { nameKey: 1 },
  timeAsc: { time: 1 },
  timeDesc: { time: -1 }
};

function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function makeRecipeFilter(keyword, level, favOnly) {
  const filter = {};
  if (keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = { $regex: escaped, $options: "i" };
    filter.$or = [{ name: expression }, { ingredients: expression }];
  }
  if (level) filter.level = level;
  if (favOnly) filter.favorite = true;
  return filter;
}

function publicRecipe(recipe, categoryName) {
  const { _id, nameKey, ...publicFields } = recipe;
  return {
    ...publicFields,
    category: categoryName || "",
    author: recipe.authorName || ""
  };
}

async function validateRecipe(body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const category = typeof body.category === "string" ? body.category.trim() : "";
  const level = typeof body.level === "string" ? body.level : "Dễ";
  const time = Number(body.time);
  const servings = Number(body.servings);
  const ingredients = Array.isArray(body.ingredients) ? body.ingredients : [];
  const steps = Array.isArray(body.steps) ? body.steps : [];

  if (name.length < 2 || name.length > 60) {
    return { error: "Tên món phải từ 2 đến 60 ký tự." };
  }
  if (!levels.has(level)) {
    return { error: "Độ khó không hợp lệ." };
  }
  if (!Number.isInteger(time) || time < 1 || time > 1440) {
    return { error: "Thời gian phải là số nguyên từ 1 đến 1440 phút." };
  }
  if (!Number.isInteger(servings) || servings < 1 || servings > 50) {
    return { error: "Số người ăn phải là số nguyên từ 1 đến 50." };
  }
  if (!ingredients.length || ingredients.length > 100 ||
      ingredients.some((item) => typeof item !== "string" || !item.trim() || item.length > 500)) {
    return { error: "Cần từ 1 đến 100 nguyên liệu hợp lệ." };
  }
  if (!steps.length || steps.length > 100 ||
      steps.some((item) => typeof item !== "string" || !item.trim() || item.length > 1000)) {
    return { error: "Cần từ 1 đến 100 bước làm hợp lệ." };
  }

  const categoryRecord = await getDatabase().collection("categories").findOne({ name: category });
  if (!categoryRecord) {
    return { error: "Vui lòng chọn một danh mục có sẵn." };
  }

  return {
    value: {
      name,
      nameKey: name.toLocaleLowerCase("vi"),
      categoryId: categoryRecord.id,
      level,
      time,
      servings,
      ingredients: ingredients.map((item) => item.trim()),
      steps: steps.map((item) => item.trim())
    }
  };
}

router.get("/", async (req, res) => {
  const pageValue = Number.parseInt(req.query.page, 10);
  const limitValue = Number.parseInt(req.query.limit, 10);
  const page = Number.isInteger(pageValue) && pageValue > 0 ? pageValue : 1;
  const limit = Number.isInteger(limitValue) && limitValue > 0
    ? Math.min(limitValue, 100)
    : 6;
  const keyword = typeof req.query.keyword === "string" ? req.query.keyword.trim() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const level = typeof req.query.level === "string" ? req.query.level.trim() : "";
  const favOnly = req.query.favOnly === "true" || req.query.favOnly === "1";
  const filter = makeRecipeFilter(keyword, level, favOnly);
  const categories = getDatabase().collection("categories");
  if (category) {
    const categoryRecord = await categories.findOne({ name: category });
    if (!categoryRecord) {
      return res.json({ recipes: [], total: 0, page, limit, totalPages: 1 });
    }
    filter.categoryId = categoryRecord.id;
  }

  const total = await getDatabase().collection("recipes").countDocuments(filter);
  const pageCount = Math.ceil(total / limit) || 1;
  const currentPage = Math.min(page, pageCount);
  const sort = sortOptions[req.query.sort] || sortOptions.newest;
  const records = await getDatabase().collection("recipes")
    .find(filter, { projection: { _id: 0 } })
    .sort(sort)
    .skip((currentPage - 1) * limit)
    .limit(limit)
    .toArray();
  const categoryRecords = await categories.find().toArray();
  const categoryNames = new Map(categoryRecords.map((item) => [item.id, item.name]));
  const recipes = records.map((recipe) => publicRecipe(recipe, categoryNames.get(recipe.categoryId)));

  return res.json({
    recipes,
    total,
    page: currentPage,
    limit,
    totalPages: pageCount
  });
});

router.get("/stats", async (req, res) => {
  const stats = await getDatabase().collection("recipes").aggregate([
    {
      $group: {
        _id: null,
        total: { $sum: 1 },
        fav: { $sum: { $cond: ["$favorite", 1, 0] } },
        quick: { $sum: { $cond: [{ $lte: ["$time", 30] }, 1, 0] } },
        avgTime: { $avg: "$time" }
      }
    }
  ]).next();

  return res.json({
    total: stats ? stats.total : 0,
    fav: stats ? stats.fav : 0,
    quick: stats ? stats.quick : 0,
    avg: stats ? Math.round(stats.avgTime || 0) : 0
  });
});

router.get("/mine", authenticateToken, async (req, res) => {
  const total = await getDatabase().collection("recipes")
    .countDocuments({ authorId: req.user.id });
  return res.json({ total });
});

router.get("/random", async (req, res) => {
  const recipe = await getDatabase().collection("recipes")
    .aggregate([{ $sample: { size: 1 } }])
    .next();
  if (!recipe) {
    return res.status(404).json({ message: "Chưa có công thức nào để gợi ý!" });
  }
  const category = await getDatabase().collection("categories")
    .findOne({ id: recipe.categoryId });
  return res.json({ recipe: publicRecipe(recipe, category && category.name) });
});

router.get("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }

  const recipe = await getDatabase().collection("recipes").findOne(
    { id },
    { projection: { _id: 0 } }
  );
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy công thức!" });
  }
  const category = await getDatabase().collection("categories")
    .findOne({ id: recipe.categoryId });
  return res.json({ recipe: publicRecipe(recipe, category && category.name) });
});

router.post("/", authenticateToken, async (req, res) => {
  const validated = await validateRecipe(req.body || {});
  if (validated.error) {
    return res.status(400).json({ message: validated.error });
  }

  const recipe = {
    id: await nextId("recipes"),
    ...validated.value,
    favorite: false,
    authorId: req.user.id,
    authorName: req.user.fullName || req.user.username,
    createdAt: new Date().toISOString()
  };
  await getDatabase().collection("recipes").insertOne(recipe);
  return res.status(201).json({
    message: "Thêm công thức thành công!",
    recipeId: recipe.id
  });
});

router.put("/:id", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }
  const recipes = getDatabase().collection("recipes");
  const recipe = await recipes.findOne({ id });
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy món ăn!" });
  }
  if (recipe.authorId !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ message: "Bạn không có quyền chỉnh sửa công thức này!" });
  }

  const validated = await validateRecipe(req.body || {});
  if (validated.error) {
    return res.status(400).json({ message: validated.error });
  }
  await recipes.updateOne({ id }, { $set: validated.value });
  return res.json({ message: "Cập nhật công thức thành công!" });
});

router.delete("/:id", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }
  const recipes = getDatabase().collection("recipes");
  const recipe = await recipes.findOne({ id });
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy món ăn!" });
  }
  if (recipe.authorId !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ message: "Bạn không có quyền xóa công thức này!" });
  }

  await recipes.deleteOne({ id });
  await getDatabase().collection("reviews").deleteMany({ recipeId: id });
  return res.json({ message: `Đã xóa công thức "${recipe.name}" thành công!` });
});

router.patch("/:id/favorite", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }
  const recipes = getDatabase().collection("recipes");
  const recipe = await recipes.findOne({ id });
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy công thức!" });
  }
  if (recipe.authorId !== req.user.id && req.user.role !== "admin") {
    return res.status(403).json({ message: "Bạn không có quyền thay đổi công thức này!" });
  }

  const favorite = !recipe.favorite;
  await recipes.updateOne({ id }, { $set: { favorite } });
  return res.json({
    message: favorite ? "Đã thêm vào yêu thích ❤️" : "Đã bỏ yêu thích",
    favorite
  });
});

module.exports = router;

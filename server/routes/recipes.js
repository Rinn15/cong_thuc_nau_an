const express = require("express");
const { getDatabase, nextId } = require("../database");
const { authenticateToken } = require("../middleware/auth");
const { estimateRecipeCalories } = require("../calorie-estimator");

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

function makeRecipeFilter(keyword, level, favOnly, authorId) {
  const filter = {};
  if (keyword) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const expression = { $regex: escaped, $options: "i" };
    filter.$or = [{ name: expression }, { ingredients: expression }];
  }
  if (level) filter.level = level;
  if (favOnly) filter.favorite = true;
  if (authorId) filter.authorId = authorId;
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
  const calories = Number(body.calories);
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
  if (!Number.isInteger(calories) || calories < 1 || calories > 10000) {
    return { error: "Calo phải là số nguyên từ 1 đến 10000." };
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
      calories,
      ingredients: ingredients.map((item) => item.trim()),
      steps: steps.map((item) => item.trim())
    }
  };
}

router.get("/", async (req, res) => {
  const keyword = typeof req.query.keyword === "string" ? req.query.keyword.trim() : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const level = typeof req.query.level === "string" ? req.query.level.trim() : "";
  const favOnly = req.query.favOnly === "true" || req.query.favOnly === "1";
  const authorId = parseId(req.query.authorId);
  const filter = makeRecipeFilter(keyword, level, favOnly, authorId);

  const categories = getDatabase().collection("categories");
  if (category) {
    const categoryRecord = await categories.findOne({ name: category });
    if (!categoryRecord) {
      return res.json({ recipes: [], total: 0 });
    }
    filter.categoryId = categoryRecord.id;
  }

  const sort = sortOptions[req.query.sort] || sortOptions.newest;
  const records = await getDatabase().collection("recipes")
    .find(filter, { projection: { _id: 0 } })
    .sort(sort)
    .toArray();
  const categoryRecords = await categories.find().toArray();
  const categoryNames = new Map(categoryRecords.map((item) => [item.id, item.name]));
  const recipes = records.map((recipe) => publicRecipe(recipe, categoryNames.get(recipe.categoryId)));

  return res.json({
    recipes,
    total: recipes.length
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
  const filter = {};
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const level = typeof req.query.level === "string" ? req.query.level.trim() : "";
  const maxTime = Number(req.query.maxTime);
  const countParameter = req.query.count;
  const isListRequest = countParameter !== undefined;
  const count = isListRequest ? Number(countParameter) : 1;

  if (isListRequest &&
      (typeof countParameter !== "string" || !Number.isInteger(count) || count < 1 || count > 3)) {
    return res.status(400).json({ message: "Số món gợi ý phải từ 1 đến 3." });
  }

  if (category) {
    const categoryRecord = await getDatabase().collection("categories").findOne({ name: category });
    if (!categoryRecord) {
      return res.status(404).json({ message: "Không tìm thấy loại món phù hợp." });
    }
    filter.categoryId = categoryRecord.id;
  }
  if (level) filter.level = level;
  if (Number.isInteger(maxTime) && maxTime > 0) filter.time = { $lte: maxTime };

  const recipes = await getDatabase().collection("recipes")
    .aggregate([{ $match: filter }, { $sample: { size: count } }])
    .toArray();
  if (isListRequest && recipes.length === 0) {
    return res.json({ recipes: [], total: 0 });
  }
  if (!recipes.length) {
    return res.status(404).json({ message: "Chưa có công thức nào để gợi ý!" });
  }

  const categoryRecords = await getDatabase().collection("categories").find().toArray();
  const categoryNames = new Map(categoryRecords.map((item) => [item.id, item.name]));
  const publicRecipes = recipes.map((recipe) =>
    publicRecipe(recipe, categoryNames.get(recipe.categoryId))
  );

  if (isListRequest) {
    return res.json({ recipes: publicRecipes, total: publicRecipes.length });
  }
  return res.json({ recipe: publicRecipes[0] });
});

// Lấy danh sách các công thức người dùng đã lưu
router.get("/saved/all", authenticateToken, async (req, res) => {
  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: req.user.id });
  const savedIds = Array.isArray(user && user.savedRecipeIds) ? user.savedRecipeIds : [];
  const categories = await getDatabase().collection("categories").find().toArray();
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
  const savedRecipeEdits = user && user.savedRecipeEdits &&
    typeof user.savedRecipeEdits === "object" && !Array.isArray(user.savedRecipeEdits)
    ? user.savedRecipeEdits
    : {};
  const savedRecipes = savedIds.length
    ? await getDatabase().collection("recipes")
      .find({ id: { $in: savedIds } }, { projection: { _id: 0 } })
      .toArray()
    : [];
  const keyword = typeof req.query.keyword === "string"
    ? req.query.keyword.trim().toLocaleLowerCase("vi")
    : "";
  const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
  const level = typeof req.query.level === "string" ? req.query.level.trim() : "";
  const favOnly = req.query.favOnly === "true" || req.query.favOnly === "1";
  const sort = sortOptions[req.query.sort] || sortOptions.newest;
  const [sortField, sortDirection] = Object.entries(sort)[0];

  const recipes = savedRecipes.map((recipe) => ({
    ...recipe,
    ...(savedRecipeEdits[String(recipe.id)] || {}),
    id: recipe.id,
    isSavedCopy: true
  })).filter((recipe) => {
    const categoryName = categoryNames.get(recipe.categoryId) || "";
    if (category && categoryName !== category) return false;
    if (level && recipe.level !== level) return false;
    if (favOnly && !recipe.favorite) return false;
    if (keyword) {
      const searchableText = [recipe.name].concat(
        Array.isArray(recipe.ingredients) ? recipe.ingredients : []
      ).join(" ").toLocaleLowerCase("vi");
      if (!searchableText.includes(keyword)) return false;
    }
    return true;
  }).sort((left, right) => {
    const leftValue = sortField === "nameKey"
      ? String(left.nameKey || left.name).toLocaleLowerCase("vi")
      : left[sortField];
    const rightValue = sortField === "nameKey"
      ? String(right.nameKey || right.name).toLocaleLowerCase("vi")
      : right[sortField];
    if (leftValue === rightValue) return 0;
    return (leftValue < rightValue ? -1 : 1) * sortDirection;
  });

  const publicList = recipes.map((recipe) =>
    publicRecipe(recipe, categoryNames.get(recipe.categoryId))
  );
  return res.json({ recipes: publicList, total: publicList.length });
});

router.put("/:id/saved-copy", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne(
    { id: req.user.id },
    { projection: { savedRecipeIds: 1 } }
  );
  const savedIds = Array.isArray(user && user.savedRecipeIds) ? user.savedRecipeIds : [];
  if (!savedIds.includes(id)) {
    return res.status(403).json({ message: "Bạn chỉ có thể sửa công thức đã lưu trong tài khoản của mình." });
  }

  const original = await getDatabase().collection("recipes").findOne({ id });
  if (!original) {
    return res.status(404).json({ message: "Không tìm thấy công thức gốc." });
  }

  const validated = await validateRecipe(req.body || {});
  if (validated.error) {
    return res.status(400).json({ message: validated.error });
  }

  const savedCopyPath = "savedRecipeEdits." + id;
  const result = await users.updateOne(
    { id: req.user.id, savedRecipeIds: id },
    {
      $set: {
        [savedCopyPath]: {
          ...validated.value,
          updatedAt: new Date().toISOString()
        }
      }
    }
  );
  if (!result.matchedCount) {
    return res.status(403).json({ message: "Công thức không còn trong danh sách đã lưu." });
  }

  return res.json({
    message: "Đã cập nhật bản đã lưu riêng. Công thức gốc vẫn được giữ nguyên."
  });
});

// Lưu / Bỏ lưu công thức (Toggle Save)
router.post("/:id/save", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }

  const recipe = await getDatabase().collection("recipes").findOne({ id });
  if (!recipe) {
    return res.status(404).json({ message: "Không tìm thấy công thức!" });
  }

  const users = getDatabase().collection("users");
  const user = await users.findOne({ id: req.user.id });
  const savedIds = Array.isArray(user && user.savedRecipeIds) ? user.savedRecipeIds : [];
  const isAlreadySaved = savedIds.includes(id);

  if (isAlreadySaved) {
    await users.updateOne(
      { id: req.user.id },
      { $pull: { savedRecipeIds: id } }
    );
    const updatedUser = await users.findOne({ id: req.user.id });
    return res.json({
      saved: false,
      message: `Đã bỏ lưu món "${recipe.name}".`,
      savedRecipeIds: updatedUser.savedRecipeIds || []
    });
  } else {
    await users.updateOne(
      { id: req.user.id },
      { $addToSet: { savedRecipeIds: id } }
    );
    const updatedUser = await users.findOne({ id: req.user.id });
    return res.json({
      saved: true,
      message: `Đã lưu món "${recipe.name}" vào mục "Đã lưu"! (Người nấu: ${recipe.authorName || "Cộng đồng"}) ⭐`,
      savedRecipeIds: updatedUser.savedRecipeIds || []
    });
  }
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

router.post("/:id/clone", authenticateToken, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) {
    return res.status(400).json({ message: "Mã công thức không hợp lệ." });
  }

  const recipes = getDatabase().collection("recipes");
  const source = await recipes.findOne({ id });
  if (!source) {
    return res.status(404).json({ message: "Không tìm thấy công thức để sao chép." });
  }

  const authorName = req.user.fullName || req.user.username;
  let newName = source.name + " (Bếp của " + authorName + ")";
  let nameKey = newName.toLocaleLowerCase("vi");

  let counter = 1;
  while (await recipes.findOne({ nameKey })) {
    counter++;
    newName = source.name + " (" + authorName + " - Bản " + counter + ")";
    nameKey = newName.toLocaleLowerCase("vi");
  }

  const clonedRecipe = {
    id: await nextId("recipes"),
    name: newName,
    nameKey,
    categoryId: source.categoryId,
    category: source.category,
    level: source.level || "Dễ",
    time: source.time || 30,
    servings: source.servings || 4,
    calories: source.calories || estimateRecipeCalories(source.ingredients, source.servings),
    ingredients: [...source.ingredients],
    steps: [...source.steps],
    favorite: false,
    authorId: req.user.id,
    authorName,
    isCloned: true,
    clonedFrom: source.id,
    createdAt: new Date().toISOString()
  };

  await recipes.insertOne(clonedRecipe);
  return res.status(201).json({
    message: `Đã lưu món "${source.name}" vào danh sách "Công thức của tôi"! 🎉`,
    recipeId: clonedRecipe.id,
    recipe: publicRecipe(clonedRecipe, source.category)
  });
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

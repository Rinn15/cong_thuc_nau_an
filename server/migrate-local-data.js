require("dotenv").config();

const { MongoClient } = require("mongodb");
const { isDeepStrictEqual } = require("node:util");

function readMongoAddress(uri, variableName) {
  if (!uri) {
    throw new Error("Hãy cấu hình " + variableName + " trước khi chạy.");
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new Error(variableName + " không phải URI MongoDB hợp lệ.");
  }

  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol)) {
    throw new Error(variableName + " phải dùng giao thức MongoDB.");
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0]);
  if (!databaseName) {
    throw new Error(variableName + " cần có tên database trong URI.");
  }

  return {
    host: parsed.hostname.toLowerCase(),
    databaseName
  };
}

function normalizeHost(host) {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host) ? "local" : host;
}

function getMigrationKey(sourceDatabaseName, reviewId) {
  return "local:" + sourceDatabaseName + ":review:" + reviewId;
}

function recipeContent(recipe, categoryId) {
  const { _id, id, authorId, categoryId: sourceCategoryId, ...content } = recipe;
  return { ...content, categoryId };
}

async function getNextId(database, collectionName) {
  const highestRecord = await database.collection(collectionName)
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();
  const counter = await database.collection("counters").findOne({ _id: collectionName });
  return Math.max(highestRecord ? highestRecord.id : 0, counter ? counter.seq : 0) + 1;
}

async function reserveIds(database, collectionName, count) {
  if (count === 0) return [];

  const highestRecord = await database.collection(collectionName)
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();
  const counters = database.collection("counters");
  await counters.updateOne(
    { _id: collectionName },
    { $max: { seq: highestRecord ? highestRecord.id : 0 } },
    { upsert: true }
  );
  const result = await counters.findOneAndUpdate(
    { _id: collectionName },
    { $inc: { seq: count } },
    { returnDocument: "after", includeResultMetadata: true }
  );

  if (!result.value || !Number.isInteger(result.value.seq)) {
    throw new Error("Không thể dành mã mới cho " + collectionName + ".");
  }

  const firstId = result.value.seq - count + 1;
  return Array.from({ length: count }, (_value, index) => firstId + index);
}

async function migrateLocalData() {
  const sourceUri = process.env.MONGODB_URI;
  const targetUri = process.env.TARGET_MONGODB_URI;
  const sourceAddress = readMongoAddress(sourceUri, "MONGODB_URI");
  const targetAddress = readMongoAddress(targetUri, "TARGET_MONGODB_URI");

  if (
    normalizeHost(sourceAddress.host) === normalizeHost(targetAddress.host) &&
    sourceAddress.databaseName === targetAddress.databaseName
  ) {
    throw new Error("Database nguồn và đích giống nhau; đã dừng để tránh tự chép dữ liệu.");
  }

  const applyChanges = process.argv.includes("--apply");
  const sourceClient = new MongoClient(sourceUri, { serverSelectionTimeoutMS: 10000 });
  const targetClient = new MongoClient(targetUri, { serverSelectionTimeoutMS: 10000 });

  try {
    await sourceClient.connect();
    await targetClient.connect();

    const sourceDatabase = sourceClient.db(sourceAddress.databaseName);
    const targetDatabase = targetClient.db(targetAddress.databaseName);
    const [sourceCategories, targetCategories, sourceRecipes, sourceReviews, targetRecipes] =
      await Promise.all([
        sourceDatabase.collection("categories").find().toArray(),
        targetDatabase.collection("categories").find().toArray(),
        sourceDatabase.collection("recipes").find().toArray(),
        sourceDatabase.collection("reviews").find().toArray(),
        targetDatabase.collection("recipes").find().toArray()
      ]);

    const targetCategoryIds = new Map(targetCategories.map((category) => [category.name, category.id]));
    const sourceCategoryNames = new Map(sourceCategories.map((category) => [category.id, category.name]));
    const categoryIdMap = new Map();
    for (const category of sourceCategories) {
      const targetId = targetCategoryIds.get(category.name);
      if (!Number.isInteger(targetId)) {
        throw new Error("Database đích thiếu danh mục \"" + category.name + "\". Không có dữ liệu nào được chép.");
      }
      categoryIdMap.set(category.id, targetId);
    }

    const targetRecipesByName = new Map(targetRecipes.map((recipe) => [recipe.nameKey, recipe]));
    const recipePlan = [];
    for (const recipe of sourceRecipes) {
      const categoryName = sourceCategoryNames.get(recipe.categoryId);
      const targetCategoryId = categoryIdMap.get(recipe.categoryId);
      if (!categoryName || !Number.isInteger(targetCategoryId)) {
        throw new Error("Công thức \"" + recipe.name + "\" có danh mục không hợp lệ.");
      }

      const existingRecipe = targetRecipesByName.get(recipe.nameKey);
      if (existingRecipe) {
        if (!isDeepStrictEqual(
          recipeContent(existingRecipe, targetCategoryId),
          recipeContent(recipe, targetCategoryId)
        )) {
          throw new Error(
            "Database đích đã có món \"" + recipe.name +
            "\" nhưng nội dung khác. Đã dừng, không ghi đè dữ liệu."
          );
        }
        recipePlan.push({ sourceRecipe: recipe, targetRecipeId: existingRecipe.id });
      } else {
        recipePlan.push({ sourceRecipe: recipe, targetCategoryId });
      }
    }

    const sourceReviewKeys = sourceReviews.map((review) =>
      getMigrationKey(sourceAddress.databaseName, review.id)
    );
    const existingReviewRecords = sourceReviewKeys.length
      ? await targetDatabase.collection("reviews")
        .find({ _id: { $in: sourceReviewKeys } }, { projection: { _id: 1 } })
        .toArray()
      : [];
    const existingReviewKeys = new Set(existingReviewRecords.map((review) => review._id));
    const reviewsToAdd = sourceReviews.filter((review) =>
      !existingReviewKeys.has(getMigrationKey(sourceAddress.databaseName, review.id))
    );
    const newRecipes = recipePlan.filter((item) => item.targetRecipeId === undefined);

    console.log(JSON.stringify({
      mode: applyChanges ? "apply" : "dry-run",
      sourceDatabase: sourceAddress.databaseName,
      targetDatabase: targetAddress.databaseName,
      sourceRecipes: sourceRecipes.length,
      sourceReviews: sourceReviews.length,
      recipesToAdd: newRecipes.length,
      reviewsToAdd: reviewsToAdd.length,
      existingOnlineAccountsChanged: false
    }));

    if (!applyChanges) {
      console.log("Chỉ xem trước, chưa ghi dữ liệu. Thêm --apply để chép các mục còn thiếu.");
      return;
    }

    const reservedRecipeIds = await reserveIds(targetDatabase, "recipes", newRecipes.length);
    let reservedRecipeIndex = 0;
    const recipeIdMap = new Map();
    const recipesToInsert = [];

    for (const item of recipePlan) {
      let targetRecipeId = item.targetRecipeId;
      if (targetRecipeId === undefined) {
        targetRecipeId = reservedRecipeIds[reservedRecipeIndex];
        reservedRecipeIndex++;

        const recipe = { ...item.sourceRecipe };
        delete recipe._id;
        recipe.id = targetRecipeId;
        recipe.categoryId = item.targetCategoryId;
        recipe.authorId = null;
        recipesToInsert.push(recipe);
      }
      recipeIdMap.set(item.sourceRecipe.id, targetRecipeId);
    }

    if (recipesToInsert.length) {
      await targetDatabase.collection("recipes").insertMany(recipesToInsert);
    }

    const reservedReviewIds = await reserveIds(targetDatabase, "reviews", reviewsToAdd.length);
    const reviewsToInsert = reviewsToAdd.map((review, index) => {
      const targetRecipeId = recipeIdMap.get(review.recipeId);
      if (!Number.isInteger(targetRecipeId)) {
        throw new Error("Đánh giá " + review.id + " không liên kết được với công thức.");
      }

      const migratedReview = { ...review };
      migratedReview._id = getMigrationKey(sourceAddress.databaseName, review.id);
      migratedReview.id = reservedReviewIds[index];
      migratedReview.recipeId = targetRecipeId;
      migratedReview.userId = null;
      return migratedReview;
    });

    if (reviewsToInsert.length) {
      await targetDatabase.collection("reviews").insertMany(reviewsToInsert);
    }

    console.log(
      "Đã chép " + recipesToInsert.length + " công thức và " +
      reviewsToInsert.length + " đánh giá; tài khoản online được giữ nguyên."
    );
  } finally {
    await Promise.all([sourceClient.close(), targetClient.close()]);
  }
}

migrateLocalData().catch((error) => {
  console.error("Không thể chép dữ liệu local:", error.message);
  process.exitCode = 1;
});

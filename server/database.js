const { MongoClient } = require("mongodb");
const { estimateRecipeCalories } = require("./calorie-estimator");

const collectionNames = ["users", "categories", "recipes", "reviews"];
let client;
let database;

async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("Thiếu MONGODB_URI. Hãy cấu hình kết nối trong tệp .env.");
  }

  client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
  await client.connect();
  let dbName;
  try {
    const parsed = new URL(uri);
    dbName = decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0]);
  } catch (e) {}
  database = client.db(dbName || "bep_nha_minh");

  await Promise.all([
    database.collection("users").createIndex({ username: 1 }, { unique: true }),
    database.collection("categories").createIndex({ name: 1 }, { unique: true }),
    database.collection("recipes").createIndex({ nameKey: 1 }, { unique: true }),
    database.collection("recipes").createIndex({ categoryId: 1 }),
    database.collection("recipes").createIndex({ authorId: 1 }),
    database.collection("recipes").createIndex({ createdAt: -1 }),
    database.collection("reviews").createIndex({ recipeId: 1 }),
    database.collection("reviews").createIndex({ userId: 1 })
  ]);

  await Promise.all([
    database.collection("recipes").updateMany(
      { calories: { $exists: false } },
      { $set: { calories: 300 } }
    ),
    database.collection("users").updateMany(
      { heightCm: { $exists: false } },
      { $set: { heightCm: 165 } }
    ),
    database.collection("users").updateMany(
      { weightKg: { $exists: false } },
      { $set: { weightKg: 55 } }
    )
  ]);

  await Promise.all(collectionNames.map(syncCounter));

  const recipesCollection = database.collection("recipes");
  const recipesNeedingCalories = await recipesCollection.find({}, { projection: { _id: 1, ingredients: 1, servings: 1, name: 1, steps: 1 } }).toArray();

  for (const recipe of recipesNeedingCalories) {
    await recipesCollection.updateOne(
      { _id: recipe._id },
      { $set: { calories: estimateRecipeCalories(recipe.ingredients, recipe.servings, recipe.name, recipe.steps) } }
    );
  }
  return database;
}

async function syncCounter(collectionName) {
  const highestRecord = await database.collection(collectionName)
    .find({}, { projection: { id: 1 } })
    .sort({ id: -1 })
    .limit(1)
    .next();

  await database.collection("counters").updateOne(
    { _id: collectionName },
    { $max: { seq: highestRecord ? highestRecord.id : 0 } },
    { upsert: true }
  );
}

function getDatabase() {
  if (!database) {
    throw new Error("Cơ sở dữ liệu chưa được kết nối.");
  }
  return database;
}

async function nextId(collectionName) {
  if (!collectionNames.includes(collectionName)) {
    throw new Error("Không thể tạo mã cho collection không hợp lệ.");
  }

  const counter = await getDatabase().collection("counters").findOneAndUpdate(
    { _id: collectionName },
    { $inc: { seq: 1 } },
    { returnDocument: "after", includeResultMetadata: true }
  );

  return counter.value.seq;
}

async function closeDatabase() {
  if (client) {
    await client.close();
    client = null;
    database = null;
  }
}

module.exports = {
  closeDatabase,
  connectDatabase,
  getDatabase,
  nextId
};

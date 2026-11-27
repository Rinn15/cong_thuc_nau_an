require("dotenv").config();

const Database = require("better-sqlite3");
const path = require("path");
const { isDeepStrictEqual } = require("util");
const { closeDatabase, connectDatabase, getDatabase } = require("./database");

const collectionNames = ["users", "categories", "recipes", "reviews"];

function canonicalize(value) {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalize(value[key])])
    );
  }
  return value;
}

function readSqliteData() {
  const sqlitePath = path.join(__dirname, "database.sqlite");
  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });

  try {
    const users = sqlite.prepare("SELECT * FROM users ORDER BY id").all();
    const categories = sqlite.prepare("SELECT * FROM categories ORDER BY id").all();
    const recipes = sqlite.prepare("SELECT * FROM recipes ORDER BY id").all().map((recipe) => ({
      ...recipe,
      nameKey: recipe.name.trim().toLocaleLowerCase("vi"),
      favorite: Boolean(recipe.favorite),
      ingredients: JSON.parse(recipe.ingredients),
      steps: JSON.parse(recipe.steps)
    }));
    const reviews = sqlite.prepare("SELECT * FROM reviews ORDER BY id").all();

    return { users, categories, recipes, reviews };
  } finally {
    sqlite.close();
  }
}

async function migrateCollection(database, collectionName, sourceRecords) {
  const collection = database.collection(collectionName);
  const existingRecords = await collection.find().toArray();
  const sourceById = new Map(sourceRecords.map((record) => [record.id, record]));

  for (const existing of existingRecords) {
    const { _id, ...record } = existing;
    const source = sourceById.get(record.id);
    if (!source || !isDeepStrictEqual(canonicalize(record), canonicalize(source))) {
      throw new Error(
        `Collection "${collectionName}" đã có dữ liệu không khớp; dừng để không ghi đè.`
      );
    }
  }

  const existingIds = new Set(existingRecords.map((record) => record.id));
  const missingRecords = sourceRecords.filter((record) => !existingIds.has(record.id));
  if (missingRecords.length > 0) {
    await collection.insertMany(missingRecords, { ordered: true });
  }

  return sourceRecords.length;
}

async function migrate() {
  await connectDatabase();
  const database = getDatabase();
  const sourceData = readSqliteData();

  for (const collectionName of collectionNames) {
    const records = sourceData[collectionName];
    if (records.length === 0) {
      throw new Error(`SQLite không có dữ liệu trong bảng "${collectionName}".`);
    }
    await migrateCollection(database, collectionName, records);
  }

  for (const collectionName of collectionNames) {
    const maxId = Math.max(...sourceData[collectionName].map((record) => record.id));
    await database.collection("counters").updateOne(
      { _id: collectionName },
      { $max: { seq: maxId } },
      { upsert: true }
    );
  }

  console.log("Đã sao chép dữ liệu SQLite sang MongoDB; SQLite gốc được giữ nguyên.");
  for (const collectionName of collectionNames) {
    console.log(`- ${collectionName}: ${sourceData[collectionName].length} bản ghi`);
  }
}

migrate()
  .catch((error) => {
    console.error("Không thể di trú dữ liệu:", error.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);

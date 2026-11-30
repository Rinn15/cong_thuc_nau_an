require("dotenv").config();

const { MongoClient } = require("mongodb");

const collectionNames = ["users", "categories", "recipes", "reviews"];

function readMongoAddress(uri, variableName) {
  if (!uri) {
    throw new Error("Hãy cấu hình " + variableName + " trong .env.");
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

  return {
    host: parsed.hostname.toLowerCase(),
    databaseName: decodeURIComponent(parsed.pathname.replace(/^\/+/, "").split("/")[0]) || "bep_nha_minh"
  };
}

function sameDatabase(sourceAddress, targetAddress) {
  const normalizeHost = (host) => ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)
    ? "local"
    : host;
  return normalizeHost(sourceAddress.host) === normalizeHost(targetAddress.host) &&
    sourceAddress.databaseName === targetAddress.databaseName;
}

function redactUri(message) {
  return message.replace(/mongodb(?:\+srv)?:\/\/[^@\s]+@/g, "mongodb+srv://[redacted]@");
}

async function migrateAtlasData() {
  const sourceUri = process.env.SOURCE_MONGODB_URI;
  const targetUri = process.env.MONGODB_URI;
  const sourceAddress = readMongoAddress(sourceUri, "SOURCE_MONGODB_URI");
  const targetAddress = readMongoAddress(targetUri, "MONGODB_URI");

  if (sameDatabase(sourceAddress, targetAddress)) {
    throw new Error("Database nguồn và đích giống nhau; đã dừng để tránh tự chép dữ liệu.");
  }

  const sourceClient = new MongoClient(sourceUri, { serverSelectionTimeoutMS: 10000 });
  const targetClient = new MongoClient(targetUri, { serverSelectionTimeoutMS: 10000 });

  try {
    await Promise.all([sourceClient.connect(), targetClient.connect()]);
    const sourceDatabase = sourceClient.db(sourceAddress.databaseName);
    const targetDatabase = targetClient.db(targetAddress.databaseName);
    const sourceData = Object.fromEntries(await Promise.all(
      collectionNames.map(async (name) => [
        name,
        await sourceDatabase.collection(name).find().toArray()
      ])
    ));

    if (sourceData.users.length === 0) {
      throw new Error("Atlas nguồn không có tài khoản nào để di trú.");
    }

    const targetCounts = Object.fromEntries(await Promise.all(
      collectionNames.map(async (name) => [
        name,
        await targetDatabase.collection(name).countDocuments()
      ])
    ));
    const occupiedCollections = Object.entries(targetCounts)
      .filter(([, count]) => count > 0)
      .map(([name]) => name);

    if (occupiedCollections.length > 0) {
      throw new Error(
        "Database đích đã có dữ liệu trong: " + occupiedCollections.join(", ") +
        ". Đã dừng để không ghi đè."
      );
    }

    const applyChanges = process.argv.includes("--apply");
    console.log(JSON.stringify({
      mode: applyChanges ? "apply" : "dry-run",
      sourceDatabase: sourceAddress.databaseName,
      targetDatabase: targetAddress.databaseName,
      records: Object.fromEntries(collectionNames.map((name) => [name, sourceData[name].length]))
    }));

    if (!applyChanges) {
      console.log("Chỉ xem trước, chưa ghi dữ liệu. Thêm --apply để chép dữ liệu.");
      return;
    }

    await Promise.all([
      targetDatabase.collection("users").createIndex({ username: 1 }, { unique: true }),
      targetDatabase.collection("categories").createIndex({ name: 1 }, { unique: true }),
      targetDatabase.collection("recipes").createIndex({ nameKey: 1 }, { unique: true }),
      targetDatabase.collection("recipes").createIndex({ categoryId: 1 }),
      targetDatabase.collection("recipes").createIndex({ authorId: 1 }),
      targetDatabase.collection("recipes").createIndex({ createdAt: -1 }),
      targetDatabase.collection("reviews").createIndex({ recipeId: 1 }),
      targetDatabase.collection("reviews").createIndex({ userId: 1 })
    ]);

    const session = targetClient.startSession();
    try {
      await session.withTransaction(async () => {
        for (const name of collectionNames) {
          const collection = targetDatabase.collection(name);
          if (await collection.countDocuments({}, { session }) > 0) {
            throw new Error("Database đích vừa có dữ liệu; đã dừng để không ghi đè.");
          }
          if (sourceData[name].length > 0) {
            await collection.insertMany(sourceData[name], { ordered: true, session });
          }
        }

        for (const name of collectionNames) {
          const highestId = sourceData[name].reduce(
            (highest, record) => Math.max(highest, Number(record.id) || 0),
            0
          );
          await targetDatabase.collection("counters").updateOne(
            { _id: name },
            { $max: { seq: highestId } },
            { upsert: true, session }
          );
        }
      });
    } finally {
      await session.endSession();
    }

    console.log("Đã di trú tài khoản, danh mục, công thức và đánh giá; dữ liệu nguồn được giữ nguyên.");
  } finally {
    await Promise.all([sourceClient.close(), targetClient.close()]);
  }
}

if (require.main === module) {
  migrateAtlasData().catch((error) => {
    console.error("Không thể di trú dữ liệu Atlas:", redactUri(error.message));
    process.exitCode = 1;
  });
}

module.exports = { readMongoAddress, sameDatabase };

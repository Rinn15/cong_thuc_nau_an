const assert = require("node:assert/strict");
const { spawn, spawnSync } = require("node:child_process");
const { once } = require("node:events");
const net = require("node:net");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { MongoClient } = require("mongodb");
const { estimateRecipeCalories } = require("../server/calorie-estimator");

const projectRoot = path.join(__dirname, "..");
const databaseName = "bep_nha_minh_test_" + process.pid + "_" + Date.now();
const migrationDatabaseName = databaseName + "_migration";
const mongoUri = "mongodb://127.0.0.1:27017/" + databaseName;
const migrationUri = "mongodb://127.0.0.1:27017/" + migrationDatabaseName;
const jwtSecret = require("node:crypto").randomBytes(48).toString("hex");
let mongoClient;
let server;
let serverOutput = "";
let baseUrl;

async function findAvailablePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => {
    listener.once("error", reject);
    listener.listen(0, "127.0.0.1", resolve);
  });
  const address = listener.address();
  await new Promise((resolve, reject) => {
    listener.close((error) => error ? reject(error) : resolve());
  });
  return address.port;
}

async function request(endpoint, options) {
  const response = await fetch(baseUrl + endpoint, options);
  const body = await response.json();
  return { response, body };
}

async function authenticate(username, password) {
  const { response, body } = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200, body.message);
  return body.token;
}

before(async () => {
  mongoClient = new MongoClient("mongodb://127.0.0.1:27017", {
    serverSelectionTimeoutMS: 3000
  });
  await mongoClient.connect();

  const seed = spawnSync(
    process.execPath,
    [path.join(projectRoot, "server", "seed-mongodb.js")],
    {
      cwd: projectRoot,
      encoding: "utf8",
      env: { ...process.env, MONGODB_URI: mongoUri, JWT_SECRET: jwtSecret }
    }
  );
  assert.equal(seed.status, 0, seed.stderr || seed.stdout);

  const port = await findAvailablePort();
  baseUrl = "http://127.0.0.1:" + port;
  server = spawn(process.execPath, ["server.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      MONGODB_URI: mongoUri,
      JWT_SECRET: jwtSecret,
      CORS_ORIGIN: "https://rinn15.github.io,https://dulcet-boba-8e1143.netlify.app",
      PORT: String(port)
    },
    stdio: ["ignore", "pipe", "pipe"]
  });
  server.stdout.on("data", (chunk) => { serverOutput += chunk.toString(); });
  server.stderr.on("data", (chunk) => { serverOutput += chunk.toString(); });

  let ready = false;
  for (let attempt = 0; attempt < 50; attempt++) {
    if (server.exitCode !== null) break;
    try {
      const response = await fetch(baseUrl + "/api/categories");
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(ready, true, "Máy chủ kiểm thử không khởi động được: " + serverOutput);
});

after(async () => {
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await once(server, "exit");
  }
  if (mongoClient) {
    await mongoClient.db(databaseName).dropDatabase();
    await mongoClient.db(migrationDatabaseName).dropDatabase();
    await mongoClient.close();
  }
});

test("ước tính calo phản ánh đúng cách chế biến", () => {
  const wings = estimateRecipeCalories(
    ["6 cái cánh gà", "2 muỗng đường", "1 muỗng nước mắm"],
    3,
    "Cánh gà chiên nước mắm",
    ["Chiên ngập dầu", "Pha sốt mắm đường"]
  );
  const salad = estimateRecipeCalories(
    ["300 g ức gà", "1 quả trứng", "Rau xà lách", "3 muỗng sốt mè rang"],
    2,
    "Salad ức gà áp chảo",
    ["Áp chảo", "Rưới sốt"]
  );
  assert.equal(wings, 520);
  assert.equal(salad, 460);
  assert.ok(wings > salad);
});

test("API accounts, authorization, recipe CRUD and data queries", async () => {
  const allowedOrigin = await fetch(baseUrl + "/api/categories", {
    headers: { Origin: "https://rinn15.github.io" }
  });
  assert.equal(allowedOrigin.headers.get("access-control-allow-origin"), "https://rinn15.github.io");

  const netlifyOrigin = await fetch(baseUrl + "/api/categories", {
    headers: { Origin: "https://dulcet-boba-8e1143.netlify.app" }
  });
  assert.equal(netlifyOrigin.headers.get("access-control-allow-origin"), "https://dulcet-boba-8e1143.netlify.app");

  const blockedOrigin = await fetch(baseUrl + "/api/categories", {
    headers: { Origin: "https://untrusted.example" }
  });
  assert.equal(blockedOrigin.headers.get("access-control-allow-origin"), null);

  const categories = await request("/api/categories");
  assert.equal(categories.response.status, 200);
  assert.equal(categories.body.categories.length, 4);

  const allRecipes = await request("/api/recipes?page=2&limit=2");
  assert.equal(allRecipes.response.status, 200);
  assert.equal(allRecipes.body.total, 6);
  assert.equal(allRecipes.body.recipes.length, 6);
  assert.equal("totalPages" in allRecipes.body, false);

  const search = await request("/api/recipes?keyword=ph%E1%BB%9F");
  assert.equal(search.body.total, 1);
  assert.equal(search.body.recipes[0].name, "Phở bò");

  const filtered = await request("/api/recipes?category=M%C3%B3n%20ch%C3%ADnh&level=Kh%C3%B3");
  assert.equal(filtered.body.total, 1);
  assert.equal(filtered.body.recipes[0].name, "Phở bò");

  const stats = await request("/api/recipes/stats");
  assert.deepEqual(stats.body, { total: 6, fav: 2, quick: 2, avg: 63 });

  const randomDrink = await request("/api/recipes/random?category=%C4%90%E1%BB%93%20u%E1%BB%91ng&level=D%E1%BB%85&maxTime=30");
  assert.equal(randomDrink.response.status, 200);
  assert.equal(randomDrink.body.recipe.category, "Đồ uống");
  assert.equal(randomDrink.body.recipe.level, "Dễ");
  assert.equal(randomDrink.body.recipe.time <= 30, true);

  const randomRecipesCollection = mongoClient.db(databaseName).collection("recipes");
  const randomCandidates = [91, 92, 93].map((id) => ({
    id,
    name: "Món gợi ý kiểm thử " + id,
    nameKey: "mon goi y kiem thu " + id,
    categoryId: 1,
    level: "Trung bình",
    time: 25,
    servings: 2,
    calories: 300,
    ingredients: ["200 g nguyên liệu"],
    steps: ["Nấu chín và dùng nóng."],
    favorite: false,
    authorId: 1,
    authorName: "Quản trị viên",
    createdAt: new Date().toISOString()
  }));
  await randomRecipesCollection.insertMany(randomCandidates);
  try {
    const randomSuggestions = await request(
      "/api/recipes/random?category=M%C3%B3n%20ch%C3%ADnh&level=Trung%20b%C3%ACnh&maxTime=30&count=3"
    );
    assert.equal(randomSuggestions.response.status, 200);
    assert.equal(randomSuggestions.body.total, 3);
    assert.equal(randomSuggestions.body.recipes.length, 3);
    assert.equal(new Set(randomSuggestions.body.recipes.map((recipe) => recipe.id)).size, 3);
    assert.ok(randomSuggestions.body.recipes.every((recipe) =>
      recipe.category === "Món chính" && recipe.level === "Trung bình" && recipe.time <= 30
    ));

    const noRandomMatch = await request(
      "/api/recipes/random?category=M%C3%B3n%20ch%C3%ADnh&level=Kh%C3%B3&maxTime=1&count=3"
    );
    assert.equal(noRandomMatch.response.status, 200);
    assert.deepEqual(noRandomMatch.body, { recipes: [], total: 0 });

    const invalidRandomCount = await request("/api/recipes/random?count=4");
    assert.equal(invalidRandomCount.response.status, 400);
  } finally {
    await randomRecipesCollection.deleteMany({ id: { $in: randomCandidates.map((recipe) => recipe.id) } });
  }

  const wrongLogin = await request("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "admin", password: "wrong-password" })
  });
  assert.equal(wrongLogin.response.status, 401);

  const adminToken = await authenticate("admin", "admin123");
  const userToken = await authenticate("nguyenvana", "123456");
  const adminList = await request("/api/users", {
    headers: { Authorization: "Bearer " + adminToken }
  });
  assert.equal(adminList.response.status, 200);
  assert.equal(adminList.body.stats.total, 3);

  const deniedAdminList = await request("/api/users", {
    headers: { Authorization: "Bearer " + userToken }
  });
  assert.equal(deniedAdminList.response.status, 403);

  const deniedEdit = await request("/api/recipes/1", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + userToken,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name: "Không được phép" })
  });
  assert.equal(deniedEdit.response.status, 403);

  const missingAuth = await request("/api/recipes/1/favorite", { method: "PATCH" });
  assert.equal(missingAuth.response.status, 401);

  const registration = await request("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fullName: "Người kiểm thử",
      username: "integration_user",
      password: "test-password-123",
      heightCm: 170,
      weightKg: 60
    })
  });
  assert.equal(registration.response.status, 201);
  assert.equal(registration.body.user.role, "user");
  assert.equal("password" in registration.body.user, false);

  const userId = registration.body.user.id;
  const userTokenNew = registration.body.token;
  const storedUser = await mongoClient.db(databaseName).collection("users")
    .findOne({ id: userId });
  assert.notEqual(storedUser.password, "test-password-123");
  assert.match(storedUser.password, /^\$2[aby]\$/);

  const originalRecipe = await request("/api/recipes/1");
  assert.equal(originalRecipe.response.status, 200);
  const saveOriginal = await request("/api/recipes/1/save", {
    method: "POST",
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(saveOriginal.response.status, 200);
  assert.equal(saveOriginal.body.saved, true);

  const savedRecipesBeforeEdit = await request("/api/recipes/saved/all", {
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(savedRecipesBeforeEdit.response.status, 200);
  assert.equal(savedRecipesBeforeEdit.body.recipes.length, 1);
  assert.equal(savedRecipesBeforeEdit.body.recipes[0].isSavedCopy, true);
  assert.equal(savedRecipesBeforeEdit.body.recipes[0].name, originalRecipe.body.recipe.name);

  const savedEditData = {
    name: "Phở bò bản đã lưu",
    category: originalRecipe.body.recipe.category,
    level: "Trung bình",
    time: 45,
    servings: 3,
    calories: originalRecipe.body.recipe.calories,
    ingredients: ["300 g bánh phở", "250 g thịt bò"],
    steps: ["Nấu nước dùng.", "Trụng bánh phở và chan nước dùng."]
  };
  const editUnsavedRecipe = await request("/api/recipes/2/saved-copy", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(savedEditData)
  });
  assert.equal(editUnsavedRecipe.response.status, 403);

  const unauthenticatedSavedEdit = await request("/api/recipes/1/saved-copy", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(savedEditData)
  });
  assert.equal(unauthenticatedSavedEdit.response.status, 401);

  const editSavedRecipe = await request("/api/recipes/1/saved-copy", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(savedEditData)
  });
  assert.equal(editSavedRecipe.response.status, 200);

  const savedRecipesAfterEdit = await request("/api/recipes/saved/all", {
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(savedRecipesAfterEdit.body.recipes[0].name, savedEditData.name);
  assert.equal(savedRecipesAfterEdit.body.recipes[0].time, savedEditData.time);
  const savedFilter = new URLSearchParams({
    keyword: "bản đã lưu",
    category: "Món chính",
    level: "Trung bình"
  });
  const filteredSavedRecipes = await request("/api/recipes/saved/all?" + savedFilter.toString(), {
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(filteredSavedRecipes.body.total, 1);
  assert.equal(filteredSavedRecipes.body.recipes[0].name, savedEditData.name);
  const userProfile = await request("/api/auth/me", {
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(userProfile.response.status, 200);
  assert.equal("savedRecipeEdits" in userProfile.body.user, false);

  const originalAfterSavedEdit = await request("/api/recipes/1");
  assert.equal(originalAfterSavedEdit.body.recipe.name, originalRecipe.body.recipe.name);
  assert.equal(originalAfterSavedEdit.body.recipe.time, originalRecipe.body.recipe.time);
  const homeRecipe = await request("/api/recipes?keyword=ph%E1%BB%9F");
  assert.equal(homeRecipe.body.recipes[0].name, originalRecipe.body.recipe.name);
  assert.equal("isSavedCopy" in homeRecipe.body.recipes[0], false);

  const invalidRecipe = await request("/api/recipes", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ name: "Sai", category: "Không có", time: -1 })
  });
  assert.equal(invalidRecipe.response.status, 400);

  const createdRecipe = await request("/api/recipes", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "Món kiểm thử",
      category: "Món phụ",
      level: "Dễ",
      time: 20,
      servings: 2,
      calories: 350,
      ingredients: ["1 quả cà chua"],
      steps: ["Rửa sạch"]
    })
  });
  assert.equal(createdRecipe.response.status, 201);
  const recipeId = createdRecipe.body.recipeId;

  const createdRead = await request("/api/recipes/" + recipeId);
  assert.equal(createdRead.response.status, 200);
  assert.equal(createdRead.body.recipe.authorId, userId);

  const updatedRecipe = await request("/api/recipes/" + recipeId, {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "Món kiểm thử đã sửa",
      category: "Món phụ",
      level: "Trung bình",
      time: 25,
      servings: 3,
      calories: 360,
      ingredients: ["2 quả cà chua"],
      steps: ["Rửa sạch", "Thái nhỏ"]
    })
  });
  assert.equal(updatedRecipe.response.status, 200);

  const review = await request("/api/reviews", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ recipeId, rating: 5, comment: "Thử nghiệm thành công" })
  });
  assert.equal(review.response.status, 201);
  const reviewList = await request("/api/reviews/recipe/" + recipeId);
  assert.equal(reviewList.body.reviews.length, 1);

  const invalidReview = await request("/api/reviews", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ recipeId, rating: 8, comment: "Không hợp lệ" })
  });
  assert.equal(invalidReview.response.status, 400);

  const favorite = await request("/api/recipes/" + recipeId + "/favorite", {
    method: "PATCH",
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(favorite.response.status, 200);
  assert.equal(favorite.body.favorite, true);

  const newPassword = await request("/api/auth/change-password", {
    method: "PUT",
    headers: {
      Authorization: "Bearer " + userTokenNew,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      currentPassword: "test-password-123",
      newPassword: "test-password-456"
    })
  });
  assert.equal(newPassword.response.status, 200);
  assert.equal((await authenticate("integration_user", "test-password-456")) !== "", true);

  const status = await request("/api/users/" + userId + "/status", {
    method: "PATCH",
    headers: { Authorization: "Bearer " + adminToken }
  });
  assert.equal(status.response.status, 200);
  const blockedRequest = await request("/api/auth/me", {
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(blockedRequest.response.status, 401);

  const unblocked = await request("/api/users/" + userId + "/status", {
    method: "PATCH",
    headers: { Authorization: "Bearer " + adminToken }
  });
  assert.equal(unblocked.response.status, 200);

  const deletedRecipe = await request("/api/recipes/" + recipeId, {
    method: "DELETE",
    headers: { Authorization: "Bearer " + userTokenNew }
  });
  assert.equal(deletedRecipe.response.status, 200);
  const missingRecipe = await request("/api/recipes/" + recipeId);
  assert.equal(missingRecipe.response.status, 404);
});

test("demo content adds only missing records and can be run repeatedly", async () => {
  const database = mongoClient.db(databaseName);
  const before = {
    users: await database.collection("users").countDocuments(),
    recipes: await database.collection("recipes").countDocuments(),
    reviews: await database.collection("reviews").countDocuments()
  };
  const originalRecipe = await database.collection("recipes").findOne({ name: "Phở bò" });

  function runDemoContent() {
    return spawnSync(
      process.execPath,
      [path.join(projectRoot, "server", "add-demo-content.js")],
      {
        cwd: projectRoot,
        encoding: "utf8",
        env: { ...process.env, MONGODB_URI: mongoUri, JWT_SECRET: jwtSecret }
      }
    );
  }

  const firstRun = runDemoContent();
  assert.equal(firstRun.status, 0, firstRun.stderr || firstRun.stdout);
  assert.match(firstRun.stdout, /Đã thêm 10 món, 5 tài khoản DEMO và 20 đánh giá mẫu/);

  const afterFirstRun = {
    users: await database.collection("users").countDocuments(),
    recipes: await database.collection("recipes").countDocuments(),
    reviews: await database.collection("reviews").countDocuments()
  };
  assert.deepEqual(afterFirstRun, {
    users: before.users + 5,
    recipes: before.recipes + 10,
    reviews: before.reviews + 20
  });
  assert.deepEqual(await database.collection("recipes").findOne({ name: "Phở bò" }), originalRecipe);

  const secondRun = runDemoContent();
  assert.equal(secondRun.status, 0, secondRun.stderr || secondRun.stdout);
  assert.match(secondRun.stdout, /Đã thêm 0 món, 0 tài khoản DEMO và 0 đánh giá mẫu/);
  assert.deepEqual({
    users: await database.collection("users").countDocuments(),
    recipes: await database.collection("recipes").countDocuments(),
    reviews: await database.collection("reviews").countDocuments()
  }, afterFirstRun);
});

test("local data migration is add-only, keeps online users and can be repeated", async () => {
  const sourceDatabase = mongoClient.db(databaseName);
  const targetDatabase = mongoClient.db(migrationDatabaseName);

  await targetDatabase.collection("users").insertOne({
    id: 1,
    username: "online_admin",
    role: "admin"
  });
  await targetDatabase.collection("categories").insertMany([
    { id: 1, name: "Món chính" },
    { id: 2, name: "Món phụ" },
    { id: 3, name: "Tráng miệng" },
    { id: 4, name: "Đồ uống" }
  ]);
  const existingRecipe = {
    id: 100,
    name: "Món đã có online",
    nameKey: "món đã có online",
    categoryId: 1,
    level: "Dễ",
    time: 20,
    servings: 2,
    ingredients: ["Rau"],
    steps: ["Nấu"],
    favorite: false,
    authorId: 1,
    authorName: "Tài khoản online",
    createdAt: new Date().toISOString()
  };
  const existingReview = {
    id: 100,
    recipeId: existingRecipe.id,
    userId: 1,
    userName: "Tài khoản online",
    avatar: "👤",
    rating: 5,
    comment: "Đánh giá đã có",
    createdAt: new Date().toISOString()
  };
  const savedExistingRecipe = {
    ...existingRecipe,
    _id: (await targetDatabase.collection("recipes").insertOne(existingRecipe)).insertedId
  };
  const savedExistingReview = {
    ...existingReview,
    _id: (await targetDatabase.collection("reviews").insertOne(existingReview)).insertedId
  };
  await targetDatabase.collection("counters").insertMany([
    { _id: "recipes", seq: 100 },
    { _id: "reviews", seq: 100 }
  ]);

  function runMigration(args) {
    return spawnSync(
      process.execPath,
      [path.join(projectRoot, "server", "migrate-local-data.js"), ...args],
      {
        cwd: projectRoot,
        encoding: "utf8",
        env: {
          ...process.env,
          MONGODB_URI: mongoUri,
          TARGET_MONGODB_URI: migrationUri
        }
      }
    );
  }

  const preview = runMigration([]);
  assert.equal(preview.status, 0, preview.stderr || preview.stdout);
  assert.match(preview.stdout, /"mode":"dry-run"/);
  assert.match(preview.stdout, /"recipesToAdd":16/);
  assert.match(preview.stdout, /"reviewsToAdd":23/);
  assert.equal(await targetDatabase.collection("recipes").countDocuments(), 1);
  assert.equal(await targetDatabase.collection("reviews").countDocuments(), 1);

  const firstApply = runMigration(["--apply"]);
  assert.equal(firstApply.status, 0, firstApply.stderr || firstApply.stdout);
  assert.match(firstApply.stdout, /Đã chép 16 công thức và 23 đánh giá/);
  assert.equal(await targetDatabase.collection("users").countDocuments(), 1);
  assert.equal(await targetDatabase.collection("categories").countDocuments(), 4);
  assert.equal(await targetDatabase.collection("recipes").countDocuments(), 17);
  assert.equal(await targetDatabase.collection("reviews").countDocuments(), 24);
  assert.deepEqual(
    await targetDatabase.collection("recipes").findOne({ id: existingRecipe.id }),
    savedExistingRecipe
  );
  assert.deepEqual(
    await targetDatabase.collection("reviews").findOne({ id: existingReview.id }),
    savedExistingReview
  );

  const importedRecipe = await targetDatabase.collection("recipes").findOne({ name: "Phở bò" });
  const importedReview = await targetDatabase.collection("reviews").findOne({
    userName: "Nguyễn Văn A",
    comment: "Nước dùng phở bò rất thanh và đậm đà đúng điệu truyền thống!"
  });
  assert.equal(importedRecipe.authorId, null);
  assert.equal(importedReview.userId, null);

  const secondApply = runMigration(["--apply"]);
  assert.equal(secondApply.status, 0, secondApply.stderr || secondApply.stdout);
  assert.match(secondApply.stdout, /"recipesToAdd":0/);
  assert.match(secondApply.stdout, /"reviewsToAdd":0/);
  assert.equal(await targetDatabase.collection("recipes").countDocuments(), 17);
  assert.equal(await targetDatabase.collection("reviews").countDocuments(), 24);
});

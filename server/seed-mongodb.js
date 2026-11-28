require("dotenv").config();

const bcrypt = require("bcryptjs");
const { estimateRecipeCalories } = require("./calorie-estimator");
const { closeDatabase, connectDatabase, getDatabase } = require("./database");

async function seedDatabase() {
  await connectDatabase();
  const database = getDatabase();
  const collectionNames = ["users", "categories", "recipes", "reviews"];
  const counts = await Promise.all(
    collectionNames.map((name) => database.collection(name).countDocuments())
  );
  if (counts.some((count) => count > 0)) {
    throw new Error("Chỉ nạp dữ liệu mẫu khi các collection đang trống; không có dữ liệu nào bị thay đổi.");
  }

  const adminPassword = await bcrypt.hash("admin123", 10);
  const userPassword = await bcrypt.hash("123456", 10);
  const createdAt = new Date().toISOString();

  await database.collection("users").insertMany([
    {
      id: 1,
      username: "admin",
      password: adminPassword,
      fullName: "Quản trị viên",
      email: "admin@bepnhaminh.vn",
      phone: "0900000000",
      bio: "Quản trị viên hệ thống Bếp Nhà Mình",
      avatar: "🛡️",
      role: "admin",
      status: "active",
      createdAt
    },
    {
      id: 2,
      username: "nguyenvana",
      password: userPassword,
      fullName: "Nguyễn Văn A",
      email: "nguyenvana@gmail.com",
      phone: "0912345678",
      bio: "Đam mê nấu ăn gia đình và ẩm thực ba miền.",
      avatar: "👨‍🍳",
      role: "user",
      status: "active",
      createdAt
    },
    {
      id: 3,
      username: "tranthib",
      password: userPassword,
      fullName: "Trần Thị B",
      email: "tranthib@gmail.com",
      phone: "0987654321",
      bio: "Yêu thích làm bánh ngọt và pha chế đồ uống.",
      avatar: "👩‍🍳",
      role: "user",
      status: "active",
      createdAt
    }
  ]);

  await database.collection("categories").insertMany([
    { id: 1, name: "Món chính", icon: "🍲", description: "Các món ăn chính" },
    { id: 2, name: "Món phụ", icon: "🥗", description: "Món rau và món ăn kèm" },
    { id: 3, name: "Tráng miệng", icon: "🍮", description: "Bánh, chè và món ngọt" },
    { id: 4, name: "Đồ uống", icon: "🍹", description: "Thức uống giải khát" }
  ]);

  const recipeRows = [
    ["Phở bò", 1, "Khó", 180, 4, ["500 g thịt bò", "1 kg xương ống", "400 g bánh phở", "2 củ hành tây", "1 nhánh gừng", "3 hoa hồi"], ["Ninh xương ống trong 3 tiếng", "Nướng hành, gừng rồi cho vào nồi nước dùng", "Thái mỏng thịt bò", "Trụng bánh phở, xếp thịt và chan nước dùng"], true, 1, "Quản trị viên"],
    ["Gỏi cuốn tôm thịt", 2, "Dễ", 30, 4, ["200 g tôm", "200 g thịt ba chỉ", "20 lá bánh tráng", "100 g bún", "1 bó rau sống"], ["Luộc tôm và thịt", "Thái thịt mỏng, bóc vỏ tôm", "Cuốn bánh tráng với bún, rau, tôm, thịt", "Pha nước chấm tương đậu"], false, 2, "Nguyễn Văn A"],
    ["Cá kho tộ", 1, "Trung bình", 60, 3, ["500 g cá basa", "2 muỗng nước mắm", "1 muỗng đường", "3 tép tỏi", "1 quả ớt"], ["Ướp cá với nước mắm, đường, tỏi trong 20 phút", "Thắng nước màu", "Cho cá vào kho lửa nhỏ 30 phút"], true, 2, "Nguyễn Văn A"],
    ["Chè đậu xanh", 3, "Dễ", 45, 5, ["200 g đậu xanh", "150 g đường", "200 ml nước cốt dừa", "1 lá dứa"], ["Ngâm đậu 2 tiếng", "Nấu đậu với lá dứa đến khi mềm", "Thêm đường, khuấy đều", "Chan nước cốt dừa khi ăn"], false, 3, "Trần Thị B"],
    ["Trà đào cam sả", 4, "Dễ", 15, 2, ["2 túi trà đen", "4 miếng đào ngâm", "1 quả cam", "2 cây sả", "30 ml siro đào"], ["Hãm trà với nước sôi 5 phút", "Đập dập sả, vắt cam", "Cho tất cả vào ly cùng đá và đào"], false, 3, "Trần Thị B"],
    ["Bánh flan", 3, "Trung bình", 50, 6, ["4 quả trứng", "400 ml sữa tươi", "80 g đường", "1 ống vani"], ["Làm caramel đổ vào khuôn", "Đánh trứng với sữa, đường, vani", "Lọc hỗn hợp, đổ vào khuôn", "Hấp lửa nhỏ 25 phút"], false, 1, "Quản trị viên"]
  ];

  await database.collection("recipes").insertMany(recipeRows.map((row, index) => ({
    id: index + 1,
    name: row[0],
    nameKey: row[0].toLocaleLowerCase("vi"),
    categoryId: row[1],
    level: row[2],
    time: row[3],
    servings: row[4],
    calories: estimateRecipeCalories(row[5], row[4], row[0], row[6]),
    ingredients: row[5],
    steps: row[6],
    favorite: row[7],
    authorId: row[8],
    authorName: row[9],
    createdAt
  })));

  await database.collection("reviews").insertMany([
    {
      id: 1,
      recipeId: 1,
      userId: 2,
      userName: "Nguyễn Văn A",
      avatar: "👨‍🍳",
      rating: 5,
      comment: "Nước dùng phở bò rất thanh và đậm đà đúng điệu truyền thống!",
      createdAt
    },
    {
      id: 2,
      recipeId: 2,
      userId: 3,
      userName: "Trần Thị B",
      avatar: "👩‍🍳",
      rating: 5,
      comment: "Món thanh mát, cuốn nhanh ăn kèm nước tương đậu cực ngon.",
      createdAt
    },
    {
      id: 3,
      recipeId: 5,
      userId: 2,
      userName: "Nguyễn Văn A",
      avatar: "👨‍🍳",
      rating: 5,
      comment: "Uống mùa hè rất sảng khoái, thơm mùi sả và cam.",
      createdAt
    }
  ]);

  for (const [collectionName, seq] of [["users", 3], ["categories", 4], ["recipes", 6], ["reviews", 3]]) {
    await database.collection("counters").updateOne(
      { _id: collectionName },
      { $max: { seq } },
      { upsert: true }
    );
  }
  console.log("Đã nạp 3 tài khoản, 4 danh mục, 6 công thức và 3 đánh giá mẫu.");
}

seedDatabase()
  .catch((error) => {
    console.error("Không thể nạp dữ liệu mẫu:", error.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);

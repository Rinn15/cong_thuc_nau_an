require("dotenv").config();
const { connectDatabase, getDatabase, closeDatabase } = require("./database");

// Bản đồ cập nhật thông tin người dùng sang tên thuần Việt phổ biến
const userUpdates = {
  admin: {
    fullName: "Quản trị viên",
    bio: "Quản trị viên hệ thống Bếp Nhà Mình",
    avatar: "🛡️"
  },
  nguyenvana: {
    fullName: "Nguyễn Văn An",
    bio: "Người yêu thích nấu ăn gia đình và khám phá các món ăn truyền thống.",
    avatar: "👨‍🍳"
  },
  tranthib: {
    fullName: "Trần Thị Bình",
    bio: "Đam mê làm bánh, các món tráng miệng thanh ngọt giải nhiệt mùa hè.",
    avatar: "👩‍🍳"
  },
  demo_bep_01: {
    newUsername: "nguyenminhtuan",
    fullName: "Nguyễn Minh Tuấn",
    bio: "Kỹ sư công nghệ nhưng có niềm đam mê đặc biệt với căn bếp nhỏ.",
    avatar: "👨‍🍳"
  },
  demo_bep_02: {
    newUsername: "lethithuha",
    fullName: "Lê Thị Thu Hà",
    bio: "Mẹ của hai thiên thần nhỏ, luôn tìm kiếm công thức dinh dưỡng cho gia đình.",
    avatar: "👩‍🍳"
  },
  demo_bep_03: {
    newUsername: "tranhoangnam",
    fullName: "Trần Hoàng Nam",
    bio: "Bếp trưởng gia đình, đam mê các món nướng và món nhậu cuối tuần.",
    avatar: "🧑‍🍳"
  },
  demo_bep_04: {
    newUsername: "phamthanhhuong",
    fullName: "Phạm Thanh Hương",
    bio: "Yêu thích ẩm thực chay và các món salad thanh mát, tốt cho sức khỏe.",
    avatar: "🥗"
  },
  demo_bep_05: {
    newUsername: "dangquanghuy",
    fullName: "Đặng Quang Huy",
    bio: "Thích nấu ăn, trải nghiệm gia vị đặc sản từ khắp các vùng miền Tổ quốc.",
    avatar: "🍲"
  },
  hoangnam_chef: {
    newUsername: "vuthimai",
    fullName: "Vũ Thị Mai",
    bio: "Nghệ nhân nấu ăn tại nhà, yêu thích các món canh và kho đậm đà chuẩn vị Bắc.",
    avatar: "👩‍🍳"
  },
  linhdan_bakes: {
    newUsername: "buiducthang",
    fullName: "Bùi Đức Thắng",
    bio: "Thích làm các loại chè cung đình, sinh tố và đồ uống giải nhiệt mùa hè.",
    avatar: "🍹"
  },
  minhduc_healthy: {
    newUsername: "hoangphuongthao",
    fullName: "Hoàng Phương Thảo",
    bio: "Huấn luyện viên dinh dưỡng, thích chế biến thực đơn Eat Clean ngon và lành.",
    avatar: "🥗"
  },
  lanhuong_home: {
    newUsername: "nguyenthanhlong",
    fullName: "Nguyễn Thành Long",
    bio: "Nhiếp ảnh gia yêu ẩm thực, thích tự tay chuẩn bị bữa cơm ấm cúng.",
    avatar: "🍲"
  },
  quanghuy_foodie: {
    newUsername: "doanthimy",
    fullName: "Đoàn Thị Mỹ",
    bio: "Yêu bếp nghiện nhà, luôn chăm chút từng đĩa thức ăn cho những người thân yêu.",
    avatar: "🥘"
  }
};

async function updateUsersToVietnamese() {
  await connectDatabase();
  const db = getDatabase();
  console.log("--- Bắt đầu cập nhật tên người dùng thuần Việt ---");

  for (const [oldUsername, info] of Object.entries(userUpdates)) {
    const user = await db.collection("users").findOne({ username: oldUsername });
    if (!user) continue;

    const newUsername = info.newUsername || oldUsername;
    await db.collection("users").updateOne(
      { _id: user._id },
      {
        $set: {
          username: newUsername,
          fullName: info.fullName,
          bio: info.bio,
          avatar: info.avatar
        }
      }
    );

    // Cập nhật tên tác giả trong các công thức do user này đăng
    await db.collection("recipes").updateMany(
      { authorId: user.id },
      { $set: { authorName: info.fullName } }
    );

    // Cập nhật tên người đánh giá trong các reviews của user này
    await db.collection("reviews").updateMany(
      { userId: user.id },
      { $set: { userName: info.fullName, avatar: info.avatar } }
    );

    console.log(`✅ Đã đổi @${oldUsername} -> @${newUsername} (${info.fullName})`);
  }

  // Đảm bảo user nguyenvana (id: 2) và admin (id: 1) có sẵn một số công thức làm tác giả
  // để khi đăng nhập tài khoản bất kỳ đều có "Công thức của tôi"
  const recipes = await db.collection("recipes").find().toArray();
  if (recipes.length > 0) {
    // Gán 3 món cho nguyenvana (Nguyễn Văn An, id: 2)
    const userAn = await db.collection("users").findOne({ username: "nguyenvana" });
    if (userAn) {
      const recipesToAssign = recipes.slice(0, 3);
      for (const r of recipesToAssign) {
        await db.collection("recipes").updateOne(
          { id: r.id },
          { $set: { authorId: userAn.id, authorName: userAn.fullName } }
        );
      }
      console.log(`🍳 Đã gán 3 công thức cho tài khoản @nguyenvana (${userAn.fullName})`);
    }

    // Gán 2 món cho admin (id: 1)
    const adminUser = await db.collection("users").findOne({ username: "admin" });
    if (adminUser && recipes.length > 5) {
      const adminRecipes = recipes.slice(3, 5);
      for (const r of adminRecipes) {
        await db.collection("recipes").updateOne(
          { id: r.id },
          { $set: { authorId: adminUser.id, authorName: adminUser.fullName } }
        );
      }
      console.log(`🍳 Đã gán 2 công thức cho tài khoản @admin (${adminUser.fullName})`);
    }
  }

  console.log("--- Hoàn tất cập nhật tên người dùng thuần Việt ---");
}

updateUsersToVietnamese()
  .catch((err) => {
    console.error("Lỗi:", err);
    process.exitCode = 1;
  })
  .finally(closeDatabase);

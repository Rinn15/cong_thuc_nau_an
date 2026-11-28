require("dotenv").config();

const bcrypt = require("bcryptjs");
const { estimateRecipeCalories } = require("./calorie-estimator");
const { closeDatabase, connectDatabase, getDatabase, nextId } = require("./database");

const virtualUsers = [
  {
    username: "hoangnam_chef",
    fullName: "Bếp trưởng Hoàng Nam",
    avatar: "👨‍🍳",
    email: "hoangnam.chef@gmail.com",
    phone: "0912345678",
    bio: "Bếp trưởng 10 năm kinh nghiệm ẩm thực Việt, đam mê các món truyền thống và gia vị quê hương."
  },
  {
    username: "linhdan_bakes",
    fullName: "Linh Đan Bếp Bánh",
    avatar: "👩‍🍳",
    email: "linhdan.desserts@gmail.com",
    phone: "0923456789",
    bio: "Yêu thích làm bánh ngọt, các món chè truyền thống thanh mát và tráng miệng gia đình."
  },
  {
    username: "minhduc_healthy",
    fullName: "Minh Đức EatClean",
    avatar: "🥗",
    email: "minhduc.fitcook@gmail.com",
    phone: "0934567890",
    bio: "HLV dinh dưỡng & người yêu lối sống lành mạnh. Công thức ít calo, giàu protein và ngon miệng."
  },
  {
    username: "lanhuong_home",
    fullName: "Mẹ Lan Hương",
    avatar: "🍲",
    email: "lanhuong.family@gmail.com",
    phone: "0945678901",
    bio: "Nội trợ yêu bếp. Đối với mình, mâm cơm ấm cúng cho chồng con luôn là niềm hạnh phúc lớn nhất."
  },
  {
    username: "quanghuy_foodie",
    fullName: "Quang Huy Foodie",
    avatar: "🥘",
    email: "quanghuy.streetfood@gmail.com",
    phone: "0956789012",
    bio: "Thích nấu ăn tụ tập bạn bè cuối tuần, khám phá món nhậu, món nướng và ăn vặt 3 miền."
  }
];

const virtualRecipes = [
  {
    authorUsername: "hoangnam_chef",
    name: "Sườn xào chua ngọt chuẩn vị",
    category: "Món chính",
    categoryId: 1,
    level: "Dễ",
    time: 35,
    servings: 4,
    ingredients: [
      "500 g sườn non heo chặt khúc vừa ăn",
      "2 muỗng giấm gạo hoặc cốt chanh",
      "2 muỗng đường cát",
      "2 muỗng nước mắm ngon",
      "2 muỗng tương cà tạo màu",
      "1 củ tỏi băm nhuyễn",
      "2 củ hành tím băm",
      "Hành lá và ớt tỉa hoa"
    ],
    steps: [
      "Chần sườn qua nước sôi có chút muối và gừng đập dập trong 2 phút rồi vớt ra rửa sạch để ráo.",
      "Chiên sơ sườn trên chảo dầu nóng cho xém vàng các cạnh (không chiên quá khô làm sườn bị dai).",
      "Pha nước sốt chua ngọt: đường, giấm, mắm, tương cà và 3 muỗng nước lọc khuấy tan đều.",
      "Phi thơm hành tỏi băm, trút sườn và nước sốt vào, đun lửa vừa cho sốt sệt lại và bám đều quanh sườn.",
      "Rắc hành lá, tiêu xay lên trên và dọn ra đĩa thưởng thức cùng cơm nóng."
    ]
  },
  {
    authorUsername: "hoangnam_chef",
    name: "Phở gà Hà Nội truyền thống",
    category: "Món chính",
    categoryId: 1,
    level: "Trung bình",
    time: 60,
    servings: 4,
    ingredients: [
      "1 con gà ta (khoảng 1.4 kg)",
      "500 g bánh phở tươi",
      "1 củ gừng tươi nướng thơm đập dập",
      "3 củ hành tím nướng bóc vỏ",
      "2 hạt thảo quả nướng, 1 thanh quế nhỏ",
      "Hành hoa, rau mùi, lá chanh thái chỉ",
      "Nước mắm ngon, hạt tiêu, ớt tươi"
    ],
    steps: [
      "Gà xát muối hạt và gừng rửa sạch. Cho vào nồi luộc cùng gừng nướng, hành nướng và chút muối hạt.",
      "Khi nước sôi hạ lửa nhỏ, hớt sạch bọt, luộc gà khoảng 25 phút thì tắt bếp ngâm thêm 10 phút.",
      "Vớt gà ra ngâm vào thau nước đá lạnh để da giòn vàng bóng, sau đó lọc thịt xé phay hoặc chặt miếng.",
      "Cho xương gà trở lại nồi, thêm túi quế thảo quả vào ninh liu riu thêm 30 phút, nêm nước mắm cho vừa miệng.",
      "Trần bánh phở qua nước sôi xếp vào bát, xếp thịt gà, hành lá, lá chanh rồi chan nước dùng thật sôi lên trên."
    ]
  },
  {
    authorUsername: "linhdan_bakes",
    name: "Chè hạt sen long nhãn",
    category: "Tráng miệng",
    categoryId: 3,
    level: "Dễ",
    time: 40,
    servings: 4,
    ingredients: [
      "200 g hạt sen tươi (hoặc 100g khô)",
      "200 g nhãn lồng tươi tách vỏ bỏ hạt",
      "150 g đường phèn",
      "1 bó lá dứa (lá nếp) rửa sạch"
    ],
    steps: [
      "Hạt sen lấy tâm sen để không bị đắng, rửa sạch và đem hấp chín tới (không để nát).",
      "Nhẹ nhàng lồng từng hạt sen đã chín mềm vào bên trong cùi nhãn tươi.",
      "Nấu 800ml nước với đường phèn và lá dứa cho tan thơm, vớt lá dứa ra.",
      "Cho nhãn bọc hạt sen vào nồi nước đường, đun sôi nhẹ trở lại trong 2 phút rồi tắt bếp.",
      "Để nguội, ướp lạnh trong ngăn mát tủ lạnh trước khi ăn để nhãn giữ được độ giòn sần sật."
    ]
  },
  {
    authorUsername: "minhduc_healthy",
    name: "Salad ức gà áp chảo sốt mè rang",
    category: "Món phụ",
    categoryId: 2,
    level: "Dễ",
    time: 20,
    servings: 2,
    ingredients: [
      "300 g ức gà tươi",
      "1 cây xà lách lolo xanh hoặc romaine",
      "10 quả cà chua bi bổ đôi",
      "1 quả dưa leo thái lát",
      "1 quả trứng gà luộc chín lòng đào",
      "3 muỗng sốt mè rang Kewpie",
      "Muối tiêu, dầu oliu, tỏi băm"
    ],
    steps: [
      "Ức gà khứa nhẹ vài đường, ướp với chút muối tiêu, tỏi băm và 1 muỗng cà phê dầu ô liu trong 10 phút.",
      "Áp chảo ức gà trên lửa vừa mỗi mặt khoảng 5-6 phút cho chín vàng đều, để nghỉ 3 phút rồi thái lát vừa ăn.",
      "Rau xà lách, dưa chuột, cà chua bi rửa sạch ngâm nước muối loãng, vẩy ráo nước rồi cắt miếng vừa ăn.",
      "Bày các loại rau ra đĩa sâu lòng, xếp ức gà và trứng luộc bổ đôi lên trên.",
      "Rưới sốt mè rang thơm bùi lên trên và thưởng thức ngay."
    ]
  },
  {
    authorUsername: "lanhuong_home",
    name: "Canh chua cá lóc miền Tây",
    category: "Món chính",
    categoryId: 1,
    level: "Trung bình",
    time: 35,
    servings: 4,
    ingredients: [
      "500 g cá lóc đồng làm sạch cắt khúc",
      "1 vắt me chín chua",
      "1/4 quả dứa thơm thái lát",
      "2 quả cà chua bổ múi cau",
      "1 cây bạc hà (dọc mùng), 5 quả đậu bắp",
      "100 g giá đỗ tươi",
      "Rau ngổ, ngò gai thái nhỏ, ớt chỉ thiên",
      "Nước mắm, đường, muối, tỏi phi thơm"
    ],
    steps: [
      "Cá lóc xát muối chanh rửa sạch nhớt. Ướp cá với 1 muỗng nước mắm, tiêu xay trong 10 phút.",
      "Me dầm với 1 chén nước ấm, lọc lấy nước cốt me chua.",
      "Đun sôi 1 lít nước, cho nước me và dứa, cà chua vào nấu sôi, thả cá lóc vào đun lửa vừa khoảng 10 phút.",
      "Khi cá chín tới, cho bạc hà, đậu bắp, giá đỗ vào nấu sôi lại trong 2 phút, nêm nước mắm và đường cho vị chua ngọt hài hòa.",
      "Múc canh ra tô, rắc rau ngổ, ngò gai, ớt tươi và đặc biệt là rưới tỏi phi vàng thơm lừng lên trên."
    ]
  },
  {
    authorUsername: "quanghuy_foodie",
    name: "Cánh gà chiên nước mắm giòn rụm",
    category: "Món chính",
    categoryId: 1,
    level: "Dễ",
    time: 30,
    servings: 3,
    ingredients: [
      "6 cái cánh gà chặt khúc vừa ăn",
      "2 muỗng nước mắm ngon",
      "2 muỗng đường cát",
      "1 muỗng tương ớt",
      "1 muỗng cà phê bột bắp hoặc bột chiên giòn",
      "1 củ tỏi băm nhỏ, ớt băm"
    ],
    steps: [
      "Cánh gà chần sơ nước sôi, để thật ráo nước rồi xóc đều với 1 muỗng bột bắp mỏng.",
      "Chiên ngập dầu trên lửa vừa đến khi lớp da cánh gà vàng ruộm và giòn tan, vớt ra đĩa có giấy thấm dầu.",
      "Pha sốt mắm đường: 2 muỗng nước mắm + 2 muỗng đường + 1 muỗng tương ớt + 1 muỗng nước lọc.",
      "Phi thơm tỏi băm trong chảo, đổ chén sốt vào đun nổi bọt tăm sánh mịn.",
      "Trút toàn bộ cánh gà giòn vào đảo nhanh tay trong 1 phút cho sốt áo đều rồi tắt bếp."
    ]
  }
];

const virtualFeedbacks = [
  {
    username: "hoangnam_chef",
    recipeName: "Bún bò Huế",
    rating: 5,
    dishIcon: "🍜",
    comment: "Công thức chuẩn vị Huế rất xuất sắc! Nước dùng thơm mùi sả và ruốc Huế.",
    tips: "Bí quyết của mình: Hãy chần sơ bắp bò qua nước gừng trước khi ninh để nước trong veo và không bị mùi gây."
  },
  {
    username: "linhdan_bakes",
    recipeName: "Chè ba màu",
    rating: 5,
    dishIcon: "🍧",
    comment: "Cuối tuần vừa nấu cho cả nhà ăn giải nhiệt, ai cũng tấm tắc khen ngon và thanh mát!",
    tips: "Mẹo nhỏ: Hấp đậu xanh với chút muối và đường trước khi xay nhuyễn sẽ đậm vị bùi béo hơn nhiều."
  },
  {
    username: "lanhuong_home",
    recipeName: "Sườn xào chua ngọt chuẩn vị",
    rating: 5,
    dishIcon: "🥩",
    comment: "Sốt chua ngọt sánh quyện, hai bé nhà mình ăn hết veo cả đĩa cơm!",
    tips: "Mình dùng thêm một chút nước ép dứa tươi vào nước sốt giúp thịt mềm thơm tự nhiên cực kỳ."
  },
  {
    username: "quanghuy_foodie",
    recipeName: "Phở gà Hà Nội truyền thống",
    rating: 5,
    dishIcon: "🍲",
    comment: "Nước dùng ngọt thanh đúng điệu phở Bắc! Thịt gà giòn da, chan nước bốc khói nghi ngút.",
    tips: "Đừng quên ngâm gà vào âu nước đá ngay khi vừa vớt ra nhé, da gà sẽ căng mọng vàng ươm và giòn sần sật."
  },
  {
    username: "minhduc_healthy",
    recipeName: "Canh chua cá lóc miền Tây",
    rating: 5,
    dishIcon: "🥘",
    comment: "Hương vị chua cay mặn ngọt cân bằng tuyệt đối, ăn cùng cơm nóng mùa mưa thì hết ý.",
    tips: "Cho thêm vài cọng ngò om và tỏi phi giòn vào phút cuối để dậy mùi hương hấp dẫn nhất!"
  }
];

async function addVirtualUsersAndContent() {
  await connectDatabase();
  const db = getDatabase();
  const defaultPasswordHash = await bcrypt.hash("123456", 10);
  const now = new Date().toISOString();

  console.log("--- Bắt đầu nạp người dùng ảo & nội dung thực tế ---");

  // 1. Nạp người dùng ảo
  const userMap = new Map();
  for (const vu of virtualUsers) {
    let existing = await db.collection("users").findOne({ username: vu.username });
    if (!existing) {
      const id = await nextId("users");
      const userDoc = {
        id,
        username: vu.username,
        password: defaultPasswordHash,
        fullName: vu.fullName,
        email: vu.email,
        phone: vu.phone,
        bio: vu.bio,
        avatar: vu.avatar,
        role: "user",
        status: "active",
        isVirtual: true,
        createdAt: now
      };
      await db.collection("users").insertOne(userDoc);
      console.log(`✅ Đã thêm người dùng: @${vu.username} (${vu.fullName})`);
      userMap.set(vu.username, userDoc);
    } else {
      console.log(`ℹ️ Người dùng @${vu.username} đã tồn tại.`);
      userMap.set(vu.username, existing);
    }
  }

  // 2. Nạp công thức của các người dùng ảo
  const recipeMap = new Map();
  for (const vr of virtualRecipes) {
    const nameKey = vr.name.trim().toLocaleLowerCase("vi");
    let existing = await db.collection("recipes").findOne({ nameKey });
    const author = userMap.get(vr.authorUsername) || { id: 1, fullName: "Bếp Nhà Mình" };

    if (!existing) {
      const id = await nextId("recipes");
      const recipeDoc = {
        id,
        name: vr.name,
        nameKey,
        categoryId: vr.categoryId,
        category: vr.category,
        level: vr.level,
        time: vr.time,
        servings: vr.servings,
        calories: estimateRecipeCalories(vr.ingredients, vr.servings, vr.name, vr.steps),
        ingredients: vr.ingredients,
        steps: vr.steps,
        favorite: false,
        authorId: author.id,
        authorName: author.fullName,
        isVirtual: true,
        createdAt: now
      };
      await db.collection("recipes").insertOne(recipeDoc);
      console.log(`🍲 Đã thêm món mới: "${vr.name}" bởi ${author.fullName}`);
      recipeMap.set(vr.name, recipeDoc);
    } else {
      recipeMap.set(vr.name, existing);
    }
  }

  // 3. Nạp feedbacks & thành phẩm cộng đồng
  for (const fb of virtualFeedbacks) {
    const user = userMap.get(fb.username);
    if (!user) continue;

    // Tìm recipe tương ứng
    let recipe = await db.collection("recipes").findOne({
      nameKey: fb.recipeName.trim().toLocaleLowerCase("vi")
    });

    const recipeId = recipe ? recipe.id : 1;
    const existingFb = await db.collection("reviews").findOne({
      userId: user.id,
      recipeId
    });

    if (!existingFb) {
      const id = await nextId("reviews");
      const reviewDoc = {
        id,
        recipeId,
        recipeName: recipe ? recipe.name : fb.recipeName,
        userId: user.id,
        userName: user.fullName,
        avatar: user.avatar,
        rating: fb.rating,
        dishIcon: fb.dishIcon || "🍲",
        comment: fb.comment,
        tips: fb.tips || "",
        isFeedback: true,
        isVirtual: true,
        createdAt: now
      };
      await db.collection("reviews").insertOne(reviewDoc);
      console.log(`💬 Đã thêm feedback của ${user.fullName} cho món "${fb.recipeName}"`);
    }
  }

  console.log("--- Hoàn tất! Tất cả người dùng ảo có mật khẩu là: 123456 ---");
}

addVirtualUsersAndContent()
  .catch((err) => {
    console.error("Lỗi:", err.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);

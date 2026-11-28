require("dotenv").config();

const bcrypt = require("bcryptjs");
const { closeDatabase, connectDatabase, getDatabase, nextId } = require("./database");
const { estimateRecipeCalories } = require("./calorie-estimator");

const demoPassword = "DemoBep123!";
const demoUsers = [
  { username: "demo_bep_01", fullName: "Tài khoản DEMO 01", avatar: "👨‍🍳" },
  { username: "demo_bep_02", fullName: "Tài khoản DEMO 02", avatar: "👩‍🍳" },
  { username: "demo_bep_03", fullName: "Tài khoản DEMO 03", avatar: "🧑‍🍳" },
  { username: "demo_bep_04", fullName: "Tài khoản DEMO 04", avatar: "🍲" },
  { username: "demo_bep_05", fullName: "Tài khoản DEMO 05", avatar: "🥘" }
];

const demoRecipes = [
  {
    slug: "bun-bo-hue",
    name: "Bún bò Huế",
    category: "Món chính",
    level: "Trung bình",
    time: 150,
    servings: 4,
    ingredients: [
      "500 g bắp bò",
      "300 g giò heo",
      "400 g bún sợi to",
      "2 cây sả",
      "2 muỗng mắm ruốc Huế",
      "1 củ hành tây",
      "1 muỗng dầu điều",
      "Rau thơm, chanh và ớt"
    ],
    steps: [
      "Rửa sạch bắp bò và giò heo, chần sơ rồi rửa lại.",
      "Ninh thịt với sả đập dập và hành tây đến khi mềm, vớt bọt thường xuyên.",
      "Hòa mắm ruốc với nước, để lắng rồi lấy phần nước trong cho vào nồi.",
      "Phi sả băm với dầu điều, nêm nước mắm và gia vị vừa ăn.",
      "Thái thịt, trụng bún và chan nước dùng nóng; ăn kèm rau thơm."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Nước dùng thơm sả, vị đậm đà; ăn kèm rau sống rất hợp."],
      [4, "Đánh giá mẫu: Món ngon, lần sau mình sẽ giảm một chút mắm ruốc."]
    ]
  },
  {
    slug: "banh-canh-cua",
    name: "Bánh canh cua",
    category: "Món chính",
    level: "Trung bình",
    time: 70,
    servings: 4,
    ingredients: [
      "300 g thịt cua",
      "400 g bánh canh",
      "300 g xương heo",
      "150 g tôm",
      "2 muỗng bột năng",
      "2 củ hành tím",
      "Hành lá và ngò rí"
    ],
    steps: [
      "Ninh xương heo với 1,5 lít nước trong khoảng 45 phút, sau đó lọc lấy nước.",
      "Phi thơm hành tím, xào nhanh thịt cua và tôm với một ít gia vị.",
      "Đun sôi nước dùng, cho bánh canh vào nấu đến khi sợi mềm.",
      "Hòa bột năng với nước lạnh rồi rót từ từ vào nồi, khuấy đến độ sánh mong muốn.",
      "Cho cua và tôm vào, nêm vừa ăn, rắc hành ngò trước khi dùng."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Nước dùng sánh vừa phải, thịt cua thơm và ngọt."],
      [5, "Đánh giá mẫu: Công thức dễ theo, thêm chút tiêu xay là rất vừa miệng."]
    ]
  },
  {
    slug: "com-ca-ri-ga",
    name: "Cơm cà ri gà",
    category: "Món chính",
    level: "Dễ",
    time: 55,
    servings: 4,
    ingredients: [
      "600 g đùi gà",
      "2 củ khoai tây",
      "1 củ cà rốt",
      "400 ml nước cốt dừa",
      "2 muỗng bột cà ri",
      "1 củ hành tây",
      "4 chén cơm nóng"
    ],
    steps: [
      "Chặt gà thành miếng vừa ăn, ướp với bột cà ri và một ít muối trong 15 phút.",
      "Gọt vỏ khoai tây, cà rốt và hành tây rồi cắt miếng vừa.",
      "Áp chảo gà cho săn mặt, thêm hành tây và đảo thơm.",
      "Cho khoai, cà rốt, nước cốt dừa và nước vừa ngập nguyên liệu vào nồi.",
      "Nấu lửa nhỏ đến khi gà và rau củ mềm, nêm lại rồi ăn cùng cơm nóng."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Cà ri béo thơm, ăn cùng cơm nóng rất đưa cơm."],
      [4, "Đánh giá mẫu: Mình thích vị ngọt của nước cốt dừa; khoai nên cắt miếng lớn."]
    ]
  },
  {
    slug: "bun-cha-ha-noi",
    name: "Bún chả Hà Nội",
    category: "Món chính",
    level: "Trung bình",
    time: 60,
    servings: 4,
    ingredients: [
      "500 g thịt ba chỉ",
      "300 g thịt nạc vai xay",
      "500 g bún tươi",
      "2 muỗng nước mắm",
      "1 muỗng mật ong",
      "1 củ đu đủ xanh",
      "Rau sống và tỏi"
    ],
    steps: [
      "Thái ba chỉ mỏng; trộn thịt xay với hành, nước mắm và tiêu rồi viên thành miếng.",
      "Ướp thịt ít nhất 20 phút, sau đó nướng hoặc áp chảo đến khi chín vàng.",
      "Thái lát đu đủ, bóp nhẹ với muối rồi ngâm trong hỗn hợp giấm đường.",
      "Pha nước chấm với nước mắm, nước ấm, đường, chanh và tỏi băm.",
      "Dọn thịt, bún, rau sống và đu đủ ngâm cùng bát nước chấm."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Thịt nướng thơm, nước chấm chua ngọt cân bằng."],
      [4, "Đánh giá mẫu: Làm tại nhà khá tiện, rau thơm giúp món ăn tươi hơn."]
    ]
  },
  {
    slug: "com-tam-suon-nuong",
    name: "Cơm tấm sườn nướng",
    category: "Món chính",
    level: "Trung bình",
    time: 75,
    servings: 4,
    ingredients: [
      "4 miếng sườn cốt lết",
      "400 g gạo tấm",
      "2 muỗng nước mắm",
      "1 muỗng mật ong",
      "2 tép tỏi",
      "1 quả dưa leo",
      "Đồ chua và hành lá"
    ],
    steps: [
      "Rửa sườn, thấm khô rồi ướp với nước mắm, mật ong, tỏi và tiêu trong 30 phút.",
      "Nấu gạo tấm với lượng nước phù hợp đến khi cơm chín mềm.",
      "Nướng hoặc áp chảo sườn, trở đều để thịt chín và có màu vàng nâu.",
      "Làm mỡ hành bằng cách rưới dầu nóng lên hành lá thái nhỏ.",
      "Dọn cơm với sườn, dưa leo, đồ chua và mỡ hành."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Sườn mềm, phần ướp có vị mặn ngọt dễ ăn."],
      [4, "Đánh giá mẫu: Cơm tấm nấu đúng độ tơi; ăn kèm đồ chua rất hợp."]
    ]
  },
  {
    slug: "mi-quang",
    name: "Mì Quảng",
    category: "Món chính",
    level: "Trung bình",
    time: 90,
    servings: 4,
    ingredients: [
      "400 g mì Quảng",
      "300 g thịt gà",
      "200 g tôm",
      "1 lít nước dùng gà",
      "1 muỗng dầu điều",
      "Đậu phộng rang",
      "Bánh tráng mè và rau sống"
    ],
    steps: [
      "Thái thịt gà vừa ăn, ướp với nước mắm, nghệ và tiêu trong 20 phút.",
      "Phi thơm hành, xào gà và tôm đến khi săn mặt.",
      "Thêm nước dùng vừa đủ, nấu lửa nhỏ đến khi thịt chín và nước dùng đậm vị.",
      "Trụng mì Quảng rồi xếp vào tô cùng thịt và tôm.",
      "Chan một ít nước dùng, rắc đậu phộng và ăn kèm rau sống, bánh tráng."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Chan ít nước dùng nên giữ được vị đậm đà đặc trưng."],
      [5, "Đánh giá mẫu: Đậu phộng rang và rau sống làm món ăn thơm, bùi hơn."]
    ]
  },
  {
    slug: "banh-xeo-mien-tay",
    name: "Bánh xèo miền Tây",
    category: "Món chính",
    level: "Trung bình",
    time: 50,
    servings: 4,
    ingredients: [
      "300 g bột bánh xèo",
      "400 ml nước cốt dừa",
      "200 g tôm",
      "200 g thịt ba chỉ",
      "200 g giá đỗ",
      "Hành lá và rau sống",
      "Nước mắm chua ngọt"
    ],
    steps: [
      "Pha bột với nước cốt dừa và nước theo hướng dẫn, thêm hành lá thái nhỏ.",
      "Thái thịt mỏng, làm sạch tôm rồi xào sơ với một ít gia vị.",
      "Làm nóng chảo, tráng một lớp bột mỏng và xếp thịt, tôm lên trên.",
      "Thêm giá đỗ, đậy nắp vài phút rồi mở nắp để bánh giòn.",
      "Gập đôi bánh, dùng nóng với rau sống và nước mắm chua ngọt."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Vỏ bánh giòn, nhân tôm thịt vừa đủ và dễ làm."],
      [4, "Đánh giá mẫu: Chảo cần đủ nóng để bánh giòn mà không bị dính."]
    ]
  },
  {
    slug: "canh-chua-ca-loc",
    name: "Canh chua cá lóc",
    category: "Món chính",
    level: "Dễ",
    time: 40,
    servings: 4,
    ingredients: [
      "500 g cá lóc",
      "2 quả cà chua",
      "100 g me chín",
      "100 g giá đỗ",
      "1/4 quả dứa",
      "Bạc hà và rau om",
      "Nước mắm, đường và hành tím"
    ],
    steps: [
      "Làm sạch cá, cắt khúc và ướp nhẹ với nước mắm.",
      "Dầm me với nước nóng, lọc lấy phần nước chua.",
      "Phi thơm hành tím, xào cà chua và dứa rồi đổ nước vào nồi.",
      "Thêm nước me, đun sôi rồi cho cá vào nấu đến khi chín.",
      "Cho bạc hà và giá đỗ vào cuối cùng, nêm chua ngọt rồi rắc rau om."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Vị chua thanh, cá mềm và nước canh rất hợp ăn với cơm."],
      [4, "Đánh giá mẫu: Có thể gia giảm me theo khẩu vị, rau om tạo mùi thơm."]
    ]
  },
  {
    slug: "ga-kho-gung",
    name: "Gà kho gừng",
    category: "Món chính",
    level: "Dễ",
    time: 45,
    servings: 4,
    ingredients: [
      "700 g thịt gà",
      "1 củ gừng lớn",
      "2 muỗng nước mắm",
      "1 muỗng đường",
      "2 tép tỏi",
      "1 muỗng dầu ăn",
      "Hành lá và tiêu"
    ],
    steps: [
      "Chặt gà miếng vừa ăn, rửa sạch và để ráo.",
      "Thái gừng sợi, băm tỏi và ướp gà với nước mắm, đường, tiêu trong 15 phút.",
      "Phi thơm tỏi, cho gà vào đảo đến khi săn lại.",
      "Thêm gừng và một ít nước, kho lửa nhỏ đến khi thịt chín và nước sốt sệt.",
      "Nêm lại vừa ăn, rắc hành lá và dùng nóng với cơm."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Gừng thơm, nước kho sệt và ăn cùng cơm nóng rất ngon."],
      [4, "Đánh giá mẫu: Món đơn giản, nên đảo nhẹ để thịt không bị nát."]
    ]
  },
  {
    slug: "che-ba-mau",
    name: "Chè ba màu",
    category: "Tráng miệng",
    level: "Dễ",
    time: 60,
    servings: 5,
    ingredients: [
      "150 g đậu đỏ",
      "150 g đậu xanh cà vỏ",
      "100 g thạch lá dứa",
      "200 ml nước cốt dừa",
      "150 g đường",
      "1 bó lá dứa",
      "Đá viên"
    ],
    steps: [
      "Ngâm đậu đỏ vài giờ, sau đó nấu với nước đến khi mềm.",
      "Nấu đậu xanh với lá dứa đến khi chín mềm, thêm một phần đường.",
      "Nấu nước cốt dừa với chút muối và đường trên lửa nhỏ.",
      "Cắt thạch lá dứa thành miếng vừa ăn.",
      "Cho đậu đỏ, đậu xanh và thạch vào ly, thêm đá rồi rưới nước cốt dừa."
    ],
    reviews: [
      [5, "Đánh giá mẫu: Các lớp màu đẹp, nước cốt dừa thơm và không quá ngọt."],
      [4, "Đánh giá mẫu: Chuẩn bị đậu từ trước sẽ giúp món chè làm nhanh hơn."]
    ]
  }
];

async function addDemoContent() {
  await connectDatabase();
  const database = getDatabase();
  const usersCollection = database.collection("users");
  const recipesCollection = database.collection("recipes");
  const reviewsCollection = database.collection("reviews");

  const categories = await database.collection("categories")
    .find({ name: { $in: [...new Set(demoRecipes.map((recipe) => recipe.category))] } })
    .toArray();
  const categoryIds = new Map(categories.map((category) => [category.name, category.id]));
  const missingCategories = [...new Set(demoRecipes.map((recipe) => recipe.category))]
    .filter((name) => !categoryIds.has(name));
  if (missingCategories.length) {
    throw new Error("Thiếu danh mục cần thiết: " + missingCategories.join(", "));
  }

  const existingUsers = await usersCollection.find({
    username: { $in: demoUsers.map((user) => user.username) }
  }).toArray();
  for (const user of existingUsers) {
    const expected = demoUsers.find((item) => item.username === user.username);
    if (!user.isDemo || user.fullName !== expected.fullName) {
      throw new Error("Tên tài khoản demo bị trùng với tài khoản không thuộc dữ liệu mẫu: " + user.username);
    }
  }

  const recipeKeys = demoRecipes.map((recipe) => recipe.name.toLocaleLowerCase("vi"));
  const existingRecipes = await recipesCollection.find({
    nameKey: { $in: recipeKeys }
  }).toArray();
  for (const recipe of existingRecipes) {
    if (!recipe.isDemo) {
      throw new Error("Tên món bị trùng với công thức đang có: " + recipe.name);
    }
  }

  const reviewKeys = demoRecipes.flatMap((recipe) =>
    [1, 2].map((number) => `demo-review:${recipe.slug}:${number}`)
  );
  const existingReviews = await reviewsCollection.find({
    _id: { $in: reviewKeys }
  }).toArray();
  if (existingReviews.some((review) => !review.isDemo)) {
    throw new Error("Khóa đánh giá mẫu bị trùng với một đánh giá không phải dữ liệu mẫu.");
  }

  const usersByUsername = new Map(existingUsers.map((user) => [user.username, user]));
  for (const demoUser of demoUsers) {
    if (usersByUsername.has(demoUser.username)) continue;

    const user = {
      id: await nextId("users"),
      username: demoUser.username,
      password: await bcrypt.hash(demoPassword, 10),
      fullName: demoUser.fullName,
      email: "",
      phone: "",
      bio: "Tài khoản minh họa dùng cho dữ liệu DEMO.",
      avatar: demoUser.avatar,
      role: "user",
      status: "active",
      isDemo: true,
      createdAt: new Date().toISOString()
    };
    await usersCollection.insertOne(user);
    usersByUsername.set(demoUser.username, user);
  }

  const recipesByName = new Map(existingRecipes.map((recipe) => [recipe.nameKey, recipe]));
  for (const [index, demoRecipe] of demoRecipes.entries()) {
    const nameKey = demoRecipe.name.toLocaleLowerCase("vi");
    if (recipesByName.has(nameKey)) continue;

    const author = demoUsers[index % demoUsers.length];
    const recipe = {
      id: await nextId("recipes"),
      name: demoRecipe.name,
      nameKey,
      categoryId: categoryIds.get(demoRecipe.category),
      level: demoRecipe.level,
      time: demoRecipe.time,
      servings: demoRecipe.servings,
      calories: estimateRecipeCalories(demoRecipe.ingredients, demoRecipe.servings, demoRecipe.name, demoRecipe.steps),
      ingredients: demoRecipe.ingredients,
      steps: demoRecipe.steps,
      favorite: false,
      authorId: usersByUsername.get(author.username).id,
      authorName: author.fullName,
      isDemo: true,
      createdAt: new Date().toISOString()
    };
    await recipesCollection.insertOne(recipe);
    recipesByName.set(nameKey, recipe);
  }

  const reviewsByKey = new Set(existingReviews.map((review) => review._id));
  let addedReviews = 0;
  for (const [recipeIndex, demoRecipe] of demoRecipes.entries()) {
    const recipe = recipesByName.get(demoRecipe.name.toLocaleLowerCase("vi"));
    for (const [reviewIndex, [rating, comment]] of demoRecipe.reviews.entries()) {
      const reviewKey = `demo-review:${demoRecipe.slug}:${reviewIndex + 1}`;
      if (reviewsByKey.has(reviewKey)) continue;

      const reviewer = demoUsers[(recipeIndex * 2 + reviewIndex) % demoUsers.length];
      await reviewsCollection.insertOne({
        _id: reviewKey,
        id: await nextId("reviews"),
        recipeId: recipe.id,
        userId: usersByUsername.get(reviewer.username).id,
        userName: reviewer.fullName,
        avatar: reviewer.avatar,
        rating,
        comment,
        isDemo: true,
        createdAt: new Date().toISOString()
      });
      reviewsByKey.add(reviewKey);
      addedReviews++;
    }
  }

  const addedUsers = demoUsers.length - existingUsers.length;
  const addedRecipes = demoRecipes.length - existingRecipes.length;
  console.log(
    `Đã thêm ${addedRecipes} món, ${addedUsers} tài khoản DEMO và ${addedReviews} đánh giá mẫu. ` +
    "Các dữ liệu có sẵn không bị sửa hoặc xóa."
  );
  console.log("Mật khẩu tài khoản DEMO: " + demoPassword);
}

addDemoContent()
  .catch((error) => {
    console.error("Không thể thêm nội dung DEMO:", error.message);
    process.exitCode = 1;
  })
  .finally(closeDatabase);

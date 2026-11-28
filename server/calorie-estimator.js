function normalizeText(text) {
  return String(text || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("vi");
}

function parseAmount(text) {
  const match = normalizeText(text).match(/([0-9]+(?:[.,][0-9]+)?)/);
  return match ? Number(match[1].replace(",", ".")) : 1;
}

function getIngredientCalories(line) {
  const text = normalizeText(line);
  const amount = parseAmount(text);

  if (/kg/.test(text)) return amount * 1000 * getKcalPer100g(text) / 100;
  if (/^([0-9]+) ml| [0-9]+ ml/.test(text)) return amount * getKcalPer100g(text) / 100;
  if (/ g /.test(" " + text + " ")) return amount * getKcalPer100g(text) / 100;
  if (/muong/.test(text)) {
    const grams = /muong ca phe/.test(text)
      ? 5
      : /dau an|dau oliu/.test(text)
        ? 12
        : /duong|mat ong|siro/.test(text)
          ? 20
          : /nuoc mam|tuong|sot/.test(text)
            ? 15
            : 10;
    return grams * amount * getKcalPer100g(text) / 100;
  }
  if (/qua|cu|cai|tay|tep|la|con|tui/.test(text)) {
    if (/trung/.test(text)) return amount * 70;
    if (/uc ga/.test(text)) return amount * 165;
    if (/ga|vit|heo|bo|suon|ca |tom|cua/.test(text)) return amount * 100;
    if (/dua leo|ca chua|ca rot/.test(text)) return amount * 35;
    if (/cu|cai|tay|hanh|toi|gung|sa/.test(text)) return amount * 20;
  }
  if (/chen/.test(text)) return amount * 150;
  return 0;
}

function getKcalPer100g(text) {
  if (/uc ga/.test(text)) return 165;
  if (/thit bo|bo bap|bap bo/.test(text)) return 250;
  if (/thit ba chi|heo|suon/.test(text)) return 270;
  if (/thit g/.test(text) || / ga /.test(" " + text + " ")) return 190;
  if (/ca bas|ca loc|ca ./.test(text)) return 120;
  if (/tom|cua/.test(text)) return 95;
  if (/trung/.test(text)) return 143;
  if (/sua/.test(text)) return 61;
  if (/nuoc cot dua/.test(text)) return 230;
  if (/khoai/.test(text)) return 77;
  if (/gao|com/.test(text)) return 130;
  if (/bun|pho/.test(text)) return 110;
  if (/banh trang|banh canh|mi quang|bot|bột/.test(text)) return 350;
  if (/duong|mat ong|siro/.test(text)) return 400;
  if (/dau an|dau oliu|dau dieu/.test(text)) return 900;
  if (/nuoc mam|tuong|mam ruoc/.test(text)) return 60;
  if (/sot/.test(text)) return 180;
  if (/dau phong/.test(text)) return 607;
  if (/rau|gia|dua leo|ca chua|ca rot|du du|lach|hanh|toi|ot|bo|dua|lach|bạc ha/.test(text)) return 35;
  return 30;
}

function estimateRecipeCalories(ingredients, servings, name, steps) {
  if (!Array.isArray(ingredients) || ingredients.length === 0) return 300;
  const dishName = normalizeText(name);

  if (/canh ga.*chien|chien.*nuoc mam/.test(dishName)) {
    return 520;
  }
  if (/salad.*uc ga/.test(dishName)) {
    return 460;
  }

  let total = ingredients.reduce((sum, item) => sum + getIngredientCalories(item), 0);
  const cookingText = normalizeText([name, ...(Array.isArray(steps) ? steps : [])].join(" "));

  if (/chien ngap|chien dau|chien gion|chien vang|ran/.test(cookingText)) {
    total += 300;
  } else if (/ap chao|xao/.test(cookingText)) {
    total += 60;
  }

  if (/canh|sup|che|luoc|hap|ninh/.test(cookingText) && !/chien|xao/.test(cookingText)) {
    total *= 0.95;
  }

  const portionCount = Number.isInteger(servings) && servings > 0 ? servings : 1;
  const perServing = Math.round(total / portionCount / 10) * 10;
  return Math.max(20, Math.min(10000, perServing));
}

module.exports = { estimateRecipeCalories };

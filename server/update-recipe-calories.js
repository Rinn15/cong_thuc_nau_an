require("dotenv").config();

const { closeDatabase, connectDatabase, getDatabase } = require("./database");
const { estimateRecipeCalories } = require("./calorie-estimator");

async function main() {
  await connectDatabase();
  const recipes = getDatabase().collection("recipes");
  const records = await recipes.find({}, { projection: { _id: 1, id: 1, name: 1, ingredients: 1, servings: 1, steps: 1, calories: 1 } }).toArray();
  let updated = 0;

  for (const recipe of records) {
    const calories = estimateRecipeCalories(recipe.ingredients, recipe.servings, recipe.name, recipe.steps);
    await recipes.updateOne(
      { _id: recipe._id },
      { $set: { calories } }
    );
    updated++;
  }

  console.log(`Da cap nhat calo cho ${updated} cong thuc.`);
  await closeDatabase();
}

main().catch(async (error) => {
  console.error(error);
  await closeDatabase();
  process.exit(1);
});

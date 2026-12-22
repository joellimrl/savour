import type { ImportedRecipe } from "./device";
import type { Recipe } from "./model";
import { tokens } from "./quantities.js";

// Hints live only in the import editor. Saving confirms the chosen serving
// count as the base for scaling on every device.
export type ImportDraft = ImportedRecipe & {
  servingHint?: string;
  timeHint?: string;
};

const overnight = /隔夜|过夜|過夜|一晚|整夜|\bovernight\b/i;

export function recipeTime(recipe: Recipe, prefix = "~") {
  const extra =
    recipe.estimatedMinutes && recipe.steps.some((s) => overnight.test(s));
  return (
    (recipe.estimatedMinutes ? prefix : "") +
    recipe.minutes +
    " min" +
    (extra ? " + overnight" : "")
  );
}

// Use only an unambiguous main ingredient from the list. Measurements in
// instructions may be ratios, amounts for one batch, or cooking durations.
function proteinGrams(ingredients: string[]) {
  const meats = ingredients.filter(
    (s) =>
      /牛肉|牛里脊|鸡胸|雞胸|鸡大胸|鸡肉|雞肉|猪肉|豬肉|五花肉|瘦肉|羊肉|鱼片|魚片|虾仁|蝦仁|\b(?:beef|pork|chicken breast|lamb|fish fillets?|shrimp|prawns?)\b/i.test(
        s,
      ) &&
      !/酱|醬|粉|汤|湯|高汤|腌料|骨|带皮|可选|可選|或|\b(?:sauce|stock|broth|seasoning|bone-in|optional|or)\b/i.test(
        s,
      ),
  );
  if (meats.length !== 1) return;
  const [weight, more] = tokens(meats[0]);
  if (!weight || more || (weight.unit !== "g" && weight.unit !== "kg")) return;
  const grams = weight.value * (weight.unit === "kg" ? 1000 : 1);
  if (grams >= 100 && grams <= 15000) return Math.round(grams);
}

function portions(post: ImportedRecipe) {
  if (post.servings != null) return {};
  const range = post.caption.match(
    /(\d{1,2})\s*[-~～–至到]\s*(\d{1,2})\s*(?:人份|人食|人餐|servings?\b)/i,
  );
  if (range && Number(range[1]) > 0 && Number(range[1]) < Number(range[2])) {
    return {
      servings: Number(range[1]),
      servingHint:
        "The post serves " +
        range[1] +
        "–" +
        range[2] +
        ". Using the smaller number.",
    };
  }
  const people = post.caption.match(
    /([一二两兩三四五六七八九十])人(?:份|食|餐)/,
  );
  if (
    people &&
    !/[一二两兩三四五六七八九十]$/.test(post.caption.slice(0, people.index))
  ) {
    return {
      servings: "零一二三四五六七八九十".indexOf(
        people[1].replace(/[两兩]/, "二"),
      ),
    };
  }
  const pieces = post.yieldPieces;
  if (
    pieces &&
    /盒子|馅饼|餡餅|\b(?:hand pies?|stuffed pockets?|chive pockets?)\b/i.test(
      post.title,
    )
  ) {
    const servings = Math.max(1, Math.round(pieces / 2));
    return {
      servings,
      servingHint:
        "Estimated " +
        servings +
        (servings === 1 ? " serving" : " servings") +
        " from " +
        pieces +
        " pieces at about 2 per person.",
    };
  }
  const grams = proteinGrams(post.ingredients);
  if (grams) {
    const servings = Math.max(1, Math.round(grams / 150));
    return {
      servings,
      servingHint:
        "Estimated " +
        servings +
        (servings === 1 ? " serving" : " servings") +
        " from " +
        grams +
        " g at about 150 g per person.",
    };
  }
  return {
    servings: 1,
    servingHint:
      "Default of 1 serving. Adjust for the number of people sharing this batch.",
  };
}

// Broad meal-planning estimates only. Never infer a cooking instruction,
// combine alternative methods or assign a duration to an overnight rest.
function kitchenTime(post: ImportedRecipe) {
  if (post.minutes != null || !post.steps.length || post.checkTiming) return;
  const method = post.steps.join("\n");
  const pan =
    /煎|翻炒|炒香|炒熟|煸炒|\b(?:pan[- ]?fry|stir[- ]?fry|sauté|saute|sear)\b/i.test(
      method,
    );
  if (post.overnight || overnight.test(method)) {
    if (pan && overnight.test(method) && /腌|醃|marinat/i.test(method))
      return {
        minutes: 30,
        timeHint:
          "About 30 min for prep and pan cooking, plus an overnight marinade.",
      };
    return;
  }
  if (
    post.alternatives ||
    /发酵|發酵|冷藏|浸泡|慢炖|炖煮|烘烤|烤箱|\b(?:bake|proof|chill|soak|marinate|braise|slow cook)\b/i.test(
      method,
    )
  )
    return;
  if (pan && /蒸熟|蒸软|蒸軟|微波|\b(?:steam|microwave)\b/i.test(method))
    return {
      minutes: 30,
      timeHint: "About 30 min for prep, steaming and pan cooking.",
    };
  if (
    pan &&
    /意面|通心粉|意粉|面条|麵條|\b(?:pasta|noodles?|spaghetti|macaroni)\b/i.test(
      post.title + " " + method,
    )
  )
    return { minutes: 20, timeHint: "About 20 min for the noodles and sauce." };
  if (pan && post.steps.length >= 2)
    return { minutes: 20, timeHint: "About 20 min for prep and pan cooking." };
  if (
    /冰块|冰塊|冰水|饮品|飲品|\b(?:ice|iced|lemonade|mojito)\b/i.test(
      post.title + " " + method,
    ) &&
    /搅拌|攪拌|混合|倒入|倒进|\b(?:stir|pour|mix|blend)\b/i.test(method) &&
    !/煮|蒸|炒|加热|\b(?:heat|boil|cook)\b/i.test(method)
  )
    return {
      minutes: 10,
      timeHint: "About 10 min to prepare and mix the drink.",
    };
}

export function estimateImport(post: ImportedRecipe): ImportDraft {
  const time = kitchenTime(post);
  return {
    ...post,
    ...portions(post),
    ...(time ? { ...time, estimatedMinutes: true } : {}),
  };
}

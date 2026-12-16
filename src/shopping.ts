import type { Grocery } from "./model";

// Preserve the original grocery text for quantities, checkboxes and copying.
// Only exact aliases change the search term. Broader matches affect artwork alone.
const aliases = new Map<string, string>();
for (const [english, ...names] of [
  ["bread flour", "高筋面粉", "高筋粉", "高筋麵粉"],
  ["plain flour", "中筋面粉", "普通面粉"],
  ["cake flour", "低筋粉", "低筋面粉"],
  ["flour", "面粉", "麵粉"],
  ["olive oil", "橄榄油", "橄欖油"],
  ["sesame oil", "芝麻油", "香油"],
  ["cooking oil", "食用油", "油"],
  ["salt", "盐", "鹽", "食盐"],
  ["sea salt", "海盐"],
  ["black pepper", "黑胡椒", "黑胡椒粉"],
  ["yeast", "酵母粉", "酵母"],
  ["instant yeast", "即发干酵母", "速发酵母"],
  ["water", "清水", "水", "温水", "飲用水"],
  ["sugar", "白糖", "白砂糖", "糖"],
  ["honey", "蜂蜜"],
  ["milk", "牛奶", "鲜奶"],
  ["eggs", "鸡蛋", "蛋", "雞蛋"],
  ["butter", "黄油", "奶油牛油"],
  ["cream", "淡奶油"],
  ["cheese", "芝士", "奶酪"],
  ["mozzarella", "马苏里拉芝士", "马苏里拉奶酪"],
  ["chicken legs", "鸡腿", "雞腿"],
  ["chicken thigh", "鸡腿肉", "鸡扒"],
  ["chicken breast", "鸡胸肉"],
  ["chicken", "鸡肉", "雞肉"],
  ["orleans seasoning", "奥尔良腌料"],
  ["pork", "猪肉"],
  ["beef", "牛肉"],
  ["prawns", "虾", "虾仁"],
  ["salmon", "三文鱼", "鲑鱼"],
  ["rice", "大米", "白米", "米饭", "米"],
  ["tofu", "豆腐"],
  ["noodles", "面条", "麵條"],
  ["pasta", "意面", "意大利面"],
  ["soy sauce", "酱油", "醬油"],
  ["light soy sauce", "生抽"],
  ["dark soy sauce", "老抽"],
  ["oyster sauce", "蚝油"],
  ["vinegar", "醋", "白醋"],
  ["garlic", "蒜", "蒜末", "蒜头", "大蒜", "蒜瓣"],
  ["onion", "洋葱"],
  ["spring onion", "葱花", "葱", "小葱", "青葱"],
  ["ginger", "姜", "生姜", "姜末"],
  ["tomatoes", "西红柿", "番茄"],
  ["cherry tomatoes", "小番茄", "圣女果"],
  ["chilli", "辣椒", "小米辣"],
  ["cucumber", "黄瓜"],
  ["carrots", "胡萝卜"],
  ["potatoes", "土豆", "马铃薯"],
  ["spinach", "菠菜"],
  ["mushrooms", "蘑菇"],
  ["lemon", "柠檬"],
  ["basil", "罗勒"],
  ["coriander", "香菜"],
])
  for (const name of names) aliases.set(name, english);

const icons = [
  ["oil", /\boils?\b|油$/],
  ["flour", /\b(flour|cornstarch)\b|面粉|麵粉/],
  ["yeast", /\b(yeast|baking powder|baking soda)\b/],
  ["milk", /\b(milk|buttermilk|cream|yoghurt|yogurt)\b/],
  ["butter", /\bbutter\b/],
  ["cheese", /\b(mozzarella|parmesan|cheese|cheddar|feta)\b/],
  ["salt", /\b(salt|sugar)\b/],
  ["water", /\bwater\b/],
  ["egg", /\beggs?\b/],
  [
    "sauce",
    /\b(sauce|marinade|vinegar|stock|syrup|honey|caramel|extract|paste|pesto|passata|dressing)\b/,
  ],
  ["tomato", /\btomato(es)?\b/],
  ["garlic", /\bgarlic\b/],
  ["onion", /\b(onions?|shallots?|scallions?)\b/],
  ["chilli", /\b(chill?i(es)?|chiles?|capsicum)\b/],
  ["carrot", /\bcarrots?\b/],
  ["aubergine", /\b(aubergines?|eggplants?)\b/],
  [
    "greens",
    /\b(lettuce|spinach|basil|coriander|parsley|mint|herbs?|cabbage|pak choi|bok choy|kale|oregano|rosemary)\b/,
  ],
  [
    "vegetable",
    /\b(broccoli|cucumbers?|vegetables?|edamame|peas?|beans?|zucchini|sweetcorn|chickpeas?)\b/,
  ],
  [
    "spice",
    /\b(nutmeg|seasoning|pepper|cumin|spice|paprika|cinnamon|anise|ginger|turmeric|seeds?|curry powder)\b/,
  ],
  ["chicken", /\b(chicken|turkey|poultry)\b/],
  ["meat", /\b(beef|steaks?|pork|lamb|bacon|ham|meat)\b/],
  ["fish", /\b(fish|salmon|prawns?|shrimp|tuna|cod|seafood)\b/],
  ["pasta", /\b(farfalle|pasta|spaghetti|noodles?|ramen|penne)\b/],
  ["bread", /\b(bread|sourdough|pastry|tortillas?|dough|buns?)\b/],
  ["rice", /\b(rice|oats?|quinoa)\b/],
  ["citrus", /\b(lemons?|limes?|oranges?)\b/],
  ["avocado", /\bavocados?\b/],
  ["chocolate", /\b(chocolate|cocoa)\b/],
  [
    "fruit",
    /\b(apples?|berries|bananas?|raspberries|blueberries|strawberries|fruit|mango(es)?)\b/,
  ],
  ["potato", /\bpotato(es)?\b/],
  ["tofu", /\btofu\b/],
  ["cake", /\bcake\b/],
  ["mushroom", /\bmushrooms?\b/],
] as const;
export type FoodIcon = (typeof icons)[number][0] | "basket";

function clean(text: string) {
  const raw = text
    .toLowerCase()
    .replace(/[（(][^()（）]*[）)]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  const amount =
    /^(?:(?:\d+\s+)?\d+\/\d+|\d*[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?)(?:\s*[-–]\s*\d+)?(?=\s|(?:kg|mg|ml|oz|lb|g|l|tbsp|tsp)\b|[\p{Script=Han}])/u;
  const base = /^5 spice\b/.test(raw) ? raw : raw.replace(amount, "").trim();
  const term = base
    .replace(/^x\s+/, "")
    .replace(
      /^(?:kg|g|mg|ml|l|oz|lbs?|grams?|kilograms?|litres?|tbsps?|tsps?|tablespoons?|teaspoons?|cups?|slices?|pieces?|pinch(?:es)?|handfuls?|cloves?|cans?|tins?|packs?|bunch(?:es)?|sheets?|spoonfuls?|bags?|packets?)\.?\s+(?:of\s+)?/i,
      "",
    )
    .replace(
      /^(?:千克|公斤|毫升|大勺|小勺|汤匙|茶匙|克|勺|匙|杯|个|根|片|颗|斤|块|条|瓣|袋|包|碗|滴)\s*(?=\p{Script=Han})/u,
      base !== raw ? "" : "$&",
    )
    .replace(
      /(?:\d+(?:\.\d+)?\s*(?:千克|公斤|毫升|克|勺|杯|个|片|颗|瓣|g|kg|ml)|适量|少许)$/u,
      "",
    )
    .replace(
      /^(?:(?:finely|roughly|freshly|fresh|chilled|cooked|grated|crushed|chopped|minced|shredded|sliced|peeled|whole|large|small|medium)\s+)+/i,
      "",
    )
    .replace(/[,，].*$/, "")
    .replace(
      /\s+(?:to taste|to serve|for brushing|as needed|divided|chopped|minced|sliced|diced|grated|softened|melted)$/,
      "",
    )
    .replace(/^garlic cloves?$/, "garlic")
    .trim();
  return (term || raw || text.trim()).slice(0, 160);
}
export function ingredient(text: string) {
  const name = clean(text);
  const term = aliases.get(name) ?? name;
  const icon: FoodIcon =
    icons.find(([, pattern]) => pattern.test(term))?.[0] ?? "basket";
  return { term, icon };
}
const store = "https://www.fairprice.com.sg";
export function searchUrl(term: string) {
  const url = new URL("/search", store);
  url.searchParams.set("query", term.trim());
  return url.href;
}
export function productUrl(value: string) {
  try {
    const u = new URL(value.trim());
    if (
      !["www.fairprice.com.sg", "fairprice.com.sg"].includes(u.hostname) ||
      u.protocol !== "https:" ||
      u.port ||
      u.username ||
      u.password ||
      !/^\/product\/[a-z0-9_-]+\/?$/i.test(u.pathname)
    )
      return;
    return store + u.pathname.replace(/\/$/, "");
  } catch {
    return;
  }
}
export function remainingText(items: Grocery[]) {
  return items
    .filter((item) => !item.done)
    .map((item) => item.text)
    .join("\n");
}

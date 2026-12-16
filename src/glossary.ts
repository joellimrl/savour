import { split, type RecipeText } from "./model.ts";
import { issue } from "./quantities.js";

// Exact culinary meanings only. Search aliases deliberately omit details like "warm" and "minced".
const names = new Map<string, string>();
for (const [english, ...variants] of [
  ["bread", "面包", "麵包"],
  ["mini bread", "迷你面包", "迷你麵包"],
  ["spring onion noodles", "葱油面", "蔥油麵"],
  ["flour", "面粉", "麵粉"],
  ["bread flour", "高筋粉", "高筋面粉", "高筋麵粉"],
  ["cake flour", "低筋粉", "低筋面粉", "低筋麵粉"],
  ["plain flour", "中筋面粉", "中筋麵粉"],
  ["water", "水", "清水"],
  ["warm water", "温水", "溫水"],
  ["milk", "牛奶"],
  ["salt", "盐", "鹽", "食盐", "食鹽"],
  ["sugar", "糖"],
  ["white sugar", "白糖"],
  ["honey", "蜂蜜"],
  ["butter", "黄油", "黃油"],
  ["yeast", "酵母"],
  ["dry yeast", "干酵母", "乾酵母"],
  ["eggs", "鸡蛋", "雞蛋", "蛋"],
  ["noodles", "面条", "麵條"],
  ["light soy sauce", "生抽"],
  ["dark soy sauce", "老抽"],
  ["soy sauce", "酱油", "醬油"],
  ["oyster sauce", "蚝油", "蠔油"],
  ["sesame oil", "芝麻油"],
  ["cooking oil", "食用油"],
  ["spring onions", "葱", "蔥", "小葱", "小蔥"],
  ["ginger", "姜", "薑"],
  ["garlic", "蒜", "大蒜"],
  ["minced garlic", "蒜末"],
  ["tomatoes", "番茄", "西红柿", "西紅柿"],
  ["cooked rice", "米饭", "米飯"],
  ["tofu", "豆腐"],
  ["chicken", "鸡肉", "雞肉"],
  ["pork", "猪肉", "豬肉"],
  ["beef", "牛肉"],
])
  for (const v of variants) names.set(v, english);
const units = new Map<string, string>();
for (const [unit, ...variants] of [
  ["g", "克", "g"],
  ["kg", "千克", "公斤", "kg"],
  ["ml", "毫升", "ml"],
  ["l", "升", "l"],
  ["tsp", "茶匙", "小勺", "小匙", "tsp"],
  ["tbsp", "汤匙", "湯匙", "大勺", "大匙", "tbsp"],
  ["cups", "杯"],
  ["", "个", "個", "顆", "颗", "根"],
  ["cloves", "瓣"],
  ["slices", "片"],
])
  for (const v of variants) units.set(v, unit);
const phrases = new Map([
  ["拌匀", "Mix well."],
  ["拌勻", "Mix well."],
  ["搅拌均匀", "Stir well."],
  ["攪拌均勻", "Stir well."],
  ["煮面", "Boil the noodles."],
  ["煮麵", "Boil the noodles."],
]);
const verbs = new Map([
  ["冷藏", "Chill"],
  ["静置", "Rest"],
  ["靜置", "Rest"],
  ["烤", "Bake"],
  ["蒸", "Steam"],
  ["煮", "Cook"],
]);
function lookup(line: string, kind: "ingredient" | "step" | "title") {
  if (!/\p{Script=Han}/u.test(line)) return line;
  if (kind === "title") {
    const name = names.get(line);
    return name ? name[0].toUpperCase() + name.slice(1) : "";
  }
  if (kind === "step") {
    const match = line.match(
      /^(冷藏|静置|靜置|烤|蒸|煮)\s*(\d+)\s*(分钟|分鐘|秒|小时|小時)[。.]?$/u,
    );
    if (!match) return phrases.get(line.replace(/。$/, "")) ?? "";
    const unit =
      match[3] === "秒"
        ? "second"
        : match[3].startsWith("小")
          ? "hour"
          : "minute";
    return (
      verbs.get(match[1]) +
      " for " +
      match[2] +
      " " +
      unit +
      (Number(match[2]) === 1 ? "" : "s") +
      "."
    );
  }
  const { amount, name } = split(line);
  if (amount === null) return names.get(line) ?? "";
  const measure = Array.from(units.keys()).find(
    (k) => name.startsWith(k) && names.has(name.slice(k.length).trim()),
  );
  const noun = names.get(measure ? name.slice(measure.length).trim() : name);
  if (!noun) return "";
  const unit = measure ? units.get(measure) : "";
  const label =
    amount === 1 && !unit
      ? noun
          .replace(/eggs$/, "egg")
          .replace(/tomatoes$/, "tomato")
          .replace(/onions$/, "onion")
      : noun;
  return [String(amount), unit, label].filter(Boolean).join(" ");
}
export function glossaryDraft(r: RecipeText): RecipeText {
  const fill = (line: string, kind: Parameters<typeof lookup>[1]) => {
    const en = lookup(line, kind);
    return issue(line, en) ? "" : en;
  };
  return {
    title: fill(r.title, "title"),
    ingredients: r.ingredients.map((line) => fill(line, "ingredient")),
    steps: r.steps.map((line) => fill(line, "step")),
  };
}

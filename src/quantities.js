// Keep this pure module in sync with the other Savour client/API. Each line owns its numbers.
const units = {
  kg: "千克|公斤|kilograms?|kg",
  mg: "毫克|milligrams?|mg",
  g: "克|grams?|g",
  ml: "毫升|millilit(?:er|re)s?|ml",
  l: "升|lit(?:er|re)s?|l",
  tbsp: "汤匙|湯匙|大勺|大匙|tablespoons?|tbsps?",
  tsp: "茶匙|小勺|小匙|teaspoons?|tsps?",
  min: "分钟|分鐘|minutes?|mins?",
  h: "个小时|個小時|小时|小時|钟头|鐘頭|hours?|hrs?|h",
  sec: "秒钟|秒鐘|秒|seconds?|secs?",
  c: "摄氏度|攝氏度|°\\s*c|度|celsius|c",
  f: "华氏度|華氏度|°\\s*f|fahrenheit|f",
  cup: "杯|cups?",
  oz: "盎司|ounces?|oz",
  lb: "磅|pounds?|lbs?",
  cm: "厘米|公分|cm",
  mm: "毫米|mm",
  spoon: "勺|spoonfuls?",
  jin: "斤|jin",
  liang: "两|兩|liang",
};
const checks = Object.entries(units).map(([key, re]) => [
  key,
  new RegExp("^(?:" + re + ")(?![a-z])", "i"),
]);
const fractions = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
  "⅜": 0.375,
  "⅝": 0.625,
  "⅞": 0.875,
};
const digits = "零一二三四五六七八九";
function valueOf(raw) {
  const text = raw.replace(/兩|两/g, "二").replace(/⁄/g, "/");
  if (text === "半") return 0.5;
  if (text.includes("十")) {
    const [tens, ones] = text.split("十");
    return (
      (tens ? digits.indexOf(tens) : 1) * 10 + (ones ? digits.indexOf(ones) : 0)
    );
  }
  if (digits.includes(text)) return digits.indexOf(text);
  const last = text.at(-1);
  if (last in fractions) return Number(text.slice(0, -1)) + fractions[last];
  if (text.includes("/")) {
    const [whole, n, d] = ("0 " + text)
      .split(/[\s/]+/)
      .slice(-3)
      .map(Number);
    return whole + n / d;
  }
  return Number(text);
}
const numeral =
  /(?:\d+\s+)?\d+[\/⁄][1-9]\d*|(?:\d+\s*)?[¼½¾⅓⅔⅛⅜⅝⅞]|\d+(?:\.\d+)?|(?:半|[一二两兩三四五六七八九]?十[一二三四五六七八九]?|[零一二两兩三四五六七八九])(?=\s*(?:个|個|颗|顆|杯|斤|克|升|汤匙|湯匙|茶匙|大勺|小勺|大匙|小匙|勺|根|片|瓣|分钟|分鐘|小时|小時|秒|块|塊|条|條|碗|份|张|張|只|支|袋|滴|次))/gu;
function normalized(s) {
  return s
    .replace(/[０-９．／]/g, (c) => c.normalize("NFKC"))
    .replace(/[−﹣－]/g, "-")
    .replace(/℃/g, "°C")
    .replace(/℉/g, "°F");
}
function tokens(text) {
  const s = normalized(text);
  const found = [];
  for (const match of s.matchAll(numeral)) {
    const raw = match[0].trim();
    const at = match.index + match[0].length - raw.length;
    const end = at + raw.length;
    const prev = found.at(-1);
    const range =
      !!prev && /^\s*(?:[-–—~～至到]|to)\s*$/i.test(s.slice(prev.end, at));
    const negative = !range && s[at - 1] === "-";
    const suffix = s.slice(end).trimStart();
    const unit = checks.find(([, re]) => re.test(suffix))?.[0] || "";
    if (range && prev && !prev.unit) prev.unit = unit;
    found.push({
      value: valueOf(raw) * (negative ? -1 : 1),
      start: at - (negative ? 1 : 0),
      end,
      range,
      unit,
    });
  }
  return found;
}
function mapNumbers(source, target) {
  if (source.length !== target.length) return;
  const unused = new Set(source.keys()),
    indexes = [];
  for (const t of target) {
    const i = [...unused].find((i) => {
      const v = source[i];
      return v.range === t.range && v.unit === t.unit;
    });
    if (
      i === undefined ||
      !Number.isFinite(source[i].value) ||
      !Number.isFinite(t.value) ||
      Math.abs(t.value - source[i].value) >= 1e-9
    )
      return;
    unused.delete(i);
    indexes.push(i);
  }
  return indexes;
}
function issue(source, candidate) {
  if (!candidate.trim() || /[\r\n]/.test(candidate))
    return "Add one English line.";
  if (/\p{Script=Han}/u.test(candidate))
    return "Review the untranslated words.";
  if (!mapNumbers(tokens(source), tokens(candidate)))
    return "Check the numbers and units against the original.";
  if (
    /不要|不可|不能|切勿|勿需|无需|無需|切忌|避免/.test(source) &&
    !/\b(no|not|never|avoid|without|skip|don['’]t|mustn['’]t)\b/i.test(
      candidate,
    )
  )
    return "Check the missing negative instruction.";
  if (
    (/老抽/.test(source) && !/\bdark soy\b/i.test(candidate)) ||
    (/生抽/.test(source) && !/\blight soy\b/i.test(candidate))
  )
    return "Check the type of soy sauce.";
  return "";
}
function skeleton(s) {
  const text = normalized(s);
  return tokens(text)
    .reverse()
    .reduce((t, n) => t.slice(0, n.start) + "#" + t.slice(n.end), text);
}
// Inflect only a known count noun immediately following the edited quantity.
function countName(tail, value) {
  return tail.replace(
    /^(\s*)(egg white|egg yolk|egg|chicken breast|clove|piece|slice|bowl|portion|serving|strip|spoonful|cup|tablespoon|teaspoon|minute|second|hour|packet|can|drop|lemon|lime|sour plum|green pepper|carrot|cucumber|onion|tomato|potato)(?:es|s)?\b/i,
    (all, space, noun) =>
      space +
      noun +
      (Math.abs(value) <= 1
        ? ""
        : /(?:tomato|potato)$/i.test(noun)
          ? "es"
          : "s"),
  );
}
// Retain English wording when only source numbers change, including reordered time/temperature.
function relink(previous, source, english) {
  if (previous === source) return english;
  if (skeleton(previous) !== skeleton(source) || issue(previous, english))
    return "";
  const before = tokens(previous),
    after = tokens(source),
    target = tokens(english);
  const order = mapNumbers(before, target);
  if (!order || before.length !== after.length) return "";
  let result = normalized(english);
  for (let j = order.length - 1; j >= 0; j--) {
    const i = order[j],
      v = after[i].value;
    if (before[i].value === v) continue;
    if (
      before.some(
        (n, k) =>
          k !== i && n.value === before[i].value && n.unit === before[i].unit,
      )
    )
      return "";
    const raw = normalized(source).slice(after[i].start, after[i].end);
    const replacement = /\p{Script=Han}/u.test(raw) ? String(v) : raw;
    result =
      result.slice(0, target[j].start) +
      replacement +
      countName(result.slice(target[j].end), v);
  }
  return issue(source, result) ? "" : result;
}
export { issue, skeleton, relink, tokens, countName };

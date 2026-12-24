import test from "node:test";
import assert from "node:assert/strict";
import { duplicates, postKey, fromPost } from "../src/duplicates.ts";

const id = "66770000abcdef1234567890";
const bread = {
  id: "local-one",
  title: "迷你面包",
  ingredients: ["260 克水"],
  steps: ["冷藏30分钟"],
  source: "https://xhslink.com/o/Abc",
  english: {
    title: "Mini bread",
    ingredients: ["260 g water"],
    steps: ["Chill for 30 minutes."],
  },
};
test("XHS and Rednote post IDs match across hosts and share metadata", () => {
  const xhs = postKey(
    "https://www.xiaohongshu.com/explore/" + id + "?xsec_token=test#share",
  );
  assert.ok(xhs);
  assert.equal(
    postKey("https://rednote.com/discovery/item/" + id.toUpperCase() + "/"),
    xhs,
  );
  assert.deepEqual(fromPost([bread], "http://xhslink.com/o/Abc/?from=share"), [
    bread,
  ]);
  assert.deepEqual(fromPost([bread], "https://xhslink.com/o/abc"), []);
  assert.equal(postKey("https://xhslink.com.invalid/o/Abc"), undefined);
  assert.equal(postKey("https://www.xiaohongshu.com/"), undefined);
  assert.equal(postKey("not a URL"), undefined);
});
test("Instagram post and reel aliases match, shortcode case is significant", () => {
  const reel = postKey("https://www.instagram.com/reel/AbC_12-/?igsh=tracking");
  assert.ok(reel);
  assert.equal(postKey("https://instagram.com/p/AbC_12-"), reel);
  assert.notEqual(postKey("https://instagram.com/p/abc_12-"), reel);
});
test("complete recipes match in either language, never by title or partial text alone", () => {
  const find = (text) => duplicates([bread], text);
  assert.deepEqual(find({ ...bread, ingredients: ["２６０  克水 "] }), [bread]);
  assert.deepEqual(find({ ...bread.english, title: "  MINI  bread " }), [
    bread,
  ]);
  assert.deepEqual(find({ ...bread, ingredients: ["200 克水"] }), []);
  assert.deepEqual(find({ ...bread, steps: ["冷藏30分钟", "搅拌"] }), []);
  assert.deepEqual(find({ ...bread, steps: [] }), []);
  assert.deepEqual(find({ ...bread, title: "鸡汤" }), []);
  assert.deepEqual(
    duplicates(
      [bread],
      { title: "鸡汤", ingredients: [], steps: [] },
      bread.source,
    ),
    [bread],
  );
});

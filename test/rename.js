/* 단원 이름(제목·단계 표기)이 바뀌어 id 가 달라져도, 데이터의 prev_ids 로 예전 기록이 새 단원으로 옮겨지는지 본다.
 * 사용: node test/rename.js
 */
"use strict";
var fs = require("fs");
var path = require("path");
var vm = require("vm");

var mem = {};
globalThis.localStorage = {
  getItem: function (k) { return k in mem ? mem[k] : null; },
  setItem: function (k, v) { mem[k] = String(v); },
  removeItem: function (k) { delete mem[k]; }
};
var root = path.join(__dirname, "..");
["js/util.js", "js/store.js"].forEach(function (f) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), "utf8"), { filename: f });
});
var S = globalThis.WT.store;

var fails = 0;
function check(ok, label) { console.log((ok ? "통과: " : "실패: ") + label); if (!ok) fails++; }

var oldRaw = { kind: "chunk", owner: "아이 B", title: "Sprout B Chunk Quiz Lesson 1 & 2", class_code: "Sprout3-B" };
var oldId = S.lessonId(oldRaw);
var newRaw = { kind: "chunk", owner: "아이 B", title: "Sprout3 B Chunk Quiz Lesson 1 & 2", class_code: "Sprout3 B", prev_ids: [oldId] };
var newId = S.lessonId(newRaw);
var otherRaw = { kind: "word", owner: "아이 B", book: "B1", lesson: 1, title: "Other", class_code: "X" };
var otherId = S.lessonId(otherRaw);

// 예전 id 로 기록을 남겨 둔다.
S.setDone(oldId, true);
S.setAcademy(oldId, { score: 18, total: 20 });
S.setWeak(oldId, "k1", true);
S.setWeak(otherId, "k9", true);
S.addResult({ at: "2026-12-01T08:00:00Z", lessonId: oldId, score: 15, total: 20, owner: "아이 B", kind: "chunk" });
S.addResult({ at: "2026-12-01T08:01:00Z", lessonId: otherId, score: 9, total: 10, owner: "아이 B", kind: "word" });
S.setFix({ id: oldId, path: ["vocab", 0, "ko"], before: "원래 값", after: "고칠 값" });
S.boxEnter(oldId, { k2: false });
S.reviewDayAdd("아이 B", oldId, "k2");

// 새 묶음을 받는다(이름이 바뀐 단원 + prev_ids).
S.setSynced({ child: "B", publishedAt: "x", syncedAt: "y", lessons: [newRaw, otherRaw] });

check(S.doneAt(newId) !== null && S.doneAt(oldId) === null, "시험 봤어요 표시가 새 단원으로 옮겨짐");
check(S.academyFor(newId) && S.academyFor(newId).score === 18 && !S.academyFor(oldId), "학원 점수가 새 단원으로 옮겨짐");
check(S.isWeak(newId, "k1") && !S.isWeak(oldId, "k1"), "틀린 단어 표시가 새 단원으로 옮겨짐");
check(S.isWeak(otherId, "k9"), "다른 단원의 틀린 단어는 그대로");
check(S.resultsFor(newId).length === 1 && S.resultsFor(oldId).length === 0, "푼 시험 기록이 새 단원으로 옮겨짐");
check(S.resultsFor(otherId).length === 1, "다른 단원의 시험 기록은 그대로");
check(S.fixesFor(newId).length === 1 && S.fixesFor(oldId).length === 0, "고칠 곳이 새 단원으로 옮겨짐");
check(!!S.boxOf(newId, "k2") && !S.boxOf(oldId, "k2"), "5칸 복습 기록이 새 단원으로 옮겨짐");
var day = JSON.parse(mem["wp.boxday.v1"] || "{}");
check(JSON.stringify(day).indexOf(oldId) < 0 && JSON.stringify(day).indexOf(newId) >= 0, "오늘 복습한 항목도 새 단원 이름으로 바뀜");

// 같은 묶음을 다시 받아도 두 번 옮기거나 지우지 않는다.
S.setSynced({ child: "B", publishedAt: "x", syncedAt: "z", lessons: [newRaw, otherRaw] });
check(S.resultsFor(newId).length === 1 && S.doneAt(newId) !== null && S.isWeak(newId, "k1"), "다시 받아도 기록이 그대로");

// 새 단원에 이미 기록이 있으면 새 쪽을 남긴다.
var a = { kind: "word", owner: "아이 A", book: "B1", lesson: 2, title: "T", class_code: "Old" };
var aOld = S.lessonId(a);
var b = Object.assign({}, a, { class_code: "New" }); b.prev_ids = [aOld];
var bId = S.lessonId(b);
S.setAcademy(aOld, { score: 1, total: 20 });
S.setAcademy(bId, { score: 20, total: 20 });
S.setSynced({ child: "A", publishedAt: "x", syncedAt: "y", lessons: [b] });
check(S.academyFor(bId).score === 20 && !S.academyFor(aOld), "새 단원에 있던 학원 점수를 덮어쓰지 않음");

// 예전 앱이 이름 바뀐 묶음을 먼저 저장해 둔 경우(옮기기 없이 저장됨): 새 앱이 켜질 때 migrateSynced 로 옮긴다.
var c = { kind: "word", owner: "아이 B", book: "B1", lesson: 3, title: "C", class_code: "Old" };
var cOld = S.lessonId(c);
var d2 = Object.assign({}, c, { class_code: "New", prev_ids: [cOld] });
var dId = S.lessonId(d2);
S.setDone(cOld, true);
var raw = JSON.parse(mem["wp.synced.v2"]);
raw.B.lessons.push(d2);
mem["wp.synced.v2"] = JSON.stringify(raw);
check(S.doneAt(cOld) !== null && S.doneAt(dId) === null, "(준비) 예전 앱이 저장한 상태: 기록이 아직 예전 이름에 있음");
S.migrateSynced();
check(S.doneAt(dId) !== null && S.doneAt(cOld) === null, "앱을 켤 때 예전 이름의 기록을 새 이름으로 옮김");

console.log(fails ? "이름 바뀜 기록 옮기기 점검 실패 " + fails + "개" : "이름 바뀜 기록 옮기기 점검 모두 통과");
process.exit(fails ? 1 : 0);

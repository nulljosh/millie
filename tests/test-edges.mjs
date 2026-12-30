import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { xmlEscape, spokenCap, speak } from "../src/voice.ts";
import { signedByElevenLabs, parsePostCall } from "../src/postcall.ts";
import { orderLines, isGoodbye, isBye, onlyPolite, STILL_THERE } from "../src/lines.ts";
import { runTags } from "../src/extras.ts";
import { attested, passFor, listText, savesSomething, wantsUnlock } from "../src/owner.ts";
import { wantsMac, deskPass } from "../src/desk.ts";
import { wantsTask, planText } from "../src/task.ts";
import { whoIs } from "../src/screen.ts";
import { replyLines } from "../src/live.ts";
import { partWays } from "../src/index.ts";

// The helpers that had no test of their own: her voice, the ElevenLabs webhook check, how a call ends, and the tags.

const fakeKv = () => {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k) };
};
// Swap the network for one test, and always put it back.
async function withFetch(fake, run) {
  const real = globalThis.fetch;
  globalThis.fetch = fake;
  try { return await run(); } finally { globalThis.fetch = real; }
}

test("what she says can't break out of the TwiML", () => {
  assert.equal(xmlEscape(`Tom & Jerry <Hangup/> "ok"`), `Tom &amp; Jerry &lt;Hangup/&gt; "ok"`);
  assert.equal(xmlEscape("&amp;"), "&amp;amp;");
});

test("a long spoken reply is cut at the end of a sentence", () => {
  assert.equal(spokenCap("  Short   and\nsweet. "), "Short and sweet.");
  const long = "This is one sentence of about fifty characters, ok. ".repeat(10);
  const cut = spokenCap(long);
  assert.ok(cut.length <= 280, String(cut.length));
  assert.ok(cut.endsWith("ok."), cut.slice(-20));
  assert.equal(spokenCap(long, 60), "This is one sentence of about fifty characters, ok.");
});

test("a reply with a tag is never cut, and one endless sentence still stops", () => {
  const tagged = "Okay. ".repeat(80) + "[TRANSFER]";
  assert.equal(spokenCap(tagged), tagged.replace(/\s+/g, " ").trim());
  assert.equal(spokenCap("word ".repeat(200)).length <= 400, true);
});

test("with no ElevenLabs key she speaks in Polly, with the text escaped", async () => {
  const xml = await speak({ CONVOS: fakeKv() }, "https://x.example", "Fish & chips");
  assert.equal(xml, `<Say voice="Polly.Joanna-Neural">Fish &amp; chips</Say>`);
});

test("a line already recorded is played from the cache without asking ElevenLabs again", async () => {
  const kv = fakeKv();
  kv.get = async (k) => (k.startsWith("audio:") ? new ArrayBuffer(4) : null);
  let asked = 0;
  const xml = await withFetch(async () => { asked++; return new Response("x"); }, () =>
    speak({ CONVOS: kv, ELEVENLABS_API_KEY: "k", ELEVENLABS_VOICE: "v" }, "https://x.example", "Hello there"));
  assert.match(xml, /^<Play>https:\/\/x\.example\/audio\/[0-9a-f]{40}<\/Play>$/);
  assert.equal(asked, 0);
});

test("a new line is recorded once and saved for a week, under a name made from the voice and the words", async () => {
  const kv = fakeKv(), puts = [];
  kv.put = async (k, v, o) => void puts.push([k, o]);
  const env = { CONVOS: kv, ELEVENLABS_API_KEY: "k", ELEVENLABS_VOICE: "v" };
  const ok = async () => new Response(new Uint8Array([1, 2, 3]));
  const a = await withFetch(ok, () => speak(env, "https://x.example", "Hello there"));
  const b = await withFetch(ok, () => speak({ ...env, ELEVENLABS_VOICE: "other" }, "https://x.example", "Hello there"));
  assert.match(a, /^<Play>/);
  assert.notEqual(a, b, "another voice is another recording");
  assert.equal(puts.length, 2);
  assert.deepEqual(puts[0][1], { expirationTtl: 86400 * 7 });
});

test("when ElevenLabs is out of credit or down, the call carries on in Polly", async () => {
  const env = { CONVOS: fakeKv(), ELEVENLABS_API_KEY: "k", ELEVENLABS_VOICE: "v" };
  const log = console.log; console.log = () => {};
  try {
    for (const fake of [async () => new Response("quota", { status: 401 }), async () => { throw new Error("offline"); }]) {
      assert.match(await withFetch(fake, () => speak(env, "https://x.example", "Hi")), /^<Say voice="Polly/);
    }
  } finally { console.log = log; }
});

const SECRET = "wsec_test";
const sign = (body, t, secret = SECRET) => `t=${t},v0=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}`;

test("an ElevenLabs webhook is believed only with the right signature on the same body", async () => {
  const now = 1_800_000_000_000, t = now / 1000, body = '{"type":"post_call_transcription"}';
  assert.equal(await signedByElevenLabs(sign(body, t), body, SECRET, now), true);
  assert.equal(await signedByElevenLabs(sign(body, t).replace(",", ", "), body, SECRET, now), true, "a space after the comma");
  assert.equal(await signedByElevenLabs(sign(body, t), body + " ", SECRET, now), false, "a changed body");
  assert.equal(await signedByElevenLabs(sign(body, t, "someone else"), body, SECRET, now), false, "another secret");
  assert.equal(await signedByElevenLabs(sign(body, t).replace(/v0=../, "v0=zz"), body, SECRET, now), false);
});

test("an old, future, or malformed signature is refused", async () => {
  const now = 1_800_000_000_000, t = now / 1000, body = "{}";
  assert.equal(await signedByElevenLabs(sign(body, t - 29 * 60), body, SECRET, now), true, "29 minutes old");
  assert.equal(await signedByElevenLabs(sign(body, t - 31 * 60), body, SECRET, now), false, "31 minutes old");
  assert.equal(await signedByElevenLabs(sign(body, t + 31 * 60), body, SECRET, now), false, "from the future");
  for (const h of ["", "v0=abc", `t=${t}`, "t=soon,v0=abc", "garbage", `t=${t},v0=`]) assert.equal(await signedByElevenLabs(h, body, SECRET, now), false, h);
});

const OURS = "+16045550100";
const ended = (data) => ({ type: "post_call_transcription", data: { conversation_id: "conv_1", ...data } });

test("an inbound ElevenLabs call reads as a Twilio one: from them, to us", () => {
  const p = parsePostCall(ended({
    transcript: [{ role: "agent", message: "Hi, this is Millie." }, { role: "user", message: "Tell him I called." }, { role: "agent", message: null }, { role: "user", message: "" }],
    metadata: { phone_call: { direction: "inbound", external_number: "+16045550199", agent_number: OURS, call_sid: "CA123" } },
  }), "+10000000000");
  assert.deepEqual(p.call, { CallSid: "CA123", From: "+16045550199", To: OURS, CallStatus: "completed" });
  assert.equal(p.outbound, false);
  assert.deepEqual(p.history, [{ role: "assistant", content: "Hi, this is Millie." }, { role: "user", content: "Tell him I called." }]);
});

test("an outbound one is from us, to them", () => {
  const p = parsePostCall(ended({ metadata: { phone_call: { direction: "outbound", external_number: "+18005551234", agent_number: OURS } } }), OURS);
  assert.equal(p.outbound, true);
  assert.equal(p.call.From, OURS);
  assert.equal(p.call.To, "+18005551234");
  assert.equal(p.call.CallSid, "conv_1", "no call sid: the conversation id stands in");
  assert.deepEqual(p.history, []);
});

test("with no phone details the caller comes from the system variables, and our number fills the gap", () => {
  const p = parsePostCall(ended({ conversation_initiation_client_data: { dynamic_variables: { system__caller_id: "+16045550199", system__call_sid: "CA9", system__called_number: 42 } } }), OURS);
  assert.deepEqual(p.call, { CallSid: "CA9", From: "+16045550199", To: OURS, CallStatus: "completed" });
});

test("anything that isn't a finished call's transcript is ignored", () => {
  assert.equal(parsePostCall({ type: "post_call_audio", data: { conversation_id: "c" } }, OURS), null);
  assert.equal(parsePostCall({ type: "post_call_transcription", data: {} }, OURS), null);
  assert.equal(parsePostCall({ type: "post_call_transcription" }, OURS), null);
  assert.equal(parsePostCall({}, OURS), null);
});

test("only an approved order has an opening line, and the repeat asks if they can hear", () => {
  assert.deepEqual(orderLines("ask about their hours"), []);
  const [first, again] = orderLines('APPROVED ORDER: one roll, $15 cap. OPENING: "Hi, I\'d like one California roll for pickup."');
  assert.equal(first, "Hi, I'd like one California roll for pickup.");
  assert.equal(again, "Hi, can you hear me? I'd like one California roll for pickup.");
  const plain = orderLines("APPROVED ORDER: one roll, $15 cap.");
  assert.match(plain[0], /Millie, Joshua's AI assistant/);
  assert.match(plain[1], /^Hi, can you hear me\? This is Millie/);
});

test("she knows a goodbye from a caller wrapping up", () => {
  for (const s of ["Bye!", "ok goodbye", "Good bye now", "au revoir", "Bonne journée", "Have a great day", "talk to you later", "That's all, thanks", "that's it", "No, that is everything.", "nothing else", "I'm all set", "c'est tout merci"]) assert.equal(isBye(s), true, s);
  for (const s of ["", "Is that all you can do?", "That's it on the left", "I'm good at math", "Can you buy eggs", "Tell him bylaw called", "nothing else matters to me", "that's all I know about it"]) assert.equal(isBye(s), false, s);
});

test("her own goodbye is spotted in either language", () => {
  for (const s of ["Goodbye!", "Okay, good bye.", "Merci, au revoir."]) assert.equal(isGoodbye(s), true, s);
  for (const s of ["Good to hear.", "I'll say bye for you."]) assert.equal(isGoodbye(s), false, s);
  assert.match(STILL_THERE, /still there/);
});

test("thanks after her goodbye needs no new answer, but a real question does", () => {
  for (const s of ["Okay, thanks!", "you too", "Perfect, thank you so much.", "merci", "Yep. Sounds good."]) assert.equal(onlyPolite(s), true, s);
  for (const s of ["thanks, one more thing", "ok what time", "wait"]) assert.equal(onlyPolite(s), false, s);
});

test("she stays a few seconds after her goodbye unless they have said theirs", () => {
  assert.equal(partWays("/voice/gather", "<Say>Bye</Say>", true), "<Say>Bye</Say><Hangup/>");
  const stays = partWays("/voice/gather", "<Say>Bye</Say>", false);
  assert.match(stays, /<Gather[^>]*action="\/voice\/gather"/);
  assert.match(stays, /<Say>Bye<\/Say>/);
  assert.ok(stays.endsWith("<Hangup/>"));
  assert.match(partWays("/voice/gather", "<Say>Au revoir</Say>", false, true), /fr-CA/);
});

const forecast = { current: { temperature_2m: 7.4, weather_code: 61 }, daily: { temperature_2m_max: [9.2], temperature_2m_min: [3.1], precipitation_probability_max: [80] } };
const weatherFetch = async (url) => {
  assert.match(String(url), /open-meteo\.com/);
  return new Response(JSON.stringify(forecast));
};

test("the weather tag becomes a forecast, and the word weather in her sentence is left alone", async () => {
  const said = await withFetch(weatherFetch, () => runTags("Here is the weather for you. [WEATHER]", fakeKv(), async () => "x"));
  assert.match(said, /^Here is the weather for you\. /);
  assert.doesNotMatch(said, /\[|WEATHER/);
  assert.equal(said, "Here is the weather for you. In Vancouver it's 7 degrees and rainy, high 9, low 3, 80% chance of rain.");
  const bare = await withFetch(weatherFetch, () => runTags("WEATHER", fakeKv(), async () => "x"));
  assert.doesNotMatch(bare, /WEATHER/);
  assert.match(bare, /\d/);
});

test("remember saves and disappears, and a general question gets the fallback when Samantha is down", async () => {
  const kv = fakeKv(), log = console.log; console.log = () => {};
  try {
    const said = await withFetch(async () => { throw new Error("offline"); }, () =>
      runTags("Added. [REMEMBER: buy   stamps] [ASK: how tall is Grouse]", kv, async (q) => `About ${q.length} letters.`));
    assert.equal(said, "Added. About 18 letters.");
  } finally { console.log = log; }
  const list = JSON.parse(kv.m.get("remember"));
  assert.equal(list.length, 1);
  assert.match(list[0], /^\d{4}-\d\d-\d\d: buy stamps$/);
});

test("a reply with no tags comes back as it was, and nothing is fetched", async () => {
  const said = await withFetch(async () => { throw new Error("should not fetch"); }, () => runTags("See you  Friday.", fakeKv(), async () => "x"));
  assert.equal(said, "See you Friday.");
});

test("only the carrier's top mark counts as proof it is his phone", () => {
  assert.equal(attested({ StirVerstat: "TN-Validation-Passed-A" }), true);
  for (const s of ["TN-Validation-Passed-B", "TN-Validation-Passed-C", "TN-Validation-Failed-A", "No-TN-Validation", ""]) assert.equal(attested({ StirVerstat: s }), false, s);
  assert.equal(attested({}), false);
});

test("each call's pass is its own, and the desk's pass is not the owner's", async () => {
  const env = { TRIGGER_SECRET: "s1" };
  assert.equal(await passFor(env, "CA1"), await passFor(env, "CA1"));
  assert.notEqual(await passFor(env, "CA1"), await passFor(env, "CA2"));
  assert.notEqual(await passFor(env, "CA1"), await passFor({ TRIGGER_SECRET: "s2" }, "CA1"));
  assert.notEqual(await passFor(env, "CA1"), await deskPass(env, "CA1"));
});

test("anything private on a locked call asks for the code", () => {
  for (const s of ["Added. [REMEMBER: milk]", "Done. [DONE: milk]", "REMEMBER: milk", "[UNLOCK]", "UNLOCK", "[MAC: open | safari]", "[ TASK ]", "[task]"]) assert.equal(wantsUnlock(s), true, s);
  for (const s of ["I'll remember that.", "It's done.", "Your Mac is nice.", "It's sunny. [WEATHER]", "That task sounds big.", "unlock your phone first"]) assert.equal(wantsUnlock(s), false, s);
  assert.equal(savesSomething("[WEATHER]"), false);
  assert.equal(wantsMac("MAC: open | notes"), true);
  assert.equal(wantsTask("[TASK]"), true);
  assert.equal(wantsTask("a task"), false);
});

test("his list is read without the dates, and an empty one says so", () => {
  assert.equal(listText(["2026-12-01: buy stamps", "call mom"]), "\n\nHis list:\n- buy stamps\n- call mom");
  assert.equal(listText([]), "\n\nHis list:\nEmpty.");
});

test("a plan text carries the code and is short enough for a text", () => {
  const text = planText({ id: "j", text: "x".repeat(300), state: "waiting", at: 0, code: "123456", misses: 0 }, "p".repeat(5000));
  assert.match(text, /Reply GO 123456 to start/);
  assert.ok(text.length < 1100, String(text.length));
});

test("family is known by number, and a broken contact list knows nobody", () => {
  const env = { CONTACTS: '{"mom":"+16045550101","dad":"+16045550102"}' };
  assert.equal(whoIs(env, "+16045550102"), "dad");
  assert.equal(whoIs(env, "+16045550199"), undefined);
  const log = console.log; console.log = () => {};
  try { assert.equal(whoIs({ CONTACTS: "{not json" }, "+16045550101"), undefined); } finally { console.log = log; }
  assert.equal(whoIs({}, "+16045550101"), undefined);
});

test("on the live feed a key press or a hold shows as a note, not as words", () => {
  assert.deepEqual(replyLines("[PRESS 2#]"), [{ who: "note", text: "Pressed 2#" }]);
  assert.deepEqual(replyLines("[WAIT]"), [{ who: "note", text: "On hold" }]);
  assert.deepEqual(replyLines("Hi, I'm calling for Joshua."), [{ who: "millie", text: "Hi, I'm calling for Joshua." }]);
});

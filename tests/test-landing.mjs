import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import vm from "node:vm";

// The landing page is plain files with no build step, so a missing picture or a dead anchor only shows up live.
const dir = new URL("../landing/", import.meta.url);
const read = (name) => readFileSync(new URL(name, dir), "utf8");
const pages = ["index.html", "privacy.html"];
const NUMBER = "+16042621424";

const attrs = (html, names) => [...html.matchAll(new RegExp(`\\s(?:${names})="([^"]*)"`, "g"))].map((m) => m[1]);
const isLocal = (u) => !/^(https?:|mailto:|tel:|sms:|data:|#)/.test(u);

test("every file a page asks for is in landing/", () => {
  for (const page of pages) {
    const html = read(page);
    const urls = [...attrs(html, "src|href|poster"), ...attrs(html, "srcset").flatMap((s) => s.split(",").map((p) => p.trim().split(/\s+/)[0]))];
    for (const u of urls.filter(isLocal)) {
      const path = u.split(/[?#]/)[0].replace(/^\//, "");
      if (path === "") continue; // the home page
      assert.ok(existsSync(new URL(path, dir)) || existsSync(new URL(path + ".html", dir)), `${page} asks for ${u}`);
    }
  }
});

test("every file the styles ask for is in landing/", () => {
  for (const css of readdirSync(dir).filter((f) => f.endsWith(".css"))) {
    for (const m of read(css).matchAll(/url\(([^)]+)\)/g)) {
      const u = m[1].replace(/["']/g, "");
      if (isLocal(u)) assert.ok(existsSync(new URL(u.split(/[?#]/)[0], dir)), `${css} asks for ${u}`);
    }
  }
});

test("every link to a part of the page lands on something, and no id is used twice", () => {
  const home = read("index.html");
  const ids = attrs(home, "id");
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], "an id is used twice");
  for (const page of pages) {
    for (const u of attrs(read(page), "href")) {
      const hash = page === "index.html" ? u.match(/^#(.+)$/) : u.match(/^\/#(.+)$/);
      if (hash) assert.ok(ids.includes(hash[1]), `${page} links to #${hash[1]}, which is not on the home page`);
    }
  }
});

test("the scripts find the elements they look up by id", () => {
  const ids = attrs(read("index.html"), "id");
  for (const js of ["hero.js", "landing.js"]) {
    for (const m of read(js).matchAll(/getElementById\('([^']+)'\)/g)) assert.ok(ids.includes(m[1]), `${js} looks for #${m[1]}`);
  }
});

test("every call and text link dials the one number, and the page prints it the same way", () => {
  for (const page of pages) {
    const html = read(page);
    for (const u of attrs(html, "href").filter((u) => /^(tel|sms):/.test(u))) assert.equal(u.replace(/^(tel|sms):/, ""), NUMBER, `${page}: ${u}`);
    for (const m of html.matchAll(/\+1 \d{3} \d{3} \d{4}/g)) assert.equal(m[0], "+1 604 262 1424", page);
  }
  const keys = read("index.html").match(/<div class="keys"[^>]*>(.*?)<\/div>/s)[1].replace(/<[^>]+>/g, "");
  assert.equal(keys, NUMBER, "the footer's keycaps");
});

test("the only email is info@jaybulb.com, and no real looking number but our own is printed", () => {
  for (const name of readdirSync(dir).filter((f) => /\.(html|js|css)$/.test(f))) {
    const text = read(name);
    for (const m of text.matchAll(/[\w.+-]+@[\w-]+\.[a-z]{2,}/gi)) assert.equal(m[0], "info@jaybulb.com", name);
    for (const m of text.matchAll(/\b(?:\+?1[ -]?)?\(?(\d{3})\)?[ -]?(\d{3})[ -]?(\d{4})\b/g)) {
      const digits = m[1] + m[2] + m[3];
      assert.ok(digits === "6042621424" || m[2] === "555", `${name} prints ${m[0]}`);
    }
  }
});

test("plain writing: no em dashes or emoji on the pages", () => {
  for (const page of pages) {
    const html = read(page);
    assert.doesNotMatch(html, /\u2014|&mdash;/, `${page} has an em dash`);
    assert.doesNotMatch(html, /\p{Extended_Pictographic}/u, `${page} has an emoji`);
  }
});

test("pictures say what they show, or say they are decoration", () => {
  for (const page of pages) {
    for (const m of read(page).matchAll(/<img\b[^>]*>/g)) assert.match(m[0], /\salt="/, `${page}: ${m[0].slice(0, 80)}`);
  }
});

test("both pages share the bar and the fine line, and say when the privacy page changed", () => {
  for (const page of pages) {
    const html = read(page);
    assert.match(html, /<nav class="localnav"/, page);
    assert.match(html, /class="foot-meta"/, page);
    assert.match(html, /Made with .* in Vancouver, BC/, page);
  }
  const stamp = (s) => s.match(/Last updated ([A-Z][a-z]+ \d{1,2}, \d{4})/)?.[1];
  const doc = readFileSync(new URL("../docs/PRIVACY.md", import.meta.url), "utf8");
  assert.ok(stamp(doc), "docs/PRIVACY.md has a date");
  assert.equal(stamp(read("privacy.html")), stamp(doc), "privacy.html and docs/PRIVACY.md were changed together");
  // the same sentences in both: every paragraph of the page, without its tags, is in the document
  const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/\*\*|^- /gm, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
  const flat = plain(doc);
  for (const m of read("privacy.html").matchAll(/<(p|li)>([\s\S]*?)<\/\1>/g)) {
    const line = plain(m[2]).trim();
    if (line.length > 40 && !line.startsWith("Last updated")) assert.ok(flat.includes(line), `only on the page: ${line.slice(0, 90)}`);
  }
  assert.doesNotMatch(doc + read("privacy.html"), /no analytics/i);
});

test("every script on the page parses", () => {
  for (const js of readdirSync(dir).filter((f) => f.endsWith(".js"))) assert.doesNotThrow(() => new vm.Script(read(js), { filename: js }));
  for (const page of pages) {
    for (const m of read(page).matchAll(/<script>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => new vm.Script(m[1], { filename: page }));
  }
});

test("the hero scene never shows a real person's number", () => {
  const numbers = [...read("hero.js").matchAll(/\+1\d{10}|\b\d{3} \d{3} \d{4}\b/g)].map((m) => m[0].replace(/\D/g, "").slice(-10));
  assert.ok(numbers.length > 0);
  for (const n of numbers) assert.ok(n === "6042621424" || n.slice(3, 6) === "555", n);
});

test("the pages carry the new name and address, and the old name only where it explains itself", () => {
  const home = read("index.html");
  assert.match(home, /<title>Millie\./);
  assert.match(home, /<link rel="canonical" href="https:\/\/millie\.jaybulb\.com\/">/);
  for (const u of attrs(home, "content").filter((c) => c.startsWith("https://"))) assert.ok(u.startsWith("https://millie.jaybulb.com/"), u);
  assert.doesNotMatch(home, /secretary/i, "the home page still says Secretary");
  // The privacy page says once what it used to be called, and names the old address that still works.
  const privacy = read("privacy.html").replace("Until December 2026 it was called Secretary.", "").replace("the old address secretary.jaybulb.com", "");
  assert.doesNotMatch(privacy, /secretary/i);
});

test("the Worker answers both addresses, the old one first", () => {
  const toml = readFileSync(new URL("../wrangler.toml", import.meta.url), "utf8");
  const hosts = [...toml.matchAll(/pattern = "([^"]+)", custom_domain = true/g)].map((m) => m[1]);
  assert.deepEqual(hosts, ["secretary.jaybulb.com", "millie.jaybulb.com"]);
  assert.match(toml, /^name = "secretary"$/m, "a renamed Worker is a new Worker with no secrets or stored calls");
});

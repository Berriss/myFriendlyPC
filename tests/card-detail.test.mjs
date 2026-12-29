import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.localStorage ??= { getItem: () => null };
const { displayName, renderOverview, renderSecondary } = await import("../static/js/components/card-detail.js");
const catalog = JSON.parse(readFileSync(new URL("../static/data/cards_cleaned.json", import.meta.url)));
const find = number => catalog.find(c => c.cardNumber === number);

test("Cada crítico verificado se muestra en su arte, incluso con coste sin corchetes y espacio omitido", () => {
  let total = 0;
  for (const c of catalog.filter(c => c.artsCritical)) {
    const html = renderOverview(c);
    const arts = html.split("<article>").slice(1);
    for (const [pos, bonus] of Object.entries(c.artsCritical)) {
      assert.ok(arts[pos - 1]?.split("</article>")[0].includes(`Crítico +${bonus.amount} contra`), c.cardNumber);
      total++;
    }
  }
  assert.ok(total >= 460);
  assert.match(renderOverview(find("hBP01-031")), /This Arts gets \+20/);
  assert.match(renderOverview(find("hSD01-011")), /Destiny Song/);
});

test("Las dos Aki separan Bloom, daño impreso, crítico y condición", () => {
  const first = renderOverview(find("hBP01-037"));
  assert.match(first, /Gothic Doll<\/h3>/);
  assert.match(first, />70\+</);
  assert.match(first, /120 contra blanco/);
  assert.match(first, /If a tool is attached/);
  assert.doesNotMatch(first, /170 contra/);
  const second = renderOverview(find("hBP05-027"));
  assert.match(second, /Baton Pass · 2/);
  assert.match(second, /180 contra azul/);
  assert.equal(second.split("One for All").length, 2);
  assert.match(second, /&lt;Aki Rosenthal&gt;/);
});

test("Formatos desconocidos, discrepancias y texto no confiable conservan el original escapado", () => {
  const html = renderOverview({ effectText: "Arts 1: [B] Test (X)\n<img>\n\nSpecial Rules: <x>" });
  assert.match(html, /Sin imagen/);
  assert.match(html, /Test \(X\)\n&lt;img&gt;/);
  assert.match(html, /&lt;x&gt;/);
  const conflict = renderOverview({ ...find("hBP05-027"), artsCritical: {1:{color:"red",amount:30}} });
  assert.doesNotMatch(conflict, /contra/);
  assert.match(conflict, /\[B\+50\]/);
});

test("Nombre limpio, privacidad y enlace externo seguro", () => {
  const c = { ...find("hSD03-009"), marketPrice: 98765, url: "javascript:void(0)" };
  assert.equal(displayName(c), "Nekomata Okayu");
  assert.doesNotMatch(renderSecondary(c, true), /98765|javascript:|USD/);
  assert.match(renderSecondary(c, false), /ID · /);
  assert.doesNotMatch(renderSecondary(c, false), /TCGCSV/);
});

test("Oshi Stage Skill y saltos [1/Turn]/[1/Game] se renderizan como secciones estructuradas", () => {
  const stageTargets = ["hEB01-001", "hEB01-002", "hEB01-003", "hBP07-001", "hBP07-004", "hBP07-006"];
  for (const cn of stageTargets) {
    const html = renderOverview(find(cn));
    assert.match(html, /<section><b>Oshi Stage Skill<\/b><h3 lang="en">/, cn);
    assert.match(html, /<section><b>Oshi Skill<\/b><h3 lang="en">/, cn);
  }
  const normalizedTargets = ["hYS01-001", "hYS01-002", "hYS01-003", "hYS01-004", "hSD01-001", "hSD01-002"];
  for (const cn of normalizedTargets) {
    const html = renderOverview(find(cn));
    assert.match(html, /<section><b>Oshi Skill<\/b><h3 lang="en">/, cn);
    assert.match(html, /<section><b>SP Oshi Skill<\/b><h3 lang="en">/, cn);
  }
});

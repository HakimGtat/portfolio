"use strict";

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const small = matchMedia("(max-width: 760px)");

/* The two printouts */

let differences = [];
let animation = 0;

/** On a small screen, keeps the name, interest and closing columns and folds the rest away. */
function fold(line) {
  if (!small.matches) return line;
  if (line.startsWith("NIGHTLY")) return line.slice(0, 21);
  const isTotal = /^(OPENING|[-+=] |ACCOUNTS|TRANSACTIONS|OVER)/.test(line);
  const wide = line.padEnd(124);
  return isTotal ? wide.slice(0, 23) + wide.slice(29, 46) : wide.slice(7, 26) + wide.slice(98, 107) + wide.slice(111, 123);
}

/** Finds each run of characters where Java printed something else. */
function compare(cobol, java) {
  const found = [];
  cobol.forEach((line, row) => {
    const other = java[row] ?? "";
    const width = Math.max(line.length, other.length);
    for (let at = 0; at < width; at++) {
      if ((line[at] ?? " ") !== (other[at] ?? " ")) found.push({ row, at });
    }
  });
  return found;
}

function printJava(cobol, java) {
  const pre = $("java");
  pre.replaceChildren();
  java.forEach((line, row) => {
    const mine = fold(line);
    const theirs = fold(cobol[row] ?? "");
    let same = "";
    let other = "";
    const flush = () => {
      pre.append(same);
      if (other) {
        const mark = document.createElement("mark");
        mark.textContent = other;
        pre.append(mark);
      }
      same = other = "";
    };
    for (let at = 0; at < mine.length; at++) {
      if (mine[at] === (theirs[at] ?? " ")) {
        if (other) flush();
        same += mine[at];
      } else {
        other += mine[at];
      }
    }
    flush();
    pre.append("\n");
  });
}

function choice(name) {
  return document.querySelector(`input[name="${name}"]:checked`).value;
}

function print() {
  const cobol = LEDGER.cobol[choice("night")];
  const java = LEDGER.java[choice("java")][choice("night")];
  $("cobol").textContent = cobol.map(fold).join("\n") + "\n";
  printJava(cobol, java);
  differences = compare(cobol, java);
}

function verdict() {
  if (Number($("slide").value) > 0) return "Not lined up yet. Slide it fully left, or drag the sheet.";
  const night = choice("night");
  const cobol = LEDGER.cobol[night];
  if (differences.length === 0) {
    const printed = cobol.join("").replaceAll(" ", "").length.toLocaleString("en-CA");
    if (choice("java") === "shipped") return `Lined up. All ${printed} printed characters match.`;
    return "It matches, but this Java has a rounding bug. An ordinary night hides it. Try the night full of half cents.";
  }
  const java = LEDGER.java[choice("java")][night];
  const { row } = differences[0];
  const interest = (line) => line.slice(92, 107).trim();
  const accounts = new Set(differences.map((d) => d.row).filter((r) => /^\d{6} /.test(cobol[r]))).size;
  const who = cobol[row].slice(7, 27).trim();
  const name = who.charAt(0) + who.slice(1).toLowerCase();
  const more = accounts > 1 ? `${accounts} accounts are a cent short. The first is “${name}”` : `“${name}” is a cent short`;
  return `${more}: COBOL charged ${interest(cobol[row])} interest, Java ${interest(java[row])}.`;
}

function place(value) {
  $("slide").value = value;
  const away = Number($("slide").value);
  $("film").style.setProperty("--away", away / 100);
  $("desk").classList.toggle("registered", away === 0);
  const words = verdict();
  if ($("verdict").textContent !== words) $("verdict").textContent = words;
}

function glide(from, to, duration) {
  cancelAnimationFrame(animation);
  if (calm.matches) return place(to);
  const start = performance.now();
  const step = (now) => {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    place(t === 1 ? to : from + (to - from) * (1 - (1 - t) ** 4));
    if (t < 1) animation = requestAnimationFrame(step);
  };
  place(from);
  animation = requestAnimationFrame(step);
}

$("controls").addEventListener("change", () => {
  print();
  glide(38, 0, 900);
});
$("controls").addEventListener("submit", (event) => event.preventDefault());

$("slide").addEventListener("input", (event) => {
  cancelAnimationFrame(animation);
  const value = Number(event.target.value);
  // Clicks into place near the end, but still lets the arrow keys move away from it.
  const before = Number($("film").style.getPropertyValue("--away")) * 100;
  place(value < 1.5 && value < before ? 0 : value);
});

$("desk").addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  cancelAnimationFrame(animation);
  const desk = $("desk");
  const startX = event.clientX;
  const startAway = Number($("slide").value);
  const reach = desk.clientWidth * 0.62;
  const move = (e) => {
    const away = Math.min(100, Math.max(0, startAway + ((e.clientX - startX) / reach) * 100));
    place(away < 1.5 ? 0 : away);
  };
  const end = () => {
    desk.classList.remove("dragging");
    desk.removeEventListener("pointermove", move);
    desk.removeEventListener("pointerup", end);
    desk.removeEventListener("pointercancel", end);
  };
  desk.setPointerCapture(event.pointerId);
  desk.classList.add("dragging");
  desk.addEventListener("pointermove", move);
  desk.addEventListener("pointerup", end);
  desk.addEventListener("pointercancel", end);
});

small.addEventListener("change", () => {
  print();
  place($("slide").value);
});

/* One record, opened up */

const LIMIT = 999999999n;
let record = LEDGER.record;
let selected = "balance";

/** Same rule as ZonedDecimal.java: the last character holds the last digit and the sign. */
function encode(cents) {
  const digits = String(cents < 0n ? -cents : cents).padStart(9, "0");
  return digits.slice(0, 8) + (cents < 0n ? "}JKLMNOPQR" : "{ABCDEFGHI")[digits[8]];
}

/** Reads the typed text as whole cents. Returns null when it is not an amount that fits. */
function readCents(text) {
  const parts = /^([-−]?)(\d{1,3}(?:,\d{3})+|\d+)?(?:\.(\d{0,2}))?$/.exec(text.trim());
  if (!parts || (parts[2] === undefined && !parts[3])) return null;
  const size = BigInt((parts[2] ?? "0").replaceAll(",", "") + (parts[3] ?? "").padEnd(2, "0"));
  if (size > LIMIT) return null;
  return parts[1] ? -size : size;
}

const FIELDS = [
  {
    id: "account", from: 0, to: 6, picture: "PIC X(6)", java: "String",
    title: () => "Account number",
    text: () => "Both files are sorted by this number, so one pass through them side by side matches every transaction to its account.",
  },
  {
    id: "name", from: 6, to: 26, picture: "PIC X(20)", java: "String",
    title: () => "Customer name",
    text: () => "Always 20 characters. A shorter name is filled with spaces, and a longer one is cut without a warning.",
  },
  {
    id: "balance", from: 26, to: 35, picture: "PIC S9(7)V99", java: "BigDecimal",
    title: (raw) => `Balance, ending in ${raw[8]}`,
    text: (raw) => {
      const minus = "}JKLMNOPQR".indexOf(raw[8]);
      const digit = minus >= 0 ? minus : "{ABCDEFGHI".indexOf(raw[8]);
      return `The last character carries two facts at once: the digit ${digit} and a ${minus >= 0 ? "minus" : "plus"} sign. The decimal point is not stored, so both programs must know that the last two digits are cents.`;
    },
  },
  {
    id: "rate", from: 35, to: 40, picture: "PIC 9V9(4)", java: "BigDecimal",
    title: () => "Yearly interest rate",
    text: (raw) => `${raw} means ${raw[0]}.${raw.slice(1)}, or ${Number(raw) / 100}% a year. The V in the picture marks where the decimal point belongs.`,
  },
  {
    id: "date", from: 40, to: 48, picture: "PIC X(8)", java: "String",
    title: () => "Last activity",
    text: () => "Year, month and day of the last transaction posted to this account.",
  },
];

function showRecord() {
  for (const field of FIELDS) {
    const button = $(`field-${field.id}`);
    const raw = record.slice(field.from, field.to);
    button.setAttribute("aria-pressed", String(field.id === selected));
    button.setAttribute("aria-label", `${field.title(raw)}: ${raw.trim()}`);
    button.replaceChildren(field.id === "balance" ? raw.slice(0, 8) : raw);
    if (field.id === "balance") {
      const sign = document.createElement("b");
      sign.textContent = raw[8];
      button.append(sign);
    }
  }
  const field = FIELDS.find((f) => f.id === selected);
  const raw = record.slice(field.from, field.to);
  const add = (parent, tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    parent.append(element);
  };
  const box = $("reading");
  box.replaceChildren();
  add(box, "h3", field.title(raw));
  add(box, "p", field.text(raw));
  const list = document.createElement("dl");
  for (const [term, value] of [["Columns", `${field.from + 1} to ${field.to}`], ["COBOL", field.picture], ["Java", field.java]]) {
    add(list, "dt", term);
    add(list, "dd", value);
  }
  box.append(list);
}

for (const field of FIELDS) {
  const button = document.createElement("button");
  button.type = "button";
  button.id = `field-${field.id}`;
  button.addEventListener("click", () => {
    selected = field.id;
    showRecord();
  });
  $("strip").append(button);
}

const NOTE = "Try a minus sign and watch the last character.";
$("amount").value = "956.63";
$("amount-note").textContent = NOTE;
$("amount").addEventListener("input", (event) => {
  const cents = readCents(event.target.value);
  event.target.setAttribute("aria-invalid", String(cents === null));
  $("amount-note").textContent = cents === null ? "Enter an amount from −9,999,999.99 to 9,999,999.99, with at most two decimals." : NOTE;
  if (cents === null) return;
  record = record.slice(0, 26) + encode(cents) + record.slice(35);
  selected = "balance";
  showRecord();
});

/* A thousand nights */

const OUTCOMES = [
  { code: "0", kind: "clean", text: "ran clean" },
  { code: "4", kind: "look", text: "left something for a person to check" },
  { code: "6", kind: "stopped", text: "stopped, because the input could not be trusted" },
];
for (const night of LEDGER.nights) {
  const sheet = document.createElement("i");
  sheet.className = OUTCOMES.find((o) => o.code === night).kind;
  $("grid").append(sheet);
}
const summary = OUTCOMES.map((outcome) => {
  const count = [...LEDGER.nights].filter((code) => code === outcome.code).length;
  const item = document.createElement("li");
  item.className = outcome.kind;
  const number = document.createElement("b");
  number.textContent = count;
  item.append(number, outcome.text);
  $("outcomes").append(item);
  return `${count} ${outcome.text}`;
});
$("grid").setAttribute("aria-label", `One small sheet for each random night: ${summary.join("; ")}.`);

/* Start: the Java sheet slides in and stops a hair short, so the last move is the visitor's. */

print();
showRecord();
place(60);
document.fonts.ready.then(() => glide(60, 0.5, 1600));

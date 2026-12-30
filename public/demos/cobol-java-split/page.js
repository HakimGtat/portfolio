"use strict";

const $ = (id) => document.getElementById(id);
const small = matchMedia("(max-width: 980px)");
const choice = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;
const interest = (line) => line.slice(92, 107).trim();
const isAccount = (line) => /^\d{6} /.test(line);

function sentenceCase(name) {
  return name.charAt(0) + name.slice(1).toLowerCase();
}

function reports() {
  const night = choice("night");
  return { cobol: LEDGER.cobol[night], java: LEDGER.java[choice("java")][night] };
}

/* The number in two halves */

function listAccounts() {
  const { cobol, java } = reports();
  const rows = cobol.flatMap((line, row) => (isAccount(line) ? [row] : []));
  // Start on the first account that Java gets wrong, or on the first that owes any interest.
  const wrong = rows.find((row) => interest(cobol[row]) !== interest(java[row]));
  const start = wrong ?? rows.find((row) => interest(cobol[row]) !== "0.00");
  const box = $("accounts");
  box.querySelectorAll("label").forEach((label) => label.remove());
  for (const row of rows) {
    const label = document.createElement("label");
    const input = document.createElement("input");
    const name = document.createElement("span");
    input.type = "radio";
    input.name = "account";
    input.value = row;
    input.checked = row === start;
    name.textContent = sentenceCase(cobol[row].slice(7, 27).trim());
    label.append(input, name);
    box.append(label);
  }
}

const REASONS = {
  double: "Java held the amount as an inexact decimal, a hair under the half cent, so it rounded down.",
  bankers: "Java rounded exactly half a cent to the nearest even cent, which was the lower one.",
  cut: "Java dropped the part after the cent instead of rounding it.",
};

function showNumber(slide) {
  const { cobol, java } = reports();
  const row = Number(choice("account"));
  const top = interest(cobol[row]);
  const bottom = interest(java[row]);
  const same = top === bottom;
  const svg = $("number");

  $("cobol-number").textContent = top;
  $("java-number").textContent = bottom;
  // Puts the middle of the digits exactly on the cut, whatever the font.
  const text = $("cobol-number");
  const style = getComputedStyle(text);
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = `${style.fontWeight} 100px Archivo`;
  const height = pen.measureText("0").actualBoundingBoxAscent - pen.measureText("0").actualBoundingBoxDescent;
  for (const half of [text, $("java-number")]) half.setAttribute("y", height / 2);
  svg.setAttribute("viewBox", `4 -37 ${text.getComputedTextLength()} 74`);

  svg.setAttribute("aria-label", `COBOL ${top}, Java ${bottom}`);
  if (slide) {
    svg.classList.add("changing");
    svg.getBoundingClientRect(); // applies the start position before the bottom half slides in
    svg.classList.remove("changing");
  }
  svg.classList.toggle("apart", !same);

  const mistake = choice("java");
  const elsewhere = cobol.some((line, r) => isAccount(line) && interest(line) !== interest(java[r]));
  let words;
  if (!same) words = `COBOL charged ${top} and Java ${bottom}. ${REASONS[mistake]}`;
  else if (mistake === "shipped") words = `Both charged ${top}. Make Java round another way to break it.`;
  else if (elsewhere) words = `Both charged ${top}. This account comes out right, but another one does not.`;
  else words = `Both charged ${top}. This Java has a bug, and nothing tonight shows it. Try a night of half cents.`;
  $("verdict").textContent = words;
}

/* The report in two halves */

/** On a small screen, keeps the name, interest and closing columns. */
function fold(line) {
  if (!small.matches) return line;
  if (line.startsWith("NIGHTLY")) return line.slice(0, 21);
  const wide = line.padEnd(124);
  const isTotal = /^(OPENING|[-+=] |ACCOUNTS|TRANSACTIONS|OVER)/.test(line);
  return isTotal ? wide.slice(0, 23) + wide.slice(29, 46) : wide.slice(7, 26) + wide.slice(98, 107) + wide.slice(111, 123);
}

function showReport() {
  const { cobol, java } = reports();
  let different = 0;
  const fill = (pre, lines, mark) => {
    pre.replaceChildren(...lines.map((line, row) => {
      const element = document.createElement("span");
      element.className = "line";
      const text = fold(line);
      element.textContent = text;
      element.dataset.text = text;
      if (mark) {
        const other = fold(cobol[row]);
        for (const { 0: amount, index } of text.matchAll(/\S+/g)) {
          if (amount === other.slice(index, index + amount.length)) continue;
          const box = document.createElement("i");
          box.className = "off";
          box.style.left = `${index * 0.6 - 0.5}em`;
          box.style.width = `${amount.length * 0.6 + 1}em`;
          element.append(box);
        }
      }
      return element;
    }));
  };
  fill($("report-cobol"), cobol, false);
  fill($("report-java"), java, true);
  cobol.forEach((line, row) => {
    for (let at = 0; at < line.length; at++) if (line[at] !== java[row][at]) different++;
  });
  const printed = cobol.join("").replaceAll(" ", "").length;
  $("count").textContent = different === 0
    ? `All ${printed} printed characters match, so every line reads as if one program wrote it.`
    : `${different} of ${printed} printed characters do not match. They are boxed.`;
}

$("controls").addEventListener("submit", (event) => event.preventDefault());
$("controls").addEventListener("change", (event) => {
  if (event.target.name !== "account") {
    listAccounts();
    showReport();
  }
  showNumber(true);
});
small.addEventListener("change", () => {
  showReport();
  showNumber(false);
});

$("stopped").textContent = [...LEDGER.nights].filter((code) => code === "6").length;
listAccounts();
showReport();
showNumber(false);
document.fonts.load('900 100px Archivo').then(() => showNumber(false));

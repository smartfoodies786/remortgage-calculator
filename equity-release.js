/* Remortgage to release equity calculator — all maths runs in the browser.
   No data is sent anywhere.
   This is a residential remortgage calculator: it works out how much cash
   you could release by replacing your mortgage on your own home with a
   bigger one. It is NOT a lifetime mortgage (over-55s) calculator. */

/* Standard repayment-mortgage formula:
   M = P x r(1+r)^n / ((1+r)^n - 1)
   where r = annual rate / 12, n = years x 12. */
function monthlyPayment(principal, annualRatePercent, years) {
  var r = annualRatePercent / 100 / 12;
  var n = years * 12;
  if (r === 0) return principal / n;
  var growth = Math.pow(1 + r, n);
  return principal * r * growth / (growth - 1);
}

/* Inverse of the repayment formula: the largest loan whose monthly payment
   at the given rate and term is exactly the payment passed in. Used for the
   affordability limit, which is tested at a 6% stress rate. */
function maxLoanForPayment(payment, annualRatePercent, years) {
  var r = annualRatePercent / 100 / 12;
  var n = years * 12;
  if (r === 0) return payment * n;
  var growth = Math.pow(1 + r, n);
  return payment * (growth - 1) / (r * growth);
}

/* Typical maximum loan-to-value cap by purpose of the extra borrowing.
   Lenders vary; these are the caps this calculator tests against. */
function ltvCapForPurpose(purpose) {
  if (purpose === "debts") return 0.80;
  /* home improvements and other large purchases */
  return 0.85;
}

function ltvCapLabel(purpose) {
  if (purpose === "debts") return "80%";
  return "85%";
}

var STRESS_RATE = 6; /* illustrative stress rate for the affordability test */
var AFFORDABILITY_SHARE = 0.40; /* 40% of gross monthly income */
var INCOME_MULTIPLE = 4.5;

function calculateEquity(input) {
  var value = input.value;
  var balance = input.balance;
  var salary = input.salary;
  var rate = input.rate;
  var termYears = input.termYears;
  var cap = ltvCapForPurpose(input.purpose);

  /* (1) LTV cap limit: the most the home's value allows. */
  var ltvMaxLoan = value * cap;
  var ltvRelease = Math.max(0, ltvMaxLoan - balance);

  /* (2) Income limit: 4.5 times gross annual salary. */
  var incomeMaxLoan = salary * INCOME_MULTIPLE;
  var incomeRelease = Math.max(0, incomeMaxLoan - balance);

  /* (3) Affordability limit: the largest loan whose monthly payment at a
     6% stress rate over the term is no more than 40% of gross monthly
     income. This is an illustrative test, not a lender rule. */
  var grossMonthly = salary / 12;
  var affordMaxMonthly = grossMonthly * AFFORDABILITY_SHARE;
  var affordMaxLoan = maxLoanForPayment(affordMaxMonthly, STRESS_RATE, termYears);
  var affordRelease = Math.max(0, affordMaxLoan - balance);

  /* The binding limit is the lowest of the three. */
  var binding = "ltv";
  var bindingLoan = ltvMaxLoan;
  if (incomeMaxLoan < bindingLoan) { binding = "income"; bindingLoan = incomeMaxLoan; }
  if (affordMaxLoan < bindingLoan) { binding = "affordability"; bindingLoan = affordMaxLoan; }

  var release = Math.max(0, bindingLoan - balance);
  var newLoan = Math.max(bindingLoan, balance);
  var currentMonthly = monthlyPayment(balance, rate, termYears);
  var newMonthly = monthlyPayment(newLoan, rate, termYears);

  /* Property-value ladder: extra borrowable at 75% / 85% / 90% LTV for the
     entered value and balance. */
  var ladder = [75, 85, 90].map(function (pct) {
    var loan = value * pct / 100;
    return { pct: pct, loan: loan, release: Math.max(0, loan - balance) };
  });

  return {
    cap: cap,
    ltvMaxLoan: ltvMaxLoan,
    ltvRelease: ltvRelease,
    incomeMaxLoan: incomeMaxLoan,
    incomeRelease: incomeRelease,
    affordMaxMonthly: affordMaxMonthly,
    affordMaxLoan: affordMaxLoan,
    affordRelease: affordRelease,
    binding: binding,
    bindingLoan: bindingLoan,
    release: release,
    newLoan: newLoan,
    currentMonthly: currentMonthly,
    newMonthly: newMonthly,
    monthlyIncrease: newMonthly - currentMonthly,
    ladder: ladder
  };
}

function formatGBP(value) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

/* Live results bars — pure CSS bars drawn from the calculator's own computed
   numbers, so they update on every input change. Rows: { label, value, cls,
   text }. Widths are relative to the biggest row; a zero/negative value gets
   a 0% bar with its label still shown. */
function barGroup(title, rows, ariaLabel) {
  var max = 0;
  rows.forEach(function (row) { if (row.value > max) max = row.value; });
  var out = '<div class="viz-bars" role="img" aria-label="' + ariaLabel + '">' +
    '<p class="viz-title">' + title + '</p>';
  rows.forEach(function (row) {
    var pct = max > 0 ? Math.max(0, row.value / max * 100) : 0;
    out += '<div class="viz-row"><span class="viz-label">' + row.label + '</span>' +
      '<div class="viz-track"><div class="viz-bar ' + row.cls + '" style="width: ' + pct.toFixed(1) + '%"></div></div>' +
      '<span class="viz-value">' + row.text + '</span></div>';
  });
  return out + '</div>';
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("equity-form");
    var results = document.getElementById("results");

    var valueSlider = document.getElementById("property-value-slider");
    var balanceSlider = document.getElementById("mortgage-balance-slider");
    var salarySlider = document.getElementById("annual-salary-slider");
    var valueInput = document.getElementById("property-value");
    var balanceInput = document.getElementById("mortgage-balance");
    var salaryInput = document.getElementById("annual-salary");

    /* Range sliders under the Property value / Mortgage balance / Salary
       inputs. The number input stays the source of truth: moving a slider
       writes into the number input and re-runs the calculation; typing in
       the number input moves the slider to match (clamped to the slider
       range). Same pattern as the hub (script.js). */
    function syncSlidersFromInputs(input) {
      if (valueSlider) valueSlider.value = String(Math.min(Math.max(input.value, Number(valueSlider.min)), Number(valueSlider.max)));
      if (balanceSlider) balanceSlider.value = String(Math.min(Math.max(input.balance, Number(balanceSlider.min)), Number(balanceSlider.max)));
      if (salarySlider) salarySlider.value = String(Math.min(Math.max(input.salary, Number(salarySlider.min)), Number(salarySlider.max)));
    }

    function bindSlider(slider, inputEl) {
      if (!slider || !inputEl) return;
      slider.addEventListener("input", function () {
        inputEl.value = slider.value;
        update();
      });
    }

    bindSlider(valueSlider, valueInput);
    bindSlider(balanceSlider, balanceInput);
    bindSlider(salarySlider, salaryInput);


    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    function limitBox(label, maxLoan, release, isBinding, detail) {
      var cls = isBinding ? "result-box highlight" : "result-box";
      var tag = isBinding ? '<p class="result-line"><strong>This is your binding limit — the lowest of the three.</strong></p>' : "";
      return '<div class="' + cls + '"><div class="label">' + label + "</div>" +
        '<div class="value">' + formatGBP(release) + "</div>" +
        '<div class="label">Max loan ' + formatGBP(maxLoan) + " — release " + formatGBP(release) + "</div>" +
        '<p class="result-line">' + detail + "</p>" + tag + "</div>";
    }

    function update() {
      var input = {
        value: readNumber("property-value", 0),
        balance: readNumber("mortgage-balance", 0),
        salary: readNumber("annual-salary", 0),
        rate: readNumber("new-rate", 0),
        termYears: readNumber("term-years", 0),
        purpose: document.getElementById("purpose").value
      };

      syncSlidersFromInputs(input);

      if (input.value <= 0 || input.balance < 0 || input.salary <= 0 || input.termYears <= 0) {
        results.innerHTML = "<p>Enter your home's value, mortgage balance, salary and remaining term to see your result.</p>";
        return;
      }

      var r = calculateEquity(input);

      var bindingName = r.binding === "ltv" ? "the loan-to-value cap"
        : r.binding === "income" ? "your income"
        : "the affordability test";

      var equity = input.value - input.balance;
      var equityText = equity > 0
        ? "Your equity today is " + formatGBP(equity) + " (" + formatGBP(input.value) + " value minus " + formatGBP(input.balance) + " owed)."
        : "On these figures you have no equity — the balance is higher than the home's value.";

      var ladderRows = r.ladder.map(function (row) {
        return "<tr><td>" + row.pct + "% LTV</td><td>" + formatGBP(row.loan) + "</td><td>" + formatGBP(row.release) + "</td></tr>";
      }).join("");

      results.innerHTML =
        "<h3>Your result</h3>" +
        '<p class="verdict">You could release up to ' + formatGBP(r.release) +
        " — limited by " + bindingName + ".</p>" +
        "<p>" + equityText + "</p>" +
        '<div class="result-grid">' +
        limitBox("Loan-to-value limit (" + ltvCapLabel(input.purpose) + " cap)",
          r.ltvMaxLoan, r.ltvRelease, r.binding === "ltv",
          "Your home at " + formatGBP(input.value) + " allows a loan up to " + formatGBP(r.ltvMaxLoan) + " at a " + ltvCapLabel(input.purpose) + " cap.") +
        limitBox("Income limit (4.5 × salary)",
          r.incomeMaxLoan, r.incomeRelease, r.binding === "income",
          "4.5 × your " + formatGBP(input.salary) + " salary allows a loan up to " + formatGBP(r.incomeMaxLoan) + ".") +
        limitBox("Affordability limit (illustrative test)",
          r.affordMaxLoan, r.affordRelease, r.binding === "affordability",
          "A loan whose payment at a 6% stress rate over " + input.termYears + " years is no more than 40% of your gross monthly income (" + formatGBP(r.affordMaxMonthly) + "). This is an illustrative test, not a lender rule.") +
        "</div>" +
        '<div class="result-grid">' +
        '<div class="result-box"><div class="label">New loan (binding limit)</div><div class="value">' + formatGBP(r.newLoan) + "</div></div>" +
        '<div class="result-box highlight"><div class="label">You could release</div><div class="value">' + formatGBP(r.release) + "</div></div>" +
        '<div class="result-box"><div class="label">New monthly payment</div><div class="value">' + formatGBP(r.newMonthly) + "</div></div>" +
        '<div class="result-box"><div class="label">Monthly payment increase</div><div class="value">' + formatGBP(r.monthlyIncrease) + "</div></div>" +
        "</div>" +
        barGroup("Monthly payment", [
          { label: "Current monthly payment", value: r.currentMonthly, cls: "viz-bar--a", text: formatGBP(r.currentMonthly) },
          { label: "New monthly payment", value: r.newMonthly, cls: "viz-bar--b", text: formatGBP(r.newMonthly) }
        ], "Monthly payment: current " + formatGBP(r.currentMonthly) + ", new " + formatGBP(r.newMonthly)) +
        barGroup("How much you could release — the three limits", [
          { label: "Loan-to-value limit", value: r.ltvRelease, cls: r.binding === "ltv" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.ltvRelease) },
          { label: "Income limit", value: r.incomeRelease, cls: r.binding === "income" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.incomeRelease) },
          { label: "Affordability limit", value: r.affordRelease, cls: r.binding === "affordability" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.affordRelease) }
        ], "How much you could release: loan-to-value " + formatGBP(r.ltvRelease) + ", income " + formatGBP(r.incomeRelease) + ", affordability " + formatGBP(r.affordRelease)) +
        '<p class="result-line">Your current monthly payment on ' + formatGBP(input.balance) +
        " at " + input.rate + "% over " + input.termYears + " years is " + formatGBP(r.currentMonthly) +
        ". On the new loan of " + formatGBP(r.newLoan) + " at the same rate and term it would be " +
        formatGBP(r.newMonthly) + " — an increase of " + formatGBP(r.monthlyIncrease) + " a month.</p>" +
        '<div class="working"><strong>Property-value ladder — extra you could borrow at each LTV</strong>' +
        "<table>" +
        "<tr><th>LTV</th><th>Max loan</th><th>Extra you could release</th></tr>" +
        ladderRows +
        "</table>" +
        "<p>The ladder uses your entered value of " + formatGBP(input.value) + " and balance of " +
        formatGBP(input.balance) + ". A higher LTV lets you release more, but lenders charge higher rates at higher LTVs, and the whole loan — not just the extra borrowing — is repriced at the new rate.</p>" +
        "</div>";
    }

    form.addEventListener("input", update);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      update();
      results.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    update();
    /* The static worked example stays visible on the page; the live result
       above it uses the same default figures, so the two agree. */
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    monthlyPayment: monthlyPayment,
    maxLoanForPayment: maxLoanForPayment,
    ltvCapForPurpose: ltvCapForPurpose,
    calculateEquity: calculateEquity,
    barGroup: barGroup
  };
}

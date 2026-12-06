/* Remortgage calculator: how much can I borrow — all maths runs in the browser.
   No data is sent anywhere.
   Three limits, lowest wins: (1) income multiple, (2) affordability at a
   7% stress rate with monthly commitments counted against 40% of gross
   monthly income (an illustrative test, NOT a lender rule), (3) LTV cap 90%.
   Plus a property-value ladder and a switch-now-vs-wait ERC comparison. */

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

/* Inverse of monthlyPayment: the biggest loan whose monthly payment at the
   given rate and term equals the target payment. */
function maxLoanForPayment(targetMonthly, annualRatePercent, years) {
  var r = annualRatePercent / 100 / 12;
  var n = years * 12;
  if (r === 0) return targetMonthly * n;
  var growth = Math.pow(1 + r, n);
  return targetMonthly * (growth - 1) / (r * growth);
}

var STRESS_RATE = 7; /* % a year — illustrative stress rate for the affordability test */
var AFFORDABILITY_SHARE = 0.40; /* of gross monthly income */
var INCOME_MULTIPLE = 4.5;
var LTV_CAP = 0.90;

function calculateBorrow(input) {
  var salary = input.salary;
  var secondSalary = input.secondSalary || 0;
  var commitments = input.commitments || 0;
  var value = input.value;
  var balance = input.balance;
  var newRate = input.newRate;
  var termYears = input.termYears;
  var currentRate = input.currentRate;
  var monthsLeft = input.monthsLeft || 0;
  var ercPercent = input.ercPercent || 0;

  var totalIncome = salary + secondSalary;

  /* (1) Income limit: 4.5x total income. */
  var incomeLimit = totalIncome * INCOME_MULTIPLE;

  /* (2) Affordability limit: the biggest loan whose monthly payment at the
     7% stress rate, plus monthly commitments, is at most 40% of gross
     monthly income. Illustrative test only — not a lender rule. */
  var grossMonthly = totalIncome / 12;
  var affordablePayment = grossMonthly * AFFORDABILITY_SHARE - commitments;
  var affordabilityLimit = affordablePayment > 0
    ? maxLoanForPayment(affordablePayment, STRESS_RATE, termYears)
    : 0;

  /* (3) LTV cap limit: 90% of the property value. */
  var ltvLimit = value * LTV_CAP;

  var limits = [
    { key: "income", label: "Income limit", limit: incomeLimit },
    { key: "affordability", label: "Affordability limit", limit: affordabilityLimit },
    { key: "ltv", label: "LTV cap limit", limit: ltvLimit }
  ];
  var binding = limits[0];
  for (var i = 1; i < limits.length; i++) {
    if (limits[i].limit < binding.limit) binding = limits[i];
  }

  /* Monthly payment if you borrowed up to the binding limit, at the new
     rate, against the payment on your current balance at the same rate. */
  var newMonthlyOnBinding = monthlyPayment(binding.limit, newRate, termYears);
  var newMonthlyOnBalance = monthlyPayment(balance, newRate, termYears);

  /* Property-value ladder: extra borrowable at 75% / 85% / 90% LTV on the
     entered value and balance. */
  var ladder = [0.75, 0.85, 0.90].map(function (pct) {
    var maxLoan = value * pct;
    return { ltv: pct, maxLoan: maxLoan, extra: maxLoan - balance };
  });

  /* Switch now vs wait: ERC is only paid if you switch while months are
     left on the current deal. Waiting means paying the current rate for
     those months, with no ERC. */
  var ercAmount = monthsLeft > 0 ? balance * ercPercent / 100 : 0;
  var currentMonthly = monthlyPayment(balance, currentRate, termYears);
  var newMonthlySwitch = monthlyPayment(balance, newRate, termYears);
  var monthlySavingSwitch = currentMonthly - newMonthlySwitch;
  var breakEvenMonths = null;
  if (ercAmount === 0) {
    breakEvenMonths = 0;
  } else if (monthlySavingSwitch > 0) {
    breakEvenMonths = ercAmount / monthlySavingSwitch;
  }
  var switchNowWins = monthsLeft === 0
    ? true
    : (breakEvenMonths !== null && monthsLeft > breakEvenMonths);

  return {
    totalIncome: totalIncome,
    grossMonthly: grossMonthly,
    affordablePayment: affordablePayment,
    incomeLimit: incomeLimit,
    incomeExtra: incomeLimit - balance,
    affordabilityLimit: affordabilityLimit,
    affordabilityExtra: affordabilityLimit - balance,
    ltvLimit: ltvLimit,
    ltvExtra: ltvLimit - balance,
    bindingKey: binding.key,
    bindingLabel: binding.label,
    bindingLimit: binding.limit,
    bindingExtra: binding.limit - balance,
    newMonthlyOnBinding: newMonthlyOnBinding,
    newMonthlyOnBalance: newMonthlyOnBalance,
    monthlyIncrease: newMonthlyOnBinding - newMonthlyOnBalance,
    ladder: ladder,
    ercAmount: ercAmount,
    currentMonthly: currentMonthly,
    newMonthlySwitch: newMonthlySwitch,
    monthlySavingSwitch: monthlySavingSwitch,
    breakEvenMonths: breakEvenMonths,
    switchNowWins: switchNowWins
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
    var form = document.getElementById("borrow-form");
    var results = document.getElementById("results");

    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    var salarySlider = document.getElementById("salary-slider");
    var commitmentsSlider = document.getElementById("commitments-slider");
    var valueSlider = document.getElementById("property-value-slider");
    var balanceSlider = document.getElementById("balance-slider");
    var salaryInput = document.getElementById("salary");
    var commitmentsInput = document.getElementById("commitments");
    var valueInput = document.getElementById("property-value");
    var balanceInput = document.getElementById("balance");

    /* Range sliders under the Salary / Commitments / Property value /
       Balance inputs. The number input stays the source of truth: moving
       a slider writes into the number input and re-runs the calculation;
       typing in the number input moves the slider to match (clamped to
       the slider range). */
    function syncSlidersFromInputs(input) {
      if (salarySlider) salarySlider.value = String(Math.min(Math.max(input.salary, Number(salarySlider.min)), Number(salarySlider.max)));
      if (commitmentsSlider) commitmentsSlider.value = String(Math.min(Math.max(input.commitments, Number(commitmentsSlider.min)), Number(commitmentsSlider.max)));
      if (valueSlider) valueSlider.value = String(Math.min(Math.max(input.value, Number(valueSlider.min)), Number(valueSlider.max)));
      if (balanceSlider) balanceSlider.value = String(Math.min(Math.max(input.balance, Number(balanceSlider.min)), Number(balanceSlider.max)));
    }

    function bindSlider(slider, inputEl) {
      if (!slider || !inputEl) return;
      slider.addEventListener("input", function () {
        inputEl.value = slider.value;
        update();
      });
    }

    bindSlider(salarySlider, salaryInput);
    bindSlider(commitmentsSlider, commitmentsInput);
    bindSlider(valueSlider, valueInput);
    bindSlider(balanceSlider, balanceInput);

    function limitBox(label, limit, extra, isBinding, note) {
      var cls = isBinding ? "result-box highlight" : "result-box";
      var tag = isBinding ? '<div class="label"><strong>Lowest — this is your real limit</strong></div>' : "";
      return '<div class="' + cls + '">' + tag +
        '<div class="label">' + label + '</div>' +
        '<div class="value">' + formatGBP(limit) + "</div>" +
        '<div class="label">Extra you could borrow: ' + formatGBP(extra) + "</div>" +
        '<div class="label">' + note + "</div>" +
        "</div>";
    }

    function update() {
      var input = {
        salary: readNumber("salary", 0),
        secondSalary: readNumber("second-salary", 0),
        commitments: readNumber("commitments", 0),
        value: readNumber("property-value", 0),
        balance: readNumber("balance", 0),
        currentRate: readNumber("current-rate", 0),
        newRate: readNumber("new-rate", 0),
        termYears: readNumber("term-years", 0),
        monthsLeft: readNumber("months-left", 0),
        ercPercent: readNumber("erc-percent", 0)
      };

      syncSlidersFromInputs(input);

      if (input.salary <= 0 || input.value <= 0 || input.balance < 0 || input.termYears <= 0) {
        results.innerHTML = "<p>Enter your salary, property value and remaining term to see your result.</p>";
        return;
      }

      var r = calculateBorrow(input);

      var verdict;
      if (r.bindingExtra <= 0) {
        verdict = "On these figures you cannot borrow more — your current balance is already at or above the " +
          r.bindingLabel.toLowerCase() + " of " + formatGBP(r.bindingLimit) + ".";
      } else {
        verdict = "You could borrow " + formatGBP(r.bindingExtra) + " more — a total mortgage of " +
          formatGBP(r.bindingLimit) + ". The " + r.bindingLabel.toLowerCase() +
          " is the lowest of the three limits, so it is the one that binds you.";
      }

      var ladderRows = r.ladder.map(function (row) {
        return "<tr><td>" + Math.round(row.ltv * 100) + "% LTV</td><td>" +
          formatGBP(row.maxLoan) + "</td><td>" + formatGBP(row.extra) + "</td></tr>";
      }).join("");

      var breakEvenText;
      var switchVerdict;
      if (input.monthsLeft === 0) {
        breakEvenText = "No early repayment charge — you are already out of your deal, so there is nothing to pay back.";
        switchVerdict = "Switch now — with no ERC to pay, there is no reason to wait on these figures.";
      } else if (r.breakEvenMonths === null) {
        breakEvenText = "No break-even point — the new rate does not lower your monthly payment, so the ERC is never paid back.";
        switchVerdict = "Wait — on these figures switching now does not pay, because there is no monthly saving to cover the ERC.";
      } else {
        var breakEvenDate = new Date();
        breakEvenDate.setDate(breakEvenDate.getDate() + Math.round(r.breakEvenMonths * 30.44));
        var breakEvenDateText = breakEvenDate.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
        breakEvenText = "Break-even in " + r.breakEvenMonths.toFixed(1) + " months (" +
          formatGBP(r.ercAmount) + " ÷ " + formatGBP(r.monthlySavingSwitch) + " a month). That is around " +
          breakEvenDateText + " if you switch today.";
        switchVerdict = r.switchNowWins
          ? "Switching now wins — you have " + input.monthsLeft + " months left, which is more than the " +
            r.breakEvenMonths.toFixed(1) + " months the ERC takes to pay back."
          : "Wait — you have " + input.monthsLeft + " months left, which is less than the " +
            r.breakEvenMonths.toFixed(1) + " months the ERC takes to pay back, so the charge costs more than the saving.";
      }

      results.innerHTML =
        "<h3>Your result</h3>" +
        '<p class="verdict">' + verdict + "</p>" +
        '<p class="result-line"><strong>Borrowing ceiling, not an offer.</strong> A lender can offer less, or decline, after its own affordability checks, credit history, the term and age limits, and its own valuation of your home.</p>' +
        '<div class="result-grid">' +
        limitBox("Income limit — 4.5× income", r.incomeLimit, r.incomeExtra,
          r.bindingKey === "income", "Total income " + formatGBP(r.totalIncome) + " × 4.5. Range: 4.5× is the standard; some specialist lenders go to 5.5–6× for high earners or professionals — the affordability and LTV limits still apply.") +
        limitBox("Affordability limit — 7% stress test", r.affordabilityLimit, r.affordabilityExtra,
          r.bindingKey === "affordability",
          "Payment at a 7% stress rate plus " + formatGBP(input.commitments) +
          " a month of commitments, within 40% of gross monthly income. Illustrative test, not a lender rule.") +
        limitBox("LTV cap limit — 90% of value", r.ltvLimit, r.ltvExtra,
          r.bindingKey === "ltv", "90% of " + formatGBP(input.value) + ".") +
        "</div>" +
        barGroup("Monthly payment", [
          { label: "On your current balance", value: r.newMonthlyOnBalance, cls: "viz-bar--a", text: formatGBP(r.newMonthlyOnBalance) },
          { label: "If you borrowed to the limit", value: r.newMonthlyOnBinding, cls: "viz-bar--b", text: formatGBP(r.newMonthlyOnBinding) }
        ], "Monthly payment: on your current balance " + formatGBP(r.newMonthlyOnBalance) + ", if you borrowed to the limit " + formatGBP(r.newMonthlyOnBinding)) +
        barGroup("The three limits", [
          { label: "Income limit", value: r.incomeLimit, cls: r.bindingKey === "income" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.incomeLimit) },
          { label: "Affordability limit", value: r.affordabilityLimit, cls: r.bindingKey === "affordability" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.affordabilityLimit) },
          { label: "LTV cap limit", value: r.ltvLimit, cls: r.bindingKey === "ltv" ? "viz-bar--b" : "viz-bar--a", text: formatGBP(r.ltvLimit) }
        ], "The three limits: income " + formatGBP(r.incomeLimit) + ", affordability " + formatGBP(r.affordabilityLimit) + ", LTV cap " + formatGBP(r.ltvLimit)) +
        '<p class="result-line">If you borrowed up to the binding limit, your new monthly payment at ' +
        input.newRate.toFixed(2) + "% over " + input.termYears + " years would be " +
        formatGBP(r.newMonthlyOnBinding) + ", against " + formatGBP(r.newMonthlyOnBalance) +
        " on your current balance — an increase of " + formatGBP(r.monthlyIncrease) + " a month.</p>" +
        '<div class="working"><strong>Property-value ladder — extra you could borrow on your figures</strong>' +
        "<table>" +
        "<tr><th>LTV</th><th>Biggest total mortgage</th><th>Extra you could borrow</th></tr>" +
        ladderRows +
        "</table>" +
        "<p>Each row is the same home at a different LTV: the biggest total mortgage at that LTV, minus what you still owe (" +
        formatGBP(input.balance) + "). A higher value, or a lower balance, lifts every row.</p>" +
        "</div>" +
        '<div class="working"><strong>Switch now vs wait</strong>' +
        "<table>" +
        "<tr><th></th><th>Switch now</th><th>Wait until the deal ends</th></tr>" +
        "<tr><td>Monthly payment</td><td>" + formatGBP(r.newMonthlySwitch) + "</td><td>" + formatGBP(r.currentMonthly) + "</td></tr>" +
        "<tr><td>Early repayment charge</td><td>" + formatGBP(r.ercAmount) + "</td><td>" + formatGBP(0) + "</td></tr>" +
        "<tr><td>Monthly saving</td><td>" + formatGBP(r.monthlySavingSwitch) + "</td><td>" + formatGBP(0) + "</td></tr>" +
        "</table>" +
        "<p>" + breakEvenText + "</p>" +
        '<p class="verdict">' + switchVerdict + "</p>" +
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
    calculateBorrow: calculateBorrow,
    STRESS_RATE: STRESS_RATE,
    AFFORDABILITY_SHARE: AFFORDABILITY_SHARE,
    INCOME_MULTIPLE: INCOME_MULTIPLE,
    LTV_CAP: LTV_CAP,
    barGroup: barGroup
  };
}

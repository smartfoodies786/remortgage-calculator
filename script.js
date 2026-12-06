/* Remortgage calculator — all maths runs in the browser. No data is sent anywhere. */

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

/* Balance still owed after a given number of monthly payments. */
function balanceAfter(principal, annualRatePercent, monthlyPay, months) {
  var r = annualRatePercent / 100 / 12;
  var balance = principal;
  for (var i = 0; i < months; i++) {
    balance = balance * (1 + r) - monthlyPay;
  }
  return Math.max(0, balance);
}

function calculateAll(input) {
  var balance = input.balance;
  var currentRate = input.currentRate;
  var newRate = input.newRate;
  var termYears = input.termYears;
  var dealYears = input.dealYears;
  var erc = input.ercType === "%" ? balance * input.ercValue / 100 : input.ercValue;
  var totalCosts = erc + input.arrangementFee + input.otherFees;

  /* How the arrangement fee is paid. When it is added to the loan, the new
     payment is worked out on the balance plus the fee, and the fee is not an
     upfront cost. When it is paid upfront (the default), nothing below
     changes: the new principal is the balance and the upfront costs are the
     total costs, so every existing output is unchanged. */
  var feeAddedToLoan = !!input.feeAddedToLoan;
  var newPrincipal = feeAddedToLoan ? balance + input.arrangementFee : balance;
  var upfrontCosts = feeAddedToLoan ? erc + input.otherFees : totalCosts;

  var currentMonthly = monthlyPayment(balance, currentRate, termYears);
  var newMonthly = monthlyPayment(newPrincipal, newRate, termYears);
  var monthlySaving = currentMonthly - newMonthly;

  var dealMonths = Math.round(dealYears * 12);
  var breakEvenMonths = monthlySaving > 0 ? Math.ceil(upfrontCosts / monthlySaving) : null;

  /* True-cost net saving over the deal: what you would pay plus still owe
     if you stay, minus what you would pay plus still owe plus fees if you switch.
     This counts the extra capital repaid at the lower rate, which a simple
     (monthly saving x months - fees) figure leaves out. */
  var balanceStay = balanceAfter(balance, currentRate, currentMonthly, dealMonths);
  var balanceSwitch = balanceAfter(newPrincipal, newRate, newMonthly, dealMonths);
  var costStay = currentMonthly * dealMonths + balanceStay;
  var costSwitch = newMonthly * dealMonths + upfrontCosts + balanceSwitch;
  var netSaving = costStay - costSwitch;
  var simpleSaving = monthlySaving * dealMonths - upfrontCosts;

  return {
    erc: erc,
    totalCosts: totalCosts,
    upfrontCosts: upfrontCosts,
    feeAddedToLoan: feeAddedToLoan,
    newPrincipal: newPrincipal,
    currentMonthly: currentMonthly,
    newMonthly: newMonthly,
    monthlySaving: monthlySaving,
    dealMonths: dealMonths,
    breakEvenMonths: breakEvenMonths,
    balanceStay: balanceStay,
    balanceSwitch: balanceSwitch,
    costStay: costStay,
    costSwitch: costSwitch,
    netSaving: netSaving,
    simpleSaving: simpleSaving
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

/* Add whole months to a date, clamping to the last day of the target month
   (so 31 January + 1 month is 28 February, not 3 March). */
function addMonthsClamped(date, months) {
  var target = new Date(date.getFullYear(), date.getMonth() + months, 1);
  var lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(date.getDate(), lastDay));
  return target;
}

/* "2 April 2027" — the long en-GB date used for the break-even date. */
function formatDateLong(date) {
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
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
    var form = document.getElementById("remortgage-form");
    var results = document.getElementById("results");
    var workedOut = document.getElementById("worked-out");

    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    function update() {
      var input = {
        balance: readNumber("balance", 0),
        currentRate: readNumber("current-rate", 0),
        newRate: readNumber("new-rate", 0),
        termYears: readNumber("term-years", 0),
        dealYears: readNumber("deal-years", 2),
        ercValue: readNumber("erc-value", 0),
        ercType: document.getElementById("erc-type").value,
        arrangementFee: readNumber("arrangement-fee", 0),
        otherFees: readNumber("other-fees", 0),
        feeAddedToLoan: document.getElementById("fee-added").value === "loan"
      };

      if (input.balance <= 0 || input.termYears <= 0 || input.dealYears <= 0) {
        results.innerHTML = "<p>Enter your outstanding balance, remaining term and deal length to see your result.</p>";
        if (workedOut) workedOut.innerHTML = "";
        return;
      }

      var r = calculateAll(input);

      var verdict;
      if (r.monthlySaving > 0 && r.netSaving > 0) {
        verdict = "Worth it on these figures — the new deal saves money after the switching costs.";
      } else if (r.monthlySaving > 0) {
        verdict = "The monthly payment falls, but over this deal length the switching costs use up the saving. A longer deal, or lower fees, would change that.";
      } else {
        verdict = "On these figures the new deal does not save money — the new monthly payment is not lower than your current one.";
      }

      /* Break-even as a calendar date, from today as the switch date: the
         calculator has no deal-start input, so the date is labelled
         "if you switch today". A 0-month break-even (no upfront costs to
         pay back) is worded as straight away, with no date to add. */
      var breakEvenText;
      if (r.breakEvenMonths === null) {
        breakEvenText = "No break-even point — there is no monthly saving to pay the costs back.";
      } else if (r.breakEvenMonths === 0) {
        breakEvenText = "Break-even straight away — there are no upfront costs to pay back.";
      } else {
        breakEvenText = "Break-even in " + r.breakEvenMonths + (r.breakEvenMonths === 1 ? " month" : " months") + " — after that, the saving is yours.";
        var today = new Date();
        var breakEvenDate = addMonthsClamped(today, r.breakEvenMonths);
        breakEvenText += " If you switch today (" + formatDateLong(today) + "), that is " + formatDateLong(breakEvenDate) + ".";
      }

      /* When the fee is added to the loan it is not an upfront cost, so the
         costs line says so instead of counting it twice. The upfront wording
         below is byte-identical to the previous line. */
      var costsLine = r.feeAddedToLoan
        ? "Upfront switching costs: " + formatGBP(r.upfrontCosts) +
          " (early repayment charge " + formatGBP(r.erc) +
          " + legal and valuation fees " + formatGBP(input.otherFees) + "). The " +
          formatGBP(input.arrangementFee) + " arrangement fee is added to the loan instead, so it is paid through the higher monthly payment."
        : "Total switching costs: " + formatGBP(r.totalCosts) +
          " (early repayment charge " + formatGBP(r.erc) +
          " + arrangement fee " + formatGBP(input.arrangementFee) +
          " + legal and valuation fees " + formatGBP(input.otherFees) + ").";

      /* What adding the fee to the loan costs, against paying it upfront:
         the same figures run both ways, so the difference is the interest
         on the fee over the deal. Shown only when the fee is added. */
      var feeComparison = "";
      if (r.feeAddedToLoan && input.arrangementFee > 0) {
        var upfrontInput = {
          balance: input.balance,
          currentRate: input.currentRate,
          newRate: input.newRate,
          termYears: input.termYears,
          dealYears: input.dealYears,
          ercValue: input.ercValue,
          ercType: input.ercType,
          arrangementFee: input.arrangementFee,
          otherFees: input.otherFees,
          feeAddedToLoan: false
        };
        var upfrontResult = calculateAll(upfrontInput);
        var extraCost = r.costSwitch - upfrontResult.costSwitch;
        feeComparison = '<p class="result-line">Adding the ' + formatGBP(input.arrangementFee) +
          ' fee to the loan costs ' + formatGBP(extraCost) + ' extra over the ' + input.dealYears +
          '-year deal, compared with paying it upfront, and your new monthly payment is ' +
          formatGBP(r.newMonthly - upfrontResult.newMonthly) + ' higher.</p>';
      }

      results.innerHTML =
        "<h3>Your result</h3>" +
        '<p class="verdict">' + verdict + "</p>" +
        '<div class="result-grid">' +
        '<div class="result-box"><div class="label">Current monthly payment</div><div class="value">' + formatGBP(r.currentMonthly) + "</div></div>" +
        '<div class="result-box"><div class="label">New monthly payment</div><div class="value">' + formatGBP(r.newMonthly) + "</div></div>" +
        '<div class="result-box highlight"><div class="label">Monthly saving</div><div class="value">' + formatGBP(r.monthlySaving) + "</div></div>" +
        '<div class="result-box highlight"><div class="label">Net saving over the ' + input.dealYears + '-year deal</div><div class="value">' + formatGBP(r.netSaving) + "</div></div>" +
        "</div>" +
        barGroup("Monthly payment", [
          { label: "Current monthly payment", value: r.currentMonthly, cls: "viz-bar--a", text: formatGBP(r.currentMonthly) },
          { label: "New monthly payment", value: r.newMonthly, cls: "viz-bar--b", text: formatGBP(r.newMonthly) }
        ], "Monthly payment: current " + formatGBP(r.currentMonthly) + ", new " + formatGBP(r.newMonthly)) +
        barGroup("Total cost over the deal", [
          { label: "If you stay", value: r.costStay, cls: "viz-bar--a", text: formatGBP(r.costStay) },
          { label: "If you switch", value: r.costSwitch, cls: "viz-bar--b", text: formatGBP(r.costSwitch) }
        ], "Total cost over the deal: if you stay " + formatGBP(r.costStay) + ", if you switch " + formatGBP(r.costSwitch)) +
        '<p class="result-line">' + costsLine + "</p>" +
        '<p class="result-line">' + breakEvenText + "</p>" +
        feeComparison;

      /* "How this was worked out" renders in its own full-width row below
         the two-column grid (#worked-out), not inside the results column —
         otherwise the tall table leaves the inputs column with a large
         empty area underneath. The table HTML itself is unchanged. */
      if (workedOut) workedOut.innerHTML =
        '<div class="working"><strong>How this was worked out</strong>' +
        "<table>" +
        "<tr><th></th><th>If you stay</th><th>If you switch</th></tr>" +
        "<tr><td>Payments over the deal (" + r.dealMonths + " months)</td><td>" + formatGBP(r.currentMonthly * r.dealMonths) + "</td><td>" + formatGBP(r.newMonthly * r.dealMonths) + "</td></tr>" +
        "<tr><td>Still owed at the end of the deal</td><td>" + formatGBP(r.balanceStay) + "</td><td>" + formatGBP(r.balanceSwitch) + "</td></tr>" +
        "<tr><td>Switching costs</td><td>" + formatGBP(0) + "</td><td>" + formatGBP(r.upfrontCosts) + "</td></tr>" +
        "<tr><td><strong>Total cost</strong></td><td><strong>" + formatGBP(r.costStay) + "</strong></td><td><strong>" + formatGBP(r.costSwitch) + "</strong></td></tr>" +
        "</table>" +
        "<p>Net saving over the deal = total cost of staying minus total cost of switching. " +
        "The simple figure (monthly saving × " + r.dealMonths + " months − costs) is " + formatGBP(r.simpleSaving) +
        "; it is lower because it leaves out the extra capital you repay at the lower rate, which shows up in the smaller balance still owed.</p>" +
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

    /* Mobile menu toggle (hub header only — other pages have no toggle). */
    var menuToggle = document.getElementById("menuToggle");
    var siteNav = document.getElementById("siteNav");
    if (menuToggle && siteNav) {
      menuToggle.addEventListener("click", function () {
        var open = siteNav.classList.toggle("open");
        menuToggle.setAttribute("aria-expanded", String(open));
      });
      siteNav.querySelectorAll("a").forEach(function (a) {
        a.addEventListener("click", function () {
          siteNav.classList.remove("open");
          menuToggle.setAttribute("aria-expanded", "false");
        });
      });
    }

    /* Hero mini calculator (hub only) — 3 quick inputs, live estimated
       monthly saving over the same 20-year term as the main calculator's
       default. Same formula, same maths: monthlyPayment on both rates,
       so the same inputs give the same saving as the main calculator. */
    var miniCard = document.getElementById("miniCalc");
    if (miniCard) {
      var miniBalance = document.getElementById("mini-balance");
      var miniCurrent = document.getElementById("mini-current-rate");
      var miniNew = document.getElementById("mini-new-rate");
      var miniValue = document.getElementById("miniResultValue");

      function miniUpdate() {
        var balance = parseFloat(miniBalance.value);
        var currentRate = parseFloat(miniCurrent.value);
        var newRate = parseFloat(miniNew.value);
        if (isNaN(balance) || isNaN(currentRate) || isNaN(newRate) || balance <= 0) {
          miniValue.textContent = "—";
          miniValue.classList.remove("mini-result-value--none");
          return;
        }
        var saving = monthlyPayment(balance, currentRate, 20) - monthlyPayment(balance, newRate, 20);
        if (saving > 0) {
          miniValue.textContent = formatGBP(saving);
          miniValue.classList.remove("mini-result-value--none");
        } else {
          miniValue.textContent = "No saving";
          miniValue.classList.add("mini-result-value--none");
        }
      }

      [miniBalance, miniCurrent, miniNew].forEach(function (el) {
        el.addEventListener("input", miniUpdate);
      });
      miniUpdate();

      /* The whole card is clickable: a click anywhere except on an input,
         label or link scrolls to the full calculator. The result and the
         button are plain anchors to #calculator, so they work without JS. */
      miniCard.addEventListener("click", function (event) {
        if (event.target.closest("input, select, label, a, button")) return;
        document.getElementById("calculator").scrollIntoView({ behavior: "smooth" });
      });
    }
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { monthlyPayment: monthlyPayment, balanceAfter: balanceAfter, calculateAll: calculateAll, addMonthsClamped: addMonthsClamped, formatDateLong: formatDateLong, barGroup: barGroup };
}

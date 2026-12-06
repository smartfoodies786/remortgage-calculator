/* Buy to let remortgage calculator — all maths runs in the browser. No data is sent anywhere.
   Remortgage-only: this page is about what happens when a fixed rate ends — the payment
   jump, the rent cover at the pay rate and at the stress rate, and the most the rent
   can support. It is not a lender decision: rent cover here is interest-only at the
   displayed rate, and a lender may test a higher rate or a different cover. */

/* Interest-only monthly payment: loan x annual rate / 12. The balance does not fall. */
function interestOnlyPayment(loan, annualRatePercent) {
  return loan * (annualRatePercent / 100) / 12;
}

/* Standard repayment-mortgage formula:
   M = P x r(1+r)^n / ((1+r)^n - 1)
   where r = annual rate / 12, n = years x 12. */
function repaymentPayment(loan, annualRatePercent, years) {
  var r = annualRatePercent / 100 / 12;
  var n = years * 12;
  if (r === 0) return loan / n;
  var growth = Math.pow(1 + r, n);
  return loan * r * growth / (growth - 1);
}

/* Monthly payment for the chosen repayment type. */
function monthlyPayment(loan, annualRatePercent, years, repaymentType) {
  if (repaymentType === "repayment") return repaymentPayment(loan, annualRatePercent, years);
  return interestOnlyPayment(loan, annualRatePercent);
}

/* Rent cover (interest cover ratio, ICR) as a percentage:
   annual rent / annual interest x 100. Interest-only at the displayed rate. */
function rentCoverPercent(monthlyRent, loan, annualRatePercent) {
  var annualInterest = loan * (annualRatePercent / 100);
  if (annualInterest <= 0) return null;
  return (monthlyRent * 12) / annualInterest * 100;
}

/* Most that can be borrowed on a rent: annual rent / ICR / rate.
   icrPercent is 125 or 145; ratePercent is the rate the lender tests at. */
function maxLoanFromRent(monthlyRent, icrPercent, ratePercent) {
  return (monthlyRent * 12) / (icrPercent / 100) / (ratePercent / 100);
}

/* Rent a loan needs: loan x rate x ICR / 12. */
function rentNeededForLoan(loan, icrPercent, ratePercent) {
  return loan * (ratePercent / 100) * (icrPercent / 100) / 12;
}

/* "Same rent, three products" — the three ways the same rent is usually tested:
   a 2-year fix stressed at 145% on 5.50%, a 5-year fix at the pay rate of 5.25%
   on 145%, and a limited-company loan at 125% on 5.50%. Each gives the most that
   rent can support under that test. */
function threeProducts(monthlyRent) {
  return [
    { name: "Two-year fix, stressed", icr: 145, rate: 5.50, maxLoan: maxLoanFromRent(monthlyRent, 145, 5.50) },
    { name: "Five-year fix, at pay rate", icr: 145, rate: 5.25, maxLoan: maxLoanFromRent(monthlyRent, 145, 5.25) },
    { name: "Limited company", icr: 125, rate: 5.50, maxLoan: maxLoanFromRent(monthlyRent, 125, 5.50) }
  ];
}

function calculateBTL(input) {
  var loan = input.loan;
  var currentRate = input.currentRate;
  var newRate = input.newRate;
  var termYears = input.termYears;
  var monthlyRent = input.monthlyRent;
  var repaymentType = input.repaymentType;
  var stressRate = input.stressRate;
  var erc = input.ercType === "%" ? loan * input.ercValue / 100 : input.ercValue;
  var arrangementFee = input.arrangementFee;

  var paymentNow = monthlyPayment(loan, currentRate, termYears, repaymentType);
  var paymentNew = monthlyPayment(loan, newRate, termYears, repaymentType);
  var jumpMonthly = paymentNew - paymentNow;
  var jumpYearly = jumpMonthly * 12;

  /* Rent cover is always interest-only at the displayed rate, whatever the
     repayment type — repayment changes the cash flow, not the ratio. */
  var coverPayRate = rentCoverPercent(monthlyRent, loan, newRate);
  var coverStressRate = rentCoverPercent(monthlyRent, loan, stressRate);
  var stressPayment = interestOnlyPayment(loan, stressRate);

  /* The most the rent supports, tested at the new rate: 145% (higher-rate
     taxpayer) and 125% (basic-rate / limited company). The same test at the
     stress rate is shown alongside it — it is always the smaller number. */
  var maxLoan145 = maxLoanFromRent(monthlyRent, 145, newRate);
  var maxLoan125 = maxLoanFromRent(monthlyRent, 125, newRate);
  var maxLoan145Stress = maxLoanFromRent(monthlyRent, 145, stressRate);
  var maxLoan125Stress = maxLoanFromRent(monthlyRent, 125, stressRate);

  /* The rent the current loan needs, tested at the new pay rate. */
  var rentNeeded145 = rentNeededForLoan(loan, 145, newRate);
  var rentNeeded125 = rentNeededForLoan(loan, 125, newRate);

  /* Repayment comparison on the same loan, same new rate, same term. */
  var repaymentAtNewRate = repaymentPayment(loan, newRate, termYears);

  return {
    erc: erc,
    arrangementFee: arrangementFee,
    paymentNow: paymentNow,
    paymentNew: paymentNew,
    jumpMonthly: jumpMonthly,
    jumpYearly: jumpYearly,
    coverPayRate: coverPayRate,
    coverStressRate: coverStressRate,
    stressPayment: stressPayment,
    maxLoan145: maxLoan145,
    maxLoan125: maxLoan125,
    maxLoan145Stress: maxLoan145Stress,
    maxLoan125Stress: maxLoan125Stress,
    rentNeeded145: rentNeeded145,
    rentNeeded125: rentNeeded125,
    repaymentAtNewRate: repaymentAtNewRate,
    products: threeProducts(monthlyRent)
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
    var form = document.getElementById("btl-form");
    var results = document.getElementById("results");

    var loanSlider = document.getElementById("loan-slider");
    var currentRateSlider = document.getElementById("current-rate-slider");
    var newRateSlider = document.getElementById("new-rate-slider");
    var rentSlider = document.getElementById("monthly-rent-slider");
    var loanInput = document.getElementById("loan");
    var currentRateInput = document.getElementById("current-rate");
    var newRateInput = document.getElementById("new-rate");
    var rentInput = document.getElementById("monthly-rent");

    /* Range sliders under the Loan / Current rate / New rate / Rent inputs.
       The number input stays the source of truth: moving a slider writes
       into the number input and re-runs the calculation; typing in the
       number input moves the slider to match (clamped to the slider range).
       Same pattern as the hub (script.js). */
    function syncSlidersFromInputs(input) {
      if (loanSlider) loanSlider.value = String(Math.min(Math.max(input.loan, Number(loanSlider.min)), Number(loanSlider.max)));
      if (currentRateSlider) currentRateSlider.value = String(Math.min(Math.max(input.currentRate, Number(currentRateSlider.min)), Number(currentRateSlider.max)));
      if (newRateSlider) newRateSlider.value = String(Math.min(Math.max(input.newRate, Number(newRateSlider.min)), Number(newRateSlider.max)));
      if (rentSlider) rentSlider.value = String(Math.min(Math.max(input.monthlyRent, Number(rentSlider.min)), Number(rentSlider.max)));
    }

    function bindSlider(slider, inputEl) {
      if (!slider || !inputEl) return;
      slider.addEventListener("input", function () {
        inputEl.value = slider.value;
        update();
      });
    }

    bindSlider(loanSlider, loanInput);
    bindSlider(currentRateSlider, currentRateInput);
    bindSlider(newRateSlider, newRateInput);
    bindSlider(rentSlider, rentInput);


    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    function coverText(cover) {
      if (cover === null) return "—";
      var text = cover.toFixed(2) + "%";
      if (cover >= 145) return text + " — passes both 145% and 125%";
      if (cover >= 125) return text + " — passes 125% but fails 145%";
      return text + " — fails both 145% and 125%";
    }

    function update() {
      var input = {
        loan: readNumber("loan", 0),
        currentRate: readNumber("current-rate", 0),
        newRate: readNumber("new-rate", 0),
        termYears: readNumber("term-years", 0),
        monthlyRent: readNumber("monthly-rent", 0),
        repaymentType: document.getElementById("repayment-type").value,
        stressRate: readNumber("stress-rate", 7.5),
        ercValue: readNumber("erc-value", 0),
        ercType: document.getElementById("erc-type").value,
        arrangementFee: readNumber("arrangement-fee", 0)
      };

      syncSlidersFromInputs(input);

      if (input.loan <= 0 || input.termYears <= 0) {
        results.innerHTML = "<p>Enter your outstanding loan, remaining term and monthly rent to see your result.</p>";
        return;
      }

      var r = calculateBTL(input);

      var verdict;
      if (r.coverStressRate !== null && r.coverStressRate >= 145) {
        verdict = "On these figures the rent covers the loan at the stress rate too — the remortgage passes the rent test at both 145% and 125%.";
      } else if (r.coverStressRate !== null && r.coverStressRate >= 125) {
        verdict = "On these figures the rent passes the 125% test at the stress rate, but fails the 145% test — that matters if you pay the higher rate of tax.";
      } else {
        verdict = "On these figures the rent fails the stress test — at the stress rate the cover is below 125%, so this loan would not pass on rent alone.";
      }

      var productRows = "";
      r.products.forEach(function (p) {
        productRows += "<tr><td>" + p.name + "</td><td>" + p.icr + "%</td><td>" + p.rate.toFixed(2) + "%</td><td>" + formatGBP(p.maxLoan) + "</td></tr>";
      });

      results.innerHTML =
        "<h3>Your result</h3>" +
        '<p class="verdict">' + verdict + "</p>" +
        '<div class="result-grid">' +
        '<div class="result-box"><div class="label">Payment now</div><div class="value">' + formatGBP(r.paymentNow) + "</div></div>" +
        '<div class="result-box"><div class="label">New payment</div><div class="value">' + formatGBP(r.paymentNew) + "</div></div>" +
        '<div class="result-box highlight"><div class="label">The jump per month</div><div class="value">' + formatGBP(r.jumpMonthly) + "</div></div>" +
        '<div class="result-box highlight"><div class="label">The jump per year</div><div class="value">' + formatGBP(r.jumpYearly) + "</div></div>" +
        "</div>" +
        barGroup("Monthly payment", [
          { label: "Payment now", value: r.paymentNow, cls: "viz-bar--a", text: formatGBP(r.paymentNow) },
          { label: "New payment", value: r.paymentNew, cls: "viz-bar--b", text: formatGBP(r.paymentNew) }
        ], "Monthly payment: now " + formatGBP(r.paymentNow) + ", new " + formatGBP(r.paymentNew)) +
        barGroup("Most you could borrow on this rent", [
          { label: "At 145% cover", value: r.maxLoan145, cls: "viz-bar--a", text: formatGBP(r.maxLoan145) },
          { label: "At 125% cover", value: r.maxLoan125, cls: "viz-bar--b", text: formatGBP(r.maxLoan125) }
        ], "Most you could borrow: " + formatGBP(r.maxLoan145) + " at 145% cover, " + formatGBP(r.maxLoan125) + " at 125% cover") +
        barGroup("Rent cover", [
          { label: "Cover at the new pay rate", value: r.coverPayRate === null ? 0 : r.coverPayRate, cls: "viz-bar--a", text: r.coverPayRate === null ? "—" : r.coverPayRate.toFixed(2) + "%" },
          { label: "Cover at the stress rate", value: r.coverStressRate === null ? 0 : r.coverStressRate, cls: "viz-bar--b", text: r.coverStressRate === null ? "—" : r.coverStressRate.toFixed(2) + "%" }
        ], "Rent cover: " + (r.coverPayRate === null ? "—" : r.coverPayRate.toFixed(2) + "%") + " at the pay rate, " + (r.coverStressRate === null ? "—" : r.coverStressRate.toFixed(2) + "%") + " at the stress rate") +
        '<p class="result-line"><strong>Rent cover at the new pay rate (' + input.newRate.toFixed(2) + "%):</strong> " + coverText(r.coverPayRate) + ".</p>" +
        '<p class="result-line"><strong>Rent cover at the stress rate (' + input.stressRate.toFixed(2) + "%):</strong> " + coverText(r.coverStressRate) +
        " (interest-only payment at the stress rate: " + formatGBP(r.stressPayment) + " a month).</p>" +
        '<p class="result-line"><strong>Most you could borrow on this rent, at the new rate:</strong> ' + formatGBP(r.maxLoan145) + " at 145%, " + formatGBP(r.maxLoan125) + " at 125%. Tested at the stress rate instead, the most is " + formatGBP(r.maxLoan145Stress) + " at 145% and " + formatGBP(r.maxLoan125Stress) + " at 125%.</p>" +
        '<p class="result-line"><strong>The rent your loan needs, at the new rate:</strong> ' + formatGBP(r.rentNeeded145) + " a month at 145%, " + formatGBP(r.rentNeeded125) + " a month at 125%.</p>" +
        '<p class="result-line">If you switched to repayment on the same loan at the new rate over ' + input.termYears + ' years, the payment would be ' + formatGBP(r.repaymentAtNewRate) + " a month — higher than interest-only, but the balance would fall.</p>" +
        '<div class="working"><strong>Same rent, three products</strong>' +
        "<p>The most your rent of " + formatGBP(input.monthlyRent) + " a month supports under each test:</p>" +
        "<table>" +
        "<tr><th>How it is assessed</th><th>Cover</th><th>Rate used</th><th>Maximum loan</th></tr>" +
        productRows +
        "</table>" +
        "<p>Rent cover is interest-only at the displayed rate. A lender may test a higher rate than the one you pay, or a different cover — this is a calculation, not a lender decision.</p>" +
        "</div>" +
        '<p class="result-line">Switching costs on these figures: early repayment charge ' + formatGBP(r.erc) + " + arrangement fee " + formatGBP(r.arrangementFee) + " = " + formatGBP(r.erc + r.arrangementFee) + ". These are not in the monthly payment — they are paid on top, or added to the loan.</p>";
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
    interestOnlyPayment: interestOnlyPayment,
    repaymentPayment: repaymentPayment,
    monthlyPayment: monthlyPayment,
    rentCoverPercent: rentCoverPercent,
    maxLoanFromRent: maxLoanFromRent,
    rentNeededForLoan: rentNeededForLoan,
    threeProducts: threeProducts,
    calculateBTL: calculateBTL,
    barGroup: barGroup
  };
}

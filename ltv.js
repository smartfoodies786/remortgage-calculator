/* LTV calculator for remortgage — all maths runs in the browser. No data is sent anywhere. */

/* LTV bands lenders price in: 60, 75, 80, 85, 90, 95%. */
var LTV_BANDS = [60, 75, 80, 85, 90, 95];

/* The band an LTV lands in: the smallest band at or above it.
   Returns null when the LTV is above the 95% band. */
function bandFor(ltv) {
  for (var i = 0; i < LTV_BANDS.length; i++) {
    if (ltv <= LTV_BANDS[i]) return LTV_BANDS[i];
  }
  return null;
}

/* The next band down from an LTV: the largest band below it.
   Returns null when the LTV is already at or below the 60% band. */
function nextBandDown(ltv) {
  var lower = null;
  for (var i = 0; i < LTV_BANDS.length; i++) {
    if (LTV_BANDS[i] < ltv) lower = LTV_BANDS[i];
  }
  return lower;
}

/* LTV = total mortgage ÷ property value × 100.
   Total mortgage = current balance + any additional borrowing.
   Equity = value − total mortgage (negative when LTV is over 100%).
   Target tester: mortgage at the target LTV, and either the further
   room below it or the reduction needed to reach it. */
function calculateLTV(input) {
  var value = input.value;
  var balance = input.balance;
  var additional = input.additional || 0;
  var target = input.targetLTV;

  var total = balance + additional;
  var ltv = value > 0 ? total / value * 100 : NaN;
  var currentLtv = value > 0 ? balance / value * 100 : NaN;
  var equity = value - total;
  var equityPercent = value > 0 ? equity / value * 100 : NaN;

  var band = bandFor(ltv);
  var lower = nextBandDown(ltv);
  /* Amount to reduce the total mortgage by to drop into the next band down.
     Null when already in the lowest (60%) band. */
  var awayFromNextBand = lower === null ? null : total - value * lower / 100;

  var targetMortgage = value * target / 100;
  /* Positive = further room below the target; negative = reduction needed. */
  var targetDiff = targetMortgage - total;

  return {
    value: value,
    balance: balance,
    additional: additional,
    total: total,
    ltv: ltv,
    currentLtv: currentLtv,
    equity: equity,
    equityPercent: equityPercent,
    band: band,
    nextBandDown: lower,
    awayFromNextBand: awayFromNextBand,
    targetLTV: target,
    targetMortgage: targetMortgage,
    targetDiff: targetDiff
  };
}

function formatGBP(value) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
}

function formatPercent(value) {
  return value.toFixed(2) + "%";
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
    var form = document.getElementById("ltv-form");
    var results = document.getElementById("results");

    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    var valueSlider = document.getElementById("property-value-slider");
    var balanceSlider = document.getElementById("mortgage-balance-slider");
    var valueInput = document.getElementById("property-value");
    var balanceInput = document.getElementById("mortgage-balance");

    /* Range sliders under the Property value / Mortgage balance inputs.
       The number input stays the source of truth: moving a slider writes
       into the number input and re-runs the calculation; typing in the
       number input moves the slider to match (clamped to the slider range). */
    function syncSlidersFromInputs(input) {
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

    bindSlider(valueSlider, valueInput);
    bindSlider(balanceSlider, balanceInput);

    function update() {
      var input = {
        value: readNumber("property-value", 0),
        balance: readNumber("mortgage-balance", 0),
        additional: readNumber("additional-borrowing", 0),
        targetLTV: readNumber("target-ltv", 75),
        lowerValue: readNumber("lower-value", 0)
      };

      syncSlidersFromInputs(input);

      if (input.value <= 0 || input.balance < 0 || input.additional < 0) {
        results.innerHTML = "<p>Enter your home's value and your mortgage balance to see your result.</p>";
        return;
      }

      var r = calculateLTV(input);

      var bandText = r.band === null ? "above 95%" : r.band + "%";
      var awayText;
      if (r.awayFromNextBand === null) {
        awayText = "already in the lowest band (60%)";
      } else {
        awayText = formatGBP(r.awayFromNextBand) + " away from the " + r.nextBandDown + "% band";
      }
      var headline = "Your LTV is " + formatPercent(r.ltv) + " — band " + bandText + ", " + awayText + ".";

      var targetText;
      if (r.targetDiff > 0) {
        targetText = "At your " + input.targetLTV + "% target LTV you could borrow " + formatGBP(r.targetMortgage) +
          " — that is " + formatGBP(r.targetDiff) + " of further room below the target.";
      } else if (r.targetDiff < 0) {
        targetText = "At your " + input.targetLTV + "% target LTV you could borrow " + formatGBP(r.targetMortgage) +
          " — you would need to reduce the mortgage by " + formatGBP(-r.targetDiff) + " to reach it.";
      } else {
        targetText = "At your " + input.targetLTV + "% target LTV you could borrow " + formatGBP(r.targetMortgage) +
          " — you are already there.";
      }

      var html =
        "<h3>Your result</h3>" +
        '<p class="verdict">' + headline + "</p>" +
        '<div class="result-grid">' +
        '<div class="result-box highlight"><div class="label">Your LTV</div><div class="value">' + formatPercent(r.ltv) + "</div></div>" +
        '<div class="result-box"><div class="label">Your equity</div><div class="value">' + formatGBP(r.equity) + "</div></div>" +
        '<div class="result-box"><div class="label">Deposit / equity</div><div class="value">' + formatPercent(r.equityPercent) + "</div></div>" +
        '<div class="result-box"><div class="label">LTV band</div><div class="value">' + (r.band === null ? "Above 95%" : r.band + "%") + "</div></div>" +
        "</div>" +
        barGroup("Loan-to-value vs equity", [
          { label: "Loan-to-value", value: r.ltv, cls: "viz-bar--a", text: formatPercent(r.ltv) },
          { label: "Equity", value: r.equityPercent, cls: "viz-bar--b", text: formatPercent(r.equityPercent) }
        ], "Loan-to-value " + formatPercent(r.ltv) + ", equity " + formatPercent(r.equityPercent)) +
        barGroup("Mortgage vs home value", [
          { label: "Mortgage", value: r.total, cls: "viz-bar--a", text: formatGBP(r.total) },
          { label: "Home value", value: r.value, cls: "viz-bar--b", text: formatGBP(r.value) }
        ], "Mortgage " + formatGBP(r.total) + " on a home worth " + formatGBP(r.value)) +
        '<p class="result-line">Total mortgage: ' + formatGBP(r.total) +
        " (balance " + formatGBP(r.balance) +
        (r.additional > 0 ? " + additional borrowing " + formatGBP(r.additional) : "") +
        ") on a home worth " + formatGBP(r.value) + ".</p>" +
        '<p class="result-line">' + targetText + "</p>";

      if (r.additional > 0) {
        html += '<div class="working"><strong>Current LTV vs new LTV</strong>' +
          "<table>" +
          "<tr><th></th><th>Current LTV</th><th>New LTV (with extra borrowing)</th></tr>" +
          "<tr><td>Mortgage</td><td>" + formatGBP(r.balance) + "</td><td>" + formatGBP(r.total) + "</td></tr>" +
          "<tr><td>LTV</td><td>" + formatPercent(r.currentLtv) + "</td><td>" + formatPercent(r.ltv) + "</td></tr>" +
          "<tr><td>Band</td><td>" + (bandFor(r.currentLtv) === null ? "Above 95%" : bandFor(r.currentLtv) + "%") + "</td><td>" + (r.band === null ? "Above 95%" : r.band + "%") + "</td></tr>" +
          "<tr><td>Equity</td><td>" + formatGBP(r.value - r.balance) + "</td><td>" + formatGBP(r.equity) + "</td></tr>" +
          "</table>" +
          "<p>Adding extra borrowing raises your LTV and cuts your equity by the same amount. Check the new LTV against the bands before you borrow more — crossing a band can mean a higher rate on the whole mortgage.</p>" +
          "</div>";
      }

      if (r.equity < 0) {
        html += '<p class="result-line"><strong>Negative equity:</strong> your LTV is over 100%, so you owe ' +
          formatGBP(-r.equity) + " more than your home is worth. The calculator shows the ratio and the negative equity figure rather than hiding it. Negative equity can make remortgaging with a new lender harder, because lenders will not usually lend more than the home's value.</p>";
      }

      /* Lower-valuation scenario: the same balance and additional borrowing
         re-run against the lower value, using the same LTV maths. Shown
         only when a lower value is entered; the main result above is
         untouched by it. */
      if (input.lowerValue > 0 && input.lowerValue < input.value) {
        var low = calculateLTV({
          value: input.lowerValue,
          balance: input.balance,
          additional: input.additional,
          targetLTV: input.targetLTV
        });
        var lowBand = low.band === null ? "above 95%" : low.band + "%";
        var bandNote = (r.band === low.band)
          ? "That keeps you in the same band."
          : "That moves you from the " + (r.band === null ? "above 95%" : r.band + "%") +
            " band into the " + lowBand + " band.";
        html += '<div class="working"><strong>If the valuation comes in at ' + formatGBP(input.lowerValue) + '</strong>' +
          "<table>" +
          "<tr><th></th><th>At " + formatGBP(input.value) + "</th><th>At " + formatGBP(input.lowerValue) + "</th></tr>" +
          "<tr><td>LTV</td><td>" + formatPercent(r.ltv) + "</td><td>" + formatPercent(low.ltv) + "</td></tr>" +
          "<tr><td>Equity</td><td>" + formatGBP(r.equity) + "</td><td>" + formatGBP(low.equity) + "</td></tr>" +
          "<tr><td>Band</td><td>" + (r.band === null ? "Above 95%" : r.band + "%") + "</td><td>" + (low.band === null ? "Above 95%" : low.band + "%") + "</td></tr>" +
          "</table>" +
          "<p>" + bandNote + " If the valuation comes in lower than you expected, you can challenge it with comparable sold prices, try another lender, overpay to cut the balance, wait, or take a product transfer with your current lender.</p>" +
          "</div>";
      }

      results.innerHTML = html;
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
  module.exports = { calculateLTV: calculateLTV, bandFor: bandFor, nextBandDown: nextBandDown, formatGBP: formatGBP, LTV_BANDS: LTV_BANDS, barGroup: barGroup };
}

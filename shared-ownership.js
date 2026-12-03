/* Shared ownership remortgage calculator — all maths runs in the browser.
   No data is sent anywhere. Remortgage mode: current value + share owned
   + new rate, with staircasing modelled in the same tool.
   Total monthly cost = mortgage + rent on the unsold share + service
   charge + ground rent. Rent is about 2.75% a year of the unsold share. */

/* Standard repayment-mortgage formula:
   M = P x r(1+r)^n / ((1+r)^n - 1)
   where r = annual rate / 12, n = years x 12. */
function monthlyPayment(principal, annualRatePercent, years) {
  var r = annualRatePercent / 100 / 12;
  var n = years * 12;
  if (n <= 0) return 0;
  if (r === 0) return principal / n;
  var growth = Math.pow(1 + r, n);
  return principal * r * growth / (growth - 1);
}

/* Monthly rent on the share you do not own.
   rentRatePercent is the annual rent rate (usually about 2.75%). */
function monthlyRent(unsoldValue, rentRatePercent) {
  return unsoldValue * rentRatePercent / 100 / 12;
}

/* Value of a share of the home. */
function shareValue(value, sharePercent) {
  return value * sharePercent / 100;
}

function calculateAll(input) {
  var value = input.value;
  var shareNow = input.shareNow;
  var balance = input.balance;
  var newRate = input.newRate;
  var termYears = input.termYears;
  var serviceCharge = input.serviceCharge;
  var groundRent = input.groundRent;
  var newShare = input.newShare;
  var rentRate = input.rentRate || 2.75;

  /* Current position on the new deal: the mortgage is the outstanding
     balance, repriced at the new rate over the remaining term. */
  var shareValueNow = shareValue(value, shareNow);
  var unsoldNow = value - shareValueNow;
  var rentNow = monthlyRent(unsoldNow, rentRate);
  var mortgageNow = monthlyPayment(balance, newRate, termYears);
  var totalNow = mortgageNow + rentNow + serviceCharge + groundRent;

  /* Staircasing: the extra share is priced at the current market value,
     and its cost is added to the mortgage. Rent falls because less of
     the home is unsold. */
  var extraSharePercent = Math.max(0, newShare - shareNow);
  var extraShareCost = shareValue(value, extraSharePercent);
  var newMortgageBalance = balance + extraShareCost;
  var mortgageNew = monthlyPayment(newMortgageBalance, newRate, termYears);
  var unsoldNew = value - shareValue(value, newShare);
  var rentNew = monthlyRent(unsoldNew, rentRate);
  var totalNew = mortgageNew + rentNew + serviceCharge + groundRent;

  /* Share ladder for the remortgage case: the same value, rate and term,
     at 25%, 50% and 75% shares. Deposit is 5% of the share value, so the
     mortgage is 95% of the share. Service charge and ground rent are the
     same on every row. */
  var ladder = [25, 50, 75].map(function (share) {
    var sValue = shareValue(value, share);
    var deposit = sValue * 0.05;
    var mortgage = sValue - deposit;
    var payment = monthlyPayment(mortgage, newRate, termYears);
    var rent = monthlyRent(value - sValue, rentRate);
    return {
      share: share,
      shareValue: sValue,
      deposit: deposit,
      mortgage: mortgage,
      payment: payment,
      rent: rent,
      total: payment + rent + serviceCharge + groundRent
    };
  });

  /* Changes are worked out from the rounded monthly figures — the ones
     shown on the page — so the fall and the rise add up exactly:
     £343.75 − £171.88 = £171.87, not £171.88. */
  var rentNowRounded = Math.round(rentNow * 100) / 100;
  var rentNewRounded = Math.round(rentNew * 100) / 100;
  var totalNowRounded = Math.round(totalNow * 100) / 100;
  var totalNewRounded = Math.round(totalNew * 100) / 100;

  return {
    rentRate: rentRate,
    shareValueNow: shareValueNow,
    unsoldNow: unsoldNow,
    rentNow: rentNow,
    mortgageNow: mortgageNow,
    totalNow: totalNow,
    extraSharePercent: extraSharePercent,
    extraShareCost: extraShareCost,
    newMortgageBalance: newMortgageBalance,
    mortgageNew: mortgageNew,
    unsoldNew: unsoldNew,
    rentNew: rentNew,
    totalNew: totalNew,
    rentChange: rentNewRounded - rentNowRounded,
    totalChange: totalNewRounded - totalNowRounded,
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

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("shared-ownership-form");
    var results = document.getElementById("results");
    var ladderBox = document.getElementById("ladder-results");

    function readNumber(id, fallback) {
      var value = parseFloat(document.getElementById(id).value);
      return isNaN(value) ? fallback : value;
    }

    function update() {
      var input = {
        value: readNumber("property-value", 0),
        shareNow: readNumber("share-now", 0),
        balance: readNumber("mortgage-balance", 0),
        newRate: readNumber("new-rate", 0),
        termYears: readNumber("term-years", 0),
        serviceCharge: readNumber("service-charge", 0),
        groundRent: readNumber("ground-rent", 0),
        newShare: readNumber("share-new", 0),
        rentRate: readNumber("rent-rate", 2.75)
      };

      if (input.value <= 0 || input.termYears <= 0 || input.balance < 0 ||
          input.shareNow < 0 || input.shareNow > 100) {
        results.innerHTML = "<p>Enter your home's current value, the share you own, your outstanding balance and the remaining term to see your result.</p>";
        ladderBox.innerHTML = "";
        return;
      }

      var r = calculateAll(input);

      var staircaseHtml;
      if (input.newShare > input.shareNow) {
        var rentFall = -r.rentChange;
        var totalRise = r.totalChange;
        staircaseHtml =
          '<div class="working"><strong>Staircasing to ' + input.newShare + '% at the same time</strong>' +
          "<table>" +
          "<tr><th></th><th>At " + input.shareNow + "% now</th><th>At " + input.newShare + "% after staircasing</th></tr>" +
          "<tr><td>Share owned</td><td>" + formatGBP(r.shareValueNow) + "</td><td>" + formatGBP(shareValue(input.value, input.newShare)) + "</td></tr>" +
          "<tr><td>Extra share bought</td><td>—</td><td>" + input.newShare - input.shareNow + "% — " + formatGBP(r.extraShareCost) + "</td></tr>" +
          "<tr><td>Mortgage</td><td>" + formatGBP(input.balance) + "</td><td>" + formatGBP(r.newMortgageBalance) + "</td></tr>" +
          "<tr><td>Monthly mortgage payment</td><td>" + formatGBP(r.mortgageNow) + "</td><td>" + formatGBP(r.mortgageNew) + "</td></tr>" +
          "<tr><td>Monthly rent on the unsold share</td><td>" + formatGBP(r.rentNow) + "</td><td>" + formatGBP(r.rentNew) + "</td></tr>" +
          "<tr><td><strong>Total monthly cost</strong></td><td><strong>" + formatGBP(r.totalNow) + "</strong></td><td><strong>" + formatGBP(r.totalNew) + "</strong></td></tr>" +
          "</table>" +
          "<p>Your rent falls by " + formatGBP(rentFall) + " a month, but your total monthly cost rises by " +
          formatGBP(totalRise) + " — the bigger mortgage costs more than the rent you save. That is normal when you staircase: you are buying more of your home, not cutting your monthly bill.</p>" +
          "<p>Staircasing costs more than the share price: the extra share is priced at today's value, not what you paid for your first share, and the valuation and legal work together usually cost £800–£2,500 on top of it.</p>" +
          "</div>";
      } else {
        staircaseHtml = '<p class="result-line">To model staircasing, set the new share above the share you own now — for example, own 50% and staircase to 75%.</p>';
      }

      results.innerHTML =
        "<h3>Your total monthly cost</h3>" +
        '<div class="result-grid">' +
        '<div class="result-box highlight"><div class="label">Total monthly cost</div><div class="value">' + formatGBP(r.totalNow) + "</div></div>" +
        '<div class="result-box"><div class="label">Monthly mortgage payment</div><div class="value">' + formatGBP(r.mortgageNow) + "</div></div>" +
        '<div class="result-box"><div class="label">Monthly rent on the unsold share</div><div class="value">' + formatGBP(r.rentNow) + "</div></div>" +
        '<div class="result-box"><div class="label">Service charge + ground rent</div><div class="value">' + formatGBP(input.serviceCharge + input.groundRent) + "</div></div>" +
        "</div>" +
        '<p class="result-line">Mortgage ' + formatGBP(r.mortgageNow) +
        " + rent " + formatGBP(r.rentNow) +
        " + service charge " + formatGBP(input.serviceCharge) +
        " + ground rent " + formatGBP(input.groundRent) +
        " = <strong>" + formatGBP(r.totalNow) + "</strong> a month.</p>" +
        '<p class="result-line"><strong>Total cost vs mortgage alone:</strong> the mortgage alone is ' + formatGBP(r.mortgageNow) +
        " a month, but the total is " + formatGBP(r.totalNow) + " — " + formatGBP(r.totalNow - r.mortgageNow) +
        " a month more, for rent, service charge and ground rent. Judge the remortgage on the total, not the mortgage alone.</p>" +
        '<p class="result-line">Your share is worth ' + formatGBP(r.shareValueNow) + " (" + input.shareNow + "% of " + formatGBP(input.value) +
        "); the unsold share is " + formatGBP(r.unsoldNow) + ", and rent on it at " + r.rentRate + "% a year is " + formatGBP(r.rentNow) + " a month.</p>" +
        '<p class="result-line"><strong>Your rent will rise every year.</strong> On newer leases the rise is capped at CPI + 1%; on older leases it is often RPI + 0.5%. The total above is for this year only — budget for the rise each year.</p>' +
        staircaseHtml;

      var ladderRows = r.ladder.map(function (row) {
        return "<tr><td>" + row.share + "%</td><td>" + formatGBP(row.deposit) + "</td><td>" +
          formatGBP(row.payment) + "</td><td>" + formatGBP(row.rent) + "</td><td>" +
          formatGBP(row.total) + "</td></tr>";
      }).join("");

      ladderBox.innerHTML =
        '<div class="working"><strong>Share ladder — your remortgage case</strong>' +
        "<p>Same home value (" + formatGBP(input.value) + "), same rate (" + input.newRate + "%) and term (" + input.termYears +
        " years), same service charge (" + formatGBP(input.serviceCharge) + ") and ground rent (" + formatGBP(input.groundRent) +
        "). Deposit is 5% of the share value. Watch the rent column: at a small share, rent — not the mortgage — is the bigger payment.</p>" +
        "<table>" +
        "<tr><th>Share</th><th>Deposit (5%)</th><th>Mortgage</th><th>Rent</th><th>Total a month</th></tr>" +
        ladderRows +
        "</table></div>";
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
    monthlyRent: monthlyRent,
    shareValue: shareValue,
    calculateAll: calculateAll,
    formatGBP: formatGBP
  };
}

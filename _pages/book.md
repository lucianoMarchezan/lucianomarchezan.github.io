---
title: "Book a meeting"
permalink: /book/
author_profile: true
---

Pick a time below to request a 30-minute meeting with me, online (Zoom) or in person. Times are shown in your local time zone. I'll confirm your request and you'll then receive a Google Calendar invite.

<div id="booking">
  <p id="bk-status">Loading available times…</p>

  <div id="bk-days" class="bk-row"></div>
  <div id="bk-times" class="bk-row"></div>

  <form id="bk-form" hidden>
    <p><strong id="bk-chosen"></strong> <a href="#" id="bk-change">change</a></p>
    <label>Your name<br><input type="text" name="name" required maxlength="100"></label><br><br>
    <label>Your email<br><input type="email" name="email" required maxlength="200"></label><br><br>
    <label>Format<br>
      <select name="mode">
        <option value="online">Online (Zoom)</option>
        <option value="in-person">In person (University of York, CSE/032)</option>
      </select>
    </label><br><br>
    <label>What would you like to discuss? (optional)<br>
      <textarea name="message" rows="4" maxlength="1000" style="width:100%"></textarea>
    </label>
    <input type="text" name="website" tabindex="-1" autocomplete="off" style="position:absolute;left:-9999px" aria-hidden="true">
    <br><br>
    <button type="submit" class="btn btn--primary" id="bk-submit">Request meeting</button>
  </form>
</div>

<style>
  #booking { --bk-bg:#192330; --bk-text:#e1e8f0; --bk-border:#334257; --bk-accent:#405977; }
  .bk-row { display:flex; flex-wrap:wrap; gap:.5em; margin:1em 0; }
  .bk-row button { padding:.5em .9em; border:1px solid var(--bk-border); border-radius:4px; background:var(--bk-bg); color:var(--bk-text); cursor:pointer; font:inherit; }
  .bk-row button:hover, .bk-row button.active { background:var(--bk-accent); color:#fff; border-color:var(--bk-accent); }
  #bk-form input[type=text], #bk-form input[type=email], #bk-form select, #bk-form textarea {
    width:100%; max-width:420px; padding:.5em; box-sizing:border-box;
    background:var(--bk-bg); color:var(--bk-text); border:1px solid var(--bk-border); border-radius:4px; font:inherit;
  }
  #bk-form textarea { max-width:100%; }
  #bk-form input:focus, #bk-form select:focus, #bk-form textarea:focus { outline:2px solid var(--bk-accent); }
  #bk-form option { background:var(--bk-bg); color:var(--bk-text); }
</style>

<script>
(function () {
  /* Deployed Apps Script web app URL (ends in /exec). See _booking/README.md */
  var API = "https://script.google.com/macros/s/AKfycbwucd_u1OeusvTJJ2L8UYZL54D6wF9zHH0z2C_yrxvsdw1U9aCyGMw1XpmZmmJ9i0RWqg/exec";

  var $ = function (id) { return document.getElementById(id); };
  var status = $("bk-status"), daysEl = $("bk-days"), timesEl = $("bk-times"), form = $("bk-form");
  var byDay = {}, chosen = null;
  var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  var dayFmt = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short" });
  var timeFmt = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });
  var fullFmt = new Intl.DateTimeFormat(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
  var dayKey = function (d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); };

  function api(params) {
    return fetch(API + "?" + new URLSearchParams(params)).then(function (r) { return r.json(); });
  }

  function load() {
    if (API.indexOf("PASTE") === 0) { status.textContent = "Booking is not set up yet."; return; }
    api({ action: "slots" }).then(function (res) {
      if (!res.ok) throw new Error();
      byDay = {}; var order = [];
      res.slots.forEach(function (iso) {
        var d = new Date(iso), k = dayKey(d);
        if (!byDay[k]) { byDay[k] = { label: dayFmt.format(d), slots: [] }; order.push(k); }
        byDay[k].slots.push(iso);
      });
      if (!order.length) { status.textContent = "No available times right now. Please email me instead."; return; }
      status.textContent = "Times shown in your time zone (" + tz + "). Choose a day:";
      daysEl.innerHTML = "";
      order.forEach(function (k) {
        var b = document.createElement("button"); b.type = "button"; b.textContent = byDay[k].label;
        b.onclick = function () { showTimes(k, b); };
        daysEl.appendChild(b);
      });
    }).catch(function () { status.textContent = "Couldn't load available times. Please try again later or email me."; });
  }

  function showTimes(k, btn) {
    Array.prototype.forEach.call(daysEl.children, function (c) { c.classList.remove("active"); });
    btn.classList.add("active");
    timesEl.innerHTML = "";
    byDay[k].slots.forEach(function (iso) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = timeFmt.format(new Date(iso));
      b.onclick = function () { choose(iso); };
      timesEl.appendChild(b);
    });
  }

  function choose(iso) {
    chosen = iso;
    $("bk-chosen").textContent = fullFmt.format(new Date(iso));
    form.hidden = false; daysEl.hidden = timesEl.hidden = true; status.hidden = true;
    form.elements.name.focus();
  }

  $("bk-change").onclick = function (e) {
    e.preventDefault(); form.hidden = true; daysEl.hidden = timesEl.hidden = status.hidden = false;
  };

  form.onsubmit = function (e) {
    e.preventDefault();
    var btn = $("bk-submit"); btn.disabled = true; btn.textContent = "Sending…";
    var f = form.elements;
    api({ action: "book", slot: chosen, name: f.name.value, email: f.email.value, mode: f.mode.value, message: f.message.value, website: f.website.value })
      .then(function (res) {
        if (res.ok) {
          form.innerHTML = "<p><strong>Request sent.</strong> I'll confirm it soon and you'll get a Google Calendar invite at " +
            f.email.value.replace(/[<>&]/g, "") + ". A confirmation email is on its way too.</p>";
        } else {
          alert(res.error || "Something went wrong.");
          btn.disabled = false; btn.textContent = "Request meeting";
          if (res.stale) { form.hidden = true; daysEl.hidden = timesEl.hidden = status.hidden = false; timesEl.innerHTML = ""; load(); }
        }
      }).catch(function () { alert("Network error. Please try again."); btn.disabled = false; btn.textContent = "Request meeting"; });
  };

  load();
})();
</script>

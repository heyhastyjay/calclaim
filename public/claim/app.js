(() => {
  const thread = document.getElementById("thread");
  const dock = document.getElementById("dock");
  const composer = document.getElementById("composer");
  const input = document.getElementById("composer-input");
  const helpBtn = document.getElementById("btn-help");
  const eraseBtn = document.getElementById("btn-erase");

  let state = null;
  let busy = false;

  function tr(key, fallback) {
    const v = window.CalClaimLang && window.CalClaimLang.t(key);
    return v || fallback;
  }

  function params() {
    const q = new URLSearchParams(location.search);
    const c = q.get("c") || q.get("campaign");
    return c ? `?c=${encodeURIComponent(c)}` : "";
  }

  function escapeHtml(s) {
    return String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  }

  function chipButton(label, className, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.textContent = label;
    btn.addEventListener("click", onClick);
    return btn;
  }

  function renderInlineChips() {
    const buttons = state.screen?.buttons || [];
    const extraGuide = state.hasGuide && state.step === "idle";
    if (!buttons.length && !extraGuide) return;

    const lead = document.createElement("div");
    lead.className = "thread-chips";
    lead.setAttribute("role", "group");
    const wrap = document.createElement("div");
    wrap.className = "thread-chips";
    wrap.setAttribute("role", "group");
    for (const b of buttons) {
      const btn = chipButton(b.label, "chip", () => onChip(b));
      if (b.action === "opt:start" && !lead.childElementCount) lead.appendChild(btn);
      else wrap.appendChild(btn);
    }
    if (lead.childElementCount) thread.appendChild(lead);
    if (extraGuide) {
      wrap.appendChild(
        chipButton(tr("claim.downloadGuide", "Download Application Guide"), "chip", downloadGuide),
      );
      wrap.appendChild(
        chipButton(tr("claim.share", "Share CalClaim"), "chip secondary", shareClaim),
      );
    }
    thread.appendChild(wrap);
  }

  function renderThread() {
    thread.innerHTML = "";
    for (const turn of state.chatTurns || []) {
      const div = document.createElement("div");
      div.className = `bubble ${turn.role === "user" ? "user" : "bot"}`;
      div.innerHTML = escapeHtml(turn.text);
      thread.appendChild(div);
    }
    renderInlineChips();
    thread.scrollTop = thread.scrollHeight;
  }

  function renderDock() {
    const inputSpec = state.screen?.input;
    if (inputSpec) {
      dock.hidden = false;
      composer.hidden = false;
      input.placeholder = inputSpec.placeholder || "";
      input.maxLength = inputSpec.maxLength || 200;
      input.inputMode = inputSpec.inputMode || "text";
      input.value = "";
      input.focus();
    } else {
      composer.hidden = true;
      dock.hidden = true;
    }
  }

  async function load() {
    const res = await fetch(`/api/claim/state${params()}`);
    state = await res.json();
    renderThread();
    renderDock();
  }

  async function post(action, extra = {}) {
    if (busy) return;
    busy = true;
    try {
      const res = await fetch("/api/claim/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      state = await res.json();
      renderThread();
      renderDock();
    } finally {
      busy = false;
    }
  }

  async function onChip(b) {
    if (!b.action) return;
    if (b.kind === "url") {
      location.href = b.action;
      return;
    }
    if (b.kind === "geolocation") {
      if (!navigator.geolocation) {
        await post(b.action);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => post(b.action, { lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => post(b.action),
        { enableHighAccuracy: true, timeout: 12000 },
      );
      return;
    }
    await post(b.action);
  }

  async function downloadGuide() {
    const res = await fetch("/api/claim/guide");
    const data = await res.json();
    if (data.url) window.open(data.url, "_blank");
  }

  async function shareClaim() {
    const url = state.shareUrl || location.origin + "/claim";
    const text = tr("claim.shareText", "Find California benefits with CalClaim.");
    if (navigator.share) {
      try {
        await navigator.share({ title: "CalClaim", text, url });
        return;
      } catch {
        /* fall through */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      alert(tr("claim.linkCopied", "Link copied."));
    } catch {
      prompt(tr("claim.linkCopied", "Copy this link"), url);
    }
  }

  composer.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    const prefix = state.screen?.input?.actionPrefix;
    if (prefix) post(prefix + text);
    else post("text", { text });
  });

  helpBtn.addEventListener("click", () => post("help:show"));
  eraseBtn.addEventListener("click", () => {
    if (confirm(tr("claim.eraseConfirm", "Erase your CalClaim answers on this phone?"))) {
      post("erase:yes");
    }
  });

  load().catch((err) => {
    thread.textContent = tr("claim.loadError", "Could not load CalClaim. Refresh and try again.");
    console.error(err);
  });
})();

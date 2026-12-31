/* =========================================================
   ModirYar (مدیر‌یار) V2.5 — Review-First Executive Cockpit
   100% Vanilla ES6+ JS, Zero External CDN Dependencies
   ========================================================= */

(function () {
  "use strict";

  const STATE = {
    view: "overview",
    entryTab: "cargo",
    role: "ceo",
    dashboard: null,
    messageFilter: "all",
    alertFilter: "all",
    actionDeptFilter: "all",
    selectedProvince: "all",
    shipFilterStatus: "all",
    shipFilterCarrier: "all",
    inventoryEntryMode: "existing",
    shipCarrier: "تیپاکس",
    shipPackaging: "استاندارد",
    shipPriority: "عادی",
    shipStatus: "in_transit",
    selectedAction: null,
    editingShipment: null,
    formsInitialized: false
  };

  const VIEW_TITLES = {
    overview: "داشبورد اصلی",
    messages: "پیام‌ها و هشدارها",
    shipments: "مرسولات سراسر ایران",
    entry: "استودیو ثبت اطلاعات",
    finance: "مالی و چک‌ها",
    inventory: "انبار و فروش",
    actions: "اقدامات و پیگیری‌ها"
  };

  const ROLE_LABELS = {
    ceo: "مدیرعامل",
    finance: "مدیر مالی",
    inventory: "مدیر انبار",
    logistics: "لجستیک"
  };

  const SEVERITY_LABELS = {
    critical: "بحرانی",
    warning: "هشدار",
    info: "اطلاع"
  };

  const ACTION_TYPE_LABELS = {
    sms_draft: "پیامک",
    po_draft: "سفارش خرید",
    delegate: "تفویض",
    discount_campaign: "تخفیف"
  };

  const INVENTORY_STATUS_LABELS = {
    critical: { label: "بحرانی", cls: "tag-rose" },
    warning: { label: "کم‌موجود", cls: "tag-amber" },
    dead_stock: { label: "راکد", cls: "tag-slate" },
    healthy: { label: "مطلوب", cls: "tag-emerald" }
  };

  const SHIPMENT_STATUS_BADGE = {
    delivered: "tag-emerald",
    in_transit: "tag-sky",
    delayed: "tag-amber",
    issue: "tag-rose",
    returned: "tag-rose"
  };

  const SHIPMENT_STATUS_FA = {
    delivered: "تحویل شده",
    in_transit: "در مسیر",
    delayed: "تأخیر خورده",
    issue: "دارای مشکل",
    returned: "مرجوعی"
  };

  const PRIORITY_ORDER = { P0: 0, P1: 1, P2: 2 };
  const PERSIAN_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

  function toPersianDigits(input) {
    return String(input === null || input === undefined ? "" : input).replace(
      /\d/g,
      (d) => PERSIAN_DIGITS[Number(d)]
    );
  }

  function formatNumber(num) {
    const n = Number(num || 0);
    if (!Number.isFinite(n)) return "۰";
    const sign = n < 0 ? "−" : "";
    const formatted = Math.round(Math.abs(n))
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return sign + toPersianDigits(formatted);
  }

  function formatToman(num) {
    return `${formatNumber(num)} تومان`;
  }

  function formatShortToman(num) {
    const n = Number(num || 0);
    const abs = Math.abs(n);
    const sign = n < 0 ? "−" : "";
    if (abs >= 1_000_000_000) {
      return `${sign}${toPersianDigits((abs / 1_000_000_000).toFixed(1))} میلیارد`;
    }
    if (abs >= 1_000_000) {
      const m = abs / 1_000_000;
      const text = m >= 100 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, "");
      return `${sign}${toPersianDigits(text)} میلیون`;
    }
    if (abs >= 1_000) {
      return `${sign}${toPersianDigits(Math.round(abs / 1_000))} هزار`;
    }
    return `${sign}${toPersianDigits(Math.round(abs))}`;
  }

  function formatPercent(num, includePlus = false) {
    const n = Number(num || 0);
    if (!Number.isFinite(n)) return "۰٪";
    const fixed = Number.isInteger(n) ? String(n) : n.toFixed(1);
    const prefix = includePlus && n > 0 ? "+" : "";
    return `${prefix}${toPersianDigits(fixed)}٪`;
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function scoreColor(score) {
    const s = Number(score || 0);
    if (s >= 75) return "#059669";
    if (s >= 50) return "#d97706";
    return "#dc2626";
  }

  function scoreStatusMeta(score) {
    const s = Number(score || 0);
    if (s >= 75) return { label: "سالم", cls: "tag-emerald" };
    if (s >= 50) return { label: "نیازمند توجه", cls: "tag-amber" };
    return { label: "بحرانی", cls: "tag-rose" };
  }

  // =========================================================
  // Feedback & Toasts
  // =========================================================
  function setLoading(isLoading) {
    const bar = document.getElementById("loadingBar");
    if (bar) bar.classList.toggle("hidden", !isLoading);
  }

  function showToast(message, type = "info") {
    const container = document.getElementById("toastContainer");
    if (!container) return;
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = toPersianDigits(message);
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transition = "opacity 0.25s ease";
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function showProblemNotifications(newMessages) {
    if (!Array.isArray(newMessages) || newMessages.length === 0) return;
    const container = document.getElementById("toastContainer");
    if (!container) return;

    newMessages.slice(0, 3).forEach((msg) => {
      const sev = msg.severity || "warning";
      const sevCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-sky";
      const snippet = String(msg.body || "").slice(0, 110);
      const card = document.createElement("div");
      card.className = `problem-toast sev-${sev}`;
      card.innerHTML = `
        <div class="problem-toast-head">
          <div class="msg-badges">
            <span class="tag ${sevCls}">${escapeHtml(SEVERITY_LABELS[sev] || sev)}</span>
            <span class="tag tag-slate">${escapeHtml(msg.department_label || "")}</span>
          </div>
          <button type="button" class="problem-toast-close" aria-label="بستن">✕</button>
        </div>
        <div class="problem-toast-title">${escapeHtml(toPersianDigits(msg.title || "هشدار جدید"))}</div>
        <div class="problem-toast-body">${escapeHtml(toPersianDigits(snippet))}${String(msg.body || "").length > 110 ? "..." : ""}</div>
        <div class="inline-actions">
          <button type="button" class="btn-link-jump toast-view-msg-btn">مشاهده پیام ←</button>
        </div>
      `;

      card.querySelector(".problem-toast-close").addEventListener("click", () => card.remove());
      card.querySelector(".toast-view-msg-btn").addEventListener("click", () => {
        card.remove();
        switchView("messages");
        highlightMessageCard(msg.id);
      });

      container.appendChild(card);
      setTimeout(() => {
        if (!card.isConnected) return;
        card.style.opacity = "0";
        card.style.transition = "opacity 0.25s ease";
        setTimeout(() => card.remove(), 260);
      }, 7200);
    });
  }

  // =========================================================
  // View & Studio Tab Navigation
  // =========================================================
  function switchView(viewName, entryTab = null) {
    if (!VIEW_TITLES[viewName]) viewName = "overview";
    STATE.view = viewName;

    document.querySelectorAll(".view-section").forEach((sec) => {
      sec.classList.toggle("active", sec.id === `view-${viewName}`);
    });
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === viewName);
    });

    const titleEl = document.getElementById("pageViewTitle");
    if (titleEl) titleEl.textContent = VIEW_TITLES[viewName];

    if (viewName === "entry") {
      if (entryTab) switchEntryTab(entryTab);
      else updateLiveEntryPreview();
    }

    closeMobileSidebar();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function switchEntryTab(tabName) {
    STATE.entryTab = tabName;
    document.querySelectorAll("#entryModeTabs .studio-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.entryTab === tabName);
    });
    document.querySelectorAll(".entry-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `entry-panel-${tabName}`);
    });
    updateLiveEntryPreview();
  }

  function openMobileSidebar() {
    const sb = document.getElementById("appSidebar");
    const ov = document.getElementById("sidebarOverlay");
    if (sb) sb.classList.add("open");
    if (ov) ov.classList.remove("hidden");
  }

  function closeMobileSidebar() {
    const sb = document.getElementById("appSidebar");
    const ov = document.getElementById("sidebarOverlay");
    if (sb) sb.classList.remove("open");
    if (ov) ov.classList.add("hidden");
  }

  // =========================================================
  // API Client
  // =========================================================
  async function apiRequest(url, options = {}) {
    const res = await fetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      data = null;
    }
    if (!res.ok) {
      const detail = (data && (data.detail || data.message)) || `خطای سرور (${res.status})`;
      throw new Error(detail);
    }
    return data;
  }

  async function loadDashboard(role = STATE.role) {
    STATE.role = role;
    setLoading(true);
    try {
      const data = await apiRequest(`/api/dashboard?role=${encodeURIComponent(role)}`);
      applyDashboardData(data);
    } catch (err) {
      showToast(`خطا در دریافت داشبورد: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleMutationResult(result, fallbackToastText) {
    if (result && Array.isArray(result.new_messages) && result.new_messages.length > 0) {
      showProblemNotifications(result.new_messages);
    }
    const dash = result && result.dashboard ? result.dashboard : result;
    if (dash && dash.health && dash.role === STATE.role) {
      applyDashboardData(dash);
    } else {
      await loadDashboard(STATE.role);
    }
    const msgText = (result && (result.message || result.event_label)) || fallbackToastText;
    if (msgText) showToast(msgText, "success");
  }

  function applyDashboardData(data) {
    if (!data || typeof data !== "object") return;
    STATE.dashboard = data;
    if (data.role) STATE.role = data.role;

    renderShellMeta(data);
    renderMorningBrief(data);
    renderHealth(data.health || {});
    renderKpis(data.kpis || {});
    renderDailySalesChart((data.charts && data.charts.daily_sales) || []);
    renderDeptRiskChart((data.charts && data.charts.department_risk) || []);
    renderOverviewTopProblems(data);
    renderEventLog(data.event_log || []);

    renderMessages(data.messages || [], data.unread_messages_count || 0);
    renderAlerts(data.alerts || []);
    renderShipmentsView(data.shipments || {});
    renderFinanceView(data.kpis || {}, data.records || {});
    renderInventoryView(data.kpis || {}, data.records || {});
    renderActions(data.actions || []);
    populateEntryFormDropdowns(data.records || {}, data.shipments || {});
    updateLiveEntryPreview();
  }

  // =========================================================
  // Shell Header & Badges
  // =========================================================
  function renderShellMeta(data) {
    const bizName = data.business_name || "فروشگاه و پخش لوازم دیجیتال آوا";
    const dateText = data.report_date_jalali ? toPersianDigits(data.report_date_jalali) : "گزارش روزانه";

    const nameEl = document.getElementById("businessName");
    const sbNameEl = document.getElementById("sidebarBusinessName");
    const dateEl = document.getElementById("reportDate");
    const sbDateEl = document.getElementById("sidebarReportDate");
    const roleBadge = document.getElementById("activeRoleBadge");
    const telegramBadge = document.getElementById("telegramBadge");

    if (nameEl) nameEl.textContent = bizName;
    if (sbNameEl) sbNameEl.textContent = bizName;
    if (dateEl) dateEl.textContent = dateText;
    if (sbDateEl) sbDateEl.textContent = dateText;
    if (roleBadge) roleBadge.textContent = ROLE_LABELS[STATE.role] || ROLE_LABELS.ceo;

    document.querySelectorAll(".role-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.role === STATE.role);
    });

    const tgLabel =
      (data.settings && data.settings.telegram_status_label) ||
      "فاز ۲ — فعلاً غیرفعال (ذخیره‌شده برای مرحله بعد)";
    if (telegramBadge) telegramBadge.title = tgLabel;

    const unread = Number(data.unread_messages_count || 0);
    [document.getElementById("sidebarUnreadBadge"), document.getElementById("topbarUnreadBadge")].forEach(
      (el) => {
        if (!el) return;
        el.textContent = toPersianDigits(unread);
        el.classList.toggle("hidden", unread <= 0);
      }
    );

    const shipSummary = (data.shipments && data.shipments.summary) || {};
    const shipProblems =
      Number(shipSummary.delayed || 0) +
      Number(shipSummary.issue || 0) +
      Number(shipSummary.returned || 0);
    const sbShipBadge = document.getElementById("sidebarShipmentIssueBadge");
    if (sbShipBadge) {
      sbShipBadge.textContent = toPersianDigits(shipProblems);
      sbShipBadge.classList.toggle("hidden", shipProblems <= 0);
    }

    const pendingActions = (Array.isArray(data.actions) ? data.actions : []).filter(
      (a) => a.status !== "done"
    ).length;
    const sbActBadge = document.getElementById("sidebarPendingActionsBadge");
    if (sbActBadge) {
      sbActBadge.textContent = toPersianDigits(pendingActions);
      sbActBadge.classList.toggle("hidden", pendingActions <= 0);
    }
  }

  // =========================================================
  // View 1: Overview (Review-First)
  // =========================================================
  function renderMorningBrief(data) {
    const brief = data.morning_brief || {};
    const headlineEl = document.getElementById("briefHeadline");
    const listEl = document.getElementById("briefSummaryList");
    const winEl = document.getElementById("briefTopWin");
    const riskEl = document.getElementById("briefTopRisk");

    if (headlineEl) headlineEl.textContent = toPersianDigits(brief.headline || "وضعیت کسب‌وکار آماده بررسی است.");
    if (listEl) {
      const lines = Array.isArray(brief.summary_lines) ? brief.summary_lines.slice(0, 3) : [];
      listEl.innerHTML =
        lines.length > 0
          ? lines.map((l) => `<li>${escapeHtml(toPersianDigits(l))}</li>`).join("")
          : "<li>موردی ثبت نشده است.</li>";
    }
    if (winEl) winEl.textContent = toPersianDigits(brief.top_win || "—");
    if (riskEl) riskEl.textContent = toPersianDigits(brief.top_risk || "—");
  }

  function renderHealth(health) {
    const overall = Math.max(0, Math.min(100, Number(health.overall || 0)));
    const circumference = 2 * Math.PI * 56;
    const offset = circumference * (1 - overall / 100);

    const ringEl = document.getElementById("healthRingProgress");
    const valueEl = document.getElementById("healthOverallValue");
    const statusPill = document.getElementById("healthStatusPill");

    if (ringEl) {
      ringEl.style.strokeDasharray = circumference.toFixed(2);
      ringEl.style.strokeDashoffset = offset.toFixed(2);
      ringEl.style.stroke = scoreColor(overall);
    }
    if (valueEl) valueEl.textContent = toPersianDigits(Math.round(overall));
    if (statusPill) {
      const meta = scoreStatusMeta(overall);
      statusPill.textContent = meta.label;
      statusPill.className = `tag ${meta.cls}`;
    }

    [
      { key: "cashflow", valId: "healthCashflowVal", barId: "healthCashflowBar" },
      { key: "inventory", valId: "healthInventoryVal", barId: "healthInventoryBar" },
      { key: "sales", valId: "healthSalesVal", barId: "healthSalesBar" },
      { key: "customers", valId: "healthCustomersVal", barId: "healthCustomersBar" },
      { key: "logistics", valId: "healthLogisticsVal", barId: "healthLogisticsBar" }
    ].forEach(({ key, valId, barId }) => {
      const v = Math.max(0, Math.min(100, Number(health[key] || 0)));
      const vEl = document.getElementById(valId);
      const bEl = document.getElementById(barId);
      if (vEl) vEl.textContent = `${toPersianDigits(Math.round(v))}٪`;
      if (bEl) {
        bEl.style.width = `${v}%`;
        bEl.style.backgroundColor = scoreColor(v);
      }
    });
  }

  function renderKpis(kpis) {
    const host = document.getElementById("kpiStrip");
    if (!host) return;

    const weekSales = Number(kpis.week_sales || 0);
    const yesterdaySales = Number(kpis.yesterday_sales || 0);
    const salesChange = Number(kpis.sales_change_pct || 0);
    const netProfit = Number(kpis.estimated_net_profit_week || 0);
    const profitMargin = weekSales > 0 ? (netProfit / weekSales) * 100 : 0;
    const bankBalance = Number(kpis.bank_balance || 0);
    const checks7d = Number(kpis.upcoming_checks_7d || 0);
    const cashGap = bankBalance - checks7d;
    const overdue = Number(kpis.overdue_receivables || 0);
    const returnRate = Number(kpis.return_rate_pct || 0);
    const lowStock = Number(kpis.low_stock_count || 0);
    const churnRisk = Number(kpis.churn_risk_count || 0);

    const cards = [
      {
        label: "فروش هفته",
        value: formatShortToman(weekSales),
        tone: salesChange >= 0 ? "tone-emerald" : "tone-amber",
        subLeft: `دیروز: ${formatShortToman(yesterdaySales)}`,
        pillText: formatPercent(salesChange, true),
        pillCls: salesChange >= 0 ? "kpi-pill-good" : "kpi-pill-bad"
      },
      {
        label: "سود تخمینی هفته",
        value: formatShortToman(netProfit),
        tone: "tone-emerald",
        subLeft: "حاشیه سود",
        pillText: formatPercent(profitMargin),
        pillCls: profitMargin >= 15 ? "kpi-pill-good" : "kpi-pill-warn"
      },
      {
        label: "بانک / چک ۷ روزه",
        value: `${formatShortToman(bankBalance)} / ${formatShortToman(checks7d)}`,
        tone: cashGap < 0 ? "tone-rose" : "tone-emerald",
        subLeft: cashGap < 0 ? "کسری" : "مازاد",
        pillText: formatShortToman(Math.abs(cashGap)),
        pillCls: cashGap < 0 ? "kpi-pill-bad" : "kpi-pill-good"
      },
      {
        label: "مطالبات معوق",
        value: formatShortToman(overdue),
        tone: overdue > 50_000_000 ? "tone-rose" : overdue > 0 ? "tone-amber" : "tone-emerald",
        subLeft: "بدهکاران",
        pillText: overdue > 0 ? "پیگیری" : "تسویه",
        pillCls: overdue > 50_000_000 ? "kpi-pill-bad" : overdue > 0 ? "kpi-pill-warn" : "kpi-pill-good"
      },
      {
        label: "نرخ مرجوعی",
        value: formatPercent(returnRate),
        tone: returnRate >= 6 ? "tone-rose" : returnRate >= 3.5 ? "tone-amber" : "tone-emerald",
        subLeft: "سقف ۴٪",
        pillText: returnRate >= 6 ? "بالا" : returnRate >= 3.5 ? "مرزی" : "عادی",
        pillCls: returnRate >= 6 ? "kpi-pill-bad" : returnRate >= 3.5 ? "kpi-pill-warn" : "kpi-pill-good"
      },
      {
        label: "خطر اتمام کالا",
        value: `${toPersianDigits(lowStock)} کالا`,
        tone: lowStock >= 3 ? "tone-rose" : lowStock >= 1 ? "tone-amber" : "tone-emerald",
        subLeft: `ریزش VIP: ${toPersianDigits(churnRisk)}`,
        pillText: lowStock > 0 ? "شارژ فوری" : "امن",
        pillCls: lowStock >= 3 ? "kpi-pill-bad" : lowStock >= 1 ? "kpi-pill-warn" : "kpi-pill-good"
      }
    ];

    host.innerHTML = cards
      .map(
        (c) => `
      <div class="kpi-card ${c.tone}">
        <div class="kpi-label">${escapeHtml(c.label)}</div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-sub">
          <span>${escapeHtml(c.subLeft)}</span>
          <span class="kpi-pill ${c.pillCls}">${escapeHtml(c.pillText)}</span>
        </div>
      </div>`
      )
      .join("");
  }

  function renderDailySalesChart(series) {
    const host = document.getElementById("dailySalesChart");
    const tooltip = document.getElementById("salesTooltip");
    const wrap = document.getElementById("dailySalesChartWrap");
    if (!host) return;

    if (!Array.isArray(series) || series.length === 0) {
      host.innerHTML = '<div class="empty-state">داده‌ای موجود نیست.</div>';
      return;
    }

    const width = 660;
    const height = 232;
    const padTop = 16;
    const padRight = 18;
    const padBottom = 36;
    const padLeft = 66;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const maxVal = Math.max(
      1,
      ...series.map((d) => Math.max(Number(d.sales || 0), Number(d.returns || 0)))
    );
    const niceMax = Math.ceil(maxVal / 10_000_000) * 10_000_000 || maxVal;

    const gridLines = [];
    for (let i = 0; i <= 4; i++) {
      const val = (niceMax / 4) * i;
      const y = padTop + plotH - (val / niceMax) * plotH;
      gridLines.push(`
        <line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}"
              stroke="#e2e8f0" stroke-dasharray="${i === 0 ? "none" : "4 4"}" stroke-width="1"/>
        <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#64748b" font-size="10.5">
          &#x2067;${escapeHtml(formatShortToman(val))}&#x2069;
        </text>
      `);
    }

    const slotW = plotW / series.length;
    const barW = Math.max(8, Math.min(26, slotW * 0.54));
    const retBarW = Math.max(4, Math.min(10, barW * 0.42));

    const linePoints = series.map((d, idx) => {
      const x = padLeft + idx * slotW + slotW / 2;
      const y = padTop + plotH - (Number(d.sales || 0) / niceMax) * plotH;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const firstX = (padLeft + slotW / 2).toFixed(1);
    const lastX = (padLeft + (series.length - 1) * slotW + slotW / 2).toFixed(1);
    const baseY = (padTop + plotH).toFixed(1);
    const areaPath = `M ${firstX},${baseY} L ${linePoints.join(" L ")} L ${lastX},${baseY} Z`;

    const barsSvg = series
      .map((d, idx) => {
        const sales = Number(d.sales || 0);
        const returns = Number(d.returns || 0);
        const centerX = padLeft + idx * slotW + slotW / 2;
        const salesH = Math.max(2, (sales / niceMax) * plotH);
        const salesY = padTop + plotH - salesH;
        const retH = returns > 0 ? Math.max(3, (returns / niceMax) * plotH) : 0;
        const retY = padTop + plotH - retH;
        const rawDate = String(d.date || "");
        const shortDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate.slice(5) : rawDate;
        const showLabel = series.length <= 10 || idx % 2 === 0 || idx === series.length - 1;

        return `
          <g class="chart-bar-hit" data-idx="${idx}">
            <rect x="${(padLeft + idx * slotW).toFixed(1)}" y="${padTop}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent"/>
            <rect class="sales-bar" x="${(centerX - barW / 2).toFixed(1)}" y="${salesY.toFixed(1)}"
                  width="${barW.toFixed(1)}" height="${salesH.toFixed(1)}" rx="4" fill="url(#salesBarGrad)"/>
            ${
              retH > 0
                ? `<rect x="${(centerX + barW / 2 - retBarW + 2).toFixed(1)}" y="${retY.toFixed(1)}"
                         width="${retBarW.toFixed(1)}" height="${retH.toFixed(1)}" rx="3" fill="#dc2626"/>`
                : ""
            }
            ${
              showLabel
                ? `<text x="${centerX.toFixed(1)}" y="${(padTop + plotH + 20).toFixed(1)}"
                         text-anchor="middle" fill="#64748b" font-size="10">
                     &#x2067;${escapeHtml(toPersianDigits(shortDate))}&#x2069;
                   </text>`
                : ""
            }
          </g>`;
      })
      .join("");

    host.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="نمودار فروش و مرجوعی ۱۴ روزه">
        <defs>
          <linearGradient id="salesBarGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2563eb"/>
            <stop offset="100%" stop-color="#60a5fa"/>
          </linearGradient>
          <linearGradient id="salesAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#2563eb" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#2563eb" stop-opacity="0.01"/>
          </linearGradient>
        </defs>
        ${gridLines.join("")}
        <path d="${areaPath}" fill="url(#salesAreaGrad)"/>
        ${barsSvg}
      </svg>
    `;

    if (tooltip && wrap) {
      host.querySelectorAll(".chart-bar-hit").forEach((el) => {
        el.addEventListener("mouseenter", (evt) => {
          const item = series[Number(el.dataset.idx)];
          if (!item) return;
          const s = Number(item.sales || 0);
          const r = Number(item.returns || 0);
          tooltip.innerHTML = `
            <div style="font-weight:800;color:#93c5fd;">${escapeHtml(toPersianDigits(item.date || ""))}</div>
            <div>فروش: <strong>${escapeHtml(formatToman(s))}</strong></div>
            <div>مرجوعی: <strong style="color:#fca5a5;">${escapeHtml(formatToman(r))}</strong></div>
          `;
          tooltip.classList.remove("hidden");
          positionTooltip(evt, wrap, tooltip);
        });
        el.addEventListener("mousemove", (evt) => positionTooltip(evt, wrap, tooltip));
        el.addEventListener("mouseleave", () => tooltip.classList.add("hidden"));
      });
    }
  }

  function renderDeptRiskChart(items) {
    const host = document.getElementById("deptRiskChart");
    if (!host) return;
    if (!Array.isArray(items) || items.length === 0) {
      host.innerHTML = '<div class="empty-state">داده‌ای موجود نیست.</div>';
      return;
    }

    const width = 460;
    const rowH = 44;
    const padTop = 12;
    const padBottom = 24;
    const height = padTop + items.length * rowH + padBottom;
    const barLeft = 52;
    const barRight = 326;
    const maxBarW = barRight - barLeft;
    const thresholdX = barLeft + maxBarW * 0.7;

    const rowsSvg = items
      .map((item, idx) => {
        const score = Math.max(0, Math.min(100, Number(item.score || 0)));
        const y = padTop + idx * rowH;
        const barW = Math.max(4, (score / 100) * maxBarW);
        const color = scoreColor(score);
        return `
          <g>
            <text x="${width - 10}" y="${y + 22}" text-anchor="end" fill="#0f172a" font-size="11.5" font-weight="700">
              &#x2067;${escapeHtml(item.label || item.department || "")}&#x2069;
            </text>
            <rect x="${barLeft}" y="${y + 9}" width="${maxBarW}" height="17" rx="8.5" fill="#f1f5f9"/>
            <rect x="${barLeft}" y="${y + 9}" width="${barW.toFixed(1)}" height="17" rx="8.5" fill="${color}"/>
            <text x="${barLeft - 9}" y="${y + 22}" text-anchor="end" fill="#0f172a" font-size="11.5" font-weight="800">
              ${escapeHtml(toPersianDigits(Math.round(score)))}
            </text>
          </g>`;
      })
      .join("");

    host.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" role="img" aria-label="سلامت بخش‌ها">
        <line x1="${thresholdX}" y1="${padTop - 4}" x2="${thresholdX}" y2="${height - padBottom + 4}"
              stroke="#94a3b8" stroke-dasharray="4 4" stroke-width="1.2"/>
        <text x="${thresholdX}" y="${height - 6}" text-anchor="middle" fill="#64748b" font-size="10">
          &#x2067;مرز مطلوب (۷۰)&#x2069;
        </text>
        ${rowsSvg}
      </svg>
    `;
  }

  function renderOverviewTopProblems(data) {
    const host = document.getElementById("overviewTopProblems");
    if (!host) return;
    const msgs = Array.isArray(data.messages) ? data.messages.slice(0, 4) : [];
    if (msgs.length === 0) {
      host.innerHTML = '<div class="empty-state">مورد فوری وجود ندارد.</div>';
      return;
    }

    host.innerHTML = msgs
      .map((m) => {
        const sev = m.severity || "info";
        const sevCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-sky";
        return `
          <div class="compact-problem-item sev-${escapeHtml(sev)}">
            <div>
              <div class="compact-problem-title">
                <span class="tag ${sevCls}" style="margin-left:6px;">${escapeHtml(m.department_label || "")}</span>
                ${escapeHtml(toPersianDigits(m.title || ""))}
              </div>
              <div class="compact-problem-sub">${escapeHtml(toPersianDigits(m.suggested_fix || ""))}</div>
            </div>
            <button type="button" class="btn-link-jump" data-open-msg="${escapeHtml(m.id)}">بررسی ←</button>
          </div>`;
      })
      .join("");

    host.querySelectorAll("[data-open-msg]").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView("messages");
        highlightMessageCard(btn.dataset.openMsg);
      });
    });
  }

  function positionTooltip(evt, wrap, tooltip) {
    const rect = wrap.getBoundingClientRect();
    let x = evt.clientX - rect.left + 14;
    let y = evt.clientY - rect.top - 16;
    const tipW = tooltip.offsetWidth || 180;
    const tipH = tooltip.offsetHeight || 82;
    if (x + tipW > rect.width - 8) x = evt.clientX - rect.left - tipW - 14;
    if (x < 6) x = 6;
    if (y + tipH > rect.height) y = rect.height - tipH - 6;
    if (y < 4) y = 4;
    tooltip.style.left = `${x}px`;
    tooltip.style.top = `${y}px`;
  }

  // =========================================================
  // View 2: Messages & Alerts (Review-First with جزئیات ▾)
  // =========================================================
  function renderMessages(messages, unreadCount) {
    const listEl = document.getElementById("messagesList");
    const unreadPill = document.getElementById("messagesUnreadPill");
    if (!listEl) return;

    const allMsgs = Array.isArray(messages) ? messages : [];
    if (unreadPill) {
      unreadPill.textContent = `${toPersianDigits(unreadCount)} خوانده‌نشده`;
      unreadPill.className = `tag ${unreadCount > 0 ? "tag-rose" : "tag-emerald"}`;
    }

    document.querySelectorAll("#messageFilters .filter-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.msgFilter === STATE.messageFilter);
    });

    const filtered = allMsgs.filter((m) => {
      const f = STATE.messageFilter;
      if (f === "all") return true;
      if (f === "unread") return !m.read;
      if (f === "critical") return m.severity === "critical";
      return m.department === f;
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">پیامی در این فیلتر نیست.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((m) => {
        const sev = m.severity || "info";
        const sevCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-sky";
        const unreadDot = !m.read ? '<span class="unread-dot"></span>' : "";
        const markReadBtn = !m.read
          ? `<button type="button" class="btn btn-secondary btn-xs" data-mark-read="${escapeHtml(m.id)}">خواندم</button>`
          : '<span class="muted-small">✓ خوانده‌شده</span>';

        const actionBtn = m.related_action_id
          ? `<button type="button" class="btn btn-primary btn-xs" data-exec-action="${escapeHtml(m.related_action_id)}">اجرای اقدام ←</button>`
          : m.department === "logistics"
          ? `<button type="button" class="btn-link-jump" data-goto-shipments="1">نقشه ارسال ←</button>`
          : "";

        return `
          <div class="msg-card sev-${escapeHtml(sev)} ${!m.read ? "is-unread" : ""}" id="msg-card-${escapeHtml(m.id)}">
            <div class="msg-top">
              <div class="msg-badges">
                ${unreadDot}
                <span class="tag ${sevCls}">${escapeHtml(SEVERITY_LABELS[sev] || sev)}</span>
                <span class="tag tag-slate">${escapeHtml(m.department_label || "")}</span>
              </div>
              <span class="msg-time">${escapeHtml(toPersianDigits(m.time || ""))}</span>
            </div>
            <h3 class="msg-title">${escapeHtml(toPersianDigits(m.title || ""))}</h3>
            <details class="review-details">
              <summary>جزئیات و راهکار ▾</summary>
              <div class="details-body">
                <p style="margin:0 0 6px;">${escapeHtml(toPersianDigits(m.body || ""))}</p>
                ${m.suggested_fix ? `<div class="msg-fix-box" style="margin:0;"><strong>پیشنهاد:</strong> ${escapeHtml(toPersianDigits(m.suggested_fix))}</div>` : ""}
              </div>
            </details>
            <div class="msg-footer">
              <div>${markReadBtn}</div>
              <div>${actionBtn}</div>
            </div>
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-mark-read]").forEach((btn) => {
      btn.addEventListener("click", () => markMessageRead(btn.dataset.markRead));
    });
    listEl.querySelectorAll("[data-exec-action]").forEach((btn) => {
      btn.addEventListener("click", () => openActionModalOrSwitch(btn.dataset.execAction));
    });
    listEl.querySelectorAll("[data-goto-shipments]").forEach((btn) => {
      btn.addEventListener("click", () => switchView("shipments"));
    });
  }

  function highlightMessageCard(msgId) {
    setTimeout(() => {
      const card = document.getElementById(`msg-card-${msgId}`);
      if (!card) return;
      const det = card.querySelector("details");
      if (det) det.open = true;
      card.scrollIntoView({ behavior: "smooth", block: "center" });
      card.classList.remove("highlight-pulse");
      void card.offsetWidth;
      card.classList.add("highlight-pulse");
      setTimeout(() => card.classList.remove("highlight-pulse"), 2400);
    }, 120);
  }

  async function markMessageRead(messageId) {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/messages/${encodeURIComponent(messageId)}/read`, { method: "POST" });
      await handleMutationResult(res, null);
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function markAllMessagesRead() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/messages/read-all", { method: "POST" });
      await handleMutationResult(res, "همه پیام‌ها خوانده شدند.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  function renderAlerts(alerts) {
    const listEl = document.getElementById("alertsList");
    const countBadge = document.getElementById("alertsCountBadge");
    if (!listEl) return;

    const allAlerts = Array.isArray(alerts) ? alerts : [];
    const filtered =
      STATE.alertFilter === "all"
        ? allAlerts
        : allAlerts.filter((a) => a.department === STATE.alertFilter);

    if (countBadge) {
      countBadge.textContent = `${toPersianDigits(filtered.length)} هشدار`;
      countBadge.className = `tag ${filtered.some((a) => a.severity === "critical") ? "tag-rose" : "tag-amber"}`;
    }

    document.querySelectorAll("#alertFilters .filter-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.dept === STATE.alertFilter);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">هشداری در این بخش نیست.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((alert) => {
        const sev = alert.severity || "info";
        const sevTagCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-sky";
        const daysBadge =
          alert.days_left !== null && alert.days_left !== undefined
            ? `<span class="tag ${alert.days_left <= 3 ? "tag-rose" : "tag-amber"}">${toPersianDigits(alert.days_left)} روز</span>`
            : "";
        const jumpBtn = alert.related_action_id
          ? `<button type="button" class="btn-link-jump" data-jump-action="${escapeHtml(alert.related_action_id)}">اقدام ←</button>`
          : "";

        return `
          <div class="alert-card sev-${escapeHtml(sev)}">
            <div class="alert-top">
              <div class="alert-badges">
                <span class="tag ${sevTagCls}">${escapeHtml(SEVERITY_LABELS[sev] || sev)}</span>
                <span class="tag tag-slate">${escapeHtml(alert.department_label || "")}</span>
                ${daysBadge}
              </div>
              <span class="impact-text">${escapeHtml(formatShortToman(alert.impact_toman || 0))} تومان</span>
            </div>
            <h3 class="alert-title">${escapeHtml(toPersianDigits(alert.title || ""))}</h3>
            <details class="review-details">
              <summary>جزئیات و ریشه‌یابی ▾</summary>
              <div class="details-body">
                <p style="margin:0 0 6px;">${escapeHtml(toPersianDigits(alert.description || ""))}</p>
                ${alert.root_cause ? `<div><strong>ریشه:</strong> ${escapeHtml(toPersianDigits(alert.root_cause))}</div>` : ""}
              </div>
            </details>
            <div class="alert-footer">
              <span class="muted-small">اثر مالی: ${escapeHtml(formatToman(alert.impact_toman || 0))}</span>
              ${jumpBtn}
            </div>
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-jump-action]").forEach((btn) => {
      btn.addEventListener("click", () => openActionModalOrSwitch(btn.dataset.jumpAction));
    });
  }

  // =========================================================
  // View 3: Real 31-Province Iran Map, Diagnosis & Cargo Table
  // =========================================================
  function renderShipmentsView(shipments) {
    renderShipmentsKpis(shipments.summary || {});
    renderIranMap(shipments.provinces || [], shipments.map_geo || null);
    renderBottleneckDiagnosis(shipments.provinces || [], shipments.bottleneck_diagnoses || []);
    renderCarrierStats(shipments.carrier_stats || []);
    populateShipmentTableFilters(shipments.provinces || [], shipments.carrier_stats || []);
    renderShipmentsTable(shipments.items || []);
  }

  function renderShipmentsKpis(summary) {
    const host = document.getElementById("shipmentsKpiStrip");
    if (!host) return;
    const total = Number(summary.total || 0);
    const delivered = Number(summary.delivered || 0);
    const inTransit = Number(summary.in_transit || 0);
    const problematic = Number(summary.delayed || 0) + Number(summary.issue || 0);
    const returned = Number(summary.returned || 0);
    const onTime = Number(summary.on_time_rate_pct || 0);
    const avgDays = Number(summary.avg_delivery_days || 0);

    const cards = [
      { label: "کل مرسولات", value: `${toPersianDigits(total)}`, tone: "tone-sky", subLeft: "سراسر کشور", pillText: "زنده", pillCls: "kpi-pill-good" },
      { label: "تحویل‌شده", value: `${toPersianDigits(delivered)}`, tone: "tone-emerald", subLeft: "موفق", pillText: total > 0 ? formatPercent((delivered / total) * 100) : "۰٪", pillCls: "kpi-pill-good" },
      { label: "در مسیر", value: `${toPersianDigits(inTransit)}`, tone: "tone-sky", subLeft: "بین‌شهری", pillText: "فعال", pillCls: "kpi-pill-warn" },
      { label: "تأخیر / مشکل", value: `${toPersianDigits(problematic)}`, tone: problematic > 0 ? "tone-rose" : "tone-emerald", subLeft: `مرجوعی: ${toPersianDigits(returned)}`, pillText: problematic > 0 ? "پیگیری" : "صفر", pillCls: problematic > 0 ? "kpi-pill-bad" : "kpi-pill-good" },
      { label: "به‌موقع", value: formatPercent(onTime), tone: onTime >= 80 ? "tone-emerald" : onTime >= 60 ? "tone-amber" : "tone-rose", subLeft: `میانگین ${toPersianDigits(avgDays.toFixed(1))} روز`, pillText: onTime >= 80 ? "مطلوب" : "زیر ۸۵٪", pillCls: onTime >= 80 ? "kpi-pill-good" : "kpi-pill-warn" }
    ];

    host.innerHTML = cards
      .map(
        (c) => `
      <div class="kpi-card ${c.tone}">
        <div class="kpi-label">${escapeHtml(c.label)}</div>
        <div class="kpi-value">${escapeHtml(c.value)}</div>
        <div class="kpi-sub"><span>${escapeHtml(c.subLeft)}</span><span class="kpi-pill ${c.pillCls}">${escapeHtml(c.pillText)}</span></div>
      </div>`
      )
      .join("");
  }

  function renderIranMap(provinces, mapGeo) {
    const host = document.getElementById("iranMapHost");
    const wrap = document.getElementById("iranMapWrap");
    const tooltip = document.getElementById("mapTooltip");
    const selPill = document.getElementById("selectedProvincePill");
    const clearBtn = document.getElementById("clearProvinceBtn");
    if (!host) return;

    const isFiltered = STATE.selectedProvince !== "all";
    if (selPill) {
      selPill.textContent = STATE.selectedProvince;
      selPill.classList.toggle("hidden", !isFiltered);
    }
    if (clearBtn) clearBtn.classList.toggle("hidden", !isFiltered);

    const list = Array.isArray(provinces) ? provinces : [];
    const activeByName = new Map(list.map((p) => [p.province, p]));
    const geo = mapGeo && Array.isArray(mapGeo.provinces) ? mapGeo : null;
    const viewBox = (geo && geo.viewBox) || "0 0 640 580";

    const hub = (geo && geo.hub) || { city: "تهران", x: 252.2, y: 171.5 };
    const hx = Number(hub.x || 252.2);
    const hy = Number(hub.y || 171.5);

    const geoProvinces = geo ? [...geo.provinces] : [];
    geoProvinces.sort((a, b) => (a.name_fa === STATE.selectedProvince ? 1 : 0) - (b.name_fa === STATE.selectedProvince ? 1 : 0));

    const provincesSvg = geoProvinces
      .map((gp) => {
        const stat = activeByName.get(gp.name_fa);
        const statusCls = stat ? `prov-${stat.risk_level || "ok"}` : "prov-inactive";
        const selCls = gp.name_fa === STATE.selectedProvince ? " prov-selected" : "";
        const dataAttr = stat
          ? `data-active-province="${escapeHtml(gp.name_fa)}"`
          : `data-inactive-province="${escapeHtml(gp.name_fa)}"`;
        return `<path class="iran-province-path ${statusCls}${selCls}" d="${escapeHtml(gp.d)}" ${dataAttr}><title>${escapeHtml(gp.name_fa)}</title></path>`;
      })
      .join("");

    const waterLabels = (geo && Array.isArray(geo.water_labels) ? geo.water_labels : []).map(
      (w) =>
        `<text class="map-water-label" x="${Number(w.x || 0).toFixed(1)}" y="${Number(w.y || 0).toFixed(1)}" text-anchor="middle">&#x2067;${escapeHtml(w.label || "")}&#x2069;</text>`
    );

    const routesSvg = list
      .filter((p) => p.province !== "تهران")
      .map((p) => {
        const px = Number(p.map_x || hx);
        const py = Number(p.map_y || hy);
        const dist = Math.hypot(px - hx, py - hy) || 1;
        const midX = (hx + px) / 2;
        const midY = (hy + py) / 2 - Math.min(28, Math.max(8, dist * 0.14));
        const stroke = p.risk_level === "critical" ? "#dc2626" : p.risk_level === "warning" ? "#d97706" : "#2563eb";
        const opacity = STATE.selectedProvince === "all" || STATE.selectedProvince === p.province ? 0.78 : 0.18;
        return `<path d="M ${hx.toFixed(1)},${hy.toFixed(1)} Q ${midX.toFixed(1)},${midY.toFixed(1)} ${px.toFixed(1)},${py.toFixed(1)}"
                      fill="none" stroke="${stroke}" stroke-width="${p.risk_level === "critical" ? "2.1" : "1.45"}"
                      stroke-dasharray="5 4" opacity="${opacity}" pointer-events="none"/>`;
      })
      .join("");

    const labelOffsets = {
      "تهران": { dx: 15, dy: 14, anchor: "start" },
      "البرز": { dx: -15, dy: -11, anchor: "end" },
      "گیلان": { dx: -14, dy: -8, anchor: "end" },
      "مازندران": { dx: 14, dy: -10, anchor: "start" },
      "آذربایجان شرقی": { dx: 0, dy: -16, anchor: "middle" },
      "خراسان رضوی": { dx: 0, dy: -16, anchor: "middle" },
      "اصفهان": { dx: 14, dy: 4, anchor: "start" },
      "یزد": { dx: 14, dy: 4, anchor: "start" },
      "خوزستان": { dx: -14, dy: 5, anchor: "end" },
      "فارس": { dx: 0, dy: 21, anchor: "middle" },
      "کرمان": { dx: 14, dy: 4, anchor: "start" },
      "هرمزگان": { dx: 0, dy: 21, anchor: "middle" }
    };

    const pinsSvg = list
      .map((p, idx) => {
        const px = Number(p.map_x || hx);
        const py = Number(p.map_y || hy);
        const isHub = p.province === "تهران";
        const isAlborz = p.province === "البرز";
        const isSelected = STATE.selectedProvince === p.province;
        const color =
          p.risk_level === "critical"
            ? "#dc2626"
            : p.risk_level === "warning"
            ? "#d97706"
            : isHub
            ? "#2563eb"
            : "#059669";
        const baseR = isHub ? 9.5 : isAlborz ? 8.2 : 10;
        const r = isSelected ? baseR + 1.5 : baseR;
        const offset = labelOffsets[p.province] || { dx: 0, dy: -15, anchor: "middle" };
        const pulseCircle =
          p.risk_level === "critical" || p.risk_level === "warning"
            ? `<circle class="pin-pulse" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r + 2).toFixed(1)}" fill="${color}" opacity="0.45"/>`
            : "";
        const selectedHalo = isSelected
          ? `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${(r + 4.5).toFixed(1)}" fill="none" stroke="#1d4ed8" stroke-width="2.2" stroke-dasharray="3 2"/>`
          : "";

        return `
          <g class="map-pin-group" data-province-idx="${idx}" data-province="${escapeHtml(p.province)}">
            ${pulseCircle}
            ${selectedHalo}
            <circle class="pin-core" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(1)}" fill="${color}" stroke="#ffffff" stroke-width="2"/>
            <text x="${px.toFixed(1)}" y="${(py + 3.5).toFixed(1)}" text-anchor="middle" fill="#ffffff" font-size="9.5" font-weight="800">
              ${escapeHtml(toPersianDigits(p.total || 0))}
            </text>
            <text x="${(px + offset.dx).toFixed(1)}" y="${(py + offset.dy).toFixed(1)}" text-anchor="${offset.anchor}"
                  fill="#0f172a" font-size="10.8" font-weight="800"
                  stroke="#ffffff" stroke-width="3.2" paint-order="stroke">
              &#x2067;${escapeHtml(p.city || p.province)}&#x2069;
            </text>
          </g>`;
      })
      .join("");

    host.innerHTML = `
      <svg class="iran-map-svg" viewBox="${escapeHtml(viewBox)}" role="img" aria-label="نقشه ۳۱ استان ایران">
        ${waterLabels.join("")}
        <g class="iran-provinces-layer">${provincesSvg}</g>
        <g class="iran-routes-layer">${routesSvg}</g>
        <g class="iran-pins-layer">${pinsSvg}</g>
      </svg>
    `;

    function selectProvince(provName) {
      STATE.selectedProvince = STATE.selectedProvince === provName ? "all" : provName;
      const provSel = document.getElementById("shipFilterProvince");
      if (provSel) provSel.value = STATE.selectedProvince;
      if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsView(STATE.dashboard.shipments);
    }

    function showActiveTooltip(evt, item) {
      if (!tooltip || !wrap || !item) return;
      const riskFa = item.risk_level === "critical" ? "بحرانی" : item.risk_level === "warning" ? "هشدار" : "عادی";
      tooltip.innerHTML = `
        <div style="font-weight:800;color:#93c5fd;">${escapeHtml(item.province)} (${escapeHtml(item.city)})</div>
        <div>کل: <strong>${toPersianDigits(item.total)}</strong> • مشکل: <strong style="color:#fca5a5;">${toPersianDigits(item.delayed_or_issue)}</strong> • مرجوعی: <strong>${toPersianDigits(item.returned)}</strong></div>
        <div>میانگین: <strong>${toPersianDigits(Number(item.avg_days || 0).toFixed(1))} روز</strong> • ${riskFa}</div>
      `;
      tooltip.classList.remove("hidden");
      positionTooltip(evt, wrap, tooltip);
    }

    host.querySelectorAll("[data-active-province]").forEach((poly) => {
      const provName = poly.dataset.activeProvince;
      poly.addEventListener("click", () => selectProvince(provName));
      poly.addEventListener("mouseenter", (evt) => showActiveTooltip(evt, activeByName.get(provName)));
      poly.addEventListener("mousemove", (evt) => tooltip && wrap && positionTooltip(evt, wrap, tooltip));
      poly.addEventListener("mouseleave", () => tooltip && tooltip.classList.add("hidden"));
    });

    host.querySelectorAll("[data-inactive-province]").forEach((poly) => {
      const provName = poly.dataset.inactiveProvince;
      poly.addEventListener("mouseenter", (evt) => {
        if (!tooltip || !wrap) return;
        tooltip.innerHTML = `<div style="font-weight:800;">استان ${escapeHtml(provName)}</div><div style="color:#94a3b8;font-size:0.72rem;">بدون مرسوله فعال</div>`;
        tooltip.classList.remove("hidden");
        positionTooltip(evt, wrap, tooltip);
      });
      poly.addEventListener("mousemove", (evt) => tooltip && wrap && positionTooltip(evt, wrap, tooltip));
      poly.addEventListener("mouseleave", () => tooltip && tooltip.classList.add("hidden"));
    });

    host.querySelectorAll(".map-pin-group").forEach((pin) => {
      const provName = pin.dataset.province;
      pin.addEventListener("click", () => selectProvince(provName));
      pin.addEventListener("mouseenter", (evt) => showActiveTooltip(evt, list[Number(pin.dataset.provinceIdx)]));
      pin.addEventListener("mousemove", (evt) => tooltip && wrap && positionTooltip(evt, wrap, tooltip));
      pin.addEventListener("mouseleave", () => tooltip && tooltip.classList.add("hidden"));
    });
  }

  function renderBottleneckDiagnosis(provinces, diagnoses) {
    const host = document.getElementById("bottleneckDiagnosisHost");
    const titleEl = document.getElementById("diagnosisPanelTitle");
    if (!host) return;

    if (STATE.selectedProvince !== "all") {
      const prov = (provinces || []).find((p) => p.province === STATE.selectedProvince);
      if (titleEl) titleEl.textContent = `تحلیل ${STATE.selectedProvince}`;
      if (!prov) {
        host.innerHTML = '<div class="empty-state">اطلاعاتی نیست.</div>';
        return;
      }
      const sev = prov.risk_level || "ok";
      const sevCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-emerald";
      const causes = Array.isArray(prov.probable_causes) ? prov.probable_causes : [];

      host.innerHTML = `
        <div class="diag-card sev-${escapeHtml(sev)}">
          <div class="diag-head">
            <strong>${escapeHtml(prov.province)} (${escapeHtml(prov.city)})</strong>
            <span class="tag ${sevCls}">${toPersianDigits(prov.total)} مرسوله • ${toPersianDigits(Number(prov.avg_days || 0).toFixed(1))} روز</span>
          </div>
          <div class="diag-rec" style="margin-bottom:8px;">${escapeHtml(toPersianDigits(prov.recommended_action || "—"))}</div>
          <details class="review-details" open>
            <summary>علل احتمالی ▾</summary>
            <ul class="diag-causes" style="margin:0;">${causes.map((c) => `<li>${escapeHtml(toPersianDigits(c))}</li>`).join("")}</ul>
          </details>
        </div>`;
      return;
    }

    if (titleEl) titleEl.textContent = "گلوگاه‌های ارسال";
    const list = Array.isArray(diagnoses) ? diagnoses : [];
    if (list.length === 0) {
      host.innerHTML = '<div class="empty-state">گلوگاه فعالی وجود ندارد.</div>';
      return;
    }

    host.innerHTML = list
      .map((d) => {
        const sev = d.severity || "warning";
        const sevCls = sev === "critical" ? "tag-rose" : sev === "warning" ? "tag-amber" : "tag-sky";
        return `
          <div class="diag-card sev-${escapeHtml(sev)}">
            <div class="diag-head">
              <span class="tag ${sevCls}">${escapeHtml(d.province)}</span>
              <button type="button" class="btn-link-jump" data-focus-prov="${escapeHtml(d.province)}">فیلتر نقشه</button>
            </div>
            <h4 class="diag-title">${escapeHtml(toPersianDigits(d.title || ""))}</h4>
            <details class="review-details">
              <summary>جزئیات و پیشنهاد ▾</summary>
              <div class="details-body">
                <div><strong>علت:</strong> ${escapeHtml(toPersianDigits(d.probable_cause || ""))}</div>
                <div style="margin:4px 0;"><strong>شواهد:</strong> ${escapeHtml(toPersianDigits(d.evidence || ""))}</div>
                <div class="diag-rec"><strong>اقدام:</strong> ${escapeHtml(toPersianDigits(d.recommendation || ""))}</div>
              </div>
            </details>
          </div>`;
      })
      .join("");

    host.querySelectorAll("[data-focus-prov]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.selectedProvince = btn.dataset.focusProv;
        const provSel = document.getElementById("shipFilterProvince");
        if (provSel) provSel.value = STATE.selectedProvince;
        if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsView(STATE.dashboard.shipments);
      });
    });
  }

  function renderCarrierStats(carriers) {
    const host = document.getElementById("carrierStatsHost");
    if (!host) return;
    const list = Array.isArray(carriers) ? carriers : [];
    if (list.length === 0) {
      host.innerHTML = '<div class="empty-state">داده‌ای نیست.</div>';
      return;
    }

    host.innerHTML = list
      .map((c) => {
        const rate = Number(c.issue_rate_pct || 0);
        const cls = rate >= 40 ? "tag-rose" : rate >= 20 ? "tag-amber" : "tag-emerald";
        return `
          <div class="carrier-card">
            <div class="carrier-top">
              <strong>${escapeHtml(c.carrier || "")}</strong>
              <span class="tag ${cls}">خطا ${formatPercent(rate)}</span>
            </div>
            <div class="carrier-meta">
              <span>${toPersianDigits(c.total || 0)} مرسوله</span>
              <span>${toPersianDigits(Number(c.avg_days || 0).toFixed(1))} روز</span>
            </div>
          </div>`;
      })
      .join("");
  }

  function populateShipmentTableFilters(provinces, carriers) {
    const provSel = document.getElementById("shipFilterProvince");
    const carrierSel = document.getElementById("shipFilterCarrier");
    if (provSel) {
      const current = STATE.selectedProvince;
      const opts = ['<option value="all">همه استان‌ها</option>'].concat(
        (provinces || []).map((p) => `<option value="${escapeHtml(p.province)}">${escapeHtml(p.province)}</option>`)
      );
      provSel.innerHTML = opts.join("");
      provSel.value = current;
    }
    if (carrierSel) {
      const currentC = STATE.shipFilterCarrier;
      const opts = ['<option value="all">همه شرکت‌ها</option>'].concat(
        (carriers || []).map((c) => `<option value="${escapeHtml(c.carrier)}">${escapeHtml(c.carrier)}</option>`)
      );
      carrierSel.innerHTML = opts.join("");
      carrierSel.value = currentC;
    }
  }

  function renderShipmentsTable(items) {
    const tbody = document.getElementById("shipmentsTableBody");
    const countEl = document.getElementById("shipTableCount");
    if (!tbody) return;

    const filtered = (Array.isArray(items) ? items : []).filter((it) => {
      if (STATE.selectedProvince !== "all" && it.province !== STATE.selectedProvince) return false;
      if (STATE.shipFilterStatus !== "all" && it.status !== STATE.shipFilterStatus) return false;
      if (STATE.shipFilterCarrier !== "all" && it.carrier !== STATE.shipFilterCarrier) return false;
      return true;
    });

    if (countEl) countEl.textContent = `${toPersianDigits(filtered.length)} مرسوله`;
    if (filtered.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state">مرسوله‌ای یافت نشد.</div></td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .map((s) => {
        const badgeCls = SHIPMENT_STATUS_BADGE[s.status] || "tag-slate";
        const prioCls = s.priority === "ویژه" ? "tag-rose" : s.priority === "فوری" ? "tag-amber" : "tag-slate";
        const deliverBtn =
          s.status !== "delivered"
            ? `<button type="button" class="btn btn-emerald btn-xs" data-deliver-ship="${escapeHtml(s.shipment_id)}">تحویل</button>`
            : "";

        return `
          <tr>
            <td>
              <strong>${escapeHtml(s.tracking_code || s.shipment_id)}</strong>
              <span class="cell-sub">${escapeHtml(toPersianDigits(s.date || ""))}</span>
            </td>
            <td>
              <strong>${escapeHtml(s.province)}</strong>
              <span class="cell-sub">${escapeHtml(s.city)}</span>
            </td>
            <td>
              <span class="tag tag-navy">${escapeHtml(s.carrier)}</span>
              <div class="cargo-specs-tags">
                <span class="spec-mini">${toPersianDigits(s.weight_kg ?? 1.5)} کیلو</span>
                <span class="spec-mini">${toPersianDigits(s.package_count ?? 1)} بسته</span>
                <span class="spec-mini">${escapeHtml(s.packaging || "استاندارد")}</span>
                <span class="tag ${prioCls}" style="padding:0 6px;font-size:0.68rem;">${escapeHtml(s.priority || "عادی")}</span>
              </div>
            </td>
            <td>
              <strong>${escapeHtml(s.customer_name)}</strong>
              <span class="cell-sub">${escapeHtml(s.product_name)}</span>
            </td>
            <td>
              <strong>${escapeHtml(formatShortToman(s.value_toman || 0))}</strong>
              <span class="cell-sub">کرایه: ${escapeHtml(formatShortToman(s.shipping_cost || 0))}</span>
            </td>
            <td>
              <span class="tag ${badgeCls}">${escapeHtml(s.status_label || s.status)}</span>
              <span class="cell-sub">${toPersianDigits(s.elapsed_days)}/${toPersianDigits(s.eta_days)} روز${s.issue_note ? " • " + escapeHtml(toPersianDigits(s.issue_note)) : ""}</span>
            </td>
            <td>
              <div class="row-actions">
                ${deliverBtn}
                <button type="button" class="btn btn-secondary btn-xs" data-edit-ship="${escapeHtml(s.shipment_id)}">ویرایش جزئیات</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-deliver-ship]").forEach((btn) => {
      btn.addEventListener("click", () => quickDeliverShipment(btn.dataset.deliverShip));
    });
    tbody.querySelectorAll("[data-edit-ship]").forEach((btn) => {
      btn.addEventListener("click", () => openShipmentModal(btn.dataset.editShip));
    });
  }

  async function quickDeliverShipment(shipmentId) {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/shipments/${encodeURIComponent(shipmentId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "delivered", issue_note: "" })
      });
      await handleMutationResult(res, "تحویل مرسوله ثبت شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  function openShipmentModal(shipmentId) {
    const shipData = (STATE.dashboard && STATE.dashboard.shipments) || {};
    const ship = (shipData.items || []).find((s) => s.shipment_id === shipmentId);
    if (!ship) return;
    STATE.editingShipment = ship;

    // Populate all 31 provinces in edit dropdown
    const editProvSel = document.getElementById("shipEditProvince");
    const allProvs = Array.isArray(shipData.all_provinces) ? shipData.all_provinces : [];
    if (editProvSel && allProvs.length > 0) {
      editProvSel.innerHTML = allProvs
        .map((p) => `<option value="${escapeHtml(p.province)}" data-city="${escapeHtml(p.default_city)}">${escapeHtml(p.province)}</option>`)
        .join("");
      editProvSel.value = ship.province;
    }

    document.getElementById("shipModalCode").textContent = ship.tracking_code || ship.shipment_id;
    document.getElementById("shipModalRoute").textContent = `${ship.origin_city || "تهران"} ← ${ship.province} (${ship.city})`;
    document.getElementById("shipEditCity").value = ship.city || "";
    document.getElementById("shipEditCarrier").value = ship.carrier || "تیپاکس";
    document.getElementById("shipEditCustomer").value = ship.customer_name || "";
    document.getElementById("shipEditProduct").value = ship.product_name || "";
    document.getElementById("shipEditWeight").value = ship.weight_kg ?? 1.5;
    document.getElementById("shipEditPackages").value = ship.package_count ?? 1;
    document.getElementById("shipEditPackaging").value = ship.packaging || "استاندارد";
    document.getElementById("shipEditPriority").value = ship.priority || "عادی";
    document.getElementById("shipEditValue").value = ship.value_toman || 0;
    document.getElementById("shipEditCost").value = ship.shipping_cost ?? 180000;
    document.getElementById("shipEditEta").value = ship.eta_days ?? 2;
    document.getElementById("shipEditElapsed").value = ship.elapsed_days ?? 1;
    document.getElementById("shipEditStatus").value = ship.status || "in_transit";
    document.getElementById("shipEditPostal").value = ship.postal_code || "";
    document.getElementById("shipEditPhone").value = ship.receiver_phone || "";
    document.getElementById("shipEditNote").value = ship.issue_note || "";

    document.getElementById("shipmentModalBackdrop").classList.remove("hidden");
  }

  function closeShipmentModal() {
    document.getElementById("shipmentModalBackdrop").classList.add("hidden");
    STATE.editingShipment = null;
  }

  async function saveShipmentModal() {
    if (!STATE.editingShipment) return;
    const sid = STATE.editingShipment.shipment_id;
    const payload = {
      province: document.getElementById("shipEditProvince").value,
      city: (document.getElementById("shipEditCity").value || "").trim(),
      carrier: (document.getElementById("shipEditCarrier").value || "").trim(),
      customer_name: (document.getElementById("shipEditCustomer").value || "").trim(),
      product_name: (document.getElementById("shipEditProduct").value || "").trim(),
      weight_kg: Number(document.getElementById("shipEditWeight").value || 1),
      package_count: Number(document.getElementById("shipEditPackages").value || 1),
      packaging: document.getElementById("shipEditPackaging").value,
      priority: document.getElementById("shipEditPriority").value,
      value_toman: Number(document.getElementById("shipEditValue").value || 0),
      shipping_cost: Number(document.getElementById("shipEditCost").value || 0),
      eta_days: Number(document.getElementById("shipEditEta").value || 2),
      elapsed_days: Number(document.getElementById("shipEditElapsed").value || 0),
      status: document.getElementById("shipEditStatus").value,
      postal_code: (document.getElementById("shipEditPostal").value || "").trim(),
      receiver_phone: (document.getElementById("shipEditPhone").value || "").trim(),
      issue_note: (document.getElementById("shipEditNote").value || "").trim()
    };

    setLoading(true);
    try {
      const res = await apiRequest(`/api/shipments/${encodeURIComponent(sid)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      closeShipmentModal();
      await handleMutationResult(res, "جزئیات بار به‌روزرسانی شد.");
    } catch (err) {
      showToast(`خطا در ذخیره بار: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // View 4: Live Review-First Impact Preview + Entry Submissions
  // =========================================================
  function getEffectiveCarrier() {
    if (STATE.shipCarrier === "__other__") {
      const custom = (document.getElementById("shipCarrierCustom").value || "").trim();
      return custom || "حمل اختصاصی";
    }
    return STATE.shipCarrier;
  }

  function updateLiveEntryPreview() {
    const host = document.getElementById("liveEntryPreview");
    const statusTag = document.getElementById("previewStatusTag");
    if (!host) return;

    const tab = STATE.entryTab;
    const kpis = (STATE.dashboard && STATE.dashboard.kpis) || {};
    const risks = [];
    let kvHtml = "";

    if (tab === "cargo") {
      const prov = (document.getElementById("shipProvince") && document.getElementById("shipProvince").value) || "تهران";
      const city = (document.getElementById("shipCity") && document.getElementById("shipCity").value.trim()) || "—";
      const carrier = getEffectiveCarrier();
      const product = (document.getElementById("shipProduct") && document.getElementById("shipProduct").value.trim()) || "بار جدید";
      const weight = Number((document.getElementById("shipWeight") && document.getElementById("shipWeight").value) || 0);
      const pkgs = Number((document.getElementById("shipPackages") && document.getElementById("shipPackages").value) || 1);
      const val = Number((document.getElementById("shipValue") && document.getElementById("shipValue").value) || 0);
      const cost = Number((document.getElementById("shipCost") && document.getElementById("shipCost").value) || 0);
      const eta = Number((document.getElementById("shipEta") && document.getElementById("shipEta").value) || 2);
      const elapsed = Number((document.getElementById("shipElapsed") && document.getElementById("shipElapsed").value) || 0);
      const postal = ((document.getElementById("shipPostalCode") && document.getElementById("shipPostalCode").value) || "").replace(/\D/g, "");

      kvHtml = `
        <div class="preview-kv-grid">
          <div class="preview-kv"><span>مسیر ارسال</span><strong>تهران ← ${escapeHtml(prov)} (${escapeHtml(city)})</strong></div>
          <div class="preview-kv"><span>شرکت / وضعیت</span><strong>${escapeHtml(carrier)} • ${escapeHtml(SHIPMENT_STATUS_FA[STATE.shipStatus] || STATE.shipStatus)}</strong></div>
          <div class="preview-kv"><span>مشخصات فیزیکی</span><strong>${toPersianDigits(weight)} کیلو • ${toPersianDigits(pkgs)} بسته • ${escapeHtml(STATE.shipPackaging)}</strong></div>
          <div class="preview-kv"><span>ارزش / کرایه</span><strong>${escapeHtml(formatShortToman(val))} / ${escapeHtml(formatShortToman(cost))}</strong></div>
          <div class="preview-kv"><span>شرح بار</span><strong>${escapeHtml(product)}</strong></div>
          <div class="preview-kv"><span>اولویت / زمان</span><strong>${escapeHtml(STATE.shipPriority)} • ${toPersianDigits(elapsed)} از ${toPersianDigits(eta)} روز</strong></div>
        </div>`;

      if (carrier === "پست پیشتاز" && postal.length < 10) {
        risks.push({ cls: "risk-warn", text: "کدپستی ۱۰ رقمی برای پست پیشتاز کامل نیست — ریسک تأخیر توزیع!" });
      }
      if ((STATE.shipPackaging === "شکستنی" || weight >= 15) && STATE.shipPackaging !== "ضدضربه") {
        risks.push({ cls: "risk-warn", text: "بار شکستنی یا سنگین (≥۱۵ کیلو) بدون بسته‌بندی ضدضربه — ریسک آسیب!" });
      }
      if (elapsed > eta && STATE.shipStatus !== "delivered") {
        risks.push({ cls: "risk-crit", text: `عبور از مهلت تحویل (${toPersianDigits(elapsed)} > ${toPersianDigits(eta)} روز) — هشدار تأخیر ثبت می‌شود.` });
      }
      if (STATE.shipStatus === "issue" || STATE.shipStatus === "returned" || STATE.shipStatus === "delayed") {
        risks.push({ cls: "risk-crit", text: "پیام هوشمند لجستیک بلافاصله به صندوق مدیر ارسال خواهد شد." });
      }
      const existingProv = ((STATE.dashboard && STATE.dashboard.shipments && STATE.dashboard.shipments.provinces) || []).find(
        (p) => p.province === prov
      );
      if (existingProv && existingProv.risk_level === "critical") {
        risks.push({ cls: "risk-warn", text: `استان ${prov} هم‌اکنون گلوگاه بحرانی دارد.` });
      }
    } else if (tab === "invoice") {
      const qty = Number((document.getElementById("invQty") && document.getElementById("invQty").value) || 0);
      const price = Number((document.getElementById("invUnitPrice") && document.getElementById("invUnitPrice").value) || 0);
      const status = (document.getElementById("invStatus") && document.getElementById("invStatus").value) || "paid";
      const total = qty * price;
      kvHtml = `
        <div class="preview-kv-grid">
          <div class="preview-kv"><span>جمع کل فاکتور</span><strong>${escapeHtml(formatToman(total))}</strong></div>
          <div class="preview-kv"><span>نوع ثبت</span><strong>${status === "paid" ? "نقدی (افزایش بانک)" : status === "unpaid" ? "نسیه (افزایش مطالبات)" : "مرجوعی"}</strong></div>
        </div>`;
      if (status === "returned") {
        risks.push({ cls: "risk-crit", text: "ثبت مرجوعی باعث افزایش نرخ مرجوعی و ارسال پیام هشدار می‌شود." });
      } else if (status === "unpaid") {
        risks.push({ cls: "risk-warn", text: "فاکتور نسیه به مانده مطالبات اضافه می‌شود." });
      }
    } else if (tab === "check") {
      const type = (document.getElementById("chkType") && document.getElementById("chkType").value) || "payable_check";
      const amount = Number((document.getElementById("chkAmount") && document.getElementById("chkAmount").value) || 0);
      const days = Number((document.getElementById("chkDueDays") && document.getElementById("chkDueDays").value) || 0);
      const bank = Number(kpis.bank_balance || 0);
      const checks7 = Number(kpis.upcoming_checks_7d || 0);
      const newGap =
        type === "payable_check" && days <= 7
          ? bank - (checks7 + amount)
          : type === "bank_adjustment"
          ? bank + amount - checks7
          : bank - checks7;
      kvHtml = `
        <div class="preview-kv-grid">
          <div class="preview-kv"><span>مبلغ تراکنش</span><strong>${escapeHtml(formatToman(amount))}</strong></div>
          <div class="preview-kv"><span>تراز ۷ روزه پس از ثبت</span><strong>${escapeHtml(formatShortToman(newGap))} تومان</strong></div>
        </div>`;
      if (newGap < 0) {
        risks.push({ cls: "risk-crit", text: `کسری نقدینگی پیش‌رو به ${formatShortToman(Math.abs(newGap))} تومان می‌رسد!` });
      }
    } else if (tab === "inventory") {
      const mode = STATE.inventoryEntryMode;
      const delta = Number((document.getElementById("invStockDelta") && document.getElementById("invStockDelta").value) || 0);
      const newQty = Number((document.getElementById("invNewQty") && document.getElementById("invNewQty").value) || 0);
      kvHtml = `
        <div class="preview-kv-grid">
          <div class="preview-kv"><span>حالت ثبت</span><strong>${mode === "existing" ? "تغییر موجودی کالا" : "تعریف کالای جدید"}</strong></div>
          <div class="preview-kv"><span>مقدار</span><strong>${mode === "existing" ? (delta >= 0 ? "+" : "") + toPersianDigits(delta) : toPersianDigits(newQty)} عدد</strong></div>
        </div>`;
      if (mode === "existing" && delta < 0) {
        risks.push({ cls: "risk-warn", text: "کاهش موجودی می‌تواند هشدار خطر اتمام کالا را فعال کند." });
      }
    } else {
      kvHtml = `<div class="preview-kv"><span>عملیات گروهی و تست</span><strong>بارگذاری CSV یا شبیه‌سازی فوری سناریوهای بحران</strong></div>`;
    }

    if (risks.length === 0) {
      risks.push({ cls: "risk-ok", text: "ریسک فوری تشخیص داده نشد — آماده ثبت نهایی." });
    }

    if (statusTag) {
      const hasCrit = risks.some((r) => r.cls === "risk-crit");
      const hasWarn = risks.some((r) => r.cls === "risk-warn");
      statusTag.textContent = hasCrit ? "دارای هشدار بحرانی" : hasWarn ? "نیازمند بررسی" : "آماده ثبت";
      statusTag.className = `tag ${hasCrit ? "tag-rose" : hasWarn ? "tag-amber" : "tag-emerald"}`;
    }

    host.innerHTML = `
      ${kvHtml}
      <div class="preview-risk-list">
        ${risks.map((r) => `<div class="preview-risk-pill ${r.cls}">${escapeHtml(toPersianDigits(r.text))}</div>`).join("")}
      </div>
    `;
  }

  function populateEntryFormDropdowns(records, shipments) {
    const customers = Array.isArray(records.customers) ? records.customers : [];
    const products = Array.isArray(records.products) ? records.products : [];
    const inventory = Array.isArray(records.inventory) ? records.inventory : [];
    const allProvinces = Array.isArray(shipments.all_provinces) ? shipments.all_provinces : [];

    const custSel = document.getElementById("invCustomerSelect");
    const prodSel = document.getElementById("invProductSelect");
    const invExSel = document.getElementById("invExistingSelect");
    const shipProvSel = document.getElementById("shipProvince");
    const shipCityInput = document.getElementById("shipCity");
    const unitPriceInput = document.getElementById("invUnitPrice");

    if (custSel && customers.length > 0) {
      const prev = custSel.value;
      custSel.innerHTML = customers
        .map((c) => `<option value="${escapeHtml(c.customer_id)}">${escapeHtml(c.name)}</option>`)
        .join("");
      if (prev && customers.some((c) => c.customer_id === prev)) custSel.value = prev;
    }

    if (prodSel && products.length > 0) {
      const prev = prodSel.value;
      prodSel.innerHTML = products
        .map((p) => `<option value="${escapeHtml(p.product_id)}" data-price="${p.default_price}">${escapeHtml(p.name)}</option>`)
        .join("");
      if (prev && products.some((p) => p.product_id === prev)) {
        prodSel.value = prev;
      } else if (!STATE.formsInitialized && unitPriceInput) {
        unitPriceInput.value = products[0].default_price || 1500000;
      }
    }

    if (invExSel && inventory.length > 0) {
      const prev = invExSel.value;
      invExSel.innerHTML = inventory
        .map((i) => `<option value="${escapeHtml(i.product_id)}">${escapeHtml(i.name)} (${toPersianDigits(i.stock_qty)})</option>`)
        .join("");
      if (prev && inventory.some((i) => i.product_id === prev)) invExSel.value = prev;
    }

    if (shipProvSel && allProvinces.length > 0) {
      const prev = shipProvSel.value;
      shipProvSel.innerHTML = allProvinces
        .map((p) => `<option value="${escapeHtml(p.province)}" data-city="${escapeHtml(p.default_city)}">${escapeHtml(p.province)}</option>`)
        .join("");
      if (prev && allProvinces.some((p) => p.province === prev)) {
        shipProvSel.value = prev;
      } else if (!STATE.formsInitialized) {
        const defaultOpt = allProvinces.find((p) => p.province === "خوزستان") || allProvinces[0];
        shipProvSel.value = defaultOpt.province;
        if (shipCityInput) shipCityInput.value = defaultOpt.default_city;
      }
    }

    STATE.formsInitialized = true;
  }

  async function submitShipmentForm(evt) {
    evt.preventDefault();
    const payload = {
      province: document.getElementById("shipProvince").value,
      city: (document.getElementById("shipCity").value || "").trim(),
      carrier: getEffectiveCarrier(),
      customer_name: (document.getElementById("shipCustomer").value || "").trim(),
      product_name: (document.getElementById("shipProduct").value || "").trim(),
      value_toman: Number(document.getElementById("shipValue").value || 0),
      shipping_cost: Number(document.getElementById("shipCost").value || 0),
      weight_kg: Number(document.getElementById("shipWeight").value || 1),
      package_count: Number(document.getElementById("shipPackages").value || 1),
      packaging: STATE.shipPackaging,
      priority: STATE.shipPriority,
      postal_code: (document.getElementById("shipPostalCode").value || "").trim(),
      receiver_phone: (document.getElementById("shipReceiverPhone").value || "").trim(),
      status: STATE.shipStatus,
      eta_days: Number(document.getElementById("shipEta").value || 2),
      elapsed_days: Number(document.getElementById("shipElapsed").value || 0),
      issue_note: (document.getElementById("shipIssueNote").value || "").trim()
    };

    setLoading(true);
    try {
      const res = await apiRequest("/api/entries/shipment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      await handleMutationResult(res, "بار جدید ثبت و روی نقشه ایران اعمال شد.");
      document.getElementById("shipCustomer").value = "";
      document.getElementById("shipProduct").value = "";
      document.getElementById("shipIssueNote").value = "";
      updateLiveEntryPreview();
    } catch (err) {
      showToast(`خطا در ثبت بار: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitInvoiceForm(evt) {
    evt.preventDefault();
    const payload = {
      customer_id: document.getElementById("invCustomerSelect").value,
      product_id: document.getElementById("invProductSelect").value,
      qty: Number(document.getElementById("invQty").value),
      unit_price: Number(document.getElementById("invUnitPrice").value),
      status: document.getElementById("invStatus").value,
      return_reason: (document.getElementById("invReturnReason").value || "").trim()
    };
    setLoading(true);
    try {
      const res = await apiRequest("/api/entries/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      await handleMutationResult(res, "فاکتور ثبت شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitCheckForm(evt) {
    evt.preventDefault();
    const payload = {
      type: document.getElementById("chkType").value,
      amount: Number(document.getElementById("chkAmount").value),
      due_in_days: Number(document.getElementById("chkDueDays").value || 0),
      counterparty: (document.getElementById("chkCounterparty").value || "").trim()
    };
    setLoading(true);
    try {
      const res = await apiRequest("/api/entries/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      await handleMutationResult(res, "تراکنش ثبت شد.");
      document.getElementById("chkCounterparty").value = "";
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitInventoryForm(evt) {
    evt.preventDefault();
    let payload;
    if (STATE.inventoryEntryMode === "existing") {
      const raw = document.getElementById("invStockDelta").value;
      const delta = Number(raw);
      if (raw === "" || !Number.isFinite(delta)) {
        showToast("مقدار تغییر معتبر وارد کنید.", "warn");
        return;
      }
      payload = { product_id: document.getElementById("invExistingSelect").value, stock_delta: delta };
    } else {
      const name = (document.getElementById("invNewName").value || "").trim();
      if (!name) {
        showToast("نام کالا را وارد کنید.", "warn");
        return;
      }
      payload = {
        name,
        category: (document.getElementById("invNewCategory").value || "لوازم جانبی").trim(),
        stock_qty: Number(document.getElementById("invNewQty").value || 0),
        lead_time_days: Number(document.getElementById("invNewLead").value || 4),
        supplier_name: (document.getElementById("invNewSupplier").value || "تأمین‌کننده جدید").trim()
      };
    }

    setLoading(true);
    try {
      const res = await apiRequest("/api/entries/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      await handleMutationResult(res, "انبار به‌روزرسانی شد.");
      if (STATE.inventoryEntryMode === "new") document.getElementById("invNewName").value = "";
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // View 5: Finance & Checks
  // =========================================================
  function renderFinanceView(kpis, records) {
    const kpiHost = document.getElementById("financeKpiStrip");
    const bank = Number(kpis.bank_balance || 0);
    const checks7d = Number(kpis.upcoming_checks_7d || 0);
    const gap = bank - checks7d;
    const overdue = Number(kpis.overdue_receivables || 0);

    if (kpiHost) {
      const cards = [
        { label: "مانده بانک", value: formatShortToman(bank), tone: "tone-sky", subLeft: "نقد", pillText: "زنده", pillCls: "kpi-pill-good" },
        { label: "چک‌های ۷ روزه", value: formatShortToman(checks7d), tone: checks7d > bank ? "tone-rose" : "tone-amber", subLeft: "تعهد", pillText: checks7d > bank ? "فوری" : "امن", pillCls: checks7d > bank ? "kpi-pill-bad" : "kpi-pill-warn" },
        { label: "تراز ۷ روزه", value: formatShortToman(gap), tone: gap < 0 ? "tone-rose" : "tone-emerald", subLeft: gap < 0 ? "کسری" : "مازاد", pillText: gap < 0 ? "بحرانی" : "امن", pillCls: gap < 0 ? "kpi-pill-bad" : "kpi-pill-good" },
        { label: "مطالبات معوق", value: formatShortToman(overdue), tone: overdue > 0 ? "tone-amber" : "tone-emerald", subLeft: "بدهکاران", pillText: overdue > 0 ? "وصول" : "صفر", pillCls: overdue > 0 ? "kpi-pill-warn" : "kpi-pill-good" }
      ];
      kpiHost.innerHTML = cards
        .map(
          (c) => `
        <div class="kpi-card ${c.tone}">
          <div class="kpi-label">${escapeHtml(c.label)}</div>
          <div class="kpi-value">${escapeHtml(c.value)}</div>
          <div class="kpi-sub"><span>${escapeHtml(c.subLeft)}</span><span class="kpi-pill ${c.pillCls}">${escapeHtml(c.pillText)}</span></div>
        </div>`
        )
        .join("");
    }

    const checksTbody = document.getElementById("checksTableBody");
    const checks = Array.isArray(records.checks) ? records.checks : [];
    if (checksTbody) {
      checksTbody.innerHTML =
        checks.length === 0
          ? '<tr><td colspan="8"><div class="empty-state">چکی ثبت نشده است.</div></td></tr>'
          : checks
              .map((c) => {
                const isSettled = c.status === "settled";
                const isBank = c.type === "bank_balance";
                const typeCls = c.type === "payable_check" ? "tag-rose" : c.type === "receivable_check" ? "tag-emerald" : "tag-sky";
                return `
              <tr>
                <td><strong>${escapeHtml(c.id)}</strong></td>
                <td><span class="tag ${typeCls}">${escapeHtml(c.type_label || c.type)}</span></td>
                <td>${escapeHtml(c.counterparty || "—")}</td>
                <td><strong>${escapeHtml(formatToman(c.amount || 0))}</strong></td>
                <td>${escapeHtml(toPersianDigits(c.due_date || "—"))}</td>
                <td>${isBank ? "—" : `${toPersianDigits(c.days_left)} روز`}</td>
                <td>${isSettled ? '<span class="tag tag-emerald">تسویه</span>' : isBank ? '<span class="tag tag-sky">فعال</span>' : '<span class="tag tag-amber">باز</span>'}</td>
                <td>${!isSettled && !isBank ? `<button type="button" class="btn btn-emerald btn-xs" data-settle-check="${escapeHtml(c.id)}">پاس شد</button>` : "—"}</td>
              </tr>`;
              })
              .join("");

      checksTbody.querySelectorAll("[data-settle-check]").forEach((btn) => {
        btn.addEventListener("click", () => settleCheck(btn.dataset.settleCheck));
      });
    }

    const overdueTbody = document.getElementById("overdueTableBody");
    const overdueList = Array.isArray(records.overdue_invoices) ? records.overdue_invoices : [];
    if (overdueTbody) {
      overdueTbody.innerHTML =
        overdueList.length === 0
          ? '<tr><td colspan="7"><div class="empty-state">مطالبات معوقی باقی نمانده است.</div></td></tr>'
          : overdueList
              .map(
                (inv) => `
          <tr>
            <td><strong>${escapeHtml(inv.invoice_id)}</strong></td>
            <td><strong>${escapeHtml(inv.customer_name)}</strong></td>
            <td>${escapeHtml(inv.product_name)}</td>
            <td><strong>${escapeHtml(formatToman(inv.amount || 0))}</strong></td>
            <td>${escapeHtml(toPersianDigits(inv.due_date || ""))}</td>
            <td><span class="tag tag-rose">${toPersianDigits(inv.days_overdue)} روز</span></td>
            <td><button type="button" class="btn btn-primary btn-xs" data-pay-invoice="${escapeHtml(inv.invoice_id)}">ثبت وصول</button></td>
          </tr>`
              )
              .join("");

      overdueTbody.querySelectorAll("[data-pay-invoice]").forEach((btn) => {
        btn.addEventListener("click", () => payInvoice(btn.dataset.payInvoice));
      });
    }
  }

  async function settleCheck(checkId) {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/checks/${encodeURIComponent(checkId)}/settle`, { method: "PATCH" });
      await handleMutationResult(res, "چک تسویه شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function payInvoice(invoiceId) {
    setLoading(true);
    try {
      const res = await apiRequest(`/api/invoices/${encodeURIComponent(invoiceId)}/pay`, { method: "PATCH" });
      await handleMutationResult(res, "وصول فاکتور ثبت شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // View 6: Inventory with Flexible Custom Input + Steppers
  // =========================================================
  function renderInventoryView(kpis, records) {
    const invList = Array.isArray(records.inventory) ? records.inventory : [];
    const criticalCount = invList.filter((i) => i.status === "critical" || i.status === "warning").length;
    const deadCount = invList.filter((i) => i.status === "dead_stock").length;

    const kpiHost = document.getElementById("inventoryKpiStrip");
    if (kpiHost) {
      const cards = [
        { label: "کل اقلام", value: `${toPersianDigits(invList.length)}`, tone: "tone-sky", subLeft: "SKU", pillText: "فعال", pillCls: "kpi-pill-good" },
        { label: "کم‌موجود", value: `${toPersianDigits(criticalCount)}`, tone: criticalCount > 0 ? "tone-rose" : "tone-emerald", subLeft: "خطر اتمام", pillText: criticalCount > 0 ? "شارژ" : "امن", pillCls: criticalCount > 0 ? "kpi-pill-bad" : "kpi-pill-good" },
        { label: "راکد", value: `${toPersianDigits(deadCount)}`, tone: deadCount > 0 ? "tone-amber" : "tone-emerald", subLeft: ">۴۵ روز", pillText: deadCount > 0 ? "تخفیف" : "صفر", pillCls: deadCount > 0 ? "kpi-pill-warn" : "kpi-pill-good" },
        { label: "فروش هفته", value: formatShortToman(kpis.week_sales || 0), tone: "tone-emerald", subLeft: `مرجوعی ${formatPercent(kpis.return_rate_pct || 0)}`, pillText: "جاری", pillCls: "kpi-pill-good" }
      ];
      kpiHost.innerHTML = cards
        .map(
          (c) => `
        <div class="kpi-card ${c.tone}">
          <div class="kpi-label">${escapeHtml(c.label)}</div>
          <div class="kpi-value">${escapeHtml(c.value)}</div>
          <div class="kpi-sub"><span>${escapeHtml(c.subLeft)}</span><span class="kpi-pill ${c.pillCls}">${escapeHtml(c.pillText)}</span></div>
        </div>`
        )
        .join("");
    }

    const tbody = document.getElementById("inventoryTableBody");
    if (!tbody) return;
    if (invList.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state">کالایی ثبت نشده است.</div></td></tr>';
      return;
    }

    tbody.innerHTML = invList
      .map((item) => {
        const st = INVENTORY_STATUS_LABELS[item.status] || INVENTORY_STATUS_LABELS.healthy;
        const coverText =
          item.days_of_cover === null || item.days_of_cover === undefined
            ? "—"
            : `${toPersianDigits(Number(item.days_of_cover).toFixed(1))} روز`;
        return `
          <tr>
            <td>
              <strong>${escapeHtml(item.name)}</strong>
              <span class="cell-sub">${escapeHtml(item.product_id)} • ${escapeHtml(item.category)} • ${escapeHtml(item.supplier_name)}</span>
            </td>
            <td><strong>${toPersianDigits(item.stock_qty)}</strong> <span class="cell-sub">${toPersianDigits(Number(item.daily_velocity || 0).toFixed(1))}/روز</span></td>
            <td>${coverText}</td>
            <td>${toPersianDigits(item.lead_time_days)} روز</td>
            <td><span class="tag ${st.cls}">${st.label}</span></td>
            <td>
              <div class="stock-control-group">
                <button type="button" class="btn btn-outline-danger btn-xs" data-stock-delta="-1" data-pid="${escapeHtml(item.product_id)}">−۱</button>
                <button type="button" class="btn btn-secondary btn-xs" data-stock-delta="1" data-pid="${escapeHtml(item.product_id)}">+۱</button>
                <button type="button" class="btn btn-emerald btn-xs" data-stock-delta="10" data-pid="${escapeHtml(item.product_id)}">+۱۰</button>
                <input type="number" class="stock-custom-input" min="0" value="${item.stock_qty}" data-custom-qty-input="${escapeHtml(item.product_id)}" aria-label="موجودی دلخواه">
                <button type="button" class="btn btn-primary btn-xs" data-apply-qty="${escapeHtml(item.product_id)}">اعمال</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-stock-delta]").forEach((btn) => {
      btn.addEventListener("click", () =>
        mutateInventory({ product_id: btn.dataset.pid, stock_delta: Number(btn.dataset.stockDelta) })
      );
    });

    tbody.querySelectorAll("[data-apply-qty]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pid = btn.dataset.applyQty;
        const input = tbody.querySelector(`[data-custom-qty-input="${pid}"]`);
        const qty = Number(input ? input.value : NaN);
        if (!Number.isFinite(qty) || qty < 0) {
          showToast("موجودی معتبر وارد کنید.", "warn");
          return;
        }
        mutateInventory({ product_id: pid, stock_qty: Math.round(qty) });
      });
    });
  }

  async function mutateInventory(payload) {
    setLoading(true);
    try {
      const res = await apiRequest("/api/entries/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      await handleMutationResult(res, "موجودی به‌روز شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  // =========================================================
  // View 7: Actions & Modal
  // =========================================================
  function renderActions(actions) {
    const listEl = document.getElementById("actionsList");
    const progressBadge = document.getElementById("actionsProgressBadge");
    if (!listEl) return;

    const allActions = Array.isArray(actions) ? [...actions] : [];
    const doneCount = allActions.filter((a) => a.status === "done").length;
    if (progressBadge) {
      progressBadge.textContent = `${toPersianDigits(doneCount)} از ${toPersianDigits(allActions.length)}`;
      progressBadge.className = `tag ${doneCount === allActions.length && allActions.length > 0 ? "tag-emerald" : "tag-sky"}`;
    }

    document.querySelectorAll("#actionDeptFilters .filter-pill").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.actDept === STATE.actionDeptFilter);
    });

    const filtered = allActions
      .filter((a) => STATE.actionDeptFilter === "all" || a.department === STATE.actionDeptFilter)
      .sort((a, b) => {
        const doneDiff = (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0);
        if (doneDiff !== 0) return doneDiff;
        const pA = PRIORITY_ORDER[a.priority] !== undefined ? PRIORITY_ORDER[a.priority] : 9;
        const pB = PRIORITY_ORDER[b.priority] !== undefined ? PRIORITY_ORDER[b.priority] : 9;
        if (pA !== pB) return pA - pB;
        return Number(b.impact_toman || 0) - Number(a.impact_toman || 0);
      });

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">اقدامی نیست.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((act) => {
        const isDone = act.status === "done";
        const pCls = (act.priority || "P2").toLowerCase();
        const typeLabel = ACTION_TYPE_LABELS[act.action_type] || "اقدام";
        return `
          <div class="action-card ${isDone ? "is-done" : ""}" id="action-card-${escapeHtml(act.id)}">
            <div class="action-top">
              <div class="action-badges">
                <span class="priority-badge ${escapeHtml(pCls)}">${escapeHtml(act.priority || "P2")}</span>
                <span class="tag tag-slate">${escapeHtml(act.department_label || "")}</span>
                <span class="tag tag-navy">${escapeHtml(typeLabel)}</span>
              </div>
              ${isDone ? '<span class="tag tag-emerald">✓ اجرا شد</span>' : '<span class="tag tag-amber">در انتظار</span>'}
            </div>
            <h3 class="action-title">${escapeHtml(toPersianDigits(act.title || ""))}</h3>
            <p class="action-why">${escapeHtml(toPersianDigits(act.why || ""))}</p>
            ${act.note ? `<div class="action-note-chip">یادداشت: ${escapeHtml(toPersianDigits(act.note))}</div>` : ""}
            <div class="action-meta-row">
              <div class="action-meta-info">
                <span>مسئول: <strong>${escapeHtml(act.assignee || "—")}</strong></span>
                <span>•</span>
                <span>اثر: <strong>${escapeHtml(formatShortToman(act.impact_toman || 0))} تومان</strong></span>
              </div>
              <button type="button" class="btn ${isDone ? "btn-secondary" : "btn-primary"} btn-sm" data-open-action="${escapeHtml(act.id)}">
                ${isDone ? "پیش‌نویس" : "مشاهده و اجرا"}
              </button>
            </div>
          </div>`;
      })
      .join("");

    listEl.querySelectorAll("[data-open-action]").forEach((btn) => {
      btn.addEventListener("click", () => openActionModal(btn.dataset.openAction));
    });
  }

  function openActionModalOrSwitch(actionId) {
    const actions = (STATE.dashboard && STATE.dashboard.actions) || [];
    if (actions.some((a) => a.id === actionId)) {
      openActionModal(actionId);
    } else {
      switchView("actions");
      showToast("برای دسترسی به همه اقدامات نقش «مدیرعامل» را انتخاب کنید.", "warn");
    }
  }

  function openActionModal(actionId) {
    const action = ((STATE.dashboard && STATE.dashboard.actions) || []).find((a) => a.id === actionId);
    if (!action) return;
    STATE.selectedAction = action;

    const pBadge = document.getElementById("modalPriorityBadge");
    pBadge.textContent = action.priority || "P1";
    pBadge.className = `priority-badge ${(action.priority || "p1").toLowerCase()}`;
    document.getElementById("modalDepartmentBadge").textContent = action.department_label || "";
    document.getElementById("modalAssigneeBadge").textContent = `مسئول: ${action.assignee || "—"}`;
    document.getElementById("modalTitle").textContent = toPersianDigits(action.title || "");
    document.getElementById("modalWhy").textContent = toPersianDigits(action.why || "");
    document.getElementById("modalImpact").textContent = formatToman(action.impact_toman || 0);
    document.getElementById("modalDraftTitle").textContent = toPersianDigits(action.draft_title || "پیش‌نویس");
    document.getElementById("modalDraftContent").value = action.draft_content || "";
    document.getElementById("modalNoteInput").value = action.note || "";
    const execBtn = document.getElementById("modalExecuteBtn");
    execBtn.disabled = false;
    execBtn.textContent = action.status === "done" ? "به‌روزرسانی اجرا" : "تأیید و ثبت اجرا";
    document.getElementById("actionModalBackdrop").classList.remove("hidden");
  }

  function closeActionModal() {
    document.getElementById("actionModalBackdrop").classList.add("hidden");
    STATE.selectedAction = null;
  }

  async function executeSelectedAction() {
    if (!STATE.selectedAction) return;
    const actionId = STATE.selectedAction.id;
    const note = (document.getElementById("modalNoteInput").value || "").trim();
    const execBtn = document.getElementById("modalExecuteBtn");
    execBtn.disabled = true;
    setLoading(true);
    try {
      const res = await apiRequest(`/api/actions/${encodeURIComponent(actionId)}/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note })
      });
      closeActionModal();
      await handleMutationResult(res, "اقدام ثبت شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
      execBtn.disabled = false;
    } finally {
      setLoading(false);
    }
  }

  async function copyDraftText() {
    const el = document.getElementById("modalDraftContent");
    if (!el) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(el.value);
      else {
        el.select();
        document.execCommand("copy");
      }
      showToast("کپی شد.", "success");
    } catch (_) {
      el.select();
      showToast("با Ctrl+C کپی کنید.", "info");
    }
  }

  // =========================================================
  // Event Log, Simulator, CSV, Reset & Q&A
  // =========================================================
  function renderEventLog(events) {
    const items = Array.isArray(events) ? events : [];
    const html =
      items.length === 0
        ? '<li class="event-empty">رویدادی ثبت نشده است.</li>'
        : items
            .map(
              (ev) =>
                `<li class="event-log-item"><span class="event-time">${escapeHtml(toPersianDigits(ev.time || ""))}</span><span class="event-msg">${escapeHtml(toPersianDigits(ev.message || ""))}</span></li>`
            )
            .join("");

    const mainList = document.getElementById("eventLogList");
    const ovList = document.getElementById("overviewEventLog");
    const countEl = document.getElementById("eventLogCount");
    if (mainList) mainList.innerHTML = html;
    if (ovList) ovList.innerHTML = html;
    if (countEl) countEl.textContent = toPersianDigits(items.length);
  }

  async function triggerSimulation(eventType) {
    setLoading(true);
    try {
      const res = await apiRequest("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ event_type: eventType })
      });
      await handleMutationResult(res, `شبیه‌سازی: ${(res && res.event_label) || ""}`);
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function uploadCsvFile() {
    const input = document.getElementById("csvFileInput");
    const file = input && input.files && input.files[0];
    if (!file) {
      showToast("فایل CSV انتخاب کنید.", "warn");
      return;
    }
    const fd = new FormData();
    fd.append("file", file);
    setLoading(true);
    try {
      const res = await apiRequest("/api/upload-csv", { method: "POST", body: fd });
      input.value = "";
      document.getElementById("csvFileName").textContent = "انتخاب فایل CSV...";
      await handleMutationResult(res, `${toPersianDigits((res && res.rows_added) || 0)} ردیف اضافه شد.`);
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function resetDemo() {
    setLoading(true);
    try {
      const res = await apiRequest("/api/reset", { method: "POST" });
      STATE.alertFilter = "all";
      STATE.messageFilter = "all";
      STATE.actionDeptFilter = "all";
      STATE.selectedProvince = "all";
      STATE.shipFilterStatus = "all";
      STATE.shipFilterCarrier = "all";
      await handleMutationResult(res, "دیتای دمو بازنشانی شد.");
    } catch (err) {
      showToast(`خطا: ${err.message}`, "error");
    } finally {
      setLoading(false);
    }
  }

  async function askAssistant(questionText) {
    const q = String(questionText || "").trim();
    if (!q) return;
    const box = document.getElementById("qaResponse");
    const btn = document.getElementById("qaSubmitBtn");
    btn.disabled = true;
    box.classList.remove("empty-qa");
    box.innerHTML = '<div class="qa-placeholder">در حال تحلیل...</div>';

    try {
      const res = await apiRequest("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q })
      });
      const metrics = Array.isArray(res.supporting_metrics) ? res.supporting_metrics : [];
      const metricsHtml =
        metrics.length > 0
          ? `<div class="qa-metrics">${metrics
              .map((m) => `<div class="qa-metric-badge"><span>${escapeHtml(m.label || "")}:</span><strong>${escapeHtml(toPersianDigits(m.value || ""))}</strong></div>`)
              .join("")}</div>`
          : "";
      const suggestedBtn = res.suggested_action_id
        ? `<button type="button" class="btn-link-jump" id="qaSuggestedActionBtn">اجرای اقدام پیشنهادی ←</button>`
        : "";
      box.innerHTML = `<p class="qa-answer-text">${escapeHtml(toPersianDigits(res.answer || ""))}</p>${metricsHtml}${suggestedBtn}`;
      const jumpEl = document.getElementById("qaSuggestedActionBtn");
      if (jumpEl && res.suggested_action_id) {
        jumpEl.addEventListener("click", () => openActionModalOrSwitch(res.suggested_action_id));
      }
    } catch (err) {
      box.innerHTML = `<div class="qa-placeholder" style="color:#dc2626;">خطا: ${escapeHtml(err.message)}</div>`;
    } finally {
      btn.disabled = false;
    }
  }

  // =========================================================
  // Event Wiring
  // =========================================================
  function bindPillGroup(containerId, onPick) {
    const el = document.getElementById(containerId);
    if (!el) return;
    el.querySelectorAll(".choice-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        el.querySelectorAll(".choice-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        onPick(pill.dataset.val);
        updateLiveEntryPreview();
      });
    });
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.view));
    });
    document.querySelectorAll("[data-goto-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.dataset.gotoView));
    });

    document.getElementById("mobileMenuBtn").addEventListener("click", openMobileSidebar);
    document.getElementById("sidebarCloseBtn").addEventListener("click", closeMobileSidebar);
    document.getElementById("sidebarOverlay").addEventListener("click", closeMobileSidebar);

    document.getElementById("quickEntryBtn").addEventListener("click", () => switchView("entry", "cargo"));
    document.getElementById("topbarBellBtn").addEventListener("click", () => switchView("messages"));
    document.getElementById("addShipmentShortcutBtn").addEventListener("click", () => switchView("entry", "cargo"));
    document.getElementById("gotoCheckEntryBtn").addEventListener("click", () => switchView("entry", "check"));
    document.getElementById("gotoInvEntryBtn").addEventListener("click", () => switchView("entry", "inventory"));

    // Studio Mode Tabs
    document.querySelectorAll("#entryModeTabs .studio-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchEntryTab(btn.dataset.entryTab));
    });

    // Cargo pill selectors
    bindPillGroup("shipCarrierPills", (val) => {
      STATE.shipCarrier = val;
      document.getElementById("shipCarrierCustom").classList.toggle("hidden", val !== "__other__");
    });
    bindPillGroup("shipPackagingPills", (val) => {
      STATE.shipPackaging = val;
    });
    bindPillGroup("shipPriorityPills", (val) => {
      STATE.shipPriority = val;
    });
    bindPillGroup("shipStatusPills", (val) => {
      STATE.shipStatus = val;
    });

    // Cargo presets
    document.querySelectorAll("#cargoPresetChips .preset-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        document.getElementById("shipProduct").value = chip.dataset.cargo || "";
        document.getElementById("shipWeight").value = chip.dataset.weight || "2";
        document.getElementById("shipValue").value = chip.dataset.val || "15000000";
        const pack = chip.dataset.pack || "استاندارد";
        STATE.shipPackaging = pack;
        document.querySelectorAll("#shipPackagingPills .choice-pill").forEach((p) =>
          p.classList.toggle("active", p.dataset.val === pack)
        );
        updateLiveEntryPreview();
      });
    });

    // Numeric steppers
    document.querySelectorAll(".step-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = document.getElementById(btn.dataset.stepTarget);
        if (!target) return;
        const step = Number(btn.dataset.step || 1);
        const min = target.min !== "" ? Number(target.min) : -Infinity;
        const max = target.max !== "" ? Number(target.max) : Infinity;
        const next = Math.max(min, Math.min(max, Number(target.value || 0) + step));
        target.value = Number.isInteger(step) ? Math.round(next) : Number(next.toFixed(1));
        updateLiveEntryPreview();
      });
    });

    // Live preview updates on any entry input change
    const entryView = document.getElementById("view-entry");
    if (entryView) {
      entryView.addEventListener("input", updateLiveEntryPreview);
      entryView.addEventListener("change", updateLiveEntryPreview);
    }

    // Province -> auto-fill default city (editable!)
    const shipProvSelect = document.getElementById("shipProvince");
    const shipCityInput = document.getElementById("shipCity");
    shipProvSelect.addEventListener("change", () => {
      const opt = shipProvSelect.options[shipProvSelect.selectedIndex];
      if (opt && opt.dataset.city) shipCityInput.value = opt.dataset.city;
      updateLiveEntryPreview();
    });

    const editProvSelect = document.getElementById("shipEditProvince");
    editProvSelect.addEventListener("change", () => {
      const opt = editProvSelect.options[editProvSelect.selectedIndex];
      if (opt && opt.dataset.city) document.getElementById("shipEditCity").value = opt.dataset.city;
    });

    // Role switcher
    document.querySelectorAll(".role-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.role && btn.dataset.role !== STATE.role) {
          STATE.alertFilter = "all";
          loadDashboard(btn.dataset.role);
        }
      });
    });

    // Filters
    document.querySelectorAll("#messageFilters .filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.messageFilter = btn.dataset.msgFilter || "all";
        if (STATE.dashboard) renderMessages(STATE.dashboard.messages || [], STATE.dashboard.unread_messages_count || 0);
      });
    });
    document.getElementById("markAllReadBtn").addEventListener("click", markAllMessagesRead);

    document.querySelectorAll("#alertFilters .filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.alertFilter = btn.dataset.dept || "all";
        if (STATE.dashboard) renderAlerts(STATE.dashboard.alerts || []);
      });
    });
    document.querySelectorAll("#actionDeptFilters .filter-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.actionDeptFilter = btn.dataset.actDept || "all";
        if (STATE.dashboard) renderActions(STATE.dashboard.actions || []);
      });
    });

    // Shipments filters
    document.getElementById("clearProvinceBtn").addEventListener("click", () => {
      STATE.selectedProvince = "all";
      if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsView(STATE.dashboard.shipments);
    });
    document.getElementById("shipFilterProvince").addEventListener("change", (e) => {
      STATE.selectedProvince = e.target.value;
      if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsView(STATE.dashboard.shipments);
    });
    document.getElementById("shipFilterStatus").addEventListener("change", (e) => {
      STATE.shipFilterStatus = e.target.value;
      if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsTable(STATE.dashboard.shipments.items || []);
    });
    document.getElementById("shipFilterCarrier").addEventListener("change", (e) => {
      STATE.shipFilterCarrier = e.target.value;
      if (STATE.dashboard && STATE.dashboard.shipments) renderShipmentsTable(STATE.dashboard.shipments.items || []);
    });

    // Forms
    document.getElementById("shipmentEntryForm").addEventListener("submit", submitShipmentForm);
    document.getElementById("invoiceEntryForm").addEventListener("submit", submitInvoiceForm);
    document.getElementById("checkEntryForm").addEventListener("submit", submitCheckForm);
    document.getElementById("inventoryEntryForm").addEventListener("submit", submitInventoryForm);

    document.getElementById("invProductSelect").addEventListener("change", (e) => {
      const opt = e.target.options[e.target.selectedIndex];
      if (opt && opt.dataset.price) document.getElementById("invUnitPrice").value = opt.dataset.price;
      updateLiveEntryPreview();
    });
    document.getElementById("invStatus").addEventListener("change", (e) => {
      document.getElementById("invReturnReasonGroup").classList.toggle("hidden", e.target.value !== "returned");
      updateLiveEntryPreview();
    });

    document.querySelectorAll("[data-inv-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.inventoryEntryMode = btn.dataset.invMode;
        document.querySelectorAll("[data-inv-mode]").forEach((b) =>
          b.classList.toggle("active", b.dataset.invMode === STATE.inventoryEntryMode)
        );
        document.getElementById("invExistingFields").classList.toggle("hidden", STATE.inventoryEntryMode !== "existing");
        document.getElementById("invNewFields").classList.toggle("hidden", STATE.inventoryEntryMode !== "new");
        updateLiveEntryPreview();
      });
    });

    // Simulator, CSV & Reset
    document.querySelectorAll(".btn-sim").forEach((btn) => {
      btn.addEventListener("click", () => btn.dataset.event && triggerSimulation(btn.dataset.event));
    });
    document.getElementById("csvFileInput").addEventListener("change", (e) => {
      const f = e.target.files && e.target.files[0];
      document.getElementById("csvFileName").textContent = f ? f.name : "انتخاب فایل CSV...";
    });
    document.getElementById("uploadCsvBtn").addEventListener("click", uploadCsvFile);
    document.getElementById("resetDemoBtn").addEventListener("click", resetDemo);

    // Q&A
    const qaInput = document.getElementById("qaInput");
    document.querySelectorAll("#qaChips .qa-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        qaInput.value = chip.dataset.q || chip.textContent;
        askAssistant(qaInput.value);
      });
    });
    document.getElementById("qaForm").addEventListener("submit", (e) => {
      e.preventDefault();
      askAssistant(qaInput.value);
    });

    // Modals
    document.getElementById("modalCloseBtn").addEventListener("click", closeActionModal);
    document.getElementById("modalCancelBtn").addEventListener("click", closeActionModal);
    document.getElementById("modalExecuteBtn").addEventListener("click", executeSelectedAction);
    document.getElementById("copyDraftBtn").addEventListener("click", copyDraftText);
    document.getElementById("actionModalBackdrop").addEventListener("click", (e) => {
      if (e.target.id === "actionModalBackdrop") closeActionModal();
    });

    document.getElementById("shipModalCloseBtn").addEventListener("click", closeShipmentModal);
    document.getElementById("shipModalCancelBtn").addEventListener("click", closeShipmentModal);
    document.getElementById("shipModalSaveBtn").addEventListener("click", saveShipmentModal);
    document.getElementById("shipmentModalBackdrop").addEventListener("click", (e) => {
      if (e.target.id === "shipmentModalBackdrop") closeShipmentModal();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeActionModal();
        closeShipmentModal();
        closeMobileSidebar();
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    bindEvents();
    loadDashboard("ceo");
  });
})();

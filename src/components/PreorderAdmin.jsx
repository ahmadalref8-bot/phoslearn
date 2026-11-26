import React, { useCallback, useEffect, useMemo, useState } from "react";

const PLAN_LABELS = {
  access_30_days: "٣٠ يومًا - ١٩ ر.س",
  access_90_days: "٩٠ يومًا - ٣٩ ر.س",
};

function csvCell(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export default function PreorderAdmin({ session, authReady, onSignIn, color, ink, soft }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    if (!session?.access_token) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/preorder", {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "تعذر تحميل الطلبات.");
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch (requestError) {
      setError(requestError.message || "تعذر تحميل الطلبات.");
    } finally {
      setLoading(false);
    }
  }, [session?.access_token]);

  useEffect(() => { load(); }, [load]);

  const totals = useMemo(() => ({
    month: items.filter((item) => item.planCode === "access_30_days").length,
    season: items.filter((item) => item.planCode === "access_90_days").length,
  }), [items]);

  const downloadCsv = () => {
    const header = ["البريد", "الاسم الأول", "اسم العائلة", "الجوال", "الباقة", "تاريخ الطلب"];
    const rows = items.map((item) => [
      item.email, item.firstName, item.lastName, item.phoneNumber,
      PLAN_LABELS[item.planCode] || item.planCode, item.requestedAt || "",
    ]);
    const csv = "\uFEFF" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = `phos-preorders-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(href);
  };

  const copyEmails = async () => {
    await navigator.clipboard.writeText(items.map((item) => item.email).filter(Boolean).join(", "));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const button = { border: "none", borderRadius: 13, padding: "11px 14px", fontFamily: "inherit", fontWeight: 700, cursor: "pointer" };

  return (
    <main dir="rtl" style={{ flex: 1, width: "100%", overflowY: "auto", color: ink, padding: "18px", boxSizing: "border-box" }}>
      <div style={{ maxWidth: 760, margin: "0 auto" }}>
        <header style={{ background: `linear-gradient(135deg, ${color}, #12277E)`, color: "#fff", borderRadius: 24, padding: "22px 20px", boxShadow: "0 14px 34px rgba(27,58,200,0.2)" }}>
          <button onClick={() => { window.location.href = "/"; }} style={{ ...button, background: "rgba(255,255,255,0.14)", color: "#fff", padding: "7px 11px", marginBottom: 14 }}>العودة إلى فوس</button>
          <h1 style={{ margin: 0, fontSize: 25 }}>طلبات فوس المسبقة</h1>
          <div style={{ marginTop: 5, fontSize: 13.5, opacity: 0.82 }}>الأشخاص الذين ينتظرون فتح الاشتراك في 2027.</div>
        </header>

        {!authReady ? (
          <div style={{ textAlign: "center", padding: 40, fontWeight: 700 }}>جارٍ التحقق من الدخول…</div>
        ) : !session ? (
          <section style={{ background: "#fff", borderRadius: 20, padding: 24, marginTop: 14, textAlign: "center" }}>
            <div style={{ fontWeight: 700, fontSize: 18 }}>سجّل بحساب إدارة فوس</div>
            <div style={{ marginTop: 6, fontSize: 13, opacity: 0.65 }}>الدخول مسموح لبريد خدمة العملاء فقط.</div>
            <button onClick={onSignIn} style={{ ...button, background: color, color: "#fff", marginTop: 15 }}>تسجيل الدخول</button>
          </section>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 9, marginTop: 14 }}>
              {[["الإجمالي", items.length], ["٣٠ يومًا", totals.month], ["٩٠ يومًا", totals.season]].map(([label, value]) => (
                <div key={label} style={{ background: "#fff", border: `1px solid ${soft}`, borderRadius: 17, padding: "15px 10px", textAlign: "center" }}>
                  <div style={{ color, fontSize: 24, fontWeight: 800 }}>{value}</div>
                  <div style={{ fontSize: 12, opacity: 0.65, marginTop: 2 }}>{label}</div>
                </div>
              ))}
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
              <button onClick={load} disabled={loading} style={{ ...button, background: color, color: "#fff" }}>{loading ? "جارٍ التحديث…" : "تحديث القائمة"}</button>
              <button onClick={downloadCsv} disabled={!items.length} style={{ ...button, background: "#fff", color, opacity: items.length ? 1 : 0.5 }}>تنزيل Excel CSV</button>
              <button onClick={copyEmails} disabled={!items.length} style={{ ...button, background: "#fff", color, opacity: items.length ? 1 : 0.5 }}>{copied ? "تم النسخ" : "نسخ كل الإيميلات"}</button>
            </div>

            {error && <div role="alert" style={{ background: "#FFF1F2", color: "#C53F57", borderRadius: 14, padding: 12, marginTop: 12, fontWeight: 700 }}>{error}</div>}
            {!loading && !error && !items.length && <div style={{ background: "rgba(255,255,255,0.7)", borderRadius: 18, padding: 28, textAlign: "center", marginTop: 12 }}>لا توجد طلبات مسبقة حتى الآن.</div>}

            <div style={{ display: "grid", gap: 9, marginTop: 12 }}>
              {items.map((item) => (
                <article key={item.userId} style={{ background: "#fff", border: `1px solid ${soft}`, borderRadius: 18, padding: 15 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ fontWeight: 800, fontSize: 15.5 }}>{item.firstName} {item.lastName}</div>
                      <a href={`mailto:${item.email}`} style={{ color, fontSize: 13, display: "block", marginTop: 4 }}>{item.email}</a>
                      <a href={`tel:${item.phoneNumber}`} dir="ltr" style={{ color: ink, fontSize: 13, display: "inline-block", marginTop: 3 }}>{item.phoneNumber}</a>
                    </div>
                    <div style={{ background: soft, color, borderRadius: 999, padding: "6px 10px", fontSize: 12, fontWeight: 700 }}>{PLAN_LABELS[item.planCode] || item.planCode}</div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 12, borderTop: `1px solid ${soft}`, paddingTop: 10 }}>
                    <span style={{ fontSize: 11.5, opacity: 0.55 }}>{item.requestedAt ? new Date(item.requestedAt).toLocaleString("ar-SA") : ""}</span>
                    <a href={`mailto:${item.email}?subject=${encodeURIComponent("فتح اشتراك فوس")}`} style={{ ...button, background: color, color: "#fff", textDecoration: "none", padding: "8px 11px", fontSize: 12 }}>راسل العميل</a>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

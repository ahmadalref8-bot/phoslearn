import { getPlan } from "./_lib/config.js";
import { HttpError, parseBody, sendError, sendJson } from "./_lib/http.js";
import { getSupabaseAdmin, requireUser } from "./_lib/supabase-admin.js";

const PREORDER_KEY = "phos_preorder";
const DEFAULT_ADMIN_EMAIL = "phoslearn@gmail.com";

function cleanName(value, label) {
  const name = String(value || "").trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 60) {
    throw new HttpError(400, `اكتب ${label} بشكل صحيح.`, "invalid_name");
  }
  return name;
}

function normalizeSaudiMobile(value) {
  const arabicDigits = "٠١٢٣٤٥٦٧٨٩";
  const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
  let digits = String(value || "")
    .replace(/[٠-٩]/g, (digit) => String(arabicDigits.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String(persianDigits.indexOf(digit)))
    .replace(/\D/g, "");
  if (digits.startsWith("00966")) digits = digits.slice(5);
  else if (digits.startsWith("966")) digits = digits.slice(3);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^5\d{8}$/.test(digits)) {
    throw new HttpError(400, "اكتب رقم جوال سعودي صحيحًا بصيغة 5XXXXXXXX.", "invalid_phone");
  }
  return `+966${digits}`;
}

function adminEmails() {
  return new Set(
    String(process.env.PREORDER_ADMIN_EMAILS || DEFAULT_ADMIN_EMAIL)
      .split(",")
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean),
  );
}

function publicPreorder(user) {
  const preorder = user?.app_metadata?.[PREORDER_KEY];
  if (!preorder || typeof preorder !== "object") return null;
  return {
    userId: user.id,
    email: user.email || "",
    firstName: preorder.firstName || "",
    lastName: preorder.lastName || "",
    phoneNumber: preorder.phoneNumber || "",
    planCode: preorder.planCode || "",
    status: preorder.status || "reserved",
    requestedAt: preorder.requestedAt || null,
    updatedAt: preorder.updatedAt || null,
  };
}

async function savePreorder(req, res, user) {
  const body = parseBody(req);
  const plan = getPlan(body.planCode);
  if (!plan) throw new HttpError(400, "اختر إحدى باقتي فوس.", "invalid_plan");
  if (body.contactConsent !== true) {
    throw new HttpError(400, "نحتاج موافقتك للتواصل معك عند فتح الاشتراك.", "consent_required");
  }

  const now = new Date().toISOString();
  const previous = user.app_metadata?.[PREORDER_KEY];
  const preorder = {
    firstName: cleanName(body.firstName, "الاسم الأول"),
    lastName: cleanName(body.lastName, "اسم العائلة"),
    phoneNumber: normalizeSaudiMobile(body.phoneNumber),
    planCode: plan.code,
    status: "reserved",
    requestedAt: previous?.requestedAt || now,
    updatedAt: now,
  };

  const { data, error } = await getSupabaseAdmin().auth.admin.updateUserById(user.id, {
    app_metadata: { ...(user.app_metadata || {}), [PREORDER_KEY]: preorder },
  });
  if (error || !data?.user) throw error || new Error("Supabase did not return the updated user");

  sendJson(res, 200, {
    ok: true,
    preorder: publicPreorder(data.user),
    message: "تم تسجيل طلبك المسبق. سنرسل لك عند فتح الاشتراك.",
  });
}

async function listPreorders(res, user) {
  if (!adminEmails().has(String(user.email || "").toLowerCase())) {
    throw new HttpError(403, "هذه الصفحة مخصّصة لإدارة فوس.", "admin_required");
  }

  const admin = getSupabaseAdmin();
  const users = [];
  const perPage = 1000;
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const batch = data?.users || [];
    users.push(...batch);
    if (batch.length < perPage) break;
  }

  const items = users
    .map(publicPreorder)
    .filter(Boolean)
    .sort((a, b) => String(b.requestedAt || "").localeCompare(String(a.requestedAt || "")));

  sendJson(res, 200, { items, total: items.length });
}

export default async function handler(req, res) {
  try {
    const { user } = await requireUser(req);
    if (req.method === "POST") return await savePreorder(req, res, user);
    if (req.method === "GET") return await listPreorders(res, user);
    res.setHeader("Allow", "GET, POST");
    throw new HttpError(405, "طريقة الطلب غير مدعومة.", "method_not_allowed");
  } catch (error) {
    sendError(res, error);
  }
}

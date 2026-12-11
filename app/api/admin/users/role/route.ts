import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";

export async function PATCH(request: Request) {
  const auth = await requireAdmin();
  if (!auth.ok) return auth.response;

  const admin = createAdminClient();

  const { userId, role } = await request.json() as { userId: string; role: string };
  const allowed = ["student", "instructor", "admin"];
  if (!userId || !allowed.includes(role)) return NextResponse.json({ error: "Invalid" }, { status: 400 });

  const { error } = await admin.from("users").update({ role }).eq("id", userId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}

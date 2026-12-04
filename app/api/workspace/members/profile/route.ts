import { z } from "zod";
import { createSupabaseAdminClient } from "../../../../../lib/supabase/admin";
import { createSupabaseServerClient } from "../../../../../lib/supabase/server";

const profileSchema = z.object({
  workspaceId: z.string().uuid(),
  userId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(320),
  contact: z.string().trim().regex(/^[+()0-9 -]{7,32}$/),
});

export async function POST(request: Request) {
  const supabase = await createSupabaseServerClient();
  if (!supabase) return Response.json({ message: "Supabase is not configured." }, { status: 503 });

  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError || !userData.user) return Response.json({ message: "Your session has expired. Please sign in again." }, { status: 401 });

  const parsed = profileSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ message: "Enter a valid name, email address, and contact number." }, { status: 400 });

  const { data: ownerWorkspace } = await supabase
    .from("workspaces")
    .select("id")
    .eq("id", parsed.data.workspaceId)
    .eq("owner_id", userData.user.id)
    .maybeSingle();
  if (!ownerWorkspace) return Response.json({ message: "Only the workspace owner can edit member profiles." }, { status: 403 });

  const { error: profileError } = await supabase.rpc("update_workspace_member_profile", {
    target_workspace_id: parsed.data.workspaceId,
    member_user_id: parsed.data.userId,
    new_member_name: parsed.data.name,
    new_contact_number: parsed.data.contact,
  });
  if (profileError) return Response.json({ message: profileError.message.replace(/^.*?ERROR:\s*/i, "").trim() || "The member profile could not be updated." }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: authUserData, error: authUserError } = await admin.auth.admin.getUserById(parsed.data.userId);
  if (authUserError || !authUserData.user) {
    return Response.json({ message: "The member profile was saved, but the current authentication record could not be read." }, { status: 502 });
  }
  if (parsed.data.email.toLowerCase() !== authUserData.user.email?.toLowerCase()) {
    const { error: emailError } = await admin.auth.admin.updateUserById(parsed.data.userId, { email: parsed.data.email });
    if (emailError) return Response.json({ message: emailError.message || "The member email could not be updated." }, { status: 400 });
  }

  return Response.json({ message: "Member profile updated securely." });
}

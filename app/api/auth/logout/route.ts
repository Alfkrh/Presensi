import { cookieHeader } from "@/lib/auth";
import { ok, withApi } from "@/lib/http";

export async function POST() {
  return withApi(async () =>
    ok({ ok: true }, { headers: { "Set-Cookie": cookieHeader("", 0) } }),
  );
}

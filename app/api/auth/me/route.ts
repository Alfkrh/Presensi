import { authenticateJwt } from "@/lib/auth";
import { ok, withApi } from "@/lib/http";

export async function GET(request: Request) {
  return withApi(async () => {
    const user = await authenticateJwt(request);
    return ok({ user });
  });
}

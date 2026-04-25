import { cookies } from "next/headers";
import { NextRequest } from "next/server";

import { readAccessToken } from "@/lib/access";

export async function getServerAccessEmail() {
  const cookieStore = await cookies();
  const token = cookieStore.get("akhm_access")?.value;
  return readAccessToken(token);
}

export function getRequestAccessEmail(request: NextRequest) {
  const token = request.cookies.get("akhm_access")?.value;
  return readAccessToken(token);
}

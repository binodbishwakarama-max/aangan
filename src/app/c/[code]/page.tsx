import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CourtyardShell } from "@/components/courtyard/CourtyardShell";
import { getServerEnv } from "@/lib/env";
import { JUDGE_COOKIE_NAME, verifyJudgeCookie } from "@/lib/quota/judge-cookie";
import { getStorage } from "@/lib/store";
import { createSeedCourtyard } from "@/lib/store/seed";
import type { QuotaStatus } from "@/types/telemetry";

export const dynamic = "force-dynamic";

export default async function CourtyardPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  if (!code || code.length < 4 || code.length > 32) {
    redirect("/api/session/bootstrap");
  }

  const storage = getStorage();
  let courtyard = await storage.getCourtyard(code);
  if (!courtyard) {
    courtyard = createSeedCourtyard(code);
    await storage.saveCourtyard(courtyard);
  }

  const cookieStore = await cookies();
  const env = getServerEnv();
  const judgeBypassActive = verifyJudgeCookie(
    cookieStore.get(JUDGE_COOKIE_NAME)?.value,
    env.judgeBypassToken,
  );
  const utcDay = new Date().toISOString().slice(0, 10);
  const dailyUsed = await storage.getCounter(`quota:daily:${utcDay}`);
  const remaining = Math.max(0, env.dailyLiveCallLimit - dailyUsed);
  const initialQuota: QuotaStatus = {
    mode:
      !judgeBypassActive && dailyUsed >= env.dailyLiveCallLimit
        ? "cached_showcase"
        : "live",
    judgeBypassActive,
    dailyUsed,
    dailyLimit: env.dailyLiveCallLimit,
    remaining,
  };

  return (
    <CourtyardShell
      code={code}
      initialCourtyard={courtyard}
      initialQuota={initialQuota}
    />
  );
}

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COURTYARD_COOKIE_NAME } from "@/lib/quota/judge-cookie";
import { getStorage } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const cookieStore = await cookies();
  const existingCode = cookieStore.get(COURTYARD_COOKIE_NAME)?.value;

  if (existingCode) {
    const courtyard = await getStorage().getCourtyard(existingCode);
    if (courtyard) {
      redirect(`/c/${existingCode}`);
    }
  }

  redirect("/api/session/bootstrap");
}

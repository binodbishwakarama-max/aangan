import Link from "next/link";
import { GharShell } from "@/components/ghar/GharShell";
import { getStorage } from "@/lib/store";
import { createSeedCourtyard } from "@/lib/store/seed";

export const dynamic = "force-dynamic";

export default async function GharLinkPage({
  params,
}: {
  params: Promise<{ code: string; memberSlug: string }>;
}) {
  const { code, memberSlug } = await params;
  const storage = getStorage();
  let courtyard = await storage.getCourtyard(code);
  if (!courtyard) {
    courtyard = createSeedCourtyard(code);
    await storage.saveCourtyard(courtyard);
  }

  const member = courtyard.members.find((m) => m.slug === memberSlug);
  if (!member) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-[#1A2238]">
          Aangan · आँगन
        </h1>
        <p className="mt-3 text-base text-[#464E63]">
          This family link could not be found. Please ask your family to share a
          fresh Ghar Link.
        </p>
        <Link
          href={`/c/${code}`}
          className="mt-6 rounded-xl bg-[#B84326] px-5 py-3 text-sm font-semibold text-[#FFFDF8]"
        >
          Open Courtyard
        </Link>
      </main>
    );
  }

  return (
    <GharShell
      code={code}
      courtyardName={courtyard.name}
      ownerName={courtyard.ownerName}
      ownerPhone={courtyard.ownerPhone}
      member={member}
    />
  );
}

import Link from "next/link";
import { PublicPostcardPlayer } from "@/components/postcard/PublicPostcardPlayer";
import { getStorage } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function PublicPostcardPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const postcard = await getStorage().getPostcard(token);

  if (!postcard) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center p-6 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-[#1A2238]">
          Aangan · स्मृति पत्र
        </h1>
        <p className="mt-3 text-sm text-[#464E63]">
          This Living Heirloom Postcard has expired or does not exist.
        </p>
        <Link
          href="/"
          className="mt-6 rounded-xl bg-[#B84326] px-5 py-3 text-sm font-semibold text-[#FFFDF8]"
        >
          Start Your Family Courtyard →
        </Link>
      </main>
    );
  }

  return <PublicPostcardPlayer postcard={postcard} />;
}

import { isNandanAuthorized } from "@/lib/auth/nandanAuth";
import { getNandanPrivateBreakdown } from "@/lib/storage";
import { NandanDashboard } from "@/components/NandanDashboard";

export const dynamic = "force-dynamic";
export const preferredRegion = "bom1";

export default async function NandanPrivatePage({
  searchParams,
}: {
  searchParams: Promise<{ key?: string; slug?: string }>;
}) {
  const { key, slug } = await searchParams;
  const authorized = await isNandanAuthorized(key);
  const initialData = authorized
    ? await getNandanPrivateBreakdown(slug)
    : null;

  return (
    <NandanDashboard
      initialData={initialData}
      initialKey={authorized && key ? key : undefined}
    />
  );
}

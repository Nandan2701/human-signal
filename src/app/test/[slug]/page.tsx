import { notFound } from "next/navigation";
import { getExperimentState } from "@/lib/storage";
import { PreferenceStudioApp } from "@/components/PreferenceStudioApp";

export const dynamic = "force-dynamic";

export default async function ExperimentBySlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const initialData = await getExperimentState(slug);

  if (!initialData) {
    notFound();
  }

  return <PreferenceStudioApp initialData={initialData} />;
}


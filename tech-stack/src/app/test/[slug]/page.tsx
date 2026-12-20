import { notFound } from "next/navigation";
import { EXPERIMENTS } from "@/config/experiments";
import { getStaticExperimentShell } from "@/lib/storage";
import { PreferenceStudioApp } from "@/components/PreferenceStudioApp";

export const dynamic = "force-static";

export function generateStaticParams() {
  return EXPERIMENTS.map((exp) => ({ slug: exp.slug }));
}

export default async function ExperimentBySlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const initialData = getStaticExperimentShell(slug);

  if (!initialData) {
    notFound();
  }

  return <PreferenceStudioApp initialData={initialData} />;
}

import PublishedStrategy from "../../../components/PublishedStrategy";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <PublishedStrategy id={(await params).id} />;
}

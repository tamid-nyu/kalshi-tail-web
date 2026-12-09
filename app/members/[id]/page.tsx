import MemberPage from "../../../components/MemberPage";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <MemberPage id={(await params).id} />;
}

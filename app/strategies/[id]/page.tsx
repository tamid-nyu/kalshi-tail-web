import StrategyEditor from "../../../components/StrategyEditor";
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <StrategyEditor id={(await params).id} />;
}

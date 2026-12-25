import BatchDetail from '@/components/batches/BatchDetail'

export default function Page({ params }: { params: { id: string } }) { return <BatchDetail role="INSTRUCTOR" id={Number(params.id)} /> }

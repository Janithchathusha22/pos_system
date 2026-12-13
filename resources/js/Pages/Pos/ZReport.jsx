import { Head, usePage } from '@inertiajs/react';
import { Button, Card, PageHeader } from '../../Components/ui';
import { useT } from '../../lib/i18n';
import { ReportLines } from './Shift';

export default function ZReport({ shift, report }) {
    const { t } = useT();
    const { tenant } = usePage().props;

    return (
        <>
            <Head title={t('Z report')} />
            <PageHeader
                title={`${t('Z report')} #${shift.id}`}
                subtitle={`${shift.user?.name} · ${new Date(shift.opened_at).toLocaleString('en-GB')} → ${shift.closed_at ? new Date(shift.closed_at).toLocaleString('en-GB') : t('open')}`}
                actions={
                    <>
                        <Button variant="secondary" href="/pos/shift">
                            ← {t('Shift')}
                        </Button>
                        <Button variant="secondary" onClick={() => window.print()}>
                            {t('Print')}
                        </Button>
                    </>
                }
            />
            <Card className="print-area max-w-lg">
                <div className="mb-2 text-center font-semibold">{tenant?.name}</div>
                <ReportLines report={report} currency={tenant?.currency} t={t} />
            </Card>
        </>
    );
}

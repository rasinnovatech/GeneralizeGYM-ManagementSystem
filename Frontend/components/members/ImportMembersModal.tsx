'use client';

import { useRef, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Badge, LoadingButton, Modal } from '@/components/ui/SharedComponents';
import { useToast } from '@/components/ui/Toast';
import { gymAPI, getErrorMessage, type MemberImportResult } from '@/lib/api';
import { downloadBlob, formatDate, formatPKR, formatPhone } from '@/lib/format';

type Props = {
    isOpen: boolean;
    onClose: () => void;
    /** Called after members were saved, so the list can reload. */
    onImported: () => void;
};

/** Pick an .xlsx file, see what would happen, then confirm. Nothing is saved before the confirm. */
export function ImportMembersModal({ isOpen, onClose, onImported }: Props) {
    const toast = useToast();
    const fileInput = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [result, setResult] = useState<MemberImportResult | null>(null);
    const [error, setError] = useState('');
    const [checking, setChecking] = useState(false);
    const [saving, setSaving] = useState(false);

    const reset = () => {
        setFile(null); setResult(null); setError('');
        if (fileInput.current) fileInput.current.value = '';
    };
    const close = () => { reset(); onClose(); };

    const downloadTemplate = async () => {
        try { downloadBlob('members-template.xlsx', await gymAPI.importTemplate()); }
        catch (err) { toast.error('Could not download the template', getErrorMessage(err)); }
    };

    const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const chosen = e.target.files?.[0];
        if (!chosen) return;
        setFile(chosen); setResult(null); setError(''); setChecking(true);
        try {
            setResult(await gymAPI.importMembers(chosen, false));
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setChecking(false);
        }
    };

    const confirm = async () => {
        if (!file) return;
        setSaving(true); setError('');
        try {
            const done = await gymAPI.importMembers(file, true);
            toast.success(
                `${done.imported} member${done.imported === 1 ? '' : 's'} imported`,
                done.skipped ? `${done.skipped} row${done.skipped === 1 ? ' was' : 's were'} skipped.` : undefined,
            );
            onImported();
            close();
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={close} title="Import members" description="Add many members at once from an Excel file." size="lg">
            <div className="space-y-5">
                <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-white">1. Get the template</h4>
                    <p className="text-sm text-zinc-400">
                        Fill it in Excel, one member per row. Name, Phone and Monthly fee are required. Set Next due date to when the member pays next.
                    </p>
                    <LoadingButton variant="secondary" icon={Download} type="button" onClick={downloadTemplate}>Download template</LoadingButton>
                </section>

                <section className="space-y-2">
                    <h4 className="text-sm font-semibold text-white">2. Upload the file</h4>
                    <div className="flex flex-wrap items-center gap-3">
                        <input
                            ref={fileInput}
                            id="import-file"
                            type="file"
                            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                            className="sr-only"
                            onChange={pick}
                        />
                        <label
                            htmlFor="import-file"
                            className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
                        >
                            <FileSpreadsheet size={16} /> {file ? 'Choose another file' : 'Choose .xlsx file'}
                        </label>
                        {file && <span className="min-w-0 truncate text-sm text-zinc-300">{file.name}</span>}
                    </div>
                </section>

                {checking && <p className="text-sm text-zinc-400" role="status">Checking the file...</p>}

                {error && (
                    <div role="alert" className="rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-400">{error}</div>
                )}

                {result && (
                    <section className="space-y-4" aria-label="Check result">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge variant="success">{result.ready} ready to import</Badge>
                            <Badge variant={result.skipped ? 'warning' : 'default'}>{result.skipped} will be skipped</Badge>
                            <span className="text-xs text-zinc-500">{result.totalRows} rows in the file</span>
                        </div>

                        {result.sample.length > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-xs text-zinc-500">First rows that will be added</p>
                                <ul className="divide-y divide-zinc-700/60 rounded-xl border border-zinc-700">
                                    {result.sample.map(r => (
                                        <li key={r.row} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-3 py-2 text-sm">
                                            <span className="text-white">
                                                <span className="mr-2 text-xs tabular-nums text-zinc-500">Row {r.row}</span>{r.name}
                                            </span>
                                            <span className="tabular-nums text-zinc-400">
                                                {formatPhone(r.phone)} · {formatPKR(r.monthlyFee)} · due {formatDate(r.nextDueDate)}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {result.problems.length > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-xs text-amber-400">Skipped rows. Fix them in the file and import again.</p>
                                <ul className="max-h-56 divide-y divide-zinc-700/60 overflow-y-auto rounded-xl border border-amber-500/30">
                                    {result.problems.map(p => (
                                        <li key={p.row} className="px-3 py-2 text-sm">
                                            <div className="text-white">
                                                <span className="mr-2 text-xs tabular-nums text-zinc-500">Row {p.row}</span>{p.name}
                                            </div>
                                            <div className="text-amber-300/90">{p.reason}</div>
                                        </li>
                                    ))}
                                </ul>
                                {result.problemsTruncated && (
                                    <p className="text-xs text-zinc-500">Only the first {result.problems.length} problems are shown.</p>
                                )}
                            </div>
                        )}

                        <p className="text-xs text-zinc-500">
                            Imported members have no payment history and cannot sign in to the member portal until you set a password for them.
                        </p>
                    </section>
                )}

                {/* Stays in view while the checked rows scroll, so the confirm button is never hidden. */}
                <div className="sticky -bottom-6 -mx-6 -mb-6 flex justify-end rounded-b-2xl gap-3 border-t border-zinc-700/60 bg-zinc-800 px-6 py-4">
                    <LoadingButton type="button" variant="secondary" onClick={close}>Cancel</LoadingButton>
                    <LoadingButton type="button" loading={saving} disabled={!result || result.ready === 0 || checking} onClick={confirm}>
                        {result && result.ready > 0 ? `Import ${result.ready} member${result.ready === 1 ? '' : 's'}` : 'Import'}
                    </LoadingButton>
                </div>
            </div>
        </Modal>
    );
}

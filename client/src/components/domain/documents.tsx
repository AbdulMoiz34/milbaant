import { FileText, FileUp, Trash2 } from 'lucide-react';
import { useId, useState } from 'react';
import { DOCUMENT_TYPE_LABEL, type DocumentDTO, type DocumentType } from '@milbaant/shared';
import { IconButton } from '@/components/ui/button';
import { ListSkeleton, QueryView } from '@/components/ui/display';
import { Field, FieldError, Select } from '@/components/ui/form';
import { ConfirmButton } from '@/components/ui/overlay';
import { useDeleteDocument, useMyDocuments, useUploadDocument } from '@/features/organisations';
import { useMeta } from '@/features/meta';
import { errorMessage, mediaUrl } from '@/lib/api';
import { formatBytes, formatDate } from '@/lib/format';

export function DocumentList({ documents, onDelete }: { documents: DocumentDTO[]; onDelete?: (id: string) => Promise<unknown> }) {
  return (
    <ul className="divide-y divide-line rounded-md border border-line">
      {documents.map((d) => (
        <li key={d.id} className="flex items-center gap-3 px-4 py-2.5">
          <FileText className="size-5 shrink-0 text-brand-600" aria-hidden />
          <div className="min-w-0 flex-1">
            <a href={mediaUrl(d.url)} target="_blank" rel="noreferrer" className="block truncate font-semibold text-brand-800 underline-offset-4 hover:underline">
              {DOCUMENT_TYPE_LABEL[d.type]}
            </a>
            <p className="truncate text-xs text-ink-500">
              {d.fileName}, {formatBytes(d.sizeBytes)}, added {formatDate(d.createdAt)}
            </p>
          </div>
          {onDelete && (
            <ConfirmButton
              trigger={
                <IconButton label={`Remove ${DOCUMENT_TYPE_LABEL[d.type]}`}>
                  <Trash2 aria-hidden />
                </IconButton>
              }
              title="Remove this document?"
              description="Admins can no longer use it to verify you."
              action="Remove"
              variant="danger"
              onConfirm={() => onDelete(d.id)}
            />
          )}
        </li>
      ))}
    </ul>
  );
}

/** Upload and manage your own verification papers. */
export function MyDocuments({ types }: { types: DocumentType[] }) {
  const documents = useMyDocuments();
  const upload = useUploadDocument();
  const remove = useDeleteDocument();
  const meta = useMeta();
  const inputId = useId();
  const [type, setType] = useState<DocumentType>(types[0]!);
  const [problem, setProblem] = useState<string | null>(null);
  const maxMb = meta.data?.limits.maxUploadMb ?? 8;
  const send = (file: File | undefined) => {
    if (!file) return;
    setProblem(null);
    if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setProblem('Choose a PDF, JPG, PNG or WebP file.');
    if (file.size > maxMb * 1_048_576) return setProblem(`This file is larger than ${maxMb} MB.`);
    upload.mutate({ file, type }, { onError: (e) => setProblem(errorMessage(e)) });
  };
  return (
    <div className="grid gap-4">
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto]">
        <Field label="Type of document">
          <Select value={type} onChange={(e) => setType(e.target.value as DocumentType)}>
            {types.map((t) => (
              <option key={t} value={t}>
                {DOCUMENT_TYPE_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <label htmlFor={inputId} aria-disabled={upload.isPending} className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md bg-brand-800 px-4 font-semibold text-white hover:bg-brand-900 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-500 aria-disabled:pointer-events-none aria-disabled:opacity-55">
          <FileUp className="size-5" aria-hidden /> {upload.isPending ? 'Uploading' : 'Choose file'}
          <input
            id={inputId}
            type="file"
            className="sr-only"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => {
              send(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      {problem && <FieldError>{problem}</FieldError>}
      <p className="text-sm text-ink-500">PDF or photo, up to {maxMb} MB. Only you and the people who verify you can open it.</p>
      <QueryView query={documents} skeleton={<ListSkeleton rows={2} className="h-14" />}>
        {(list) => (list.length ? <DocumentList documents={list} onDelete={(id) => remove.mutateAsync(id)} /> : <p className="text-ink-700">No documents yet.</p>)}
      </QueryView>
    </div>
  );
}

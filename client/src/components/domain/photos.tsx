import { Camera, ImageOff, LoaderCircle, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import type { ImageDTO } from '@milbaant/shared';
import { FieldError } from '@/components/ui/form';
import { Dialog } from '@/components/ui/overlay';
import { deleteLoosePhoto, uploadDonationPhotos } from '@/features/donations';
import { errorMessage, mediaUrl } from '@/lib/api';
import { cn } from '@/lib/cn';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export function checkPhotos(files: File[], room: number, maxMb: number): { ok: File[]; problem: string | null } {
  const ok: File[] = [];
  let problem: string | null = null;
  for (const f of files) {
    if (!TYPES.includes(f.type)) problem = `“${f.name}” is not a JPG, PNG or WebP photo.`;
    else if (f.size > maxMb * 1_048_576) problem = `“${f.name}” is larger than ${maxMb} MB.`;
    else if (ok.length >= room) problem = room > 0 ? `You can add ${room} more ${room === 1 ? 'photo' : 'photos'}.` : 'You have added the maximum number of photos.';
    else ok.push(f);
  }
  return { ok, problem };
}

export interface PhotoItem {
  key: string;
  preview: string;
  file?: File;
  /** Set once the server has stored the photo. */
  image?: ImageDTO;
  failed?: string;
}

/** Shows each photo at once, uploads it in the background, and offers a retry if that fails. */
export function PhotoPicker({ value, onChange, max, maxMb }: { value: PhotoItem[]; onChange: (update: (items: PhotoItem[]) => PhotoItem[]) => void; max: number; maxMb: number }) {
  const inputId = useId();
  const [problem, setProblem] = useState<string | null>(null);
  const upload = (item: PhotoItem) => {
    onChange((list) => list.map((p) => (p.key === item.key ? { key: p.key, preview: p.preview, ...(p.file ? { file: p.file } : {}) } : p)));
    uploadDonationPhotos([item.file!])
      .then(([image]) => onChange((list) => list.map((p) => (p.key === item.key ? { ...p, image: image! } : p))))
      .catch((e: unknown) => onChange((list) => list.map((p) => (p.key === item.key ? { ...p, failed: errorMessage(e) } : p))));
  };
  const add = (files: File[]) => {
    const checked = checkPhotos(files, max - value.length, maxMb);
    setProblem(checked.problem);
    const items = checked.ok.map((file): PhotoItem => ({ key: crypto.randomUUID(), preview: URL.createObjectURL(file), file }));
    if (!items.length) return;
    onChange((list) => [...list, ...items]);
    items.forEach(upload);
  };
  const remove = (item: PhotoItem) => {
    onChange((list) => list.filter((p) => p.key !== item.key));
    if (item.file) URL.revokeObjectURL(item.preview);
    if (item.image && item.file) deleteLoosePhoto(item.image.id).catch(() => undefined);
  };
  return (
    <div className="grid gap-2">
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {value.map((p, i) => (
          <li key={p.key} className="relative aspect-4/3 overflow-hidden rounded-md border border-line bg-sunken">
            <img src={p.preview} alt={`Selected item ${i + 1}`} className={cn('size-full object-cover', !p.image && 'opacity-55')} />
            {!p.image && !p.failed && (
              <span role="status" className="absolute inset-0 grid place-items-center">
                <LoaderCircle className="size-6 animate-spin text-brand-800" aria-hidden />
                <span className="sr-only">Uploading</span>
              </span>
            )}
            {p.failed && (
              <button type="button" onClick={() => upload(p)} title={p.failed} className="absolute inset-0 grid place-content-center justify-items-center gap-1 bg-danger-50/90 p-2 text-center text-xs font-semibold text-danger-700">
                <RotateCcw className="size-5" aria-hidden /> Upload failed. Try again
              </button>
            )}
            <button type="button" onClick={() => remove(p)} aria-label={`Remove photo ${i + 1}`} className="absolute top-1.5 right-1.5 grid size-9 place-items-center rounded-md bg-brand-950/75 text-white hover:bg-brand-950">
              <Trash2 className="size-4" aria-hidden />
            </button>
          </li>
        ))}
        {value.length < max && (
          <li>
            <label htmlFor={inputId} className="grid aspect-4/3 h-full w-full cursor-pointer place-content-center justify-items-center gap-1 rounded-md border-2 border-dashed border-line-strong bg-surface p-2 text-center text-sm font-semibold text-brand-800 transition-colors hover:border-brand-600 hover:bg-brand-50 has-focus-visible:outline-3 has-focus-visible:outline-accent-500">
              <Camera className="size-6" aria-hidden /> Add photos
              <input
                id={inputId}
                type="file"
                accept={TYPES.join(',')}
                multiple
                className="sr-only"
                onChange={(e) => {
                  add(Array.from(e.target.files ?? []));
                  e.target.value = '';
                }}
              />
            </label>
          </li>
        )}
      </ul>
      {problem && <FieldError>{problem}</FieldError>}
      <p className="text-sm text-ink-500">
        Up to {max} photos, {maxMb} MB each. Show the food, the packaging and how much there is.
      </p>
    </div>
  );
}

/** A photo that has not been uploaded yet. */
function LocalPhoto({ file, alt }: { file: File; alt: string }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (image.current) image.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return <img ref={image} alt={alt} className="size-full object-cover" />;
}

/** Proof photos stay on the phone until the step is confirmed. */
export function ProofPicker({ files, onChange, maxMb, label }: { files: File[]; onChange: (files: File[]) => void; maxMb: number; label: string }) {
  const inputId = useId();
  const [problem, setProblem] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2.5">
        {files.map((file, i) => (
          <div key={`${file.name}-${file.lastModified}-${file.size}`} className="relative size-24 overflow-hidden rounded-md border border-line">
            <LocalPhoto file={file} alt={`Photo ${i + 1}`} />
            <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => onChange(files.filter((_, n) => n !== i))} className="absolute top-1 right-1 grid size-8 place-items-center rounded-md bg-brand-950/75 text-white">
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        ))}
        {files.length < 3 && (
          <label htmlFor={inputId} className="grid h-24 min-w-40 flex-1 cursor-pointer place-content-center justify-items-center gap-1 rounded-md border-2 border-dashed border-brand-600 bg-surface px-3 text-center font-semibold text-brand-800 hover:bg-brand-50 has-focus-visible:outline-3 has-focus-visible:outline-accent-500">
            <Camera className="size-6" aria-hidden />
            {files.length ? 'Add another photo' : label}
            <input
              id={inputId}
              type="file"
              accept={TYPES.join(',')}
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                const checked = checkPhotos(Array.from(e.target.files ?? []), 3 - files.length, maxMb);
                setProblem(checked.problem);
                if (checked.ok.length) onChange([...files, ...checked.ok]);
                e.target.value = '';
              }}
            />
          </label>
        )}
      </div>
      {problem && <FieldError>{problem}</FieldError>}
    </div>
  );
}

export function Photo({ image, alt, className }: { image: ImageDTO; alt: string; className?: string }) {
  const [broken, setBroken] = useState(false);
  if (broken) {
    return (
      <span role="img" aria-label={`${alt} (photo unavailable)`} className={cn('grid place-items-center bg-sunken text-ink-400', className)}>
        <ImageOff className="size-6" aria-hidden />
      </span>
    );
  }
  return <img src={mediaUrl(image.url)} alt={alt} loading="lazy" decoding="async" onError={() => setBroken(true)} className={cn('object-cover', className)} />;
}

export function Gallery({ images, alt }: { images: ImageDTO[]; alt: string }) {
  const [index, setIndex] = useState<number | null>(null);
  if (!images.length) return null;
  const [cover, ...rest] = images;
  return (
    <>
      <div className={cn('grid gap-2', rest.length > 0 && 'sm:grid-cols-[3fr_1fr]')}>
        <button type="button" onClick={() => setIndex(0)} aria-label={`Open photo 1 of ${images.length}`} className="overflow-hidden rounded-lg">
          <Photo image={cover!} alt={alt} className="aspect-16/10 w-full" />
        </button>
        {rest.length > 0 && (
          <div className="grid grid-cols-3 content-start gap-2 sm:grid-cols-1">
            {rest.slice(0, 3).map((image, i) => (
              <button key={image.id} type="button" onClick={() => setIndex(i + 1)} aria-label={`Open photo ${i + 2} of ${images.length}`} className="relative overflow-hidden rounded-md">
                <Photo image={image} alt={alt} className="aspect-4/3 w-full" />
                {i === 2 && rest.length > 3 && <span className="absolute inset-0 grid place-items-center bg-brand-950/60 text-lg font-bold text-white">+{rest.length - 3}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
      <Dialog open={index !== null} onOpenChange={(o) => !o && setIndex(null)} title={alt} wide {...(images.length > 1 && index !== null ? { description: `Photo ${index + 1} of ${images.length}` } : {})}>
        {index !== null && (
          <div className="grid gap-3">
            <Photo key={images[index]!.id} image={images[index]!} alt={alt} className="max-h-[62dvh] w-full rounded-md bg-sunken !object-contain" />
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {images.map((image, i) => (
                  <button key={image.id} type="button" aria-label={`Show photo ${i + 1}`} aria-pressed={i === index} onClick={() => setIndex(i)} className="shrink-0 rounded-md aria-pressed:ring-3 aria-pressed:ring-accent-500">
                    <Photo image={image} alt="" className="h-14 w-20 rounded-md" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}

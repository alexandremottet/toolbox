import { AUTO_LOGO_SOURCE, type LogoChoice } from '@toolbox/comptes-core';
import { googleImagesUrl, searchLogos, type LogoCandidate, type LogoSearchConfig } from '@toolbox/merchant-lookup';
import { ExternalLink, ImagePlus, Link2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../../shared/i18n';
import { logoFromBlob, logoFromUrl } from './images';
import { Modal } from '../../shared/ui/Modal';

interface Props {
  name: string;
  domain?: string;
  current?: LogoChoice;
  searchConfig: LogoSearchConfig;
  onPick: (logo: LogoChoice | null) => void;
  onDomain: (domain: string | null) => void;
  onClose: () => void;
}

const imageFrom = (items: DataTransferItemList | FileList | undefined | null) =>
  [...(items ?? [])]
    .map((i) => (i instanceof File ? i : i.kind === 'file' ? i.getAsFile() : null))
    .find((f) => f?.type.startsWith('image/'));

/** Pick a logo among strategy results, a pasted/dropped/uploaded image or an image URL. */
export function LogoPicker({ name, domain, current, searchConfig, onPick, onDomain, onClose }: Props) {
  const { t } = useI18n();
  const [candidates, setCandidates] = useState<LogoCandidate[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState('');
  const [domainDraft, setDomainDraft] = useState(domain ?? '');
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    void searchLogos({ name, domain }, (u) => fetch(u, { referrerPolicy: 'no-referrer' }), searchConfig).then(
      (r) => live && setCandidates(r.candidates),
    );
    return () => {
      live = false;
    };
  }, [name, domain, searchConfig]);

  const choose = async (make: () => Promise<LogoChoice>) => {
    setBusy(true);
    try {
      onPick(await make());
      onClose();
    } finally {
      setBusy(false);
    }
  };
  const fromBlob = (f?: File | null) => f && void choose(() => logoFromBlob(f, 'manual'));

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => fromBlob(imageFrom(e.clipboardData?.items));
    addEventListener('paste', onPaste);
    return () => removeEventListener('paste', onPaste);
  });

  return (
    <Modal title={t('logo.title', { name })} onClose={onClose} wide>
      <div
        className="grid gap-4"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const file = imageFrom(e.dataTransfer.files);
          if (file) fromBlob(file);
          else {
            const dropped = e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
            if (/^https?:\/\//.test(dropped)) void choose(() => logoFromUrl(dropped, 'manual'));
          }
        }}
      >
        <div className="grid grid-cols-5 gap-2">
          {candidates === null && <p className="col-span-5 text-sm text-slate-500">{t('logo.searching')}</p>}
          {candidates?.length === 0 && <p className="col-span-5 text-sm text-slate-500">{t('logo.none')}</p>}
          {candidates?.map((c) => (
            <button
              key={c.url}
              disabled={busy}
              title={`${c.title} · ${c.source}`}
              onClick={() =>
                void choose(async () => (c.embeddable ? logoFromUrl(c.url, c.source) : { kind: 'url', value: c.url, source: c.source }))
              }
              className="glass-subtle flex aspect-square cursor-pointer items-center justify-center p-2 transition hover:ring-2 hover:ring-violet-400"
            >
              <img src={c.url} alt={c.title} referrerPolicy="no-referrer" className="max-h-full max-w-full object-contain" />
            </button>
          ))}
        </div>

        <div className="glass-subtle flex flex-wrap items-center gap-2 border-2 border-dashed p-3 text-sm text-slate-500">
          <ImagePlus className="h-4 w-4" />
          <span className="flex-1">{t('logo.paste')}</span>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            {t('logo.upload')}
          </button>
          <a className="btn" href={googleImagesUrl(name)} target="_blank" rel="noreferrer noopener">
            <ExternalLink className="h-4 w-4" /> {t('logo.google')}
          </a>
          <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => fromBlob(e.target.files?.[0])} />
        </div>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (url) void choose(() => logoFromUrl(url, 'manual'));
          }}
        >
          <Link2 className="mt-1.5 h-4 w-4 text-slate-400" />
          <input className="field flex-1" placeholder={t('logo.url')} value={url} onChange={(e) => setUrl(e.target.value)} />
          <button className="btn" type="submit" disabled={!url || busy}>
            {t('action.save')}
          </button>
        </form>

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            onDomain(domainDraft || null);
            onClose();
          }}
        >
          <input
            className="field flex-1"
            placeholder={`${t('logo.domain')} (brand.com)`}
            value={domainDraft}
            onChange={(e) => setDomainDraft(e.target.value)}
          />
          <button className="btn" type="submit">
            {t('action.save')}
          </button>
        </form>

        {current && current.source !== AUTO_LOGO_SOURCE && (
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <img src={current.value} alt="" className="h-8 w-8 rounded-lg object-contain" referrerPolicy="no-referrer" />
            {current.kind === 'url' ? t('logo.linked') : current.source}
            <button
              className="btn ml-auto"
              onClick={() => {
                onPick(null);
                onClose();
              }}
            >
              {t('logo.reset')}
            </button>
          </div>
        )}
      </div>
    </Modal>
  );
}

import {
  Copy,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Maximize2,
  ShieldCheck,
  X
} from 'lucide-react';
import type { FichierPrevisualisable, PreviewKind } from '../types/workspace';
import { formatFileSize } from '../utils/filePreview';

interface DocumentPreviewStudioProps {
  file: FichierPrevisualisable;
  kind: PreviewKind;
  senderName?: string;
  onExpandModal: () => void;
  onCopyText?: (text: string) => void;
  onCloseStudio: () => void;
}

export function DocumentPreviewStudio({
  file,
  kind,
  senderName,
  onExpandModal,
  onCopyText,
  onCloseStudio
}: DocumentPreviewStudioProps) {
  return (
    <aside className="ws-preview-studio" aria-label={`Aperçu de ${file.name}`}>
      <header className="ws-preview-studio-head">
        <div className="ws-preview-studio-title">
          <span className="ws-preview-studio-icon" aria-hidden="true">
            {kind === 'image' ? <ImageIcon className="w-5 h-5" /> : <FileText className="w-5 h-5" />}
          </span>
          <div className="ws-preview-studio-meta">
            <strong>{file.name}</strong>
            <span>
              {kind === 'pdf'
                ? 'Document PDF'
                : kind === 'image'
                  ? 'Image'
                  : kind === 'text'
                    ? 'Texte / Données'
                    : 'Document'}
              {' · '}
              {formatFileSize(file.sizeBytes)}
              {senderName ? ` · De ${senderName}` : ''}
            </span>
          </div>
        </div>

        <div className="ws-preview-studio-actions">
          <button
            type="button"
            className="ws-inline-btn"
            onClick={onExpandModal}
            title="Agrandir en plein écran"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Plein écran</span>
          </button>
          <a
            href={file.url}
            download={file.name}
            className="ws-inline-btn"
            title="Télécharger le document"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Télécharger</span>
          </a>
          <button
            type="button"
            className="ws-preview-studio-close"
            onClick={onCloseStudio}
            aria-label="Fermer l’aperçu latéral"
            title="Revenir au panneau d’information"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="ws-preview-studio-stage">
        {kind === 'image' && (
          <button
            type="button"
            className="ws-studio-image-btn"
            onClick={onExpandModal}
            title="Cliquer pour agrandir en plein écran"
          >
            <img src={file.dataUrl || file.url} alt={file.name} />
          </button>
        )}

        {kind === 'pdf' && (
          <object
            data={file.url}
            type="application/pdf"
            className="ws-studio-pdf-frame"
            aria-label={`Lecteur PDF de ${file.name}`}
          >
            <embed src={file.url} type="application/pdf" className="ws-studio-pdf-frame" />
            <div className="ws-preview-fallback">
              <FileText className="w-10 h-10" aria-hidden="true" />
              <strong>Aperçu PDF intégré indisponible</strong>
              <p>Ouvrez le document déchiffré dans un onglet ou téléchargez-le.</p>
              <a
                className="secondary-action-button"
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalLink className="w-4 h-4" aria-hidden="true" />
                <span>Ouvrir le PDF</span>
              </a>
            </div>
          </object>
        )}

        {kind === 'text' && (
          <div className="ws-studio-text-wrap">
            {onCopyText && file.textContent && (
              <div className="ws-studio-text-toolbar">
                <span>Aperçu texte brut</span>
                <button
                  type="button"
                  className="ws-inline-btn"
                  onClick={() => onCopyText(file.textContent ?? '')}
                >
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copier le texte</span>
                </button>
              </div>
            )}
            <pre className="ws-studio-text-pre">
              {(file.textContent ?? '').slice(0, 18000)}
            </pre>
          </div>
        )}

        {kind === 'document' && (
          <div className="ws-preview-fallback">
            <FileText className="w-12 h-12" aria-hidden="true" />
            <strong>{file.name}</strong>
            <p>
              Document bureautique déchiffré et vérifié ({formatFileSize(file.sizeBytes)}).
              Téléchargez-le pour l’ouvrir avec votre éditeur habituel.
            </p>
            <a className="ws-cta-capsule is-compact" href={file.url} download={file.name}>
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>Télécharger le fichier</span>
            </a>
          </div>
        )}
      </div>

      <footer className="ws-preview-studio-footer">
        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
        <span>Déchiffré et authentifié localement sur votre appareil</span>
      </footer>
    </aside>
  );
}

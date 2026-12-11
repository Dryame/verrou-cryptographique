import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  Check,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  UploadCloud,
  User,
  UserPlus,
  X
} from 'lucide-react';
import { lireCarteContact, type CarteContact } from '../crypto/cryptoService';
import { verifierIdentiteActive } from '../crypto/recoveryRegistry';
import { extractCardFromScannedPayload } from '../utils/magicLinks';
import { UnifiedShareBar } from './BrandChrome';

interface MyContactQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  displayName: string;
  sasCode: string;
  publicCard: string;
  inviteUrl: string;
  copied: boolean;
  onCopy: (text: string) => void;
  onShareWhatsApp: (text: string) => void;
  onShareGmail: (text: string, subject: string) => void;
}

export function MyContactQrModal({
  isOpen,
  onClose,
  displayName,
  sasCode,
  publicCard,
  inviteUrl,
  copied,
  onCopy,
  onShareWhatsApp,
  onShareGmail
}: MyContactQrModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [qrError, setQrError] = useState('');

  useEffect(() => {
    if (!isOpen || !inviteUrl) return;
    let cancelled = false;
    QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#06321b',
        light: '#ffffff'
      }
    })
      .then(url => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError('Impossible de générer le QR Code sur cet appareil.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, inviteUrl]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fl-modal-backdrop" onClick={onClose}>
      <section
        className="fl-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="my-qr-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="fl-modal-head">
          <div className="fl-modal-title-group">
            <span className="fl-modal-badge" aria-hidden="true">
              <QrCode className="w-5 h-5" />
            </span>
            <div>
              <h2 id="my-qr-modal-title">Mon lien &amp; QR Code de contact</h2>
              <p>Partagez votre carte sans manipulation technique ({displayName}).</p>
            </div>
          </div>
          <button
            type="button"
            className="fl-modal-close"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="fl-modal-body">
          <div className="fl-qr-stage">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`QR Code de contact FASOLOCK pour ${displayName}`}
                className="fl-qr-image"
              />
            ) : (
              <div className="fl-qr-placeholder">
                <QrCode className="w-10 h-10" aria-hidden="true" />
                <span>{qrError || 'Génération locale du QR Code…'}</span>
              </div>
            )}

            <div className="fl-sas-pill">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Code de vérification SAS : <strong>{sasCode}</strong></span>
            </div>
            <p className="fl-qr-caption">
              Votre correspondant scanne ce QR Code ou ouvre le lien ci-dessous. Comparez le code SAS à 20 chiffres de vive voix pour confirmer son identité.
            </p>
          </div>

          <UnifiedShareBar
            primaryUrl={inviteUrl}
            primaryLabel="Copier le lien"
            secondaryCopyText={publicCard}
            secondaryCopyLabel="Copier la carte"
            copied={copied}
            onCopy={onCopy}
            onWhatsApp={() =>
              onShareWhatsApp(
                `Ajoutez-moi sur FASOLOCK pour échanger en toute confidentialité :\n${inviteUrl}\n\nCode de vérification SAS : ${sasCode}`
              )
            }
            onGmail={() =>
              onShareGmail(
                `Bonjour,\n\nCliquez sur ce lien pour m'ajouter dans FASOLOCK :\n${inviteUrl}\n\nCode de vérification SAS à confirmer : ${sasCode}`,
                `Invitation FASOLOCK — ${displayName}`
              )
            }
          />
        </div>
      </section>
    </div>
  );
}

interface ScanContactQrModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCardDetected: (cardText: string) => void;
}

export function ScanContactQrModal({
  isOpen,
  onClose,
  onCardDetected
}: ScanContactQrModalProps) {
  if (!isOpen) return null;
  return <ScanContactQrDialog onClose={onClose} onCardDetected={onCardDetected} />;
}

function ScanContactQrDialog({
  onClose,
  onCardDetected
}: {
  onClose: () => void;
  onCardDetected: (cardText: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const [scanError, setScanError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);

  const stopCameraTracks = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = useCallback(() => {
    stopCameraTracks();
    setCameraActive(false);
  }, [stopCameraTracks]);

  const handlePayload = useCallback(
    (rawText: string) => {
      try {
        const cardText = extractCardFromScannedPayload(rawText);
        stopCamera();
        onCardDetected(cardText);
      } catch (error) {
        setScanError(error instanceof Error ? error.message : 'QR Code non reconnu.');
      }
    },
    [onCardDetected, stopCamera]
  );

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError('Caméra indisponible dans ce navigateur. Importez une image du QR Code ci-dessous.');
      return;
    }
    stopCamera();
    setScanError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stopCamera();
        return;
      }
      video.srcObject = stream;
      await video.play();
      setCameraActive(true);

      const scanFrame = () => {
        const activeVideo = videoRef.current;
        const canvas = canvasRef.current;
        if (!activeVideo || !canvas || !streamRef.current) return;

        if (activeVideo.readyState === activeVideo.HAVE_ENOUGH_DATA && activeVideo.videoWidth > 0) {
          canvas.width = activeVideo.videoWidth;
          canvas.height = activeVideo.videoHeight;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (ctx) {
            ctx.drawImage(activeVideo, 0, 0, canvas.width, canvas.height);
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
              inversionAttempts: 'dontInvert'
            });
            if (decoded?.data) {
              handlePayload(decoded.data);
              return;
            }
          }
        }
        rafRef.current = window.requestAnimationFrame(scanFrame);
      };

      rafRef.current = window.requestAnimationFrame(scanFrame);
    } catch {
      stopCamera();
      setScanError(
        'Accès à la caméra refusé ou indisponible. Vous pouvez importer une capture d’écran du QR Code ci-dessous.'
      );
    }
  }, [handlePayload, stopCamera]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      stopCameraTracks();
    };
  }, [onClose, stopCameraTracks]);

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    setScanError('');

    const reader = new FileReader();
    reader.onerror = () => setScanError('Impossible de lire l’image sélectionnée.');
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        setScanError('Format d’image non reconnu.');
        return;
      }
      const img = new Image();
      img.onerror = () => setScanError('Ce fichier image ne peut pas être analysé.');
      img.onload = () => {
        const canvas = canvasRef.current ?? document.createElement('canvas');
        const maxSide = 1200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height, 1));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          setScanError('Impossible d’analyser ce QR Code.');
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: 'attemptBoth'
        });
        if (!decoded?.data) {
          setScanError('Aucun QR Code FASOLOCK valide trouvé dans cette image.');
          return;
        }
        handlePayload(decoded.data);
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fl-modal-backdrop" onClick={onClose}>
      <section
        className="fl-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scan-qr-modal-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="fl-modal-head">
          <div className="fl-modal-title-group">
            <span className="fl-modal-badge" aria-hidden="true">
              <Camera className="w-5 h-5" />
            </span>
            <div>
              <h2 id="scan-qr-modal-title">Scanner un QR Code contact</h2>
              <p>Utilisez la caméra ou importez une image reçue de votre correspondant.</p>
            </div>
          </div>
          <button
            type="button"
            className="fl-modal-close"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="fl-modal-body">
          <div className="fl-qr-scanner-box">
            <video
              ref={videoRef}
              className={`fl-qr-video${cameraActive ? ' is-live' : ''}`}
              playsInline
              muted
            />
            {!cameraActive && (
              <div className="fl-qr-camera-idle">
                <Camera className="w-9 h-9" aria-hidden="true" />
                <p>Démarrez la caméra pour lire un QR Code FASOLOCK hors ligne.</p>
                <button type="button" className="ws-action-dark-btn" onClick={() => void startCamera()}>
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Activer la caméra</span>
                </button>
              </div>
            )}
            <canvas ref={canvasRef} className="fl-hidden-input" aria-hidden="true" />
          </div>

          <label className="ws-dropzone-centered is-compact">
            <span className="ws-dropzone-centered-icon" aria-hidden="true">
              <UploadCloud className="w-5 h-5" />
            </span>
            <strong>Ou importer une image de QR Code</strong>
            <span>PNG, JPG, WEBP · Analyse 100 % locale dans votre navigateur</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="fl-hidden-input"
              onChange={handleImageUpload}
            />
          </label>

          {scanError && (
            <p className="auth-error" role="alert">
              {scanError}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

interface InviteConfirmModalProps {
  pendingCardText: string | null;
  myInviteUrl?: string;
  myDisplayName?: string;
  mySasCode?: string;
  copied?: boolean;
  onCopy?: (text: string) => void;
  onShareWhatsApp?: (text: string) => void;
  onShareGmail?: (text: string, subject: string) => void;
  onCancel: () => void;
  onConfirmAdd: (customName: string, cardText: string) => Promise<void>;
  onDone?: () => void;
}

export function InviteConfirmModal(props: InviteConfirmModalProps) {
  if (!props.pendingCardText) return null;
  return (
    <InviteConfirmDialog
      key={props.pendingCardText}
      {...props}
      pendingCardText={props.pendingCardText}
    />
  );
}

function InviteConfirmDialog({
  pendingCardText,
  myInviteUrl,
  myDisplayName,
  mySasCode,
  copied = false,
  onCopy,
  onShareWhatsApp,
  onShareGmail,
  onCancel,
  onConfirmAdd,
  onDone
}: Omit<InviteConfirmModalProps, 'pendingCardText'> & { pendingCardText: string }) {
  const [parsedCard, setParsedCard] = useState<CarteContact | null>(null);
  const [contactName, setContactName] = useState('');
  const [registryState, setRegistryState] = useState<'checking' | 'verified' | 'error'>('checking');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [addedContactName, setAddedContactName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    lireCarteContact(pendingCardText)
      .then(async carte => {
        if (cancelled) return;
        setParsedCard(carte);
        setContactName(carte.prenom);
        try {
          await verifierIdentiteActive(carte);
          if (!cancelled) {
            setRegistryState('verified');
          }
        } catch (error) {
          if (!cancelled) {
            setRegistryState('error');
            setErrorMessage(
              error instanceof Error
                ? error.message
                : 'Impossible de vérifier cette identité dans le registre.'
            );
          }
        }
      })
      .catch(error => {
        if (!cancelled) {
          setRegistryState('error');
          setErrorMessage(
            error instanceof Error ? error.message : 'Invitation ou carte contact invalide.'
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [pendingCardText]);

  const handleClose = useCallback(() => {
    if (addedContactName && onDone) {
      onDone();
    } else {
      onCancel();
    }
  }, [addedContactName, onCancel, onDone]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') handleClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  const handleConfirm = async () => {
    if (!parsedCard || registryState !== 'verified') return;
    setIsSubmitting(true);
    try {
      await onConfirmAdd(contactName, pendingCardText);
      const resolvedName = contactName.trim() || parsedCard.prenom;
      if (myInviteUrl && onCopy && onShareWhatsApp && onShareGmail) {
        setAddedContactName(resolvedName);
      } else if (onDone) {
        onDone();
      } else {
        onCancel();
      }
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Impossible d’enregistrer ce contact.'
      );
      setRegistryState('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fl-modal-backdrop" onClick={handleClose}>
      <section
        className="fl-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="invite-confirm-title"
        onClick={event => event.stopPropagation()}
      >
        <header className="fl-modal-head">
          <div className="fl-modal-title-group">
            <span className="fl-modal-badge" aria-hidden="true">
              {addedContactName ? <Check className="w-5 h-5" /> : <UserPlus className="w-5 h-5" />}
            </span>
            <div>
              <h2 id="invite-confirm-title">
                {addedContactName ? 'Contact ajouté !' : 'Confirmer l’ajout du contact'}
              </h2>
              <p>
                {addedContactName
                  ? `Renvoyez votre lien pour que ${addedContactName} puisse vous écrire.`
                  : 'Vérifiez le nom et le code SAS avant d’accorder votre confiance.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            className="fl-modal-close"
            onClick={handleClose}
            aria-label="Fermer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </header>

        <div className="fl-modal-body">
          {addedContactName && myInviteUrl && onCopy && onShareWhatsApp && onShareGmail ? (
            <>
              <div className="fl-invite-success-box">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                <div>
                  <strong>{addedContactName} a été ajouté à vos contacts.</strong>
                  <p>
                    Pour qu’il puisse aussi vous envoyer des messages et fichiers chiffrés, partagez-lui votre lien d’invitation en retour.
                  </p>
                </div>
              </div>

              {mySasCode && (
                <div className="fl-invite-summary-card">
                  <div className="fl-invite-sas-row">
                    <span className="fl-invite-sas-label">Votre code SAS</span>
                    <strong className="fl-invite-sas-value">{mySasCode}</strong>
                  </div>
                </div>
              )}

              <UnifiedShareBar
                primaryUrl={myInviteUrl}
                primaryLabel="Copier mon lien"
                copied={copied}
                onCopy={onCopy}
                onWhatsApp={() =>
                  onShareWhatsApp(
                    `Voici ma carte FASOLOCK en retour pour échanger en toute confidentialité :\n${myInviteUrl}${mySasCode ? `\n\nMon code SAS : ${mySasCode}` : ''}`
                  )
                }
                onGmail={() =>
                  onShareGmail(
                    `Bonjour,\n\nJe viens de vous ajouter sur FASOLOCK. Cliquez sur ce lien pour m'ajouter en retour :\n${myInviteUrl}${mySasCode ? `\n\nMon code de vérification SAS : ${mySasCode}` : ''}`,
                    `Invitation retour FASOLOCK${myDisplayName ? ` — ${myDisplayName}` : ''}`
                  )
                }
              />

              <div className="fl-modal-footer-btns">
                <button type="button" className="ws-action-dark-btn" onClick={handleClose}>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>Terminer</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {parsedCard && (
                <>
                  <div className="fl-invite-summary-card">
                    <div className="fl-invite-sas-row">
                      <span className="fl-invite-sas-label">Code de vérification SAS</span>
                      <strong className="fl-invite-sas-value">{parsedCard.sasCode}</strong>
                    </div>
                    <p className="fl-invite-fp">
                      Empreinte : {parsedCard.empreinte.slice(0, 16)}…{parsedCard.empreinte.slice(-12)}
                    </p>
                  </div>

                  <div className="ws-field-panel">
                    <label htmlFor="confirm-invite-name" className="ws-model2-field-label">
                      <User className="w-4 h-4" aria-hidden="true" />
                      <span>Nom affiché dans votre répertoire</span>
                    </label>
                    <input
                      id="confirm-invite-name"
                      type="text"
                      maxLength={60}
                      value={contactName}
                      onChange={event => setContactName(event.target.value)}
                      className="cyber-input"
                    />
                  </div>
                </>
              )}

              {registryState === 'checking' && (
                <div className="fl-verify-banner is-checking" role="status">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>Vérification de l’identité auprès du registre de sécurité…</span>
                </div>
              )}

              {registryState === 'verified' && (
                <div className="fl-verify-banner is-ok" role="status">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  <span>
                    Identité active et conforme. Confirmez de vive voix le code SAS ({parsedCard?.sasCode}) avec votre correspondant.
                  </span>
                </div>
              )}

              {registryState === 'error' && (
                <div className="fl-verify-banner is-error" role="alert">
                  <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="fl-invite-warning">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span>
                  N’ajoutez jamais un contact inconnu : seul vous devez valider explicitement chaque correspondant.
                </span>
              </div>

              <div className="fl-modal-footer-btns">
                <button type="button" className="ws-inline-btn is-tall" onClick={onCancel}>
                  <span>Annuler</span>
                </button>
                <button
                  type="button"
                  className="ws-action-dark-btn"
                  disabled={registryState !== 'verified' || isSubmitting}
                  onClick={() => void handleConfirm()}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span>{isSubmitting ? 'Ajout en cours…' : 'Confirmer et ajouter'}</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

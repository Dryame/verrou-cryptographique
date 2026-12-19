import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import {
  WORKSPACE_WALLPAPERS,
  type WorkspaceWallpaperId
} from '../data/settingsStore';

interface WallpaperPickerProps {
  selected: WorkspaceWallpaperId;
  customImageUrl: string;
  onSelect: (id: WorkspaceWallpaperId, customDataUrl?: string) => void;
  compact?: boolean;
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette image.'));
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Impossible de lire cette image.'));
        return;
      }
      // Keep crisp original image when size fits comfortably in localStorage.
      if (file.size <= 1_500_000) {
        resolve(result);
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Format d’image non pris en charge.'));
      img.onload = () => {
        const maxSide = 2560;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

export function WallpaperPicker({
  selected,
  customImageUrl,
  onSelect,
  compact = false
}: WallpaperPickerProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState('');

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError('Veuillez choisir une image.');
      return;
    }
    try {
      setUploadError('');
      const dataUrl = await compressImageToDataUrl(file);
      onSelect('custom', dataUrl);
    } catch {
      setUploadError('Impossible d’appliquer cette image.');
    }
  };

  return (
    <div className={`ws-wallpaper-picker${compact ? ' is-compact' : ''}`}>
      <div className="ws-wallpaper-grid" role="group" aria-label="Arrière-plan de la discussion">
        {WORKSPACE_WALLPAPERS.map(preset => {
          const isActive = selected === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelect(preset.id)}
              className={`ws-wallpaper-swatch is-${preset.id}${isActive ? ' is-active' : ''}`}
              aria-pressed={isActive}
            >
              <span className={`ws-wallpaper-preview is-${preset.id}`} aria-hidden="true">
                {isActive && <Check className="w-3.5 h-3.5" />}
              </span>
              <span className="ws-wallpaper-label">{preset.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            if (customImageUrl && selected !== 'custom') {
              onSelect('custom', customImageUrl);
            } else {
              inputRef.current?.click();
            }
          }}
          className={`ws-wallpaper-swatch is-custom${selected === 'custom' ? ' is-active' : ''}`}
          aria-pressed={selected === 'custom'}
        >
          <span className="ws-wallpaper-preview is-custom" aria-hidden="true">
            {customImageUrl ? (
              <img src={customImageUrl} alt="" className="ws-wallpaper-preview-img" />
            ) : (
              <ImagePlus className="w-4 h-4" />
            )}
            {selected === 'custom' && (
              <span className="ws-wallpaper-check-overlay">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </span>
          <span className="ws-wallpaper-label">Photo</span>
        </button>
      </div>

      <div className="ws-wallpaper-actions">
        <button
          type="button"
          className="ws-inline-btn"
          onClick={() => inputRef.current?.click()}
        >
          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{customImageUrl ? 'Changer la photo' : 'Importer une photo'}</span>
        </button>

        {customImageUrl && (
          <button
            type="button"
            className="ws-inline-btn is-danger"
            onClick={() => onSelect('classic', '')}
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retirer</span>
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="fl-hidden-input"
          onChange={event => void handleFileChange(event)}
        />
      </div>

      {uploadError && <p className="ws-wallpaper-error" role="alert">{uploadError}</p>}
    </div>
  );
}

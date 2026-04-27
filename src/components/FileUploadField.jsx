import { useRef, useState } from 'react';
import { FileUp, Link as LinkIcon, Loader2, X } from 'lucide-react';

import { uploadPublicFile } from '../lib/storageHelpers';

export default function FileUploadField({
  label,
  value,
  onChange,
  bucket,
  churchId,
  folder = 'uploads',
  accept,
  helperText,
  placeholder = 'Paste external link or upload a file',
}) {
  const fileInputRef = useRef(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  async function handleFileChange(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    setUploading(true);
    setUploadError('');

    try {
      const result = await uploadPublicFile({
        bucket,
        churchId,
        folder,
        file,
      });

      onChange(result.publicUrl);
    } catch (error) {
      console.error('Upload error:', error);
      setUploadError(error?.message || 'Upload failed.');
    } finally {
      setUploading(false);

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  }

  function clearValue() {
    onChange('');
    setUploadError('');
  }

  return (
    <label className="file-upload-field">
      <span>{label}</span>

      <div className="upload-input-row">
        <div className="upload-url-input">
          <LinkIcon size={17} />
          <input
            value={value}
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
          />
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept={accept}
          onChange={handleFileChange}
          hidden
        />

        <button
          type="button"
          className="ghost-button upload-button"
          onClick={() => fileInputRef.current?.click()}
          disabled={uploading}
        >
          {uploading ? <Loader2 size={17} className="spin-icon" /> : <FileUp size={17} />}
          {uploading ? 'Uploading...' : 'Upload'}
        </button>

        {value && (
          <button
            type="button"
            className="icon-button"
            onClick={clearValue}
            title="Clear file/link"
          >
            <X size={17} />
          </button>
        )}
      </div>

      {helperText && <small className="upload-helper-text">{helperText}</small>}
      {uploadError && <small className="upload-error-text">{uploadError}</small>}

      {value && (
        <a
          className="uploaded-link-preview"
          href={value}
          target="_blank"
          rel="noreferrer"
        >
          Open uploaded/linked file
        </a>
      )}
    </label>
  );
}
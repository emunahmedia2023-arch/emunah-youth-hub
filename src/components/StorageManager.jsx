import { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  ExternalLink,
  File,
  FileAudio,
  FileImage,
  FileText,
  RefreshCcw,
  Trash2,
} from 'lucide-react';

import { supabase } from '../lib/supabaseClient';

const buckets = [
  {
    id: 'youth-images',
    label: 'Images',
    folders: ['program-posters', 'announcements', 'devotionals', 'uploads'],
  },
  {
    id: 'youth-documents',
    label: 'Documents',
    folders: [
      'library/pdf',
      'library/article',
      'library/sermon_note',
      'library/bible_study_material',
      'library/course_material',
      'uploads',
    ],
  },
  {
    id: 'youth-audio',
    label: 'Audio',
    folders: ['library/audio', 'uploads'],
  },
  {
    id: 'youth-library',
    label: 'Mixed Library',
    folders: ['library/video_link', 'library/devotional', 'library/resource', 'uploads'],
  },
];

function formatBytes(bytes) {
  const value = Number(bytes ?? 0);

  if (!value) return 'Unknown size';

  const units = ['B', 'KB', 'MB', 'GB'];
  let size = value;
  let unitIndex = 0;

  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024;
    unitIndex += 1;
  }

  return `${size.toFixed(size >= 10 ? 0 : 1)} ${units[unitIndex]}`;
}

function getFileIcon(bucketId, fileName) {
  const lowerName = fileName.toLowerCase();

  if (bucketId === 'youth-images' || /\.(jpg|jpeg|png|webp|gif|svg)$/i.test(lowerName)) {
    return FileImage;
  }

  if (bucketId === 'youth-audio' || /\.(mp3|wav|m4a|aac|ogg)$/i.test(lowerName)) {
    return FileAudio;
  }

  if (/\.(pdf|doc|docx|txt|ppt|pptx|xls|xlsx)$/i.test(lowerName)) {
    return FileText;
  }

  return File;
}

export default function StorageManager({ churchId, canDeleteFiles = false }) {
  const [activeBucket, setActiveBucket] = useState('youth-images');
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const activeBucketConfig = useMemo(
    () => buckets.find((bucket) => bucket.id === activeBucket) ?? buckets[0],
    [activeBucket]
  );

  async function loadFiles() {
    if (!churchId) {
      setFiles([]);
      return;
    }

    setLoading(true);
    setMessage('');
    setErrorMessage('');

    try {
      const allFiles = [];

      for (const folder of activeBucketConfig.folders) {
        const folderPath = `${churchId}/${folder}`;

        const { data, error } = await supabase.storage
          .from(activeBucketConfig.id)
          .list(folderPath, {
            limit: 100,
            sortBy: {
              column: 'created_at',
              order: 'desc',
            },
          });

        if (error) {
          // Some folders may not exist yet. That is okay.
          console.warn(`Storage folder skipped: ${folderPath}`, error.message);
          continue;
        }

        for (const item of data ?? []) {
          if (!item.name || item.name === '.emptyFolderPlaceholder') continue;

          const fullPath = `${folderPath}/${item.name}`;
          const { data: publicData } = supabase.storage
            .from(activeBucketConfig.id)
            .getPublicUrl(fullPath);

          allFiles.push({
            bucket: activeBucketConfig.id,
            folder,
            path: fullPath,
            name: item.name,
            size: item.metadata?.size,
            createdAt: item.created_at,
            updatedAt: item.updated_at,
            publicUrl: publicData.publicUrl,
          });
        }
      }

      allFiles.sort((a, b) => {
        const dateA = new Date(a.createdAt || a.updatedAt || 0).getTime();
        const dateB = new Date(b.createdAt || b.updatedAt || 0).getTime();

        return dateB - dateA;
      });

      setFiles(allFiles);
    } catch (error) {
      console.error('Storage load error:', error);
      setErrorMessage(error?.message || 'Could not load uploaded files.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadFiles();
  }, [churchId, activeBucket]);

  async function copyUrl(file) {
    try {
      await navigator.clipboard.writeText(file.publicUrl);
      setMessage('File URL copied.');
      setErrorMessage('');
    } catch {
      setErrorMessage('Could not copy URL. Open the file and copy from the browser.');
    }
  }

  async function deleteFile(file) {
    if (!canDeleteFiles) {
      setErrorMessage('Only Youth Admin or Super Admin can delete uploaded files.');
      return;
    }

    const confirmed = window.confirm(`Delete "${file.name}" from storage?`);

    if (!confirmed) return;

    setLoading(true);
    setMessage('');
    setErrorMessage('');

    const { error } = await supabase.storage.from(file.bucket).remove([file.path]);

    if (error) {
      setErrorMessage(error.message);
      setLoading(false);
      return;
    }

    setMessage('File deleted successfully.');
    await loadFiles();
  }

  return (
    <div className="panel storage-manager-panel">
      <div className="panel-header">
        <div>
          <p className="eyebrow">Storage Manager</p>
          <h2>Uploaded files</h2>
          <p className="muted">
            View files uploaded to Supabase Storage. Google Drive, OneDrive,
            YouTube, and Vimeo links still live inside each resource record.
          </p>
        </div>

        <button className="ghost-button" onClick={loadFiles} disabled={loading}>
          <RefreshCcw size={17} />
          Refresh
        </button>
      </div>

      {message && <div className="success-box">{message}</div>}
      {errorMessage && <div className="error-box">{errorMessage}</div>}

      <div className="storage-bucket-tabs">
        {buckets.map((bucket) => (
          <button
            key={bucket.id}
            className={
              activeBucket === bucket.id
                ? 'storage-bucket-tab active-storage-bucket-tab'
                : 'storage-bucket-tab'
            }
            onClick={() => setActiveBucket(bucket.id)}
          >
            {bucket.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="compact-empty-state">
          <RefreshCcw className="spin-icon" size={32} />
          <strong>Loading files...</strong>
          <p>Checking storage folders for this church workspace.</p>
        </div>
      ) : files.length === 0 ? (
        <div className="empty-state">
          <File size={48} />
          <h2>No uploaded files found</h2>
          <p>
            Upload files from Programs, Announcements, E-Library, or Devotionals.
            They will appear here.
          </p>
        </div>
      ) : (
        <div className="storage-file-grid">
          {files.map((file) => {
            const Icon = getFileIcon(file.bucket, file.name);

            return (
              <article className="storage-file-card" key={file.path}>
                <div className="storage-file-icon">
                  <Icon size={28} />
                </div>

                <div className="storage-file-body">
                  <strong>{file.name}</strong>
                  <span>{file.folder}</span>
                  <p>{formatBytes(file.size)}</p>

                  <div className="card-actions">
                    <a
                      className="ghost-button"
                      href={file.publicUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <ExternalLink size={16} />
                      Open
                    </a>

                    <button className="ghost-button" onClick={() => copyUrl(file)}>
                      <Copy size={16} />
                      Copy URL
                    </button>

                    {canDeleteFiles && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => deleteFile(file)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
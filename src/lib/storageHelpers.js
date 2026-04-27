import { supabase } from './supabaseClient';

export function sanitizeFileName(fileName) {
  const extension = fileName.includes('.')
    ? fileName.split('.').pop()
    : '';

  const baseName = fileName
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 80);

  const safeBase = baseName || 'file';

  return extension ? `${safeBase}.${extension.toLowerCase()}` : safeBase;
}

export function buildStoragePath({ churchId, folder = 'uploads', file }) {
  const safeFileName = sanitizeFileName(file.name);
  const timestamp = Date.now();
  const random = Math.random().toString(36).slice(2, 8);

  return `${churchId}/${folder}/${timestamp}-${random}-${safeFileName}`;
}

export async function uploadPublicFile({
  bucket,
  churchId,
  folder,
  file,
  onProgress,
}) {
  if (!bucket) {
    throw new Error('Storage bucket is required.');
  }

  if (!churchId) {
    throw new Error('Church workspace is required before uploading.');
  }

  if (!file) {
    throw new Error('Please choose a file first.');
  }

  const path = buildStoragePath({
    churchId,
    folder,
    file,
  });

  onProgress?.('uploading');

  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  });

  if (error) {
    throw error;
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(path);

  onProgress?.('done');

  return {
    bucket,
    path,
    publicUrl: data.publicUrl,
  };
}

export function getBucketForResourceType(resourceType) {
  if (resourceType === 'audio') return 'youth-audio';

  if (
    resourceType === 'pdf' ||
    resourceType === 'article' ||
    resourceType === 'sermon_note' ||
    resourceType === 'bible_study_material' ||
    resourceType === 'course_material'
  ) {
    return 'youth-documents';
  }

  return 'youth-library';
}
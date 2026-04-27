import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Edit3,
  FileText,
  Flame,
  HardDrive,
  Headphones,
  Library,
  Link as LinkIcon,
  Plus,
  RefreshCcw,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';

import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../auth/AuthProvider';
import { useChurch } from '../church/ChurchProvider';
import LoadingScreen from '../../components/LoadingScreen';
import FileUploadField from '../../components/FileUploadField';
import StorageManager from '../../components/StorageManager';
import { getBucketForResourceType } from '../../lib/storageHelpers';

const today = new Date().toISOString().slice(0, 10);

const emptyCategoryForm = {
  name: '',
  description: '',
  sort_order: 0,
  is_active: true,
};

const emptyItemForm = {
  category_id: '',
  title: '',
  description: '',
  resource_type: 'pdf',
  language: 'Amharic',
  file_url: '',
  external_url: '',
  author_or_speaker: '',
  download_allowed: true,
  is_featured: false,
  is_published: true,
};

const emptyDevotionalForm = {
  title: '',
  verse_reference: '',
  verse_text: '',
  body: '',
  reflection_question: '',
  prayer_point: '',
  devotional_date: today,
  image_url: '',
  is_published: true,
};

const resourceTypeOptions = [
  { value: 'pdf', label: 'PDF' },
  { value: 'audio', label: 'Audio' },
  { value: 'video_link', label: 'Video Link' },
  { value: 'article', label: 'Article' },
  { value: 'sermon_note', label: 'Sermon Note' },
  { value: 'bible_study_material', label: 'Bible Study Material' },
  { value: 'devotional', label: 'Devotional' },
  { value: 'course_material', label: 'Course Material' },
];

const languageOptions = ['Amharic', 'English', 'Other'];

function labelFromValue(value) {
  if (!value) return '—';

  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function getResourceIcon(type) {
  if (type === 'audio') return Headphones;
  if (type === 'video_link') return LinkIcon;
  if (type === 'article') return FileText;
  if (type === 'devotional') return Flame;
  return BookOpen;
}

function cleanCategoryPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    name: form.name.trim(),
    description: form.description.trim() || null,
    sort_order: Number(form.sort_order ?? 0),
    is_active: Boolean(form.is_active),
    created_by: userId || null,
  };
}

function cleanItemPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    category_id: form.category_id || null,
    title: form.title.trim(),
    description: form.description.trim() || null,
    resource_type: form.resource_type || 'pdf',
    language: form.language || 'Amharic',
    file_url: form.file_url.trim() || null,
    external_url: form.external_url.trim() || null,
    author_or_speaker: form.author_or_speaker.trim() || null,
    download_allowed: Boolean(form.download_allowed),
    is_featured: Boolean(form.is_featured),
    is_published: Boolean(form.is_published),
    uploaded_by: userId || null,
  };
}

function cleanDevotionalPayload(form, churchId, userId) {
  return {
    church_id: churchId,
    title: form.title.trim(),
    verse_reference: form.verse_reference.trim() || null,
    verse_text: form.verse_text.trim() || null,
    body: form.body.trim(),
    reflection_question: form.reflection_question.trim() || null,
    prayer_point: form.prayer_point.trim() || null,
    devotional_date: form.devotional_date || today,
    image_url: form.image_url.trim() || null,
    is_published: Boolean(form.is_published),
    created_by: userId || null,
  };
}

export default function LibraryPage() {
  const { user } = useAuth();

  const {
    selectedChurch,
    isSuperAdmin,
    isYouthAdmin,
    isCommitteeMember,
    isContentManager,
  } = useChurch();

  const canManageLibrary =
    isSuperAdmin || isYouthAdmin || isCommitteeMember || isContentManager;

  const canDeleteLibrary = isSuperAdmin || isYouthAdmin;

  const [activeTab, setActiveTab] = useState('resources');

  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [devotionals, setDevotionals] = useState([]);

  const [searchText, setSearchText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [publishedFilter, setPublishedFilter] = useState('all');

  const [devotionalSearch, setDevotionalSearch] = useState('');
  const [devotionalPublishedFilter, setDevotionalPublishedFilter] =
    useState('all');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);

  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState(emptyItemForm);

  const [devotionalModalOpen, setDevotionalModalOpen] = useState(false);
  const [editingDevotional, setEditingDevotional] = useState(null);
  const [devotionalForm, setDevotionalForm] = useState(emptyDevotionalForm);

  async function loadCategories() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('library_categories')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      console.error('Categories load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setCategories(data ?? []);
  }

  async function loadItems() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('v_library_item_overview')
      .select('*')
      .eq('church_id', selectedChurch.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Library items load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setItems(data ?? []);
  }

  async function loadDevotionals() {
    if (!selectedChurch?.id) return;

    const { data, error } = await supabase
      .from('devotionals')
      .select(
        `
        *,
        profiles:created_by (
          full_name
        )
      `
      )
      .eq('church_id', selectedChurch.id)
      .order('devotional_date', { ascending: false });

    if (error) {
      console.error('Devotionals load error:', error.message);
      setErrorMessage(error.message);
      return;
    }

    setDevotionals(data ?? []);
  }

  async function loadAll() {
    if (!selectedChurch?.id) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMessage('');

    await Promise.all([loadCategories(), loadItems(), loadDevotionals()]);

    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [selectedChurch?.id]);

  const stats = useMemo(() => {
    return {
      categories: categories.length,
      publishedItems: items.filter((item) => item.is_published).length,
      featuredItems: items.filter((item) => item.is_featured).length,
      devotionals: devotionals.filter((item) => item.is_published).length,
    };
  }, [categories, items, devotionals]);

  const filteredItems = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        !query ||
        item.title?.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query) ||
        item.author_or_speaker?.toLowerCase().includes(query) ||
        item.category_name?.toLowerCase().includes(query);

      const matchesCategory =
        categoryFilter === 'all' || item.category_id === categoryFilter;

      const matchesType = typeFilter === 'all' || item.resource_type === typeFilter;

      const matchesPublished =
        publishedFilter === 'all' ||
        (publishedFilter === 'published'
          ? item.is_published
          : !item.is_published);

      return matchesSearch && matchesCategory && matchesType && matchesPublished;
    });
  }, [items, searchText, categoryFilter, typeFilter, publishedFilter]);

  const filteredDevotionals = useMemo(() => {
    const query = devotionalSearch.trim().toLowerCase();

    return devotionals.filter((item) => {
      const matchesSearch =
        !query ||
        item.title?.toLowerCase().includes(query) ||
        item.body?.toLowerCase().includes(query) ||
        item.verse_reference?.toLowerCase().includes(query);

      const matchesPublished =
        devotionalPublishedFilter === 'all' ||
        (devotionalPublishedFilter === 'published'
          ? item.is_published
          : !item.is_published);

      return matchesSearch && matchesPublished;
    });
  }, [devotionals, devotionalSearch, devotionalPublishedFilter]);

  function updateCategoryForm(field, value) {
    setCategoryForm((current) => ({ ...current, [field]: value }));
  }

  function updateItemForm(field, value) {
    setItemForm((current) => ({ ...current, [field]: value }));
  }

  function updateDevotionalForm(field, value) {
    setDevotionalForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateCategoryModal() {
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
    setErrorMessage('');
    setSuccessMessage('');
    setCategoryModalOpen(true);
  }

  function openEditCategoryModal(category) {
    setEditingCategory(category);
    setCategoryForm({
      name: category.name ?? '',
      description: category.description ?? '',
      sort_order: category.sort_order ?? 0,
      is_active: category.is_active ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setCategoryModalOpen(true);
  }

  function closeCategoryModal() {
    if (saving) return;

    setCategoryModalOpen(false);
    setEditingCategory(null);
    setCategoryForm(emptyCategoryForm);
  }

  async function handleSaveCategory(event) {
    event.preventDefault();

    if (!categoryForm.name.trim()) {
      setErrorMessage('Category name is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanCategoryPayload(
      categoryForm,
      selectedChurch.id,
      user?.id
    );

    if (editingCategory?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('library_categories')
        .update(updatePayload)
        .eq('id', editingCategory.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Category updated successfully.');
    } else {
      const { error } = await supabase.from('library_categories').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Category created successfully.');
    }

    setSaving(false);
    closeCategoryModal();
    await loadCategories();
  }

  async function handleDeleteCategory(category) {
    if (!canDeleteLibrary) {
      setErrorMessage('Only Youth Admin or Super Admin can delete categories.');
      return;
    }

    const confirmed = window.confirm(
      `Delete category "${category.name}"? Library items will keep existing but category link may be removed.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('library_categories')
      .delete()
      .eq('id', category.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Category deleted successfully.');
    await Promise.all([loadCategories(), loadItems()]);
  }

  function openCreateItemModal() {
    setEditingItem(null);
    setItemForm(emptyItemForm);
    setErrorMessage('');
    setSuccessMessage('');
    setItemModalOpen(true);
  }

  function openEditItemModal(item) {
    setEditingItem(item);
    setItemForm({
      category_id: item.category_id ?? '',
      title: item.title ?? '',
      description: item.description ?? '',
      resource_type: item.resource_type ?? 'pdf',
      language: item.language ?? 'Amharic',
      file_url: item.file_url ?? '',
      external_url: item.external_url ?? '',
      author_or_speaker: item.author_or_speaker ?? '',
      download_allowed: item.download_allowed ?? true,
      is_featured: item.is_featured ?? false,
      is_published: item.is_published ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setItemModalOpen(true);
  }

  function closeItemModal() {
    if (saving) return;

    setItemModalOpen(false);
    setEditingItem(null);
    setItemForm(emptyItemForm);
  }

  async function handleSaveItem(event) {
    event.preventDefault();

    if (!itemForm.title.trim()) {
      setErrorMessage('Resource title is required.');
      return;
    }

    if (!itemForm.file_url.trim() && !itemForm.external_url.trim()) {
      setErrorMessage('Add either a file URL or external URL.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanItemPayload(itemForm, selectedChurch.id, user?.id);

    if (editingItem?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.uploaded_by;

      const { error } = await supabase
        .from('library_items')
        .update(updatePayload)
        .eq('id', editingItem.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Resource updated successfully.');
    } else {
      const { error } = await supabase.from('library_items').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Resource created successfully.');
    }

    setSaving(false);
    closeItemModal();
    await loadItems();
  }

  async function handleDeleteItem(item) {
    if (!canDeleteLibrary) {
      setErrorMessage('Only Youth Admin or Super Admin can delete library items.');
      return;
    }

    const confirmed = window.confirm(
      `Delete resource "${item.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('library_items')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Resource deleted successfully.');
    await loadItems();
  }

  async function toggleItemPublished(item) {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('library_items')
      .update({ is_published: !item.is_published })
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      !item.is_published ? 'Resource published.' : 'Resource hidden.'
    );
    await loadItems();
  }

  async function toggleItemFeatured(item) {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('library_items')
      .update({ is_featured: !item.is_featured })
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      !item.is_featured ? 'Resource featured.' : 'Resource unfeatured.'
    );
    await loadItems();
  }

  function openCreateDevotionalModal() {
    setEditingDevotional(null);
    setDevotionalForm(emptyDevotionalForm);
    setErrorMessage('');
    setSuccessMessage('');
    setDevotionalModalOpen(true);
  }

  function openEditDevotionalModal(item) {
    setEditingDevotional(item);
    setDevotionalForm({
      title: item.title ?? '',
      verse_reference: item.verse_reference ?? '',
      verse_text: item.verse_text ?? '',
      body: item.body ?? '',
      reflection_question: item.reflection_question ?? '',
      prayer_point: item.prayer_point ?? '',
      devotional_date: item.devotional_date ?? today,
      image_url: item.image_url ?? '',
      is_published: item.is_published ?? true,
    });
    setErrorMessage('');
    setSuccessMessage('');
    setDevotionalModalOpen(true);
  }

  function closeDevotionalModal() {
    if (saving) return;

    setDevotionalModalOpen(false);
    setEditingDevotional(null);
    setDevotionalForm(emptyDevotionalForm);
  }

  async function handleSaveDevotional(event) {
    event.preventDefault();

    if (!devotionalForm.title.trim()) {
      setErrorMessage('Devotional title is required.');
      return;
    }

    if (!devotionalForm.body.trim()) {
      setErrorMessage('Devotional body is required.');
      return;
    }

    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const payload = cleanDevotionalPayload(
      devotionalForm,
      selectedChurch.id,
      user?.id
    );

    if (editingDevotional?.id) {
      const updatePayload = { ...payload };
      delete updatePayload.created_by;

      const { error } = await supabase
        .from('devotionals')
        .update(updatePayload)
        .eq('id', editingDevotional.id)
        .eq('church_id', selectedChurch.id);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Devotional updated successfully.');
    } else {
      const { error } = await supabase.from('devotionals').insert(payload);

      if (error) {
        setErrorMessage(error.message);
        setSaving(false);
        return;
      }

      setSuccessMessage('Devotional created successfully.');
    }

    setSaving(false);
    closeDevotionalModal();
    await loadDevotionals();
  }

  async function handleDeleteDevotional(item) {
    if (!canDeleteLibrary) {
      setErrorMessage('Only Youth Admin or Super Admin can delete devotionals.');
      return;
    }

    const confirmed = window.confirm(
      `Delete devotional "${item.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const { error } = await supabase
      .from('devotionals')
      .delete()
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setSuccessMessage('Devotional deleted successfully.');
    await loadDevotionals();
  }

  async function toggleDevotionalPublished(item) {
    setSaving(true);
    setErrorMessage('');
    setSuccessMessage('');

    const { error } = await supabase
      .from('devotionals')
      .update({ is_published: !item.is_published })
      .eq('id', item.id)
      .eq('church_id', selectedChurch.id);

    if (error) {
      setErrorMessage(error.message);
      setSaving(false);
      return;
    }

    setSaving(false);
    setSuccessMessage(
      !item.is_published ? 'Devotional published.' : 'Devotional hidden.'
    );
    await loadDevotionals();
  }

  if (loading) {
    return <LoadingScreen message="Loading e-library..." />;
  }

  return (
    <section className="page-stack">
      <div className="page-header">
        <div>
          <p className="eyebrow">E-Library</p>
          <h1>Resources and devotionals</h1>
          <p className="muted">
            Manage discipleship materials, Bible study resources, media links,
            categories, and daily devotionals.
          </p>
        </div>

        <div className="page-actions">
          <button className="ghost-button" onClick={loadAll}>
            <RefreshCcw size={17} />
            Refresh
          </button>

          {canManageLibrary && (
            <>
              <button className="ghost-button" onClick={openCreateCategoryModal}>
                <Plus size={17} />
                Category
              </button>

              <button className="primary-button small" onClick={openCreateItemModal}>
                <Plus size={17} />
                Resource
              </button>

              <button
                className="primary-button small"
                onClick={openCreateDevotionalModal}
              >
                <Flame size={17} />
                Devotional
              </button>
            </>
          )}
        </div>
      </div>

      {isCommitteeMember && (
        <div className="notice-box">
          Committee member mode: you can create and update library/devotional
          content, but deleting is reserved for Youth Admin or Super Admin.
        </div>
      )}

      {errorMessage && <div className="error-box">{errorMessage}</div>}
      {successMessage && <div className="success-box">{successMessage}</div>}

      <div className="stat-grid">
        <article className="stat-card">
          <p>Categories</p>
          <h3>{stats.categories}</h3>
          <span>Library sections</span>
        </article>

        <article className="stat-card stat-card-good">
          <p>Published Resources</p>
          <h3>{stats.publishedItems}</h3>
          <span>Visible materials</span>
        </article>

        <article className="stat-card stat-card-soft">
          <p>Featured</p>
          <h3>{stats.featuredItems}</h3>
          <span>Highlighted resources</span>
        </article>

        <article className="stat-card stat-card-warning">
          <p>Devotionals</p>
          <h3>{stats.devotionals}</h3>
          <span>Published devotionals</span>
        </article>
      </div>

      <div className="tab-row">
        <button
          className={activeTab === 'resources' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('resources')}
        >
          <Library size={17} />
          Resources
        </button>

        <button
          className={activeTab === 'categories' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('categories')}
        >
          <BookOpen size={17} />
          Categories
        </button>

        <button
          className={activeTab === 'devotionals' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('devotionals')}
        >
          <Flame size={17} />
          Devotionals
        </button>

        <button
          className={activeTab === 'files' ? 'tab-button active-tab' : 'tab-button'}
          onClick={() => setActiveTab('files')}
        >
          <HardDrive size={17} />
          Files
        </button>
      </div>

      {activeTab === 'resources' && (
        <div className="panel">
          <div className="toolbar library-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="Search title, author, category, description..."
              />
            </div>

            <select
              className="select"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="all">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">All types</option>
              {resourceTypeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <select
              className="select"
              value={publishedFilter}
              onChange={(event) => setPublishedFilter(event.target.value)}
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="hidden">Hidden</option>
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <div className="empty-state">
              <Library size={48} />
              <h2>No resources found</h2>
              <p>Add PDFs, audio, video links, articles, or study materials.</p>
            </div>
          ) : (
            <div className="library-grid">
              {filteredItems.map((item) => {
                const Icon = getResourceIcon(item.resource_type);

                return (
                  <article className="library-card" key={item.id}>
                    <div className="library-icon">
                      <Icon size={26} />
                    </div>

                    <div className="library-card-body">
                      <div className="announcement-top">
                        <span className={`badge resource-type-${item.resource_type}`}>
                          {labelFromValue(item.resource_type)}
                        </span>

                        {item.is_featured && (
                          <span className="badge badge-medium">
                            <Star size={12} />
                            Featured
                          </span>
                        )}

                        {!item.is_published && (
                          <span className="badge status-inactive">Hidden</span>
                        )}
                      </div>

                      <h2>{item.title}</h2>
                      <p>{item.description || 'No description yet.'}</p>

                      <div className="library-meta">
                        <span>Category: {item.category_name || 'Uncategorized'}</span>
                        <span>Language: {item.language}</span>
                        <span>Author/Speaker: {item.author_or_speaker || '—'}</span>
                        <span>
                          Completed: {item.completed_count ?? 0} • Bookmarks:{' '}
                          {item.bookmark_count ?? 0}
                        </span>
                      </div>

                      <div className="card-actions">
                        {(item.file_url || item.external_url) && (
                          <a
                            className="ghost-button"
                            href={item.file_url || item.external_url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <LinkIcon size={16} />
                            Open
                          </a>
                        )}

                        {canManageLibrary && (
                          <>
                            <button
                              className="ghost-button"
                              onClick={() => openEditItemModal(item)}
                            >
                              <Edit3 size={16} />
                              Edit
                            </button>

                            <button
                              className="ghost-button"
                              onClick={() => toggleItemPublished(item)}
                              disabled={saving}
                            >
                              {item.is_published ? 'Hide' : 'Publish'}
                            </button>

                            <button
                              className="ghost-button"
                              onClick={() => toggleItemFeatured(item)}
                              disabled={saving}
                            >
                              {item.is_featured ? 'Unfeature' : 'Feature'}
                            </button>
                          </>
                        )}

                        {canDeleteLibrary && (
                          <button
                            className="ghost-button danger-text"
                            onClick={() => handleDeleteItem(item)}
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
      )}

      {activeTab === 'categories' && (
        <div className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Library Categories</p>
              <h2>Organize discipleship resources</h2>
            </div>

            {canManageLibrary && (
              <button className="primary-button small" onClick={openCreateCategoryModal}>
                <Plus size={17} />
                Add Category
              </button>
            )}
          </div>

          {categories.length === 0 ? (
            <div className="empty-state">
              <BookOpen size={48} />
              <h2>No categories yet</h2>
              <p>
                Create categories like Prayer, Leadership, Bible Study, and New
                Believers.
              </p>
            </div>
          ) : (
            <div className="category-grid">
              {categories.map((category) => (
                <article className="category-card" key={category.id}>
                  <div>
                    <span
                      className={
                        category.is_active
                          ? 'badge status-active'
                          : 'badge status-inactive'
                      }
                    >
                      {category.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <h2>{category.name}</h2>
                    <p>{category.description || 'No description yet.'}</p>
                    <small>Sort order: {category.sort_order}</small>
                  </div>

                  <div className="card-actions">
                    {canManageLibrary && (
                      <button
                        className="ghost-button"
                        onClick={() => openEditCategoryModal(category)}
                      >
                        <Edit3 size={16} />
                        Edit
                      </button>
                    )}

                    {canDeleteLibrary && (
                      <button
                        className="ghost-button danger-text"
                        onClick={() => handleDeleteCategory(category)}
                      >
                        <Trash2 size={16} />
                        Delete
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'devotionals' && (
        <div className="panel">
          <div className="toolbar two-column-toolbar">
            <div className="search-box">
              <Search size={18} />
              <input
                value={devotionalSearch}
                onChange={(event) => setDevotionalSearch(event.target.value)}
                placeholder="Search devotional title, verse, or content..."
              />
            </div>

            <select
              className="select"
              value={devotionalPublishedFilter}
              onChange={(event) =>
                setDevotionalPublishedFilter(event.target.value)
              }
            >
              <option value="all">All</option>
              <option value="published">Published</option>
              <option value="hidden">Hidden</option>
            </select>
          </div>

          {filteredDevotionals.length === 0 ? (
            <div className="empty-state">
              <Flame size={48} />
              <h2>No devotionals found</h2>
              <p>Create devotionals with verse, reflection, and prayer point.</p>
            </div>
          ) : (
            <div className="devotional-grid">
              {filteredDevotionals.map((item) => (
                <article className="devotional-card" key={item.id}>
                  {item.image_url ? (
                    <img
                      className="devotional-image"
                      src={item.image_url}
                      alt={item.title}
                    />
                  ) : (
                    <div className="devotional-image-placeholder">
                      <Flame size={34} />
                    </div>
                  )}

                  <div className="devotional-body">
                    <div className="announcement-top">
                      <span className="badge resource-type-devotional">
                        {item.devotional_date}
                      </span>

                      {!item.is_published && (
                        <span className="badge status-inactive">Hidden</span>
                      )}
                    </div>

                    <h2>{item.title}</h2>

                    {item.verse_reference && (
                      <strong className="verse-ref">{item.verse_reference}</strong>
                    )}

                    {item.verse_text && <p className="verse-text">{item.verse_text}</p>}

                    <p>{item.body}</p>

                    {item.reflection_question && (
                      <div className="note-box">
                        <span>Reflection</span>
                        <p>{item.reflection_question}</p>
                      </div>
                    )}

                    {item.prayer_point && (
                      <div className="note-box">
                        <span>Prayer Point</span>
                        <p>{item.prayer_point}</p>
                      </div>
                    )}

                    <div className="card-actions">
                      {canManageLibrary && (
                        <>
                          <button
                            className="ghost-button"
                            onClick={() => openEditDevotionalModal(item)}
                          >
                            <Edit3 size={16} />
                            Edit
                          </button>

                          <button
                            className="ghost-button"
                            onClick={() => toggleDevotionalPublished(item)}
                            disabled={saving}
                          >
                            {item.is_published ? 'Hide' : 'Publish'}
                          </button>
                        </>
                      )}

                      {canDeleteLibrary && (
                        <button
                          className="ghost-button danger-text"
                          onClick={() => handleDeleteDevotional(item)}
                        >
                          <Trash2 size={16} />
                          Delete
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'files' && (
        <StorageManager
          churchId={selectedChurch?.id}
          canDeleteFiles={canDeleteLibrary}
        />
      )}

      {categoryModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingCategory ? 'Edit Category' : 'New Category'}
                </p>
                <h2>{editingCategory ? 'Update category' : 'Create category'}</h2>
              </div>

              <button className="icon-button" onClick={closeCategoryModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid single-column-form" onSubmit={handleSaveCategory}>
              <label>
                Category Name *
                <input
                  value={categoryForm.name}
                  onChange={(event) =>
                    updateCategoryForm('name', event.target.value)
                  }
                  placeholder="Prayer"
                  required
                />
              </label>

              <label>
                Sort Order
                <input
                  type="number"
                  value={categoryForm.sort_order}
                  onChange={(event) =>
                    updateCategoryForm('sort_order', event.target.value)
                  }
                />
              </label>

              <label>
                Status
                <select
                  value={categoryForm.is_active ? 'active' : 'inactive'}
                  onChange={(event) =>
                    updateCategoryForm('is_active', event.target.value === 'active')
                  }
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </label>

              <label>
                Description
                <textarea
                  value={categoryForm.description}
                  onChange={(event) =>
                    updateCategoryForm('description', event.target.value)
                  }
                  placeholder="Resources about prayer and spiritual discipline..."
                  rows={4}
                />
              </label>

              <div className="form-actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeCategoryModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button small"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingCategory
                      ? 'Save Category'
                      : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {itemModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingItem ? 'Edit Resource' : 'New Resource'}
                </p>
                <h2>
                  {editingItem ? 'Update resource' : 'Create library resource'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeItemModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveItem}>
              <label>
                Title *
                <input
                  value={itemForm.title}
                  onChange={(event) => updateItemForm('title', event.target.value)}
                  placeholder="Prayer Basics for New Believers"
                  required
                />
              </label>

              <label>
                Category
                <select
                  value={itemForm.category_id}
                  onChange={(event) =>
                    updateItemForm('category_id', event.target.value)
                  }
                >
                  <option value="">Uncategorized</option>
                  {categories
                    .filter((category) => category.is_active)
                    .map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                </select>
              </label>

              <label>
                Resource Type
                <select
                  value={itemForm.resource_type}
                  onChange={(event) =>
                    updateItemForm('resource_type', event.target.value)
                  }
                >
                  {resourceTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Language
                <select
                  value={itemForm.language}
                  onChange={(event) =>
                    updateItemForm('language', event.target.value)
                  }
                >
                  {languageOptions.map((language) => (
                    <option key={language} value={language}>
                      {language}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Author / Speaker
                <input
                  value={itemForm.author_or_speaker}
                  onChange={(event) =>
                    updateItemForm('author_or_speaker', event.target.value)
                  }
                  placeholder="Author, speaker, teacher..."
                />
              </label>

              <label>
                Published
                <select
                  value={itemForm.is_published ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateItemForm('is_published', event.target.value === 'yes')
                  }
                >
                  <option value="yes">Yes</option>
                  <option value="no">No / Hidden</option>
                </select>
              </label>

              <label>
                Featured
                <select
                  value={itemForm.is_featured ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateItemForm('is_featured', event.target.value === 'yes')
                  }
                >
                  <option value="no">No</option>
                  <option value="yes">Yes</option>
                </select>
              </label>

              <label>
                Download Allowed
                <select
                  value={itemForm.download_allowed ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateItemForm('download_allowed', event.target.value === 'yes')
                  }
                >
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                </select>
              </label>

              <div className="span-2">
                <FileUploadField
                  label="Upload File"
                  value={itemForm.file_url}
                  onChange={(value) => updateItemForm('file_url', value)}
                  bucket={getBucketForResourceType(itemForm.resource_type)}
                  churchId={selectedChurch?.id}
                  folder={`library/${itemForm.resource_type || 'resource'}`}
                  accept={
                    itemForm.resource_type === 'audio'
                      ? 'audio/*'
                      : itemForm.resource_type === 'video_link'
                        ? 'video/*'
                        : '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.jpg,.jpeg,.png,.webp,audio/*,video/*'
                  }
                  helperText="Upload a file to Supabase Storage, or use External URL below for Google Drive, OneDrive, YouTube, Vimeo, or websites."
                  placeholder="Uploaded file URL appears here"
                />
              </div>

              <label className="span-2">
                External URL
                <input
                  value={itemForm.external_url}
                  onChange={(event) =>
                    updateItemForm('external_url', event.target.value)
                  }
                  placeholder="YouTube, article, audio link, Google Drive link..."
                />
              </label>

              <label className="span-2">
                Description
                <textarea
                  value={itemForm.description}
                  onChange={(event) =>
                    updateItemForm('description', event.target.value)
                  }
                  placeholder="Describe the resource..."
                  rows={5}
                />
              </label>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeItemModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button small"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingItem
                      ? 'Save Resource'
                      : 'Create Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {devotionalModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card wide-modal">
            <div className="modal-header">
              <div>
                <p className="eyebrow">
                  {editingDevotional ? 'Edit Devotional' : 'New Devotional'}
                </p>
                <h2>
                  {editingDevotional ? 'Update devotional' : 'Create devotional'}
                </h2>
              </div>

              <button className="icon-button" onClick={closeDevotionalModal}>
                <X size={18} />
              </button>
            </div>

            <form className="form-grid" onSubmit={handleSaveDevotional}>
              <label>
                Title *
                <input
                  value={devotionalForm.title}
                  onChange={(event) =>
                    updateDevotionalForm('title', event.target.value)
                  }
                  placeholder="Stay Connected to Christ"
                  required
                />
              </label>

              <label>
                Devotional Date
                <input
                  type="date"
                  value={devotionalForm.devotional_date}
                  onChange={(event) =>
                    updateDevotionalForm('devotional_date', event.target.value)
                  }
                />
              </label>

              <label>
                Verse Reference
                <input
                  value={devotionalForm.verse_reference}
                  onChange={(event) =>
                    updateDevotionalForm('verse_reference', event.target.value)
                  }
                  placeholder="John 15:5"
                />
              </label>

              <label>
                Published
                <select
                  value={devotionalForm.is_published ? 'yes' : 'no'}
                  onChange={(event) =>
                    updateDevotionalForm(
                      'is_published',
                      event.target.value === 'yes'
                    )
                  }
                >
                  <option value="yes">Yes</option>
                  <option value="no">No / Hidden</option>
                </select>
              </label>

              <label className="span-2">
                Verse Text
                <textarea
                  value={devotionalForm.verse_text}
                  onChange={(event) =>
                    updateDevotionalForm('verse_text', event.target.value)
                  }
                  placeholder="I am the vine; you are the branches..."
                  rows={3}
                />
              </label>

              <label className="span-2">
                Body *
                <textarea
                  value={devotionalForm.body}
                  onChange={(event) =>
                    updateDevotionalForm('body', event.target.value)
                  }
                  placeholder="Write the devotional teaching..."
                  rows={7}
                  required
                />
              </label>

              <label className="span-2">
                Reflection Question
                <textarea
                  value={devotionalForm.reflection_question}
                  onChange={(event) =>
                    updateDevotionalForm(
                      'reflection_question',
                      event.target.value
                    )
                  }
                  placeholder="What is God asking me to change today?"
                  rows={3}
                />
              </label>

              <label className="span-2">
                Prayer Point
                <textarea
                  value={devotionalForm.prayer_point}
                  onChange={(event) =>
                    updateDevotionalForm('prayer_point', event.target.value)
                  }
                  placeholder="Lord, help me..."
                  rows={3}
                />
              </label>

              <div className="span-2">
                <FileUploadField
                  label="Devotional Image"
                  value={devotionalForm.image_url}
                  onChange={(value) => updateDevotionalForm('image_url', value)}
                  bucket="youth-images"
                  churchId={selectedChurch?.id}
                  folder="devotionals"
                  accept="image/*"
                  helperText="Upload a devotional image or paste a Google Drive / OneDrive / image link."
                  placeholder="Paste devotional image link or upload"
                />
              </div>

              <div className="form-actions span-2">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={closeDevotionalModal}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="primary-button small"
                  disabled={saving}
                >
                  {saving
                    ? 'Saving...'
                    : editingDevotional
                      ? 'Save Devotional'
                      : 'Create Devotional'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
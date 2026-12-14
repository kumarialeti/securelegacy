import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Upload, Search, Download, Trash2, Edit3, Shield, FileText, Lock } from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { StatusBadge } from '../../components/StatusBadge';
import { Modal } from '../../components/Modal';
import { SkeletonRow } from '../../components/Skeleton';
import { apiClient } from '../../api/client';
import { useToast } from '../../components/Toast';
import { translateApiError } from '../../utils/apiError';

const CATEGORIES = [
  'All',
  'Personal Documents',
  'Legal Documents',
  'Financial Records',
  'Insurance Documents',
  'Family Records',
  'Property Documents',
  'Other Important Files',
];

export function DigitalVault() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [file, setFile] = useState(null);
  const [dragActive, setDragActive] = useState(false);
  const [assetName, setAssetName] = useState('');
  const [assetCat, setAssetCat] = useState('Legal Documents');
  const [assetDesc, setAssetDesc] = useState('');
  const [thresholdK, setThresholdK] = useState(2);
  const [uploading, setUploading] = useState(false);

  const [editingAsset, setEditingAsset] = useState(null);
  const [editName, setEditName] = useState('');
  const [editCat, setEditCat] = useState('Personal Documents');
  const [editDesc, setEditDesc] = useState('');

  const { addToast } = useToast();
  const { t, i18n } = useTranslation();

  const fetchAssets = async () => {
    setLoading(true);
    try {
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (category !== 'All') params.category = category;
      const res = await apiClient.get('/vault', { params });
      setAssets(res.data);
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssets();
  }, [category]);

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!file) {
      addToast(t('vault.selectFileError'), 'error');
      return;
    }
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('name', assetName.trim() || file.name);
      formData.append('category', assetCat);
      formData.append('description', assetDesc.trim());
      formData.append('shamir_threshold_k', String(thresholdK));

      await apiClient.post('/vault/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      addToast(t('vault.uploadSuccess'), 'success');
      setUploadOpen(false);
      setFile(null);
      setAssetName('');
      setAssetDesc('');
      fetchAssets();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (asset) => {
    try {
      const res = await apiClient.get(`/vault/${asset.id}/download`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = asset.original_filename;
      a.click();
      window.URL.revokeObjectURL(url);
      addToast(t('vault.downloadSuccess', { name: asset.name }), 'success');
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await apiClient.put(`/vault/${editingAsset.id}`, {
        name: editName.trim(),
        category: editCat,
        description: editDesc.trim(),
      });
      addToast(t('vault.updateSuccess'), 'success');
      setEditingAsset(null);
      fetchAssets();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const handleDelete = async (asset) => {
    if (!window.confirm(t('vault.confirmDelete', { name: asset.name }))) return;
    try {
      await apiClient.delete(`/vault/${asset.id}`);
      addToast(t('vault.deleteSuccess'), 'success');
      fetchAssets();
    } catch (err) {
      addToast(translateApiError(err), 'error');
    }
  };

  const formatBytes = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <AppShell title={t('vault.title')} subtitle={t('vault.subtitle')}>
      <div className="enterprise-card p-4 mb-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="h-4 w-4 text-[#64748B] absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && fetchAssets()}
              placeholder={t('vault.searchPlaceholder')}
              className="enterprise-input pl-9"
            />
          </div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="enterprise-input w-auto min-w-[180px]"
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{t(`vault.categories.${c}`)}</option>
            ))}
          </select>
          <button onClick={fetchAssets} className="enterprise-btn-secondary">
            {t('common.filter')}
          </button>
        </div>

        <button onClick={() => setUploadOpen(true)} className="enterprise-btn-primary">
          <Upload className="h-4 w-4" />
          <span>{t('vault.uploadBtn')}</span>
        </button>
      </div>

      <div className="enterprise-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F7F9FB] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3">{t('vault.colName')}</th>
                <th className="px-4 py-3">{t('vault.colCategory')}</th>
                <th className="px-4 py-3">{t('vault.colDate')}</th>
                <th className="px-4 py-3">{t('vault.colType')}</th>
                <th className="px-4 py-3">{t('vault.colEnc')}</th>
                <th className="px-4 py-3">{t('vault.colPolicy')}</th>
                <th className="px-4 py-3 text-right">{t('common.actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {loading ? (
                <>
                  <SkeletonRow cols={7} />
                  <SkeletonRow cols={7} />
                  <SkeletonRow cols={7} />
                </>
              ) : assets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <Lock className="h-8 w-8 text-[#64748B]/50 mx-auto" />
                    <p className="mt-2 text-sm font-medium text-[#263445]">{t('vault.emptyTitle')}</p>
                    <p className="mt-1 text-xs text-[#64748B]">{t('vault.emptyDesc')}</p>
                  </td>
                </tr>
              ) : (
                assets.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F7F9FB]/70 transition-colors">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2.5">
                        <FileText className="h-4 w-4 text-[#315A78] shrink-0" />
                        <div>
                          <p className="font-medium text-[#142B45]">{a.name}</p>
                          <p className="text-xs text-[#64748B]">
                            {a.original_filename} · {formatBytes(a.file_size_bytes)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">
                      {t(`vault.categories.${a.category}`, { defaultValue: a.category })}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#64748B]">
                      {new Date(a.created_at).toLocaleDateString(i18n.language)}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-[#64748B]">{a.file_type}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col gap-1">
                        <StatusBadge status={a.encryption_status} />
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {t('vault.shamirTag', {
                            cipher: a.cipher_algorithm,
                            k: a.shamir_threshold_k,
                            n: a.shamir_total_n,
                          })}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-[#263445]">{a.access_policy_summary}</td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleDownload(a)}
                          title={t('vault.downloadSuccess', { name: a.name })}
                          className="rounded border border-[#E2E8F0] p-1.5 text-[#315A78] hover:bg-[#F7F9FB]"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            setEditingAsset(a);
                            setEditName(a.name);
                            setEditCat(a.category);
                            setEditDesc(a.description);
                          }}
                          title={t('common.edit')}
                          className="rounded border border-[#E2E8F0] p-1.5 text-[#263445] hover:bg-[#F7F9FB]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(a)}
                          title={t('common.delete')}
                          className="rounded border border-[#E2E8F0] p-1.5 text-[#DC2626] hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={t('vault.modalUploadTitle')}
        description={t('vault.modalUploadDesc')}
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files?.[0]) {
                const f = e.dataTransfer.files[0];
                setFile(f);
                if (!assetName) setAssetName(f.name);
              }
            }}
            className={`rounded-md border-2 border-dashed p-6 text-center transition-colors ${
              dragActive ? 'border-[#397F78] bg-[#EBF5F4]' : 'border-[#E2E8F0] bg-[#F7F9FB]'
            }`}
          >
            <Shield className="h-7 w-7 text-[#397F78] mx-auto" />
            <p className="mt-2 text-sm font-medium text-[#142B45]">
              {file ? file.name : t('vault.dropPrompt')}
            </p>
            <p className="mt-0.5 text-xs text-[#64748B]">{t('vault.dropHint')}</p>
            <label className="mt-3 inline-block cursor-pointer enterprise-btn-secondary text-xs">
              <span>{t('vault.chooseFile')}</span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.[0]) {
                    setFile(e.target.files[0]);
                    if (!assetName) setAssetName(e.target.files[0].name);
                  }
                }}
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.colName')}</label>
            <input
              type="text"
              required
              value={assetName}
              onChange={(e) => setAssetName(e.target.value)}
              className="enterprise-input"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.colCategory')}</label>
              <select
                value={assetCat}
                onChange={(e) => setAssetCat(e.target.value)}
                className="enterprise-input"
              >
                {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                  <option key={c} value={c}>{t(`vault.categories.${c}`)}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.shamirLabel')}</label>
              <input
                type="number"
                min={1}
                max={10}
                value={thresholdK}
                onChange={(e) => setThresholdK(Number(e.target.value))}
                className="enterprise-input"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.descriptionLabel')}</label>
            <textarea
              rows={2}
              value={assetDesc}
              onChange={(e) => setAssetDesc(e.target.value)}
              className="enterprise-input"
              placeholder={t('vault.descPlaceholder')}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUploadOpen(false)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" disabled={uploading} className="enterprise-btn-primary">
              {uploading ? t('vault.encryptingBtn') : t('vault.encryptStoreBtn')}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editingAsset)}
        onClose={() => setEditingAsset(null)}
        title={t('vault.modalEditTitle')}
      >
        <form onSubmit={handleUpdate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.colName')}</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="enterprise-input"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.colCategory')}</label>
            <select value={editCat} onChange={(e) => setEditCat(e.target.value)} className="enterprise-input">
              {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c} value={c}>{t(`vault.categories.${c}`)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#263445] mb-1">{t('vault.descriptionLabel')}</label>
            <textarea rows={2} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} className="enterprise-input" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingAsset(null)} className="enterprise-btn-secondary">
              {t('common.cancel')}
            </button>
            <button type="submit" className="enterprise-btn-primary">
              {t('common.saveChanges')}
            </button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}

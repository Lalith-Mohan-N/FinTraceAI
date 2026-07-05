import React, { useState, useCallback } from 'react';
import { UploadCloud, FileText, X, FileSpreadsheet, Image as ImageIcon, CheckCircle2, AlertCircle } from 'lucide-react';

const ACCEPTED = ['.pdf', '.csv', '.xlsx', '.xls', '.png', '.jpg', '.jpeg', '.tiff', '.mp4', '.avi', '.mov'];

function getFileType(name) {
  const ext = name.split('.').pop().toLowerCase();
  if (['pdf'].includes(ext)) return 'pdf';
  if (['csv'].includes(ext)) return 'csv';
  if (['xlsx', 'xls'].includes(ext)) return 'xlsx';
  if (['png', 'jpg', 'jpeg', 'tiff'].includes(ext)) return ext === 'jpeg' ? 'jpg' : ext;
  if (['mp4', 'avi', 'mov'].includes(ext)) return 'video';
  return 'other';
}

function FileIcon({ type }) {
  if (['csv', 'xlsx', 'xls'].includes(type)) return <FileSpreadsheet className="w-5 h-5 text-chart-2" />;
  if (['png', 'jpg', 'jpeg', 'tiff'].includes(type)) return <ImageIcon className="w-5 h-5 text-chart-3" />;
  if (['video'].includes(type)) return <FileText className="w-5 h-5 text-chart-4" />;
  return <FileText className="w-5 h-5 text-primary" />;
}

export default function UploadZone({ onFilesChange }) {
  const [isDragging, setIsDragging] = useState(false);
  const [files, setFiles] = useState([]);

  const handleDrop = useCallback((e) => {
    e.preventDefault();
    setIsDragging(false);
    const dropped = Array.from(e.dataTransfer.files);
    addFiles(dropped);
  }, []);

  const handleSelect = (e) => {
    const selected = Array.from(e.target.files);
    addFiles(selected);
  };

  const addFiles = (newFiles) => {
    const valid = newFiles.filter(f => {
      const ext = '.' + f.name.split('.').pop().toLowerCase();
      return ACCEPTED.includes(ext);
    });
    const withMeta = valid.map(f => ({
      file: f,
      name: f.name,
      size: f.size,
      type: getFileType(f.name),
      status: 'pending',
      progress: 0,
    }));
    setFiles(prev => [...prev, ...withMeta]);
    onFilesChange?.([...files, ...withMeta]);
  };

  const removeFile = (idx) => {
    setFiles(prev => {
      const next = prev.filter((_, i) => i !== idx);
      onFilesChange?.(next);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-sm p-10 text-center transition-all cursor-pointer ${
          isDragging ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50'
        }`}
        onClick={() => document.getElementById('file-input').click()}
      >
        <input
          id="file-input"
          type="file"
          multiple
          accept={ACCEPTED.join(',')}
          onChange={handleSelect}
          className="hidden"
        />
        <UploadCloud className={`w-12 h-12 mx-auto mb-3 ${isDragging ? 'text-primary' : 'text-muted-foreground'}`} />
        <p className="text-sm font-medium text-foreground mb-1">
          {isDragging ? 'Drop files to upload' : 'Drag & drop bank statements here'}
        </p>
        <p className="text-xs text-muted-foreground">
          or click to browse — PDF, CSV, XLSX, PNG, JPG, MP4 supported
        </p>
      </div>

      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((f, idx) => (
            <div key={idx} className="flex items-center gap-3 bg-card border border-border rounded-sm px-4 py-3">
              <FileIcon type={f.type} />
              <div className="flex-1 min-w-0">
                <div className="text-sm text-foreground font-medium truncate">{f.name}</div>
                <div className="text-xs text-muted-foreground">
                  {(f.size / 1024).toFixed(1)} KB · {f.type.toUpperCase()}
                </div>
              </div>
              <span className={`text-[10px] px-2 py-0.5 rounded-sm uppercase tracking-wide ${
                f.status === 'pending' ? 'bg-muted text-muted-foreground' :
                f.status === 'uploaded' ? 'bg-green-500/10 text-green-400' :
                'bg-red-500/10 text-red-400'
              }`}>
                {f.status === 'uploaded' && <CheckCircle2 className="w-3 h-3 inline mr-1" />}
                {f.status === 'failed' && <AlertCircle className="w-3 h-3 inline mr-1" />}
                {f.status}
              </span>
              <button onClick={() => removeFile(idx)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { getFileType };
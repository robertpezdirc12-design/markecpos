import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileCode2, X } from 'lucide-react';

interface FiscalXmlModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  schema?: string;
  xml: string;
  loading?: boolean;
  error?: string | null;
  fileName?: string;
}

export function FiscalXmlModal({
  isOpen,
  onClose,
  title,
  schema,
  xml,
  loading = false,
  error = null,
  fileName = 'fiskalizacija.xml',
}: FiscalXmlModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(xml);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted iframes
    }
  };

  const handleDownload = () => {
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/50 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fiscal-xml-title"
        className="bg-[#FFFFFF] rounded-lg border border-[#DEDFD8] w-full max-w-3xl max-h-[85vh] flex flex-col overflow-hidden"
        style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.16)' }}
      >
        <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <FileCode2 className="w-5 h-5 text-[#3D580B] shrink-0" />
            <div className="min-w-0">
              <h3 id="fiscal-xml-title" className="font-semibold text-[16px] text-[#282824] truncate">{title}</h3>
              {schema && (
                <p className="text-[11px] text-[#63635D] truncate">{schema}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!loading && !error && xml && (
              <>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="h-[34px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#256044]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Kopirano' : 'Kopiraj'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="h-[34px] px-3 rounded-md bg-[#282824] text-white text-[12px] font-medium hover:bg-black flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Prenesi .xml</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Zapri predogled XML"
              className="p-1.5 rounded-md text-[#63635D] hover:bg-[#DEDFD8]/50"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 bg-[#1E1E1B]">
          {loading ? (
            <div className="py-12 text-center text-[13px] text-[#DEDFD8]">
              Pripravljam SOAP XML sporočilo…
            </div>
          ) : error ? (
            <div className="p-4 rounded-md bg-[#FDECEC] text-[#AD3030] text-[13px]">
              {error}
            </div>
          ) : (
            <pre className="text-[12px] leading-relaxed font-mono text-[#E8EAE0] whitespace-pre-wrap break-all select-all">
              {xml}
            </pre>
          )}
        </div>

        <div className="px-5 py-2.5 border-t border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between text-[11px] text-[#63635D]">
          <span>markecpos · SOAP XML predogled za FURS / Porezno upravo (CIS)</span>
          <button
            type="button"
            onClick={onClose}
            className="h-[32px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#ecebe6]"
          >
            Zapri
          </button>
        </div>
      </div>
    </div>
  );
}

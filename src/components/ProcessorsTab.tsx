import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Cpu,
  ExternalLink,
  FileCode2,
  Globe,
  Loader2,
  RefreshCw,
  Search,
  ShieldAlert,
  Tv,
  Wrench,
} from 'lucide-react';
import { RECEIVER_PROCESSORS } from '../data/processors';
import type { ProcessorDefinition, ProcessorUpdatesResponse } from '../types';

interface ProcessorsTabProps {
  onQuickSearchModel: (modelQuery: string) => void;
}

const PROCESSOR_CACHE_KEY = 'softreceiver_processor_updates_v1';
const CLIENT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

function loadProcessorCache(): Record<string, ProcessorUpdatesResponse> {
  try {
    const raw = localStorage.getItem(PROCESSOR_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, ProcessorUpdatesResponse>)
      : {};
  } catch {
    return {};
  }
}

function isCacheFresh(entry?: ProcessorUpdatesResponse): boolean {
  if (!entry?.fetchedAt) return false;
  const age = Date.now() - new Date(entry.fetchedAt).getTime();
  return age >= 0 && age < CLIENT_CACHE_TTL_MS;
}

export const ProcessorsTab: React.FC<ProcessorsTabProps> = ({
  onQuickSearchModel,
}) => {
  const [filterText, setFilterText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cacheById, setCacheById] = useState<Record<string, ProcessorUpdatesResponse>>(
    () => loadProcessorCache()
  );
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(PROCESSOR_CACHE_KEY, JSON.stringify(cacheById));
    } catch {
      // Ignore storage quota issues
    }
  }, [cacheById]);

  const selectedProcessor: ProcessorDefinition | null = useMemo(
    () => RECEIVER_PROCESSORS.find((p) => p.id === selectedId) ?? null,
    [selectedId]
  );

  const filteredProcessors = useMemo(() => {
    const term = filterText.trim().toLowerCase();
    if (!term) return RECEIVER_PROCESSORS;
    return RECEIVER_PROCESSORS.filter(
      (proc) =>
        proc.name.toLowerCase().includes(term) ||
        proc.family.toLowerCase().includes(term) ||
        proc.chipsetCodes.some((c) => c.toLowerCase().includes(term)) ||
        proc.popularBrands.some((b) => b.toLowerCase().includes(term))
    );
  }, [filterText]);

  const fetchProcessorUpdates = useCallback(
    async (proc: ProcessorDefinition, forceRefresh = false) => {
      setErrorMsg(null);
      setIsLoading(true);
      try {
        const res = await fetch('/api/processor-updates', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            processorId: proc.id,
            processorName: proc.name,
            chipsetCodes: proc.chipsetCodes,
            popularBrands: proc.popularBrands,
            forceRefresh,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'تعذّر جلب تحديثات المعالج حالياً.');
        }
        const typed = data as ProcessorUpdatesResponse;
        setCacheById((prev) => ({
          ...prev,
          [proc.id]: typed,
        }));
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'حدث خطأ أثناء الاتصال بالخادم لجلب تحديثات المعالج.'
        );
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  // Automatically fetch latest firmwares & channel lists when entering a processor's dedicated page
  useEffect(() => {
    if (!selectedProcessor) return;
    setErrorMsg(null);
    const existing = cacheById[selectedProcessor.id];
    if (!isCacheFresh(existing)) {
      fetchProcessorUpdates(selectedProcessor, false);
    }
  }, [selectedProcessor, cacheById, fetchProcessorUpdates]);

  // Dedicated Processor Page View
  if (selectedProcessor) {
    const activeData = cacheById[selectedProcessor.id];
    const structured = activeData?.structured;

    return (
      <div className="space-y-5">
        {/* Top Back Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedId(null);
              setErrorMsg(null);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2 transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>كل معالجات الريسيفرات</span>
          </button>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => fetchProcessorUpdates(selectedProcessor, true)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'جاري التحديث...' : 'تحديث أحدث الملفات الآن'}</span>
          </button>
        </div>

        {/* Processor Identity Header Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {selectedProcessor.family}
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-slate-100" dir="ltr">
                {selectedProcessor.name}
              </h1>
            </div>
            {activeData?.fetchedAt && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                آخر جلب:{' '}
                {new Date(activeData.fetchedAt).toLocaleString('ar-EG', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5" dir="ltr">
            {selectedProcessor.chipsetCodes.map((code) => (
              <span
                key={code}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs text-slate-700 dark:text-slate-300"
              >
                {code}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <span className="block text-slate-500 dark:text-slate-400">صيغة السوفت</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100" dir="ltr">
                {selectedProcessor.firmwareFormat}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500 dark:text-slate-400">صيغة القنوات</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100" dir="ltr">
                {selectedProcessor.channelFormat}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500 dark:text-slate-400">اللودر الرسمي</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100" dir="ltr">
                {selectedProcessor.loaderTool}
              </strong>
            </div>
            <div>
              <span className="block text-slate-500 dark:text-slate-400">ملف الإنقاذ USB</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100" dir="ltr">
                {selectedProcessor.recoveryFileName}
              </strong>
            </div>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <strong>شاشة معلومات النسخة:</strong> {selectedProcessor.infoScreenShortcut}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <strong className="text-slate-800 dark:text-slate-200">أجهزة شائعة (اضغط للبحث المباشر):</strong>
              {selectedProcessor.popularBrands.map((brand) => (
                <button
                  key={brand}
                  type="button"
                  onClick={() => onQuickSearchModel(`${brand} ${selectedProcessor.shortName}`)}
                  className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 text-[11px] font-medium transition-colors"
                >
                  {brand}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span className="leading-relaxed">{selectedProcessor.conversionNote}</span>
          </div>
        </section>

        {/* Error state */}
        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2.5 text-sm text-rose-800 dark:text-rose-200">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => fetchProcessorUpdates(selectedProcessor, true)}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Loading State */}
        {isLoading && !activeData && (
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
            <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin mx-auto" />
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              جاري جلب أحدث السوفتات وملفات القنوات لمعالج {selectedProcessor.shortName}...
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يتم البحث تلقائياً على الإنترنت عن أحدث التحديثات والروابط المتوافقة
            </p>
          </div>
        )}

        {/* Live Structured Updates */}
        {structured && (
          <div className="space-y-5">
            {structured.summary && (
              <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {structured.summary}
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
              {/* Latest Firmwares */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <FileCode2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      أحدث السوفتات (Firmware)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      آخر الإصدارات المتوفرة لعائلة {selectedProcessor.shortName}
                    </p>
                  </div>
                </div>

                {structured.firmwares?.length > 0 ? (
                  <div className="space-y-3">
                    {structured.firmwares.map((fw, idx) => (
                      <div
                        key={`${fw.title}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                            {fw.title}
                          </div>
                          {fw.version && (
                            <span
                              className="px-2 py-0.5 rounded-md bg-blue-600/10 text-blue-700 dark:text-blue-300 font-mono text-[11px] font-semibold shrink-0"
                              dir="ltr"
                            >
                              {fw.version}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {fw.releaseDate && (
                            <span className="font-mono tabular-nums" dir="ltr">
                              {fw.releaseDate}
                            </span>
                          )}
                          {fw.fileFormat && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono" dir="ltr">
                                {fw.fileFormat}
                              </span>
                            </>
                          )}
                        </div>
                        {fw.compatibilityNote && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {fw.compatibilityNote}
                          </p>
                        )}
                        {fw.url && (
                          <a
                            href={fw.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline pt-1"
                          >
                            <span>{fw.sourceTitle || 'رابط المصدر'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    لم يتم العثور على سوفتات مفصلة حالياً؛ راجع روابط الإنترنت بالأسفل.
                  </p>
                )}
              </section>

              {/* Latest Channel Lists */}
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-teal-600/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                    <Tv className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                      أحدث ملفات القنوات (Channels)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      ملفات قنوات نايل سات ومتعدد الأقمار المتوافقة
                    </p>
                  </div>
                </div>

                {structured.channelLists?.length > 0 ? (
                  <div className="space-y-3">
                    {structured.channelLists.map((ch, idx) => (
                      <div
                        key={`${ch.title}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                      >
                        <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {ch.title}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {ch.releaseDate && (
                            <span className="font-mono tabular-nums" dir="ltr">
                              {ch.releaseDate}
                            </span>
                          )}
                          {ch.satellites?.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{ch.satellites.join(' / ')}</span>
                            </>
                          )}
                          {ch.fileFormat && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono" dir="ltr">
                                {ch.fileFormat}
                              </span>
                            </>
                          )}
                        </div>
                        {ch.uploadMode && (
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            <strong>طريقة الرفع الآمن:</strong> {ch.uploadMode}
                          </p>
                        )}
                        {ch.url && (
                          <a
                            href={ch.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline pt-1"
                          >
                            <span>{ch.sourceTitle || 'رابط ملف القنوات'}</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    لم يتم العثور على ملفات قنوات مفصلة حالياً؛ راجع روابط الإنترنت بالأسفل.
                  </p>
                )}
              </section>
            </div>

            {structured.safetyTips?.length > 0 && (
              <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                  <span>إرشادات التحديث الآمن لهذا المعالج</span>
                </h3>
                <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {structured.safetyTips.map((tip, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span className="leading-relaxed">{tip}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}

        {/* Fallback Raw Text if structured JSON failed */}
        {activeData && !structured && activeData.rawText && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
            <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
              {activeData.rawText}
            </div>
          </section>
        )}

        {/* Grounding Web Sources */}
        {activeData?.groundingSources && activeData.groundingSources.length > 0 && (
          <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>المصادر الحية على الإنترنت ({activeData.groundingSources.length})</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {activeData.groundingSources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 hover:border-blue-500/60 transition-colors"
                >
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                    {src.title}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  }

  // Processors Directory Grid View
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-display font-bold text-slate-900 dark:text-slate-100">
            معالجات الريسيفرات وتحديثاتها التلقائية
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            اختر المعالج لفتح صفحته الخاصة وجلب أحدث السوفتات وملفات القنوات تلقائياً
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="تصفية بالمعالج أو الماركة (1506، سيناتور...)"
            className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-9 pl-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {filteredProcessors.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
          <Cpu className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            لا يوجد معالج يطابق «{filterText}»
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredProcessors.map((proc) => {
            const cached = cacheById[proc.id];
            const fwCount = cached?.structured?.firmwares?.length ?? 0;
            const chCount = cached?.structured?.channelLists?.length ?? 0;

            return (
              <button
                key={proc.id}
                type="button"
                onClick={() => setSelectedId(proc.id)}
                className="text-right rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500/70 p-5 space-y-3 transition-colors group"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                      <Cpu className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors truncate" dir="ltr">
                        {proc.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {proc.family}
                      </div>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                    فتح الصفحة ←
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5" dir="ltr">
                  {proc.chipsetCodes.slice(0, 4).map((code) => (
                    <span
                      key={code}
                      className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      {code}
                    </span>
                  ))}
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                  <strong className="text-slate-800 dark:text-slate-200">أجهزة شائعة:</strong>{' '}
                  {proc.popularBrands.join('، ')}
                </p>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    الملفات:{' '}
                    <strong className="font-mono text-slate-700 dark:text-slate-200" dir="ltr">
                      {proc.firmwareFormat} / {proc.channelFormat}
                    </strong>
                  </span>
                  {cached ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium tabular-nums">
                      محدّث ({fwCount} سوفت · {chCount} قنوات)
                    </span>
                  ) : (
                    <span>جلب التحديثات تلقائياً عند الفتح</span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

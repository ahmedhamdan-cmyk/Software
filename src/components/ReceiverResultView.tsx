import React from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bookmark,
  BookmarkCheck,
  Camera,
  CheckCircle2,
  Cpu,
  ExternalLink,
  FileCode2,
  Globe,
  RotateCcw,
  ShieldCheck,
  Tv,
  Wifi,
  Wrench,
} from 'lucide-react';
import type { ConversionActionPreference, SearchUpdatesResponse } from '../types';

interface ReceiverResultViewProps {
  response: SearchUpdatesResponse;
  isSaved: boolean;
  onToggleSave: () => void;
  preferredAction?: ConversionActionPreference;
  onSwitchConversionAction?: (action: ConversionActionPreference) => void;
  onOpenCamera?: () => void;
}

const REVERT_METHOD_LABELS: Record<string, string> = {
  usb_direct: 'عبر الفلاشة USB مباشرة',
  usb_renamed: 'فلاشة USB مع إعادة تسمية الملف (مثل rom.bin)',
  rs232_loader_dump: 'كمبيوتر + وصلة RS232 + لودر ودامب أصلي',
  flash_programmer: 'شحن الفلاشة بالمبرمجة (CH341A)',
  unknown: 'حسب حالة البوتلودر (فحص باللودر عند الرفض)',
};

export const ReceiverResultView: React.FC<ReceiverResultViewProps> = ({
  response,
  isSaved,
  onToggleSave,
  preferredAction,
  onSwitchConversionAction,
  onOpenCamera,
}) => {
  const { structured, rawText, groundingSources, webSearchQueries } = response;

  if (!structured) {
    return (
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            نتائج البحث على الإنترنت
          </h2>
          <button
            type="button"
            onClick={onToggleSave}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 shrink-0"
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="w-4 h-4 text-blue-600" />
                <span>محفوظ</span>
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                <span>حفظ</span>
              </>
            )}
          </button>
        </div>

        <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
          {rawText}
        </div>

        {groundingSources.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600" />
              <span>مصادر الإنترنت المكتشفة</span>
            </h3>
            <ul className="space-y-2">
              {groundingSources.map((src, idx) => (
                <li key={`${src.url}-${idx}`}>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-blue-500/60 transition-colors"
                  >
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400 truncate">
                      {src.title}
                    </span>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  const conv = structured.conversionAnalysis;
  const resolvedStatus =
    conv?.status ||
    (conv?.isConverted ? 'converted' : 'original');
  const isConvertedOrLikely =
    Boolean(conv?.isConverted) ||
    resolvedStatus === 'converted' ||
    resolvedStatus === 'likely_converted';
  const isNeedsCheck = resolvedStatus === 'needs_check';

  const revertMethodText =
    (conv?.revertToOriginalMethod &&
      REVERT_METHOD_LABELS[conv.revertToOriginalMethod]) ||
    conv?.revertToOriginalMethod ||
    REVERT_METHOD_LABELS.unknown;

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 leading-snug">
              {structured.receiverTitle}
            </h2>
            {structured.chipsetAndBoard && (
              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                <Cpu className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="font-mono" dir="ltr">
                  {structured.chipsetAndBoard}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onToggleSave}
            className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 shrink-0 transition-colors ${
              isSaved
                ? 'border-blue-600/30 bg-blue-600/10 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {isSaved ? (
              <>
                <BookmarkCheck className="w-4 h-4" />
                <span>في السجل</span>
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                <span>حفظ الجهاز</span>
              </>
            )}
          </button>
        </div>

        {structured.summary && (
          <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
            {structured.summary}
          </p>
        )}

        {structured.compatibilityWarning && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <span className="leading-relaxed">{structured.compatibilityWarning}</span>
          </div>
        )}
      </section>

      {/* Automatic Conversion Diagnosis Card */}
      {conv && (
        <section
          className={`rounded-2xl border p-5 sm:p-6 space-y-4 ${
            isConvertedOrLikely
              ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-300/80 dark:border-amber-800/70'
              : isNeedsCheck
                ? 'bg-blue-50/40 dark:bg-blue-950/15 border-blue-300/70 dark:border-blue-800/60'
                : 'bg-emerald-50/35 dark:bg-emerald-950/15 border-emerald-300/70 dark:border-emerald-800/60'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  isConvertedOrLikely
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : isNeedsCheck
                      ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {isConvertedOrLikely ? (
                  <ArrowLeftRight className="w-5 h-5" />
                ) : isNeedsCheck ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {resolvedStatus === 'converted'
                    ? 'نتيجة الفحص التلقائي: الجهاز عليه سوفت تحويل سابق'
                    : isConvertedOrLikely
                      ? 'نتيجة الفحص التلقائي: يُرجّح وجود سوفت تحويل سابق'
                      : isNeedsCheck
                        ? 'نتيجة الفحص التلقائي: يُفضّل تصوير شاشة النسخة لحسم التحويل'
                        : 'نتيجة الفحص التلقائي: السوفت أصلي (غير محوّل)'}
                </h3>
                {(conv.detectedOriginalModel || conv.currentConvertedSoftware) && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {conv.detectedOriginalModel && (
                      <span>الأصل: {conv.detectedOriginalModel}</span>
                    )}
                    {conv.detectedOriginalModel && conv.currentConvertedSoftware && (
                      <span className="mx-1.5">←</span>
                    )}
                    {conv.currentConvertedSoftware && (
                      <span>السوفت الحالي: {conv.currentConvertedSoftware}</span>
                    )}
                  </p>
                )}
              </div>
            </div>

            {isConvertedOrLikely && onSwitchConversionAction && (
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => onSwitchConversionAction('stay_converted')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors ${
                    preferredAction !== 'revert_original'
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-blue-500'
                  }`}
                >
                  تحديث على التحويل الحالي
                </button>
                <button
                  type="button"
                  onClick={() => onSwitchConversionAction('revert_original')}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1 ${
                    preferredAction === 'revert_original'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-500'
                  }`}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>فك التحويل والرجوع للأصلي</span>
                </button>
              </div>
            )}

            {isNeedsCheck && onOpenCamera && (
              <button
                type="button"
                onClick={onOpenCamera}
                className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>تصوير شاشة STB Info للتحقق</span>
              </button>
            )}
          </div>

          {conv.detectionEvidence && (
            <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
              <strong>سبب التحديد التلقائي:</strong> {conv.detectionEvidence}
            </p>
          )}

          {conv.activeFirmwareTarget && (
            <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              {conv.activeFirmwareTarget}
            </div>
          )}

          {conv.explanation && (
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              {conv.explanation}
            </p>
          )}

          {(isConvertedOrLikely || (conv.revertToOriginalSteps && conv.revertToOriginalSteps.length > 0)) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {conv.stayOnConversionAdvice && (
                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-blue-700 dark:text-blue-400">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>المسار 1: الاستمرار على التحويل الحالي</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {conv.stayOnConversionAdvice}
                  </p>
                </div>
              )}

              <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-400">
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>المسار 2: الرجوع للسوفت الأصلي (فك التحويل)</span>
                </div>
                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  الطريقة المطلوبة:{' '}
                  <span className="text-amber-700 dark:text-amber-300">
                    {revertMethodText}
                  </span>
                </div>
                {conv.revertToOriginalSteps && conv.revertToOriginalSteps.length > 0 && (
                  <ol className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 pt-1">
                    {conv.revertToOriginalSteps.map((step, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-[11px] font-bold text-amber-600 dark:text-amber-400 shrink-0 mt-0.5 tabular-nums">
                          {i + 1}.
                        </span>
                        <span className="leading-relaxed">{step}</span>
                      </li>
                    ))}
                  </ol>
                )}
              {conv.loaderOrDumpSearchHints && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <strong>أداة / صيغة اللودر والدامب:</strong> {conv.loaderOrDumpSearchHints}
                </p>
              )}
              </div>
            </div>
          )}

          {conv.remoteAndWifiNotes && (
            <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
              <Wifi className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                <strong>الريموت والواي فاي والواجهة:</strong> {conv.remoteAndWifiNotes}
              </span>
            </div>
          )}
        </section>
      )}

      {/* Firmware & Channel List 2-column grid on wide screens */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Latest Firmware Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <FileCode2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  أحدث سوفت وير (Firmware)
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {structured.firmware?.found ? 'متوفر' : 'غير مؤكد'}
              </span>
            </div>

            {/* Unboxed metadata row */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400 pb-4 border-b border-slate-100 dark:border-slate-800">
              <span>
                الإصدار:{' '}
                <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100" dir="ltr">
                  {structured.firmware?.latestVersion || 'غير محدد'}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                التاريخ:{' '}
                <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200" dir="ltr">
                  {structured.firmware?.releaseDate || 'حديث'}
                </strong>
              </span>
              {structured.firmware?.fileFormat && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    الصيغة:{' '}
                    <strong className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                      {structured.firmware.fileFormat}
                    </strong>
                  </span>
                </>
              )}
            </div>

            {structured.firmware?.changelog && structured.firmware.changelog.length > 0 && (
              <ul className="mt-4 space-y-2 text-sm text-slate-700 dark:text-slate-300">
                {structured.firmware.changelog.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}

            {structured.firmware?.notes && (
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {structured.firmware.notes}
              </p>
            )}
          </div>

          {structured.firmware?.sources && structured.firmware.sources.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                روابط ومواقع السوفت وير:
              </p>
              {structured.firmware.sources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-blue-500/60 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-blue-600 dark:text-blue-400 truncate">
                      {src.title || src.url}
                    </div>
                    {src.description && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {src.description}
                      </div>
                    )}
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </section>

        {/* Latest Channel List Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-600/10 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                  <Tv className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  أحدث ملف قنوات (Channels)
                </h3>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {structured.channelList?.found ? 'متوفر' : 'غير مؤكد'}
              </span>
            </div>

            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-2">
              {structured.channelList?.title || 'ملف قنوات نايل سات عربي حديث'}
            </p>

            {/* Unboxed metadata row */}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 dark:text-slate-400 pb-4 border-b border-slate-100 dark:border-slate-800">
              <span>
                التاريخ:{' '}
                <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200" dir="ltr">
                  {structured.channelList?.releaseDate || 'حديث'}
                </strong>
              </span>
              {structured.channelList?.satellites?.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{structured.channelList.satellites.join(' / ')}</span>
                </>
              )}
              {structured.channelList?.fileFormat && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    الصيغة:{' '}
                    <strong className="font-mono text-slate-800 dark:text-slate-200" dir="ltr">
                      {structured.channelList.fileFormat}
                    </strong>
                  </span>
                </>
              )}
            </div>

            {structured.channelList?.notes && (
              <p className="mt-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {structured.channelList.notes}
              </p>
            )}
          </div>

          {structured.channelList?.sources && structured.channelList.sources.length > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                روابط ومواقع ملف القنوات:
              </p>
              {structured.channelList.sources.map((src, idx) => (
                <a
                  key={`${src.url}-${idx}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3 hover:border-teal-500/60 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium text-teal-700 dark:text-teal-400 truncate">
                      {src.title || src.url}
                    </div>
                    {src.description && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {src.description}
                      </div>
                    )}
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Verified Google Search Grounding Sources */}
      {groundingSources.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>نتائج الإنترنت المباشرة ({groundingSources.length})</span>
            </h3>
            {webSearchQueries.length > 0 && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]" dir="ltr">
                {webSearchQueries[0]}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {groundingSources.map((src, idx) => (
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

      {/* Flashing Steps */}
      {structured.flashingSteps && structured.flashingSteps.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 mb-4">
            <Wrench className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <span>خطوات التحديث الآمنة عبر الفلاشة</span>
          </h3>
          <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
            {structured.flashingSteps.map((step, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
};

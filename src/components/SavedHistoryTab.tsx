import React, { useState } from 'react';
import { Bookmark, BookmarkCheck, Trash2, Search, Clock } from 'lucide-react';
import type { SavedReceiverRecord } from '../types';

interface SavedHistoryTabProps {
  records: SavedReceiverRecord[];
  onSelectRecord: (record: SavedReceiverRecord) => void;
  onRefreshRecord: (record: SavedReceiverRecord) => void;
  onToggleFavorite: (id: string) => void;
  onDeleteRecord: (id: string) => void;
}

export const SavedHistoryTab: React.FC<SavedHistoryTabProps> = ({
  records,
  onSelectRecord,
  onRefreshRecord,
  onToggleFavorite,
  onDeleteRecord,
}) => {
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');

  const visibleRecords =
    filter === 'favorites' ? records.filter((r) => r.isFavorite) : records;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
            سجل الأجهزة والبحث
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            الأجهزة التي قمت بفحصها أو حفظها محفوظة على هاتفك للوصول السريع
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === 'all'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            الكل ({records.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('favorites')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              filter === 'favorites'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            المفضلة
          </button>
        </div>
      </div>

      {visibleRecords.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center">
          <Clock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {filter === 'favorites'
              ? 'لا توجد أجهزة مفضلة بعد'
              : 'سجل الأجهزة فارغ حالياً'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ابحث عن أي ريسيفر بالكتابة أو الكاميرا وسيظهر هنا تلقائياً
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleRecords.map((rec) => (
            <div
              key={rec.id}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3"
            >
              <button
                type="button"
                onClick={() => onSelectRecord(rec)}
                className="text-right w-full group"
              >
                <div className="text-base font-bold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                  {rec.receiverTitle || rec.query}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {rec.conversion?.isConverted && (
                    <>
                      <span className="text-amber-700 dark:text-amber-400 font-medium">
                        جهاز محوّل
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  {rec.chipsetAndBoard && (
                    <>
                      <span className="font-mono" dir="ltr">
                        {rec.chipsetAndBoard}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  {rec.latestFirmwareVersion && (
                    <>
                      <span className="font-mono tabular-nums" dir="ltr">
                        SW: {rec.latestFirmwareVersion}
                      </span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="tabular-nums">
                    {new Date(rec.savedAt).toLocaleDateString('ar-EG', {
                      month: 'short',
                      day: 'numeric',
                    })}
                  </span>
                </div>
              </button>

              <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onRefreshRecord(rec)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-blue-600/10 text-blue-700 dark:text-blue-300 hover:bg-blue-600/15 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>فحص تحديث أحدث</span>
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(rec.id)}
                    aria-label={rec.isFavorite ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    {rec.isFavorite ? (
                      <BookmarkCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <Bookmark className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteRecord(rec.id)}
                    aria-label="حذف من السجل"
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

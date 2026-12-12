'use client';

import React, { useState, useEffect } from 'react';
import { useLanguage } from '@/lib/i18n/LanguageContext';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { AppLoader } from '@/components/ui/AppLoader';

export const AuditView: React.FC = () => {
  const { t } = useLanguage();

  const [logs, setLogs] = useState<any[]>([]);
  const [filterAction, setFilterAction] = useState('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchLogs();
  }, [filterAction]);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      let url = '/api/audit';
      if (filterAction !== 'ALL') url += `?action=${filterAction}`;
      const res = await fetch(url);
      const data = await res.json();
      if (data.logs) setLogs(data.logs);
    } catch {
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-[#FAF8F5] text-[#222222]">
      <div className="p-4 bg-[#FFFFFF] border-b border-[#E5DFD7] flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-[#222222] flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-[#A66A35]" />
            <span>{t('auditLogsTitle')}</span>
          </h2>
          <p className="text-xs text-[#5C5852]">Immutable forensic security log of all terminal actions</p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <select
            value={filterAction}
            onChange={(e) => setFilterAction(e.target.value)}
            className="border border-[#D4CCC0] rounded-lg px-3 py-1.5 bg-[#FFFFFF] text-[#222222] focus:border-[#A66A35] focus:outline-hidden"
          >
            <option value="ALL">All Actions</option>
            <option value="LOGIN">Logins</option>
            <option value="CREATE_INVOICE">Invoices Created</option>
            <option value="CANCEL_INVOICE">Invoices Cancelled</option>
            <option value="STOCK_ADJUST">Stock Adjustments</option>
            <option value="SETTINGS_CHANGE">Settings Changed</option>
            <option value="BACKUP_EXPORT">Backup Snapshots</option>
          </select>

          <button
            type="button"
            disabled={loading}
            onClick={fetchLogs}
            className="p-1.5 border border-[#D4CCC0] rounded-lg bg-[#FFFFFF] hover:bg-[#F2EEE8] text-[#5C5852] transition-colors disabled:opacity-50 inline-flex items-center justify-center cursor-pointer"
            title="Refresh"
          >
            {loading ? <AppLoader size="sm" /> : <RefreshCw className="w-4 h-4 text-[#5C5852]" />}
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        <div className="bg-[#FFFFFF] border border-[#E5DFD7] rounded-xl overflow-hidden shadow-2xs">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#F2EEE8] text-[#5C5852] uppercase text-[10px] font-bold sticky top-0 border-b border-[#E5DFD7] tracking-wider">
              <tr>
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-3">Action</th>
                <th className="py-2.5 px-3">Performed By</th>
                <th className="py-2.5 px-3">Entity</th>
                <th className="py-2.5 px-4">Audit Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFD7]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-0">
                    <AppLoader size="lg" label="Loading audit trail..." />
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-[#5C5852]">
                    No audit trail recorded.
                  </td>
                </tr>
              ) : (
                logs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F5] transition-colors">
                    <td className="py-2.5 px-4 text-[#5C5852] font-mono text-[11px] whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="px-2 py-0.5 rounded-sm font-mono font-bold text-[10px] bg-[#F2EEE8] text-[#222222] border border-[#E5DFD7]">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-[#222222]">{log.performedByName}</div>
                      <div className="text-[10px] text-[#A66A35] font-mono font-semibold">{log.performedByRole}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[10px] text-[#5C5852]">
                      {log.entityType || '-'}
                    </td>
                    <td className="py-2.5 px-4 text-[#222222]">
                      <div>{log.newValue}</div>
                      {log.oldValue && (
                        <div className="text-[10px] text-[#8A8278] font-mono mt-0.5">
                          Prev: {log.oldValue}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

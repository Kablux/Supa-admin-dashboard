import ExportModal, { ExportColumn } from "../ExportModal";
import { fetchPendingApprovalApi, fetchTransactionsApi, unwrapTransactionsPage } from "../../api/xhr";
import {
  ApprovalQueueStatus,
  FetchTransactionsParams,
  Transaction,
  TransactionDetail,
} from "../../types/common.types";
import {
  PENDING_WITHDRAWAL_FILTERS,
  formatStatusLabel,
  normalizePendingRow,
  recipientOf,
  rejectionReasonOf,
} from "./withdrawalConfig";

const TRANSACTION_COLUMNS: ExportColumn[] = [
  { key: "id", label: "Transaction ID", default: true },
  { key: "reference", label: "Reference", default: true },
  { key: "created_at", label: "Date", default: true },
  { key: "user_name", label: "User", default: true },
  { key: "user_email", label: "Email", default: true },
  { key: "user_type", label: "User Type" },
  { key: "type", label: "Type", default: true },
  { key: "direction", label: "Direction", default: true },
  { key: "amount", label: "Amount (NGN)", default: true },
  { key: "status", label: "Status", default: true },
  { key: "channel", label: "Channel" },
];


const withdrawalColumns = (status: ApprovalQueueStatus): ExportColumn[] => [
  ...TRANSACTION_COLUMNS.filter((c) => !["direction", "type"].includes(c.key)),
  { key: "bank_name", label: "Bank", default: true },
  { key: "account_number", label: "Account Number", default: true },
  { key: "account_name", label: "Account Name" },
  ...(status === "rejected" ? [{ key: "decline_reason", label: "Decline Reason", default: true }] : []),
];

const toExportRow = (tx: Transaction | TransactionDetail): Record<string, unknown> => ({
  ...tx,
  status: formatStatusLabel(tx.status),
  amount: Number(tx.amount),
  created_at: tx.created_at ? new Date(tx.created_at).toLocaleString("en-NG") : "",
});

const recipientField = (tx: TransactionDetail, key: "bank_name" | "account_number" | "account_name") =>
  recipientOf(tx)?.[key] ?? "";

export type ExportTransactionsTarget =
  | { view: "all"; params: FetchTransactionsParams }
  | { view: "withdrawals"; status: ApprovalQueueStatus; search?: string };

interface ExportTransactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /**the filtered transactions list, or one withdrawal queue. */
  target: ExportTransactionsTarget;
}

export default function ExportTransactionsModal({ isOpen, onClose, target }: ExportTransactionsModalProps) {
  if (target.view === "withdrawals") {
    const declined = target.status === "rejected";
    return (
      <ExportModal
        isOpen={isOpen}
        onClose={onClose}
        title={declined ? "Export Declined Withdrawals" : "Export Pending Withdrawals"}
        entityLabel={declined ? "declined withdrawals" : "pending withdrawals"}
        fileBaseName={declined ? "declined_withdrawals_export" : "pending_withdrawals_export"}
        columns={withdrawalColumns(target.status)}
        fetchPage={async (page, page_size) => {
          // Same params as the on-screen queue (see fetchPendingApprovals).
          const res = await fetchPendingApprovalApi({
            page,
            page_size,
            search: target.search,
            status: target.status,
            ...PENDING_WITHDRAWAL_FILTERS,
          });
          const results = (res.results || []).map((raw) => {
            const tx = normalizePendingRow(raw);
            return {
              ...toExportRow(tx),
              bank_name: recipientField(tx, "bank_name"),
              account_number: recipientField(tx, "account_number"),
              account_name: recipientField(tx, "account_name"),
              decline_reason: rejectionReasonOf(tx) ?? "",
            };
          });
          return { results, count: res.count || 0 };
        }}
      />
    );
  }

  return (
    <ExportModal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Transactions"
      entityLabel="transactions"
      fileBaseName="transactions_export"
      columns={TRANSACTION_COLUMNS}
      fetchPage={async (page, page_size) => {
        const res = unwrapTransactionsPage(await fetchTransactionsApi({ ...target.params, page, page_size }));
        return { results: res.results.map(toExportRow), count: res.count };
      }}
    />
  );
}

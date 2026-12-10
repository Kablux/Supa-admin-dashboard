import { CourierRider } from "../../types/common.types";

/**
 * Which actions apply to a courier rider. Shared by the details modal (single rider)
 * and the bulk actions, so both always follow the same rules.
 */
export const KYC_REVIEWABLE = ["UNDER_REVIEW", "NEEDS_RESUBMISSION"];

const accountStatusOf = (rider: CourierRider) => rider.account_status?.toUpperCase();

export const canApproveKyc = (rider: CourierRider) => KYC_REVIEWABLE.includes(rider.kyc_status);

export const canRejectKyc = (rider: CourierRider) =>
  canApproveKyc(rider) && accountStatusOf(rider) === "PENDING_APPROVAL";

export const canSuspend = (rider: CourierRider) => accountStatusOf(rider) === "ACTIVE";

export const canUnsuspend = (rider: CourierRider) => accountStatusOf(rider) === "SUSPENDED";

export const riderFullName = (rider?: CourierRider | null) =>
  rider ? `${rider.first_name} ${rider.last_name}`.trim() || rider.email : undefined;

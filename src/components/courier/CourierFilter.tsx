import React from "react";
import {
  Box,
  FormControl,
  Select,
  MenuItem,
} from "@mui/material";

interface CourierFiltersProps {
  accountStatus: string;
  kycStatus: string;
  vehicleType: string;

  activeTab: "riders" | "users" | "referrals";

  onAccountStatusChange: (value: string) => void;
  onKycStatusChange: (value: string) => void;
  onVehicleTypeChange: (value: string) => void;
}

type FilterOption = { value: string; label: string };

/** Filter options per API param. Also used to validate the matching URL params*/
export const COURIER_FILTER_OPTIONS = {
  account_status: [
    { value: "ACTIVE", label: "Active" },
    { value: "PENDING_APPROVAL", label: "Pending Approval" },
    { value: "PENDING_EMAIL_VERIFICATION", label: "Pending Email Verification" },
    { value: "SUSPENDED", label: "Suspended" },
  ],
  kyc_status: [
    { value: "UNDER_REVIEW", label: "Under Review" },
    { value: "NEEDS_RESUBMISSION", label: "Needs Resubmission" },
    { value: "NOT_SUBMITTED", label: "Not Submitted" },
    { value: "VERIFIED", label: "Verified" },
  ],
  vehicle_type: [
    { value: "BICYCLE", label: "Bicycle" },
    { value: "MOTORCYCLE", label: "Motorcycle" },
    { value: "CAR", label: "Car" },
    { value: "VAN", label: "Van" },
  ],
} satisfies Record<string, FilterOption[]>;


const renderOptions = (options: FilterOption[]) =>
  options.map((o) => (
    <MenuItem key={o.value} value={o.value} sx={{ fontSize: 14 }}>
      {o.label}
    </MenuItem>
  ));

const selectSx = {
  fontSize: 14,
  borderRadius: "8px",
  backgroundColor: "var(--bg-secondary)",
  color: "var(--text-secondary)",
  "& .MuiOutlinedInput-notchedOutline": {
    borderColor: "var(--border)",
  },
  "&:hover .MuiOutlinedInput-notchedOutline": {
    borderColor: "var(--accent-gold)",
  },
  "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
    borderColor: "var(--accent-gold)",
    borderWidth: "1px",
  },
  "& .MuiSelect-icon": {
    color: "var(--text-muted)",
  },
} as const;

const CourierFilters: React.FC<CourierFiltersProps> = ({
  accountStatus,
  kycStatus,
  vehicleType,
  activeTab,
  onAccountStatusChange,
  onKycStatusChange,
  onVehicleTypeChange,
}) => {
  return (
    <Box sx={{ mb: 3 }}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          flexWrap: "wrap",
        }}
      >
        {/* Account Status Filter */}
        <FormControl size="small" sx={{ minWidth: 150 }}>
          <Select
            value={accountStatus}
            displayEmpty
            onChange={(e) => onAccountStatusChange(e.target.value as string)}
            sx={selectSx}
          >
            <MenuItem value="" sx={{ fontSize: 14 }}>
              All Statuses
            </MenuItem>
            {renderOptions(COURIER_FILTER_OPTIONS.account_status)}
          </Select>
        </FormControl>

        {activeTab === "riders" && (
          <>
            {/* KYC Status Filter */}
            <FormControl size="small" sx={{ minWidth: 160 }}>
              <Select
                value={kycStatus}
                displayEmpty
                onChange={(e) => onKycStatusChange(e.target.value as string)}
                sx={selectSx}
              >
                <MenuItem value="" sx={{ fontSize: 14 }}>
                  All KYC Statuses
                </MenuItem>
                {renderOptions(COURIER_FILTER_OPTIONS.kyc_status)}
              </Select>
            </FormControl>

            {/* Vehicle Type Filter */}
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <Select
                value={vehicleType}
                displayEmpty
                onChange={(e) => onVehicleTypeChange(e.target.value as string)}
                sx={selectSx}
              >
                <MenuItem value="" sx={{ fontSize: 14 }}>
                  All Vehicles
                </MenuItem>
                {renderOptions(COURIER_FILTER_OPTIONS.vehicle_type)}
              </Select>
            </FormControl>
          </>
        )}
      </Box>
    </Box>
  );
};

export default CourierFilters;
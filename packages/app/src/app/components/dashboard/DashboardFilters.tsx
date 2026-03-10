import { useState, useEffect } from 'react';
import { Group, Select, MultiSelect, Button, Checkbox, Text, Collapse, Box } from '@mantine/core';
import { useDisclosure, useMediaQuery } from '@mantine/hooks';
import { DatePickerInput, DatesRangeValue } from '@mantine/dates';
import { IconFilter, IconSelector } from '@tabler/icons-react';
import '@mantine/dates/styles.css';

export interface FilterState {
  project: string | null;
  state: string | null;
  status: string | null;
  billCategory: string | null;
  dateRange: [Date | null, Date | null];
  dateType?: 'invoiceDate' | 'submissionDate' | 'paymentDate'; // Added for Ageing Analysis
}

interface DashboardFiltersProps {
  projects: string[];
  states: string[];
  statuses: string[];
  billCategories: string[];
  filters: FilterState;
  onFilterChange: (newFilters: FilterState) => void;
  // Deductions Support
  showDeductionsFilter?: boolean;
  deductionOptions?: string[];
  selectedDeductions?: string[];
  onDeductionsChange?: (val: string[]) => void;
  projectDisabled?: boolean;
  statusDisabled?: boolean; // Added support for fixed status
  mobileActions?: React.ReactNode;
}

export function DashboardFilters({
  projects,
  states,
  statuses,
  billCategories,
  filters,
  onFilterChange,
  showDeductionsFilter,
  deductionOptions,
  selectedDeductions,
  onDeductionsChange,
  projectDisabled,
  statusDisabled,
  mobileActions
}: DashboardFiltersProps) {

  // --- Financial Year Presets Logic ---
  const [fyPresets, setFyPresets] = useState<any[]>([]);

  useEffect(() => {
    const generateFYPresets = () => {
      const today = new Date();
      const currentMonth = today.getMonth(); // 0-11
      const currentYear = today.getFullYear();

      const startYear = currentMonth >= 3 ? currentYear : currentYear - 1;

      const presets = [];
      for (let i = 0; i < 5; i++) {
        const y = startYear - i;
        const nextY = y + 1;
        const shortNextY = nextY.toString().slice(-2);

        const startDate = new Date(y, 3, 1);
        const endDate = new Date(nextY, 2, 31);

        presets.push({
          label: `FY ${y}-${shortNextY}`,
          value: [startDate, endDate] as [Date, Date]
        });
      }
      return presets;
    };
    setFyPresets(generateFYPresets());
  }, []);

  // --- Local State for Date Picker to prevent premature API calls ---
  const [localDateRange, setLocalDateRange] = useState<[Date | null, Date | null]>(filters.dateRange);

  // Sync local state with props (e.g. when cleared externally)
  useEffect(() => {
    setLocalDateRange(filters.dateRange);
  }, [filters.dateRange]);

  const handleDateRangeChange = (value: DatesRangeValue) => {
    const start = value[0] ? new Date(value[0]) : null;
    const end = value[1] ? new Date(value[1]) : null;

    setLocalDateRange([start, end]);

    // Only trigger filter change if BOTH dates are selected OR BOTH are null (cleared)
    if ((start && end) || (!start && !end)) {
      onFilterChange({ ...filters, dateRange: [start, end] });
    }
  };

  // --- Added: Clear Filters Handler ---
  const handleClearFilters = () => {
    onFilterChange({
      project: projectDisabled ? filters.project : null, // Don't clear project if disabled
      state: null,
      status: statusDisabled ? filters.status : null, // Don't clear status if disabled
      billCategory: null,
      dateRange: [null, null],
    });
    setLocalDateRange([null, null]); // Explicitly clear local state
  };

  // --- Mobile Filters Logic ---
  const [isOpen, { toggle }] = useDisclosure(false);
  const isLargeScreen = useMediaQuery('(min-width: 48em)'); // matches Mantine sm

  return (
    <Box>
      {/* Mobile Toggle Button */}
      <Button
        onClick={toggle}
        fullWidth
        mb="xs"
        hiddenFrom="sm"
        variant="default"
      >
        {isOpen ? 'Hide Filters' : 'Show Filters'}
      </Button>

      {/* Mobile Actions (e.g., Download Report) */}
      {mobileActions && (
        <Box hiddenFrom="sm" mb="md">
          {mobileActions}
        </Box>
      )}

      <Collapse in={isLargeScreen || isOpen}>
        <Group justify="flex-start" gap="sm" mb="md" align="center">

          {/* 1. Select Project */}
          <Select
            placeholder="All Projects"
            data={projects}
            value={filters.project}
            onChange={(val) => onFilterChange({ ...filters, project: val })}
            searchable
            clearable={!projectDisabled}
            disabled={projectDisabled}
            radius="md"
            rightSection={<IconSelector size={16} color="#adb5bd" />}
            style={{ flex: 1 }}
            styles={{ input: { minWidth: '160px', cursor: projectDisabled ? 'not-allowed' : 'default' } }}
            nothingFoundMessage="Nothing found..."
          />

          {/* 2. Select State */}
          <Select
            placeholder="All States"
            data={states}
            value={filters.state}
            onChange={(val) => onFilterChange({ ...filters, state: val })}
            searchable
            clearable
            radius="md"
            rightSection={<IconSelector size={16} color="#adb5bd" />}
            style={{ flex: 1 }}
            styles={{ input: { minWidth: '160px' } }}
            nothingFoundMessage="Nothing found..."
          />

          {/* 3. Select Bill Category */}
          <Select
            placeholder="All Categories"
            data={billCategories}
            value={filters.billCategory}
            onChange={(val) => onFilterChange({ ...filters, billCategory: val })}
            searchable
            clearable
            radius="md"
            rightSection={<IconSelector size={16} color="#adb5bd" />}
            style={{ flex: 1 }}
            styles={{ input: { minWidth: '160px' } }}
            nothingFoundMessage="Nothing found..."
          />

          {/* 4. Select Status */}
          <Select
            placeholder="All Status"
            data={statuses}
            value={filters.status}
            onChange={(val) => onFilterChange({ ...filters, status: val })}
            clearable={!statusDisabled}
            disabled={statusDisabled}
            radius="md"
            rightSection={<IconSelector size={16} color="#adb5bd" />}
            style={{ flex: 1 }}
            styles={{ input: { minWidth: '160px' } }}
          />

          {/* 5. Date Range with FY Presets */}
          <DatePickerInput
            type="range"
            placeholder="Select Date Range or FY"
            value={localDateRange}
            onChange={handleDateRangeChange}
            leftSection={<img src="/calender.svg" alt="Calendar" style={{ width: 16, height: 16 }} />}
            clearable
            radius="md"
            presets={fyPresets}
            style={{ flex: 1.5 }}
            styles={{ input: { minWidth: '220px' } }}
            popoverProps={{ closeOnClickOutside: false }}
          />

          {/* Optional: Deductions MultiSelect */}
          {showDeductionsFilter && (
            <MultiSelect
              placeholder="Select Deductions"
              data={deductionOptions || []}
              value={selectedDeductions || []}
              onChange={onDeductionsChange}
              searchable
              radius="md"
              clearable={selectedDeductions && selectedDeductions.length > 1}
              hidePickedOptions={false}
              style={{ flex: 1.5 }}
              styles={{ input: { minWidth: '200px' }, pill: { display: 'none' } }}
              renderOption={({ option, checked }) => (
                <Group flex="1" gap="xs">
                  <Checkbox checked={checked} readOnly tabIndex={-1} style={{ pointerEvents: 'none' }} />
                  <Text size="sm">{option.label}</Text>
                </Group>
              )}
              leftSection={
                selectedDeductions && selectedDeductions.length > 0 ? (
                  <Text size="sm" fw={500} style={{ whiteSpace: 'nowrap' }}>
                    {selectedDeductions.length} Selected
                  </Text>
                ) : null
              }
              leftSectionWidth={100}
            />
          )}

          {/* 6. Added: Clear Filters Button */}
          <Button
            variant="filled"
            color="orange.5"
            radius="md"
            leftSection={<IconFilter size={16} />}
            onClick={handleClearFilters}
            disabled={
              (!filters.project || projectDisabled) &&
              !filters.state &&
              (!filters.status || statusDisabled) &&
              !filters.billCategory &&
              !filters.dateRange[0] &&
              !filters.dateRange[1]
            }
            style={{
              cursor: (
                (!filters.project || projectDisabled) &&
                !filters.state &&
                (!filters.status || statusDisabled) &&
                !filters.billCategory &&
                !filters.dateRange[0] &&
                !filters.dateRange[1]
              ) ? 'not-allowed' : 'pointer'
            }}
            w={{ base: '100%', sm: 'auto' }}
          >
            Clear
          </Button>

        </Group>
      </Collapse>
    </Box>
  );
}

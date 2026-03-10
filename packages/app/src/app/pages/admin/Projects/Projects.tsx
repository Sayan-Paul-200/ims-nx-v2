import { useState, useEffect } from 'react';
import { useAppState } from '@lib/appState';
import { useMediaQuery } from '@mantine/hooks';
import { Text } from '@mantine/core';
import { axios } from '@lib/axios';
import { MasterDataPage } from '@components/default/MasterDataPage';
import { FormField } from '@components/FormComponents/FormModal';

// Interface matching the "Flattened" data from our backend
interface ProjectItem {
  id?: string;
  name?: string;
  modeOfProjectId?: string;
  modeName?: string;     // For Display
  stateIds?: string[];   // For Form (Array of IDs)
  stateNames?: string;   // For Display (Comma separated)
  billCategoryIds?: string[];
  billCategoryNames?: string;
  milestoneIds?: string[];
  milestoneNames?: string;
}

// Interfaces for Dropdown Data
interface ModeOption { id: string; name: string; }
interface StateOption { id: string; name: string; }

const Projects = () => {
  const { role } = useAppState();
  const isMobile = useMediaQuery('(max-width: 48em)');
  const [modes, setModes] = useState<ModeOption[]>([]);
  const [states, setStates] = useState<StateOption[]>([]);
  const [billCategories, setBillCategories] = useState<{ id: string; name: string }[]>([]);
  const [milestones, setMilestones] = useState<{ id: string; name: string }[]>([]);

  // Fetch Options for Dropdowns
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const [modesRes, statesRes, billCatRes, milestonesRes] = await Promise.all([
          axios.get('/api/v1/master-data/project-modes'),
          axios.get('/api/v1/master-data/states'),
          axios.get('/api/v1/master-data/bill-categories'),
          axios.get('/api/v1/master-data/milestones')
        ]);
        // Handle array or { data: [] } structure
        const modesData = Array.isArray(modesRes.data) ? modesRes.data : modesRes.data.data;
        const statesData = Array.isArray(statesRes.data) ? statesRes.data : statesRes.data.data;
        const billCatData = Array.isArray(billCatRes.data) ? billCatRes.data : billCatRes.data.data;
        const milestonesData = Array.isArray(milestonesRes.data) ? milestonesRes.data : milestonesRes.data.data;

        setModes(modesData || []);
        setStates((statesData || []).sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)));
        setBillCategories((billCatData || []).sort((a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name)));
        setMilestones(milestonesData || []);
      } catch (err) {
        console.error("Failed to load project options", err);
      }
    };
    fetchOptions();
  }, []);

  // Form Configuration
  const getFormFields = (item?: ProjectItem): FormField[] => [
    {
      fieldType: 'Text',
      formKey: 'name',
      label: 'Project Name',
      placeholder: 'e.g. Solar Power Plant',
      required: true,
      defaultTextValue: item?.name || '',
    },
    {
      fieldType: 'Select',
      formKey: 'modeOfProjectId',
      label: 'Mode of Project',
      placeholder: 'Select Mode',
      required: true,
      options: modes.map(m => ({ label: m.name, value: m.id })), // Map ID to Value
      defaultSelectedOption: item?.modeOfProjectId || '',
    },
    {
      fieldType: 'MultiSelect',
      formKey: 'stateIds',
      label: 'States',
      placeholder: 'Select States',
      required: true,
      options: states.map(s => ({ label: s.name, value: s.id })), // Map ID to Value
      defaultMultiSelectValue: item?.stateIds || [],
    },
    {
      fieldType: 'MultiSelect',
      formKey: 'billCategoryIds',
      label: 'Bill Categories',
      placeholder: 'Select Categories',
      required: true,
      options: billCategories.map(s => ({ label: s.name, value: s.id })),
      defaultMultiSelectValue: item?.billCategoryIds || [],
    },
    {
      fieldType: 'MultiSelect',
      formKey: 'milestoneIds',
      label: 'Milestones',
      placeholder: 'Select Milestones',
      required: true,
      options: milestones.map(s => ({ label: s.name, value: s.id })),
      defaultMultiSelectValue: item?.milestoneIds || [],
    }
  ];

  return (
    <MasterDataPage<ProjectItem>
      readOnly={role === 'manager'}
      title="Projects"
      description="Manage projects, assign modes, and link them to multiple states."
      apiEndpoint="/api/v1/projects"
      uniqueKey="name"
      entityName="Project"
      columns={[
        { key: 'name', label: 'Project Name' },
        { key: 'modeName', label: 'Mode' },
        {
          key: 'stateNames',
          label: 'States',
          render: (item) => {
            const names = item.stateIds?.map(id => states.find(s => s.id === id)?.name).filter((n): n is string => !!n).sort((a: string, b: string) => a.localeCompare(b)) || [];
            return (
              <Text truncate={isMobile ? 'end' : undefined} style={{ maxWidth: isMobile ? 150 : undefined }}>
                {names.join(', ') || item.stateNames}
              </Text>
            );
          }
        },
        {
          key: 'billCategoryNames',
          label: 'Bill Categories',
          render: (item) => {
            const names = item.billCategoryIds?.map(id => billCategories.find(s => s.id === id)?.name).filter((n): n is string => !!n).sort((a: string, b: string) => a.localeCompare(b)) || [];
            return (
              <Text truncate={isMobile ? 'end' : undefined} style={{ maxWidth: isMobile ? 150 : undefined }}>
                {names.join(', ') || item.billCategoryNames}
              </Text>
            );
          }
        },
        {
          key: 'milestoneNames',
          label: 'Milestones',
          render: (item) => {
            const names = item.milestoneIds?.map(id => milestones.find(s => s.id === id)?.name).filter(Boolean).sort((a: any, b: any) => a.localeCompare(b)) || [];
            return (
              <Text truncate={isMobile ? 'end' : undefined} style={{ maxWidth: isMobile ? 150 : undefined }}>
                {names.join(', ') || item.milestoneNames}
              </Text>
            );
          }
        }
      ]}
      formConfig={getFormFields}
      enableViewDetails
    />
  );
};

export default Projects;

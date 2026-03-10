import { MasterDataPage } from '@components/default/MasterDataPage';
import { useAppState } from '@lib/appState';
import { FormField } from '@components/FormComponents/FormModal';

interface MilestoneItem {
  id?: string;
  name?: string;
}

const Milestones = () => {
  const { role } = useAppState();
  const getFormFields = (item?: MilestoneItem): FormField[] => [
    {
      fieldType: 'Number',
      formKey: 'name',
      label: 'Milestone Name',
      placeholder: 'e.g. 60',
      required: true,
      defaultNumberValue: item?.name ? parseFloat(item.name) : 0,
      suffix: '%',
      min: 0,
      max: 100,
      precision: 0,
    }
  ];

  return (
    <MasterDataPage<MilestoneItem>
      readOnly={role === 'manager'}
      title="Milestones"
      description="Set up standard milestones for project tracking."
      apiEndpoint="/api/v1/master-data/milestones"
      columns={[
        { key: 'name', label: 'Name' }
      ]}
      formConfig={getFormFields}
      uniqueKey="name"
    />
  );
};

export default Milestones;
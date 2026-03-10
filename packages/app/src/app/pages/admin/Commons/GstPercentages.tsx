import { MasterDataPage } from '@components/default/MasterDataPage';
import { useAppState } from '@lib/appState';
import { FormField } from '@components/FormComponents/FormModal';

interface GstItem {
  id?: string;
  value?: string;
  label?: string;
}

const GstPercentages = () => {
  const { role } = useAppState();
  const getFormFields = (item?: GstItem): FormField[] => [
    {
      fieldType: 'Number',
      formKey: 'value',
      label: 'Value',
      placeholder: 'e.g. 18',
      required: true,
      defaultTextValue: item?.value || '',
    },
    {
      fieldType: 'Text',
      formKey: 'label',
      label: 'Display Label',
      placeholder: 'e.g. 18%',
      required: true,
      defaultTextValue: item?.label || '',
    }
  ];

  return (
    <MasterDataPage<GstItem>
      readOnly={role === 'manager'}
      title="GST Percentages"
      description="Manage GST percentage values and labels."
      apiEndpoint="/api/v1/master-data/gst-percentages"
      columns={[
        { key: 'value', label: 'Value' },
        { key: 'label', label: 'Label' }
      ]}
      formConfig={getFormFields}
      uniqueKey="value"
      uniqueKeyType="numeric"
      transformValues={(values) => ({
        ...values,
        label: values.label && !String(values.label).includes('%') ? `${values.label}%` : values.label
      })}
    />
  );
};

export default GstPercentages;
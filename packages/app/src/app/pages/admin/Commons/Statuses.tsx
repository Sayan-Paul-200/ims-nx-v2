import { MasterDataPage } from '@components/default/MasterDataPage';
import { useAppState } from '@lib/appState';
import { FormField } from '@components/FormComponents/FormModal';

import { INVOICE_STATUS_ORDER } from '@lib/constants';

interface StatusItem {
  id?: string;
  name?: string;
}

const Statuses = () => {
  const { role } = useAppState();
  const getFormFields = (item?: StatusItem): FormField[] => [
    {
      fieldType: 'Text',
      formKey: 'name',
      label: 'Status Name',
      placeholder: 'e.g. Paid',
      required: true,
      defaultTextValue: item?.name || '',
    }
  ];

  const sortData = (data: StatusItem[]) => {
    return [...data].sort((a, b) => {
      const indexA = INVOICE_STATUS_ORDER.indexOf(a.name || '');
      const indexB = INVOICE_STATUS_ORDER.indexOf(b.name || '');

      // Handle unknown statuses (put them at the end)
      if (indexA === -1 && indexB === -1) return (a.name || '').localeCompare(b.name || '');
      if (indexA === -1) return 1;
      if (indexB === -1) return -1;

      return indexA - indexB;
    });
  };

  return (
    <MasterDataPage<StatusItem>
      readOnly={role === 'manager'}
      title="Invoice Statuses"
      description="Configure the available statuses for invoices."
      apiEndpoint="/api/v1/master-data/invoice-statuses"
      columns={[{ key: 'name', label: 'Name' }]}
      formConfig={getFormFields}
      sortData={sortData}
      uniqueKey="name"
    />
  );
};

export default Statuses;
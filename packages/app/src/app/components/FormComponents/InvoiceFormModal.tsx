import { useEffect } from 'react';
import { notifications } from '@mantine/notifications'; // Added notification import
import {
  Modal, // Changed from Drawer
  PasswordInput,
  Textarea,
  TextInput,
  NumberInput,
  Switch,
  Select,
  MultiSelect,
  Checkbox,
  Radio,
  Group,
  Stack,
  Button,
  Alert,
  FileInput,
  LoadingOverlay,
  Image,
  Text,
  ActionIcon,
  Grid,
  Box,
  Table,
} from '@mantine/core';
import { DatePickerInput, DateValue } from '@mantine/dates';
import { useForm, UseFormReturnType } from '@mantine/form';
import { IconInfoCircle, IconUpload, IconX, IconFileText, IconCalendar, IconTrash } from '@tabler/icons-react';
import type { AlertVariant, MantineColor } from '@mantine/core';

// --- Helpers ---
const getFileUrl = (path?: string | null) => {
  if (!path) return '';
  if (path.startsWith('http')) return path;
  const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
  return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? '' : '/'}${path}`;
};

// --- Types ---
export type FormValue = string | boolean | number | DateValue | File | string[] | null;

type FormFieldType = 'Text' | 'Password' | 'Textarea' | 'Number' | 'Select' | 'MultiSelect' | 'Checkbox' | 'Radio' | 'Switch' | 'Date' | 'File' | 'SupportingDocumentsTable';

type Options = { label: string; value: string; };

type FormFieldValidationFunction = (value: FormValue, values: Record<string, FormValue>) => string | null;

export type FormField = {
  fieldType: FormFieldType;
  formKey: string;
  label: string;
  description?: string;
  required?: boolean | ((values: Record<string, FormValue>) => boolean);
  options?: Options[] | ((values: Record<string, FormValue>) => Options[]);
  placeholder?: string;
  hidden?: boolean | ((values: Record<string, FormValue>) => boolean);
  disabled?: boolean | ((values: Record<string, FormValue>) => boolean);
  minDate?: Date | ((values: Record<string, FormValue>) => Date | undefined | null);
  maxDate?: Date | ((values: Record<string, FormValue>) => Date | undefined | null);
  accept?: string;
  defaultTextValue?: string | null;
  defaultNumberValue?: number | null;
  defaultToggleValue?: boolean | null;
  defaultSelectedOption?: string | null;
  defaultMultiSelectValue?: string[];
  defaultDateValue?: DateValue | null;
  defaultFileValue?: File | string | null;
  validate?: FormFieldValidationFunction;
  styles?: any | ((values: Record<string, FormValue>) => any);
  span?: number;
};

export type InvoiceFormModalProps = {
  title: string;
  opened: boolean;
  onClose: () => void;
  submitButtonText?: string;
  cancelButtonText?: string;
  alert?: { title: string; message: string; color?: MantineColor; variant?: AlertVariant; };
  formFields: FormField[];
  loading?: boolean;
  setLoading?: (loading: boolean) => void;
  onSubmit?: (values: Record<string, FormValue>) => Promise<void>;
  onSuccess?: () => Promise<void> | void;
  onError?: (error: unknown) => void;
  onFinally?: () => void;
  onValuesChange?: (values: Record<string, FormValue>, form: UseFormReturnType<Record<string, FormValue>>) => void;
};

// --- Component ---
export function InvoiceFormModal({
  title,
  opened,
  onClose,
  submitButtonText = 'Submit',
  cancelButtonText = 'Cancel',
  alert,
  formFields,
  loading = false,
  setLoading,
  onSubmit,
  onSuccess,
  onError,
  onFinally,
  onValuesChange,
}: InvoiceFormModalProps) {

  const form = useForm(setupForm(formFields));

  // Watch values for Date Validation Logic
  const formValues = form.values as Record<string, FormValue>;
  const invoiceDate = formValues['invoiceDate'] as DateValue;
  const submissionDate = formValues['submissionDate'] as DateValue;
  const paymentDate = formValues['paymentDate'] as DateValue;

  useEffect(() => {
    // 1. Invoice Date Changed
    if (invoiceDate) {
      if (new Date(invoiceDate) > new Date()) {
        form.setFieldValue('invoiceDate', null); // Cannot be future
      }
      // If submission date is before invoice date, clear it
      if (submissionDate && new Date(submissionDate) < new Date(invoiceDate)) {
        form.setFieldValue('submissionDate', null);
      }
    }

    // 2. Submission Date Changed
    if (submissionDate) {
      if (new Date(submissionDate) > new Date()) {
        form.setFieldValue('submissionDate', null); // Cannot be future
      }
      if (invoiceDate && new Date(submissionDate) < new Date(invoiceDate)) {
        form.setFieldValue('submissionDate', null); // Cannot be before invoice
      }
      // If payment date is before or equal to submission date, clear it
      if (paymentDate && new Date(paymentDate) <= new Date(submissionDate)) {
        form.setFieldValue('paymentDate', null);
      }
    }

    // 3. Payment Date Changed
    if (paymentDate) {
      if (submissionDate && new Date(paymentDate) <= new Date(submissionDate)) {
        form.setFieldValue('paymentDate', null); // Must be strictly greater than submission
      }
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceDate, submissionDate, paymentDate]);


  useEffect(() => {
    if (opened) {
      const initialValues = setupForm(formFields).initialValues;
      form.setValues(initialValues);
      form.resetDirty();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);

  useEffect(() => {
    if (onValuesChange) {
      onValuesChange(form.values, form);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.values, onValuesChange]);

  const isDisabled = form.submitting || loading;

  const handleOnSubmit = async (values: Record<string, FormValue>) => {
    setLoading?.(true);
    try {
      await onSubmit?.(values);
      await onSuccess?.();
    } catch (error) {
      await onError?.(error);
    } finally {
      setLoading?.(false);
      await onFinally?.();
    }
  };

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={title}
      size="xl"
      centered // Centered Modal
      closeOnClickOutside={false}
      padding="lg"
    >
      {/* Full-screen loader: fixed so it covers the whole viewport, not just the modal */}
      <LoadingOverlay
        visible={loading}
        zIndex={9999}
        overlayProps={{ radius: 'sm', blur: 2 }}
        style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0 }}
      />
      <form onSubmit={form.onSubmit(handleOnSubmit, (errors) => {
        notifications.show({
          title: 'Validation Error',
          message: 'Please fill in all required fields marked with *',
          color: 'red',
        });
      })} style={{ display: 'flex', flexDirection: 'column' }}>

        {alert && (
          <Alert title={alert.title} color={alert.color} variant={alert.variant} mb="md" icon={<IconInfoCircle />}>
            {alert.message}
          </Alert>
        )}

        <Grid gutter="md" pb="xs" pr="xs" align="flex-end">
          {formFields.map((field) => {
            const isHidden = typeof field.hidden === 'function' ? field.hidden(form.values) : field.hidden;
            if (isHidden) return null;
            return (
              <Grid.Col span={{ base: 12, md: field.span || 12 }} key={field.formKey}>
                {renderFormField(field, form, isDisabled)}
              </Grid.Col>
            );
          })}
        </Grid>

        <Group justify="flex-end" mt="lg" pt="md" style={{ borderTop: '1px solid #eee' }}>
          <Button variant="default" onClick={onClose} disabled={isDisabled}>
            {cancelButtonText}
          </Button>
          <Button type="submit" disabled={isDisabled} loading={loading} color="blue">
            {submitButtonText === 'Submit' ? (title.includes('Edit') ? 'Update' : 'Create') : submitButtonText}
          </Button>
        </Group>
      </form>
    </Modal>
  );
}

// --- Field Renderer ---
function renderFormField(field: FormField, form: any, globalDisabled = false) {
  // isHidden is already handled by the Grid wrapper

  const resolveDisabled = typeof field.disabled === 'function' ? field.disabled(form.values) : field.disabled;
  const isDisabled = globalDisabled || (resolveDisabled ?? false);

  const rawMinDate = typeof field.minDate === 'function' ? field.minDate(form.values) : field.minDate;
  let minDate = rawMinDate ?? undefined;
  const rawMaxDate = typeof field.maxDate === 'function' ? field.maxDate(form.values) : field.maxDate;
  let maxDate = rawMaxDate ?? undefined;

  // Custom Logic for Invoice Dates
  if (field.formKey === 'invoiceDate') {
    maxDate = new Date(); // Today
  } else if (field.formKey === 'submissionDate') {
    if (form.values.invoiceDate) minDate = new Date(form.values.invoiceDate);
    maxDate = new Date(); // Today
  } else if (field.formKey === 'paymentDate') {
    if (form.values.submissionDate) {
      const d = new Date(form.values.submissionDate);
      d.setDate(d.getDate() + 1); // Strictly greater
      minDate = d;
    }
  }

  const resolvedOptions = typeof field.options === 'function' ? field.options(form.values) : field.options;

  switch (field.fieldType) {
    case 'Text':
      return <TextInput key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} placeholder={field.placeholder} withAsterisk={field.required} disabled={isDisabled} {...form.getInputProps(field.formKey)} />;
    case 'Password':
      return <PasswordInput key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} placeholder={field.placeholder} withAsterisk={field.required} disabled={isDisabled} {...form.getInputProps(field.formKey)} />;
    case 'Textarea':
      return <Textarea key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} placeholder={field.placeholder} withAsterisk={field.required} disabled={isDisabled} {...form.getInputProps(field.formKey)} />;
    case 'Number': {
      return (
        <NumberInput
          key={form.key(field.formKey)}
          label={<Text span size="sm" fw={500}>{field.label}</Text>}
          placeholder={field.placeholder}
          withAsterisk={field.required}
          disabled={isDisabled}
          decimalScale={2}
          fixedDecimalScale
          hideControls
          min={0}
          allowNegative={false}
          {...form.getInputProps(field.formKey)}
          error={form.errors[field.formKey] || (isDisabled && field.validate ? field.validate(form.values[field.formKey], form.values) : null)}
          styles={typeof field.styles === 'function' ? field.styles(form.values) : field.styles}
          onFocus={(e) => {
            if (form.values[field.formKey] === 0) {
              form.setFieldValue(field.formKey, '');
            }
          }}
          onBlur={(e) => {
            const val = form.values[field.formKey];
            if (val === '' || val === undefined || val === null) {
              form.setFieldValue(field.formKey, 0);
            }
            form.validateField(field.formKey);
          }}
        />
      );
    }
    case 'Select':
      return <Select key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} placeholder={field.placeholder} withAsterisk={field.required} data={resolvedOptions} searchable disabled={isDisabled} {...form.getInputProps(field.formKey)} nothingFoundMessage="No options found" />;
    case 'MultiSelect':
      return <MultiSelect key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} placeholder={field.placeholder} withAsterisk={field.required} data={resolvedOptions} searchable clearable hidePickedOptions disabled={isDisabled} {...form.getInputProps(field.formKey)} nothingFoundMessage="No options found" />;
    case 'Date':
      return <DatePickerInput
        key={form.key(field.formKey)}
        valueFormat="DD/MM/YYYY"
        label={<Text span size="sm" fw={500}>{field.label}</Text>}
        placeholder={field.placeholder}
        withAsterisk={field.required}
        disabled={isDisabled}
        minDate={minDate}
        maxDate={maxDate}
        leftSection={<IconCalendar size={16} />}
        {...form.getInputProps(field.formKey)}
      />;
    case 'Checkbox':
      return <Checkbox key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} disabled={isDisabled} {...form.getInputProps(field.formKey, { type: 'checkbox' })} />;
    case 'Switch':
      return <Switch key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} disabled={isDisabled} {...form.getInputProps(field.formKey, { type: 'checkbox' })} />;
    case 'Radio':
      return <Radio.Group key={form.key(field.formKey)} label={<Text span size="sm" fw={500}>{field.label}</Text>} withAsterisk={field.required} {...form.getInputProps(field.formKey)}><Group mt="xs">{resolvedOptions?.map((o) => <Radio key={o.value} value={o.value} label={<Text size="sm">{o.label}</Text>} disabled={isDisabled} />)}</Group></Radio.Group>;

    case 'SupportingDocumentsTable': {
      const currentList: any[] = Array.isArray(form.values[field.formKey]) ? form.values[field.formKey] : [];
      const documentTypeOptions = [
        { label: 'Receipt', value: 'Receipt' },
        { label: 'Contract', value: 'Contract' },
        { label: 'Other', value: 'Other' },
      ];

      return (
        <Stack key={form.key(field.formKey)} gap="sm" mt="md" style={{ border: '1px solid #eee', padding: '16px', borderRadius: '8px' }}>
          <Group justify="space-between">
            <Box>
              <Text fw={600} size="sm">{field.label}</Text>
              {field.description && <Text size="xs" c="dimmed">{field.description}</Text>}
            </Box>
            <Button variant="default" size="xs" onClick={() => {
              form.setFieldValue(field.formKey, [...currentList, { type: 'Receipt', file: null, name: '' }]);
            }}>+ Add Document</Button>
          </Group>

          {currentList.length > 0 && (
            <Table verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th><Text size="xs" c="dimmed" fw={600}>DOCUMENT TYPE</Text></Table.Th>
                  <Table.Th><Text size="xs" c="dimmed" fw={600}>FILE NAME</Text></Table.Th>
                  <Table.Th w={60}><Text size="xs" c="dimmed" fw={600}>ACTION</Text></Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {currentList.map((row, index) => (
                  <Table.Tr key={index}>
                    <Table.Td>
                      <Select
                        data={documentTypeOptions}
                        value={row.type}
                        onChange={(val) => {
                          const newList = [...currentList];
                          newList[index].type = val;
                          form.setFieldValue(field.formKey, newList);
                        }}
                      />
                    </Table.Td>
                    <Table.Td>
                      {row.file || row.url ? (
                        <Group gap="xs">
                          <Text size="sm" truncate maw={200}>
                            {row.name || (row.file instanceof File ? row.file.name : 'Uploaded File')}
                          </Text>
                          <Text 
                            component="a"
                            href={row.url ? getFileUrl(row.url) : (row.file instanceof File ? URL.createObjectURL(row.file) : undefined)}
                            target="_blank"
                            rel="noopener noreferrer"
                            size="xs"
                            c="blue"
                            style={{ textDecoration: 'underline', whiteSpace: 'nowrap' }}
                          >
                            View File
                          </Text>
                        </Group>
                      ) : (
                        <FileInput 
                          placeholder="Select File" 
                          accept={field.accept}
                          onChange={(f) => {
                            const newList = [...currentList];
                            newList[index].file = f;
                            newList[index].name = f ? f.name : '';
                            form.setFieldValue(field.formKey, newList);
                          }}
                        />
                      )}
                    </Table.Td>
                    <Table.Td ta="center">
                      <ActionIcon color="red" variant="transparent" onClick={() => {
                        const newList = [...currentList];
                        newList.splice(index, 1);
                        form.setFieldValue(field.formKey, newList);
                      }}>
                        <IconTrash size={16} />
                      </ActionIcon>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          )}

          <Box
            pos="relative"
            p="md"
            ta="center"
            mt="sm"
            style={{
              border: '1px dashed #ced4da',
              borderRadius: '8px',
              backgroundColor: '#fafafa',
              transition: 'background-color 0.2s',
              cursor: isDisabled ? 'not-allowed' : 'pointer'
            }}
          >
            <input
              type="file"
              disabled={isDisabled}
              accept={field.accept}
              multiple
              title="Drop files here"
              onChange={(e) => {
                const files = e.target.files ? Array.from(e.target.files) : [];
                if (!files.length) return;
                const newRows = files.map(f => ({ type: 'Other', file: f, name: f.name }));
                form.setFieldValue(field.formKey, [...currentList, ...newRows]);
                e.target.value = '';
              }}
              style={{
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, zIndex: 10, cursor: isDisabled ? 'not-allowed' : 'pointer'
              }}
            />
            
            <Stack align="center" gap={4} style={{ pointerEvents: 'none' }}>
              <IconUpload size={24} color="#adb5bd" stroke={1.5} />
              <Text size="sm">
                <Text span c="blue" fw={600}>Upload a file</Text> or drag and drop
              </Text>
            </Stack>
          </Box>
        </Stack>
      );
    }

    case 'File': {
      const currentValue = form.values[field.formKey];
      let previewUrl = '';
      let isPreviewable = false;
      let fileName = 'Selected File';
      let isPdf = false;

      if (currentValue instanceof File) {
        previewUrl = URL.createObjectURL(currentValue);
        isPreviewable = currentValue.type.startsWith('image/');
        isPdf = currentValue.type === 'application/pdf';
        fileName = currentValue.name;
      } else if (typeof currentValue === 'string' && currentValue.length > 0) {
        previewUrl = getFileUrl(currentValue);
        fileName = currentValue.split('/').pop() || 'File';
        isPdf = fileName.toLowerCase().endsWith('.pdf');
        isPreviewable = !isPdf;
      }

      return (
        <Stack key={form.key(field.formKey)} gap={4} mt="md">
          <Text fw={600} size="sm">{field.label} {field.required && <Text span c="red">*</Text>}</Text>
          {field.description && <Text size="xs" c="dimmed">{field.description}</Text>}
          
          <Box
            pos="relative"
            p="md"
            ta="center"
            style={{
              border: '1px dashed #ced4da',
              borderRadius: '8px',
              backgroundColor: '#fafafa',
              transition: 'background-color 0.2s',
              cursor: isDisabled ? 'not-allowed' : 'pointer'
            }}
          >
            <input
              type="file"
              title={field.placeholder || "Upload file"}
              disabled={isDisabled}
              accept={field.accept}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  form.setFieldValue(field.formKey, file);
                }
                e.target.value = '';
              }}
              style={{
                position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', opacity: 0, zIndex: 10, cursor: isDisabled ? 'not-allowed' : 'pointer'
              }}
            />
            
            <Stack align="center" gap={4} style={{ pointerEvents: 'none' }}>
              <IconUpload size={24} color="#adb5bd" stroke={1.5} />
              <Text size="sm">
                <Text span c="blue" fw={600}>Upload a file</Text> or drag and drop
              </Text>
            </Stack>
          </Box>

          {(isPreviewable || isPdf) && previewUrl && (
            <Group gap="sm" align="center" mt="xs" justify="space-between" style={{ border: '1px solid #eee', padding: '10px', borderRadius: '8px', backgroundColor: '#fff' }}>
              <Group gap="sm">
                {isPreviewable ? (
                  <Image src={previewUrl} w={40} h={40} radius="sm" fit="cover" />
                ) : (
                  <IconFileText size={32} color="#3B82F6" stroke={1.5} />
                )}
                <Stack gap={0}>
                  <Text size="sm" fw={500} truncate w={220} style={{ overflow: 'hidden' }}>
                    {fileName}
                  </Text>
                  <Group gap="xs">
                    <Text size="xs" c="dimmed">Attached File</Text>
                    {previewUrl && (
                      <>
                        <Text size="xs" c="dimmed">•</Text>
                        <Text
                          component="a"
                          href={previewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          size="xs"
                          c="blue"
                          style={{ textDecoration: 'underline', cursor: 'pointer' }}
                        >
                          View File
                        </Text>
                      </>
                    )}
                  </Group>
                </Stack>
              </Group>
              <ActionIcon
                variant="light"
                color="red"
                onClick={(e) => { e.stopPropagation(); form.setFieldValue(field.formKey, null); }}
                disabled={isDisabled}
              >
                <IconX size={16} />
              </ActionIcon>
            </Group>
          )}
        </Stack>
      );
    }
    default: return null;
  }
}

function setupForm(formFields: FormField[]): any {
  const formData: any = { initialValues: {}, validate: {} };
  formFields.forEach((field) => {
    if (field.fieldType === 'Text' || field.fieldType === 'Password' || field.fieldType === 'Textarea') formData.initialValues[field.formKey] = field.defaultTextValue || '';
    else if (field.fieldType === 'Number') formData.initialValues[field.formKey] = field.defaultNumberValue || 0;
    else if (field.fieldType === 'Switch' || field.fieldType === 'Checkbox') formData.initialValues[field.formKey] = field.defaultToggleValue || false;
    else if ((field.fieldType === 'Select' || field.fieldType === 'Radio') && field.options) formData.initialValues[field.formKey] = field.defaultSelectedOption || '';
    else if (field.fieldType === 'MultiSelect') formData.initialValues[field.formKey] = field.defaultMultiSelectValue || [];
    else if (field.fieldType === 'Date') {
      if (field.defaultDateValue instanceof Date && !isNaN(field.defaultDateValue.getTime())) formData.initialValues[field.formKey] = field.defaultDateValue;
      else formData.initialValues[field.formKey] = null;
    } else if (field.fieldType === 'SupportingDocumentsTable') {
      try {
        if (typeof field.defaultFileValue === 'string') {
          formData.initialValues[field.formKey] = JSON.parse(field.defaultFileValue);
        } else {
          formData.initialValues[field.formKey] = field.defaultFileValue || [];
        }
      } catch {
        formData.initialValues[field.formKey] = [];
      }
    } else if (field.fieldType === 'File') formData.initialValues[field.formKey] = field.defaultFileValue || null;

    if (field.required || field.validate) {
      formData.validate[field.formKey] = (value: any, values: any) => {
        // Check if field is hidden first
        const isHidden = typeof field.hidden === 'function' ? field.hidden(values) : field.hidden;
        if (isHidden) return null;

        // Resolve Required Status
        const isRequired = typeof field.required === 'function' ? field.required(values) : field.required;

        if (isRequired) {
          if (field.fieldType === 'File') { if (!value) return `${field.label} is required`; }
          else {
            if (typeof value === 'string' && value.trim() === '') return `${field.label} is required`;
            if (value === null || value === undefined) return `${field.label} is required`;
            if (Array.isArray(value) && value.length === 0) return `${field.label} is required`;
          }
        }
        if (field.validate) return field.validate(value, values);
        return null;
      };
    }
  });
  return formData;
}

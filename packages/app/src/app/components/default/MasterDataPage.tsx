// ... imports ...
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useMediaQuery } from '@mantine/hooks';
import {
  Button, Group, Table, ActionIcon, Paper, Text, LoadingOverlay, Stack, TextInput, Modal
} from '@mantine/core';
import { IconPlus, IconEdit, IconTrash, IconSearch, IconFileTypeXls, IconEye } from '@tabler/icons-react';
import { notifications } from '@mantine/notifications';
import { utils, writeFile } from 'xlsx';
import { axios } from '@lib/axios';
import { FormModal, FormField, FormValue } from '@components/FormComponents/FormModal';
import { PageTitle } from '@components/PageContentComponents/PageTitle';
import { useMasterData } from '../../context/MasterDataContext';

// ... (types and props remain same) ...
export type MasterDataColumn<T = any> = {
  key: string;
  label: string;
  render?: (item: T) => React.ReactNode;
  width?: string | number;
};

export interface BaseItem {
  id?: string;
  [key: string]: any;
}

type MasterDataPageProps<T extends BaseItem> = {
  title: string;
  description: string;
  apiEndpoint: string;
  columns: MasterDataColumn<T>[];
  formConfig: (item?: T) => FormField[];
  disableDelete?: (item: T) => boolean;
  enableViewDetails?: boolean;
  mobileColumnCount?: number;
  sortData?: (data: T[]) => T[];
  readOnly?: boolean;
  entityName?: string;
  uniqueKey?: keyof T;
  uniqueKeyType?: 'text' | 'numeric';
  transformValues?: (values: Record<string, any>) => Record<string, any>;
};

// ... (helper remains same)

// Helper to Append ID preserving Query Params
const appendIdToEndpoint = (endpoint: string, id: string) => {
  if (endpoint.includes('?')) {
    const [baseUrl, queryString] = endpoint.split('?');
    return `${baseUrl}/${id}?${queryString}`;
  }
  return `${endpoint}/${id}`;
};

export const MasterDataPage = <T extends BaseItem>(props: MasterDataPageProps<T>) => {
  const {
    title, description, apiEndpoint, columns, formConfig, disableDelete, enableViewDetails, mobileColumnCount = 1, sortData, readOnly = false, entityName, uniqueKey, uniqueKeyType = 'text', transformValues
  } = props;

  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const isMobile = useMediaQuery('(max-width: 48em)');
  const { refresh } = useMasterData();

  // Determine Visible Columns: On Mobile, show 'mobileColumnCount' columns; Desktop shows all
  const visibleColumns = isMobile ? columns.slice(0, mobileColumnCount) : columns;

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<T | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [viewItem, setViewItem] = useState<T | null>(null);

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // --- Data Fetching ---
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const response = await axios.get(apiEndpoint);
      const responseData = response.data;
      let fetchedData: T[] = [];
      if (Array.isArray(responseData)) {
        fetchedData = responseData;
      } else if (responseData && Array.isArray(responseData.data)) {
        fetchedData = responseData.data;
      }

      // Apply Custom Sort if provided, else Default Sort
      if (sortData) {
        fetchedData = sortData(fetchedData);
      } else if (fetchedData.length > 0 && typeof (fetchedData[0] as BaseItem).name === 'string') {
        fetchedData.sort((a: BaseItem, b: BaseItem) => (a.name || '').localeCompare(b.name || ''));
      }

      setData(fetchedData);
    } catch (error) {
      console.error(error);
      notifications.show({ title: 'Error', message: 'Failed to fetch data', color: 'red' });
    } finally {
      setLoading(false);
    }
  }, [apiEndpoint, sortData]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const filteredData = useMemo(() => {
    if (!searchQuery) return data;
    const lowerQuery = searchQuery.toLowerCase();
    return data.filter((item) => {
      return columns.some((col) =>
        String(item[col.key] || '').toLowerCase().includes(lowerQuery)
      );
    });
  }, [data, searchQuery, columns]);

  const handleExport = () => {
    const exportData = filteredData.map(item => {
      const row: Record<string, any> = {};
      columns.forEach(col => {
        row[col.label] = item[col.key];
      });
      return row;
    });

    const worksheet = utils.json_to_sheet(exportData);
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, worksheet, title);
    const timestamp = new Date().toISOString().split('T')[0];
    writeFile(workbook, `${title.replace(/\s+/g, '_')}_${timestamp}.xlsx`);
  };

  const handleCreate = () => {
    setEditingItem(null);
    setFormModalOpen(true);
  };

  const handleEdit = (item: T) => {
    setEditingItem(item);
    setFormModalOpen(true);
  };

  const openDeleteModal = (id: string) => {
    setItemToDelete(id);
    setDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setDeleting(true);
    try {
      const url = appendIdToEndpoint(apiEndpoint, itemToDelete);
      await axios.delete(url);
      notifications.show({ title: 'Success', message: 'Item deleted successfully', color: 'green' });
      setDeleteModalOpen(false);
      setItemToDelete(null);
      setItemToDelete(null);
      fetchData();
      await refresh(); // Refresh global master data
    } catch (error) {
      console.error(error);
      notifications.show({ title: 'Error', message: 'Failed to delete item', color: 'red' });
    } finally {
      setDeleting(false);
    }
  };

  const handleViewDetails = (item: T) => {
    setViewItem(item);
    setViewModalOpen(true);
  };

  // --- NEW: Handle File Uploads Automatically & Unique Validation ---
  const handleFormSubmit = async (values: Record<string, FormValue>) => {
    setSubmitting(true);
    try {
      let processedValues = { ...values };

      // Auto-trim string values
      Object.keys(processedValues).forEach(key => {
        if (typeof processedValues[key] === 'string') {
          processedValues[key] = (processedValues[key] as string).trim();
        }
      });

      // Optional: Transform values before processing (e.g. appending units)
      if (props.transformValues) {
        processedValues = props.transformValues(processedValues);
      }

      // 0. Frontend Unique Check (Optimistic)
      // 0. Frontend Unique Check (Optimistic)
      if (props.uniqueKey) {
        const uniqueKey = props.uniqueKey as string;
        const isNumeric = props.uniqueKeyType === 'numeric';
        const newValueStr = String(processedValues[uniqueKey] || '').trim().toLowerCase();

        const duplicate = data.find(item => {
          // Should not check against self if editing
          if (editingItem && item.id === editingItem.id) return false;

          const itemValueStr = String(item[uniqueKey] || '').trim().toLowerCase();

          if (isNumeric) {
            if (!newValueStr || !itemValueStr) return false;
            return parseFloat(itemValueStr) === parseFloat(newValueStr);
          }

          return itemValueStr === newValueStr;
        });

        if (duplicate) {
          notifications.show({ title: 'Error', message: `${props.entityName || props.title} with this ${uniqueKey} already exists.`, color: 'red' });
          setSubmitting(false);
          return;
        }
      }

      // 1. Scan for File objects and upload them
      for (const key of Object.keys(processedValues)) {
        const val = processedValues[key];
        if (val instanceof File) {
          const formData = new FormData();
          formData.append('file', val);

          // Upload to Storage API
          const uploadRes = await axios.post('/api/v1/storage/upload', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          });

          // Replace File object with the returned URL string
          processedValues[key] = uploadRes.data.url;
        }
      }

      // 2. Submit to Entity API with URLs instead of Files
      if (editingItem && editingItem.id) {
        const url = appendIdToEndpoint(apiEndpoint, editingItem.id);
        await axios.put(url, processedValues);
        notifications.show({ title: 'Success', message: 'Item updated successfully', color: 'green' });
      } else {
        await axios.post(apiEndpoint, processedValues);
        notifications.show({ title: 'Success', message: 'Item created successfully', color: 'green' });
      }
      setFormModalOpen(false);
      fetchData();
      await refresh(); // Refresh global master data
    } catch (error: any) {
      console.error(error);
      const errorMessage = error?.response?.data?.error || 'Operation failed';
    // } catch (error: any) {
    //   console.error(error);
    //   const errorMessage = error.response?.data?.error || 'Operation failed';
      notifications.show({ title: 'Error', message: errorMessage, color: 'red' });
    } finally {
      setSubmitting(false);
    }
  };

  const rows = filteredData.map((item) => (
    <Table.Tr key={item.id}>
      {visibleColumns.map((col) => (
        <Table.Td key={col.key} width={col.width}>
          <Text fz={13} c="dark.8" fw={500}>
            {col.render ? col.render(item) : String(item[col.key] || '')}
          </Text>
        </Table.Td>
      ))}
      {!readOnly && (
        <Table.Td width="auto" style={{ whiteSpace: 'nowrap' }}>
          <Group gap="xs" justify="center" wrap="nowrap">
            <ActionIcon variant="subtle" color="blue" onClick={() => handleEdit(item)} title="Edit">
              <IconEdit size={16} />
            </ActionIcon>
            {/* View Details Logic - Only if enabled and NOT readOnly (since column is hidden on readOnly now) */}
            {(isMobile && enableViewDetails) ? (
              <ActionIcon variant="subtle" color="gray" onClick={() => handleViewDetails(item)} title="View Details">
                <IconEye size={16} />
              </ActionIcon>
            ) : null}
            <ActionIcon
              variant="subtle"
              color="red"
              onClick={() => item.id && openDeleteModal(item.id)}
              title={disableDelete?.(item) ? "Cannot delete this item" : "Delete"}
              disabled={disableDelete?.(item)}
            >
              <IconTrash size={16} />
            </ActionIcon>
          </Group>
        </Table.Td>
      )}
    </Table.Tr>
  ));

  return (
    <Stack gap="lg" pb="xl">
      <PageTitle title={title} description={description} />

      <Stack gap={isMobile ? "sm" : "md"}>
        <Group justify="space-between" align="center" style={{ flexDirection: isMobile ? 'column' : 'row', alignItems: isMobile ? 'stretch' : 'center' }}>
          <TextInput
            placeholder={`Search ${title}...`}
            leftSection={<IconSearch size={16} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.currentTarget.value)}
            style={{ width: isMobile ? '100%' : 300 }}
          />
          <Group justify={isMobile ? 'space-between' : 'flex-end'}>
            <Button
              leftSection={<IconFileTypeXls size={18} stroke={1.5} color="#000" />}
              variant="default"
              onClick={handleExport}
              disabled={data.length === 0}
              size="sm"
              px={{ base: '10px', sm: 'md' }}
              h={{ base: 34, sm: 38 }}
              fz={{ base: 13, sm: 14 }}
              style={{ borderColor: '#ced4da', color: '#000', fontWeight: 500 }}
              radius="md"
              flex={isMobile ? 1 : undefined}
            >
              Export
            </Button>
            {!readOnly && (
              <Button 
                leftSection={<IconPlus size={18} stroke={1.5} />} 
                onClick={handleCreate} 
                size="sm"
                px={{ base: '10px', sm: 'md' }}
                h={{ base: 34, sm: 38 }}
                fz={{ base: 13, sm: 14 }}
                style={{ backgroundColor: '#3B82F6', color: '#fff', fontWeight: 500 }}
                radius="md"
                flex={isMobile ? 1 : undefined}
              >
                Add New
              </Button>
            )}
          </Group>
        </Group>
      </Stack>

      <Paper p={0} radius="md" withBorder style={{ overflow: 'hidden' }} pos="relative">
        <LoadingOverlay visible={loading} zIndex={100} overlayProps={{ radius: "sm", blur: 2 }} />

        {/* Use minWidth 0 for mobile to allow table to shrink/wrap content instead of forcing scroll */}
        <Table.ScrollContainer minWidth={isMobile ? 0 : 800}>
          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                {visibleColumns.map((col) => (
                  <Table.Th key={col.key}>
                    <Text fw={700} fz={12} c="dark.9">{col.label}</Text>
                  </Table.Th>
                ))}
                {!readOnly && (
                  <Table.Th style={{ textAlign: 'center' }}>
                    <Text fw={700} fz={12} c="dark.9">Actions</Text>
                  </Table.Th>
                )}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.length > 0 ? rows : (
                <Table.Tr>
                  <Table.Td colSpan={visibleColumns.length + (readOnly ? 0 : 1)} align="center" style={{ padding: '40px 0' }}>
                    <Text c="dimmed" size="sm">
                      {searchQuery ? 'No matching records found' : 'No data available'}
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Table.ScrollContainer>
      </Paper>

      <FormModal
        opened={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={`${editingItem ? 'Edit' : 'Create'} ${entityName || title}`}
        formFields={formConfig(editingItem || undefined)}
        onSubmit={handleFormSubmit}
        loading={submitting}
        submitButtonText={editingItem ? 'Update' : 'Create'}
        centered
      />

      <Modal
        opened={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="Confirm Deletion"
        centered
      >
        <Stack>
          <Text size="sm">Are you sure you want to delete this item? This action cannot be undone.</Text>
          <Group justify="flex-end" mt="md">
            <Button variant="default" onClick={() => setDeleteModalOpen(false)} disabled={deleting}>
              Cancel
            </Button>
            <Button color="red" onClick={confirmDelete} loading={deleting}>
              Delete
            </Button>
          </Group>
        </Stack>
      </Modal>

      <Modal
        opened={viewModalOpen}
        onClose={() => setViewModalOpen(false)}
        title={`${title} Details`}
        centered
        scrollAreaComponent={Table.ScrollContainer}
      >
        {viewItem && (
          <Stack gap="lg" pt="md">
            {columns.map((col) => (
              <div key={col.key}>
                <Text c="dimmed" size="xs" tt="uppercase" fw={700} mb={2}>{col.label}</Text>
                <Text size="sm" style={{ lineHeight: 1.5 }}>
                  {String(viewItem[col.key] || '-')}
                </Text>
              </div>
            ))}
          </Stack>
        )}
      </Modal>
    </Stack>
  );
};
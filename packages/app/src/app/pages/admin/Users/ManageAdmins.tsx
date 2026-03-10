
import { MasterDataPage } from '@components/default/MasterDataPage';
import { FormField } from '@components/FormComponents/FormModal';
import { Avatar, Alert, Container, Button } from '@mantine/core';
import { useAppState } from '@lib/appState';
import { IconAlertCircle } from '@tabler/icons-react';
import { useNavigate } from 'react-router-dom';

const getFileUrl = (path?: string | null) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    const baseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    return `${baseUrl.replace(/\/$/, '')}${path.startsWith('/') ? '' : '/'}${path}`;
};

interface UserItem {
    id?: string;
    fullName?: string;
    email?: string;
    role?: string;
    status?: string;
    projectId?: string;
    projectName?: string;
    userPhotoUrl?: string;
    userNotes?: string;
}



// Helper to generate a random strong password
const generateStrongPassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let password = "";
    for (let i = 0; i < 12; i++) {
        password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
};

const ManageAdmins = () => {
    const { permissions, userId } = useAppState(); // Get userId from state
    const navigate = useNavigate();

    // Check Permissions
    const isSuperAdmin = permissions?.includes('admin:super');

    if (!isSuperAdmin) {
        return (
            <Container size="sm" mt="xl">
                <Alert icon={<IconAlertCircle size={16} />} title="Access Denied" color="red" variant="filled">
                    You do not have permission to view this page. This area is restricted to Super Administrators only.
                </Alert>
                <Button mt="md" onClick={() => navigate('/admin/dashboard')}>Return to Dashboard</Button>
            </Container>
        );
    }

    const getFormFields = (item?: UserItem): FormField[] => {
        const isEditing = !!item?.id;

        return [
            {
                fieldType: 'Text',
                formKey: 'fullName',
                label: 'Full Name',
                placeholder: 'Jane Admin',
                required: true,
                defaultTextValue: item?.fullName || '',
            },
            {
                fieldType: 'Text',
                formKey: 'email',
                label: 'Email Address',
                placeholder: 'admin@example.com',
                required: true,
                defaultTextValue: item?.email || '',
                // Disable email editing to prevent identity issues
                disabled: isEditing,
            },
            // Password field only for NEW users or explicit resets (MasterDataPage handles this generically)
            {
                fieldType: 'Password',
                formKey: 'password',
                label: 'Password',
                placeholder: 'Auto-generated strong password',
                // Only required if creating new
                required: !isEditing,
                hidden: true, // Hide when editing
                // Auto-generate password for new users, empty for edits
                defaultTextValue: isEditing ? '' : generateStrongPassword(),
            },

            {
                fieldType: 'File',
                formKey: 'userPhotoUrl',
                label: 'User Photo',
                placeholder: 'Upload photo',
                required: false,
                accept: 'image/png,image/jpeg',
                defaultFileValue: item?.userPhotoUrl || null,
            },
            // Hidden Role Field (Force 'admin')
            {
                fieldType: 'Text',
                formKey: 'role',
                label: 'Role',
                required: true,
                defaultTextValue: 'admin',
                hidden: true,
            },
            {
                fieldType: 'Textarea',
                formKey: 'userNotes',
                label: 'Notes',
                required: false,
                defaultTextValue: item?.userNotes || '',
            }
        ];
    };

    return (
        <MasterDataPage<UserItem>
            title="Admin Management"
            description="Manage administrator accounts. Restricted to Super Admins."
            apiEndpoint="/api/v1/users?role=admin"
            columns={[
                {
                    key: 'userPhotoUrl',
                    label: 'Photo',
                    width: 80,
                    render: (user) => (
                        <Avatar src={getFileUrl(user.userPhotoUrl)} alt={user.fullName} radius="xl" />
                    )
                },
                { key: 'fullName', label: 'Name' },
                { key: 'email', label: 'Email' },
                { key: 'status', label: 'Status' }
            ]}
            formConfig={getFormFields}
            disableDelete={(item) => item.id === userId} // Disable if own ID
            mobileColumnCount={3}
            entityName="Admin"
            uniqueKey="email"
        />
    );
};

export default ManageAdmins;

import { useAppState } from '@lib/appState';
import { MasterDataPage } from '@components/default/MasterDataPage';
import { FormField } from '@components/FormComponents/FormModal';
import { Avatar } from '@mantine/core';

// Helper to resolve file URLs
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

const ManageManagers = () => {
    const { role } = useAppState();

    const getFormFields = (item?: UserItem): FormField[] => {
        const isEditing = !!item?.id;

        return [
            {
                fieldType: 'Text',
                formKey: 'fullName',
                label: 'Full Name',
                placeholder: 'John Doe',
                required: true,
                defaultTextValue: item?.fullName || '',
            },
            {
                fieldType: 'Text',
                formKey: 'email',
                label: 'Email Address',
                placeholder: 'john@example.com',
                required: true,
                defaultTextValue: item?.email || '',
                // Disable email editing to prevent identity issues
                disabled: isEditing,
            },
            // Password field only for NEW users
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
            // Removed Assign Project field as Managers are global read-only admins
            {
                fieldType: 'File',
                formKey: 'userPhotoUrl',
                label: 'User Photo',
                placeholder: 'Upload photo',
                required: false,
                accept: 'image/png,image/jpeg',
                defaultFileValue: item?.userPhotoUrl || null,
            },
            // Hidden Role Field (Force 'manager')
            {
                fieldType: 'Text',
                formKey: 'role',
                label: 'Role',
                required: true,
                defaultTextValue: 'manager',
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
            readOnly={role === 'manager'}
            title="Manager Management"
            description="Manage project managers (Read-Only Admins)."
            apiEndpoint="/api/v1/users?role=manager"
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
                {
                    key: 'status',
                    label: 'Status',
                    render: (user) => <span style={{ textTransform: 'capitalize' }}>{user.status}</span>
                }
            ]}
            formConfig={getFormFields}
            mobileColumnCount={3}
            entityName="Manager"
            uniqueKey="email"
        />
    );
};

export default ManageManagers;

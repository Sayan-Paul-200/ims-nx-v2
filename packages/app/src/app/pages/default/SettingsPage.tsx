import {
    Box, Button, Card, Group, LoadingOverlay, PasswordInput,
    Stack, Tabs, Text, TextInput, Textarea, ActionIcon, Progress, ThemeIcon, Grid
} from "@mantine/core";
import { IconDeviceFloppy, IconLock, IconUser, IconPencil, IconMail, IconUserCircle, IconCheck, IconCircle } from "@tabler/icons-react";
import { useState, useEffect, useRef, useMemo } from "react";
import { appStateManager } from "@lib/appState";
import { axios } from "@lib/axios";
import { notifications } from "@mantine/notifications";
import { getFileUrl } from '../../utils/urlUtils';
import { Avatar } from "@mantine/core";

// ---------- Password strength helper ----------
function getPasswordStrength(password: string) {
    const checks = {
        minLength: password.length >= 8,
        hasUppercase: /[A-Z]/.test(password),
        hasSpecial: /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(password),
        hasNumber: /[0-9]/.test(password),
    };
    const passedCount = Object.values(checks).filter(Boolean).length;
    const score = (passedCount / 4) * 100;
    let label = '';
    let color = 'red';
    if (score === 0) { label = ''; color = 'gray'; }
    else if (score <= 25) { label = 'Weak'; color = 'red'; }
    else if (score <= 50) { label = 'Fair'; color = 'orange'; }
    else if (score <= 75) { label = 'Good strength'; color = 'green'; }
    else { label = 'Strong'; color = 'teal'; }
    return { score, label, color, checks };
}

export default function SettingsPage() {
    const [activeTab, setActiveTab] = useState<string | null>('profile');
    const [loadingProfile, setLoadingProfile] = useState(false);
    const [savingProfile, setSavingProfile] = useState(false);

    const [profileData, setProfileData] = useState({
        fullName: '',
        email: '',
        role: '',
        projectName: '',
        profilePhotoUrl: '',
        bio: ''
    });

    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const fetchProfile = async () => {
            setLoadingProfile(true);
            try {
                const response = await axios.get('/api/v1/users/me');
                const data = response.data;
                setProfileData({
                    fullName: data.fullName || '',
                    email: data.email || '',
                    role: data.role || '',
                    projectName: data.projectName || '',
                    profilePhotoUrl: data.profilePhotoUrl || '',
                    bio: data.bio || ''
                });
            } catch (error) {
                console.error("Failed to fetch profile", error);
                notifications.show({ title: 'Error', message: 'Failed to load profile data', color: 'red' });
            } finally {
                setLoadingProfile(false);
            }
        };
        fetchProfile();
    }, []);

    const handleSaveProfile = async () => {
        setSavingProfile(true);
        try {
            let finalPhotoUrl = profileData.profilePhotoUrl;
            if (selectedFile) {
                const formData = new FormData();
                formData.append('file', selectedFile);
                const uploadRes = await axios.post('/api/v1/storage/upload', formData, {
                    headers: { 'Content-Type': 'multipart/form-data' }
                });
                finalPhotoUrl = uploadRes.data.url;
            }
            const payload = { fullName: profileData.fullName, userPhotoUrl: finalPhotoUrl, bio: profileData.bio };
            await axios.put('/api/v1/users/me/profile', payload);
            appStateManager.setState({ fullName: profileData.fullName, profilePhotoUrl: finalPhotoUrl });
            setProfileData(prev => ({ ...prev, profilePhotoUrl: finalPhotoUrl }));
            setSelectedFile(null);
            notifications.show({ title: 'Success', message: 'Profile updated successfully', color: 'green' });
        } catch (error: any) {
            notifications.show({ title: 'Error', message: error?.response?.data?.error || 'Failed to update profile', color: 'red' });
        } finally {
            setSavingProfile(false);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        setSelectedFile(file);
    };

    const avatarPreview = selectedFile
        ? URL.createObjectURL(selectedFile)
        : getFileUrl(profileData.profilePhotoUrl);

    // --- Password State ---
    const [passwords, setPasswords] = useState({ current: '', new: '', confirm: '' });
    const [loadingPassword, setLoadingPassword] = useState(false);

    const passwordStrength = useMemo(() => getPasswordStrength(passwords.new), [passwords.new]);

    const requirementItems = [
        { label: 'Minimum 8 characters long', met: passwordStrength.checks.minLength },
        { label: 'At least one uppercase character', met: passwordStrength.checks.hasUppercase },
        { label: 'At least one special character (!@#$%)', met: passwordStrength.checks.hasSpecial },
        { label: 'At least one number', met: passwordStrength.checks.hasNumber },
    ];

    const handlePasswordUpdate = async () => {
        if (!passwords.new || passwords.new.length < 6) {
            notifications.show({ title: 'Validation Error', message: 'New password must be at least 6 characters', color: 'red' });
            return;
        }
        if (passwords.new !== passwords.confirm) {
            notifications.show({ title: 'Validation Error', message: 'Passwords do not match', color: 'red' });
            return;
        }
        if (!passwords.current) {
            notifications.show({ title: 'Validation Error', message: 'Current password is required', color: 'red' });
            return;
        }
        setLoadingPassword(true);
        try {
            await axios.put('/api/v1/users/me/password', {
                currentPassword: passwords.current,
                newPassword: passwords.new
            });
            notifications.show({ title: 'Success', message: 'Password updated successfully', color: 'green' });
            setPasswords({ current: '', new: '', confirm: '' });
        } catch (error: any) {
            notifications.show({ title: 'Error', message: error?.response?.data?.error || 'Failed to update password', color: 'red' });
        } finally {
            setLoadingPassword(false);
        }
    };

    return (
        <Stack gap="lg">
            <input
                type="file"
                accept="image/png,image/jpeg,image/gif"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleFileSelect}
            />

            <Tabs value={activeTab} onChange={setActiveTab} variant="pills" radius="md">
                <Tabs.List>
                    <Tabs.Tab value="profile" leftSection={<IconUser size={16} />}>Profile</Tabs.Tab>
                    <Tabs.Tab value="security" leftSection={<IconLock size={16} />}>Security</Tabs.Tab>
                </Tabs.List>

                {/* ========= PROFILE TAB ========= */}
                <Tabs.Panel value="profile">
                    <Card withBorder shadow="sm" radius="md" mt="md" p={0}>
                        <LoadingOverlay visible={loadingProfile} overlayProps={{ radius: "sm", blur: 1 }} />

                        <Box px="xl" py="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
                            <Text fw={600} size="md">Profile Information</Text>
                            <Text size="sm" c="dimmed" mt={2}>Update your account's profile information and email address.</Text>
                        </Box>

                        <Box px="xl" py="lg">
                            <Group align="flex-start" gap="xl">
                                {/* Avatar Column */}
                                <Stack align="center" gap="sm" style={{ minWidth: 140, marginTop: 4 }}>
                                    <Box style={{ position: 'relative', display: 'inline-block' }}>
                                        <Avatar
                                            src={avatarPreview || undefined}
                                            size={120}
                                            radius={120}
                                            color="blue"
                                            name={profileData.fullName}
                                        />
                                        <ActionIcon
                                            size="sm"
                                            radius="xl"
                                            color="blue"
                                            variant="filled"
                                            style={{ position: 'absolute', bottom: 6, right: 6, border: '2px solid white' }}
                                            onClick={() => fileInputRef.current?.click()}
                                        >
                                            <IconPencil size={12} />
                                        </ActionIcon>
                                    </Box>
                                    <Button variant="default" size="xs" onClick={() => fileInputRef.current?.click()}>
                                        Change Photo
                                    </Button>
                                    <Text size="xs" c="dimmed" ta="center" lh={1.4}>
                                        Allowed *.jpeg, *.jpg, *.png, *.gif<br />Maximum size of 5MB
                                    </Text>
                                </Stack>

                                {/* Fields Column */}
                                <Box style={{ flex: 1 }}>
                                    <Stack gap="sm">
                                        <TextInput
                                            label="Full Name"
                                            leftSection={<IconUserCircle size={16} color="gray" />}
                                            value={profileData.fullName}
                                            onChange={(e) => setProfileData({ ...profileData, fullName: e.target.value })}
                                        />
                                        <TextInput
                                            label="Email Address"
                                            description="Email cannot be changed for security reasons"
                                            leftSection={<IconMail size={16} color="gray" />}
                                            value={profileData.email}
                                            disabled
                                        />
                                        <TextInput
                                            label="Role"
                                            leftSection={<IconUserCircle size={16} color="gray" />}
                                            value={profileData.role.toUpperCase()}
                                            disabled
                                        />
                                        <Textarea
                                            label={
                                                <Group gap={4} wrap="nowrap">
                                                    <Text component="span" size="sm" fw={500}>Short Bio</Text>
                                                    <Text component="span" size="sm" c="dimmed">(Optional)</Text>
                                                </Group>
                                            }
                                            placeholder="Write a few sentences about yourself."
                                            minRows={3}
                                            value={profileData.bio}
                                            onChange={(e) => setProfileData({ ...profileData, bio: e.target.value })}
                                        />
                                    </Stack>
                                </Box>
                            </Group>
                        </Box>

                        <Box px="xl" py="md" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
                            <Group justify="flex-end" gap="sm">
                                <Button variant="default" onClick={() => setSelectedFile(null)}>Cancel</Button>
                                <Button leftSection={<IconDeviceFloppy size={16} />} onClick={handleSaveProfile} loading={savingProfile}>
                                    Save Profile
                                </Button>
                            </Group>
                        </Box>
                    </Card>
                </Tabs.Panel>

                {/* ========= SECURITY TAB ========= */}
                <Tabs.Panel value="security">
                    <Card withBorder shadow="sm" radius="md" mt="md" p={0}>

                        {/* Header */}
                        <Box px="xl" py="md" style={{ borderBottom: '1px solid var(--mantine-color-gray-2)' }}>
                            <Text fw={600} size="md">Change Password</Text>
                            <Text size="sm" c="dimmed" mt={2}>
                                Ensure your account is using a long, random password to stay secure.
                            </Text>
                        </Box>

                        {/* Body — two columns */}
                        <Box px="xl" py="lg">
                            <Grid gutter="xl">
                                {/* Left: inputs */}
                                <Grid.Col span={{ base: 12, md: 7 }}>
                                    <Stack gap="md">
                                        <input type="password" style={{ display: 'none' }} tabIndex={-1} />
                                        <PasswordInput
                                            label="Current Password"
                                            placeholder="Enter current password"
                                            value={passwords.current}
                                            onChange={(e) => setPasswords({ ...passwords, current: e.target.value })}
                                        />

                                        {/* New password with strength bar */}
                                        <Box>
                                            <PasswordInput
                                                label="New Password"
                                                placeholder="Enter new password"
                                                value={passwords.new}
                                                onChange={(e) => setPasswords({ ...passwords, new: e.target.value })}
                                            />
                                            {passwords.new.length > 0 && (
                                                <Box mt={6}>
                                                    <Progress
                                                        value={passwordStrength.score}
                                                        color={passwordStrength.color}
                                                        size={6}
                                                        radius="xl"
                                                    />
                                                    <Group gap={4} mt={4} align="center">
                                                        <ThemeIcon size={16} radius="xl" color={passwordStrength.color} variant="filled">
                                                            <IconCheck size={10} />
                                                        </ThemeIcon>
                                                        <Text size="xs" c={passwordStrength.color} fw={500}>
                                                            {passwordStrength.label}
                                                        </Text>
                                                    </Group>
                                                </Box>
                                            )}
                                        </Box>

                                        <PasswordInput
                                            label="Confirm New Password"
                                            placeholder="Confirm new password"
                                            value={passwords.confirm}
                                            onChange={(e) => setPasswords({ ...passwords, confirm: e.target.value })}
                                        />
                                    </Stack>
                                </Grid.Col>

                                {/* Right: requirements */}
                                <Grid.Col span={{ base: 12, md: 5 }}>
                                    <Box
                                        p="md"
                                        style={{
                                            border: '1px solid var(--mantine-color-gray-3)',
                                            borderRadius: 'var(--mantine-radius-md)',
                                            backgroundColor: 'var(--mantine-color-gray-0)'
                                        }}
                                    >
                                        <Text fw={600} size="sm" mb="sm">Password Requirements</Text>
                                        <Stack gap={8}>
                                            {requirementItems.map((req) => (
                                                <Group key={req.label} gap={8} align="center" wrap="nowrap">
                                                    {req.met ? (
                                                        <ThemeIcon size={20} radius="xl" color="green" variant="filled">
                                                            <IconCheck size={12} />
                                                        </ThemeIcon>
                                                    ) : (
                                                        <ThemeIcon size={20} radius="xl" color="gray" variant="light">
                                                            <IconCircle size={8} />
                                                        </ThemeIcon>
                                                    )}
                                                    <Text size="sm" c={req.met ? 'dark' : 'dimmed'}>{req.label}</Text>
                                                </Group>
                                            ))}
                                        </Stack>
                                    </Box>
                                </Grid.Col>
                            </Grid>
                        </Box>

                        {/* Footer */}
                        <Box px="xl" py="md" style={{ borderTop: '1px solid var(--mantine-color-gray-2)' }}>
                            <Group justify="flex-end">
                                <Button
                                    leftSection={<IconLock size={16} />}
                                    onClick={handlePasswordUpdate}
                                    loading={loadingPassword}
                                >
                                    Update Password
                                </Button>
                            </Group>
                        </Box>
                    </Card>
                </Tabs.Panel>
            </Tabs>
        </Stack>
    );
}

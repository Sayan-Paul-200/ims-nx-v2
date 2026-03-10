import { useState, useEffect } from 'react';

type AppState = {
  userId: string;
  fullName: string;
  profilePhotoUrl: string | null;
  projectId: string;     // Matches 'Invoice System' domain
  projectName: string;
  role: 'admin' | 'staff' | 'accountant' | 'manager' | 'other';
  permissions: string[];
  email: string; // Added email
};

class AppStateManager {
  private static instance: AppStateManager;

  private state: AppState = {
    userId: '',
    fullName: '',
    profilePhotoUrl: null,
    projectId: '',
    projectName: '',
    role: 'other',
    permissions: [],
    email: '', // Initialize email
  };

  private listeners: ((state: AppState) => void)[] = [];

  constructor() {
    const savedState = sessionStorage.getItem('appState');
    if (savedState) {
      this.state = JSON.parse(savedState);
    }
  }

  public static getInstance(): AppStateManager {
    if (!AppStateManager.instance) {
      AppStateManager.instance = new AppStateManager();
    }
    return AppStateManager.instance;
  }

  public subscribe(listener: (state: AppState) => void): () => void {
    this.listeners.push(listener);
    // Return unsubscribe function
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify() {
    this.listeners.forEach(listener => listener(this.state));
  }

  public setState(newState: Partial<AppState>): void {
    this.state = { ...this.state, ...newState };
    sessionStorage.setItem('appState', JSON.stringify(this.state));
    this.notify();
  }

  public getState(): AppState {
    return { ...this.state };
  }

  // --- NEW: Required for Logout/Token Expiry ---
  public clearState(): void {
    this.state = {
      userId: '',
      fullName: '',
      profilePhotoUrl: null,
      projectId: '',
      projectName: '',
      role: 'other',
      permissions: [],
      email: '',
    };
    sessionStorage.removeItem('appState');
    this.notify();
  }
}

const appStateManager = AppStateManager.getInstance();

export function useAppState() {
  const [state, setState] = useState(appStateManager.getState());

  useEffect(() => {
    const unsubscribe = appStateManager.subscribe(setState);
    return () => unsubscribe();
  }, []);

  return state;
}

export { appStateManager };
